import { NextResponse } from "next/server";
import { apiError, authorizeAdmin, hasAdminPermission, requireAdmin } from "@/lib/cms/auth";
import { albumResponse, isUuid, revalidateGalleryPaths } from "@/lib/cms/gallery/api";
import { readAlbumRecord } from "@/lib/cms/gallery/model";
import { getAdminAlbum } from "@/lib/cms/gallery/store";
import { deleteAlbum, saveAlbumDraft } from "@/lib/cms/gallery/workflow";

export const runtime = "nodejs";

/** One album for the editor: the draft (what is edited), the published revision (if any) and version numbers. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.gallery.write" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Album not found", 404);
  const row = await getAdminAlbum(id);
  if (!row) return apiError("Album not found", 404);
  const draft = readAlbumRecord(row.draft);
  if (!draft) return apiError("The saved draft could not be read", 500);
  return NextResponse.json({
    data: {
      id: row.id, status: row.status, slug: row.slug, draftVersion: row.draftVersion, publishedVersion: row.publishedVersion,
      publishedAt: row.publishedAt, updatedAt: row.updatedAt, draft, published: readAlbumRecord(row.published),
    },
  }, { headers: { "Cache-Control": "no-store" } });
}

/** Saves the draft. Body: { album: <record>, expectedVersion }. The public page does not change. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.gallery.write" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Album not found", 404);
  const body = await request.json().catch(() => null);
  if (!Number.isInteger(body?.expectedVersion)) return apiError("Expected version is required", 400);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  return albumResponse(await saveAlbumDraft(id, body.album, body.expectedVersion, admin.id));
}

/** Permanently deletes an album in any state; media assets and associated Events remain. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.gallery.write" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Album not found", 404);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  let result;
  try {
    result = await deleteAlbum(id, admin.id, {
      canWrite: await hasAdminPermission(admin.id, "cms.gallery.write"),
      canPublish: await hasAdminPermission(admin.id, "cms.gallery.publish"),
    });
  } catch (error) {
    console.error("deleteGalleryAlbum failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Unable to delete this album. No changes were made.", 500);
  }
  if (result.ok === false) return apiError(result.message, result.status);
  revalidateGalleryPaths([result.row.slug]);
  return NextResponse.json({ data: { id, deleted: true, photoEntriesRemoved: result.photoEntriesRemoved ?? 0 } });
}
