import { NextResponse } from "next/server";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { failureResponse, isUuid, revalidateGalleryPaths } from "@/lib/cms/gallery/api";
import { deleteCategory, updateCategory } from "@/lib/cms/gallery/workflow";

export const runtime = "nodejs";

/** Updates a category. Body: { name, slug?, description?, sortOrder?, isVisible? }. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.gallery.categories.manage" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Category not found", 404);
  const body = await request.json().catch(() => null);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const result = await updateCategory(id, body, admin.id);
  if (result.ok === false) return failureResponse(result);
  revalidateGalleryPaths();
  return NextResponse.json({ data: result.row });
}

/** Deletes a category. Albums in it must be moved first: body { moveTo: <category id> }. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.gallery.categories.manage" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Category not found", 404);
  const body = await request.json().catch(() => null);
  const moveTo = typeof body?.moveTo === "string" && isUuid(body.moveTo) ? body.moveTo : null;
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const result = await deleteCategory(id, moveTo, admin.id);
  if (result.ok === false) return failureResponse(result);
  revalidateGalleryPaths();
  return NextResponse.json({ data: { id, deleted: true, movedAlbums: result.moved } });
}
