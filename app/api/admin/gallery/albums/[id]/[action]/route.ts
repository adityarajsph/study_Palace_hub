import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { albumResponse, isUuid } from "@/lib/cms/gallery/api";
import { archiveAlbum, duplicateAlbum, publishAlbum, restoreAlbum, unpublishAlbum } from "@/lib/cms/gallery/workflow";

export const runtime = "nodejs";

const PERMISSION = {
  publish: "cms.gallery.publish", unpublish: "cms.gallery.publish",
  archive: "cms.gallery.write", restore: "cms.gallery.write", duplicate: "cms.gallery.write",
} as const;

/**
 * Album state changes. publish and unpublish need cms.gallery.publish; archive, restore and duplicate need
 * cms.gallery.write. publish takes { expectedVersion } so it publishes exactly the draft the administrator reviewed.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await params;
  if (!Object.prototype.hasOwnProperty.call(PERMISSION, action)) return apiError("Unknown action", 404);
  const denied = await authorizeAdmin(request, { mutating: true, permission: PERMISSION[action as keyof typeof PERMISSION] });
  if (denied) return denied;
  if (!isUuid(id)) return apiError("Album not found", 404);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  if (action === "publish") {
    const body = await request.json().catch(() => null);
    if (!Number.isInteger(body?.expectedVersion)) return apiError("Expected version is required", 400);
    return albumResponse(await publishAlbum(id, body.expectedVersion, admin.id));
  }
  if (action === "unpublish") return albumResponse(await unpublishAlbum(id, admin.id));
  if (action === "archive") return albumResponse(await archiveAlbum(id, admin.id));
  if (action === "restore") return albumResponse(await restoreAlbum(id, admin.id));
  return albumResponse(await duplicateAlbum(id, admin.id));
}
