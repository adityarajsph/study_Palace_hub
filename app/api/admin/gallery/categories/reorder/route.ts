import { NextResponse } from "next/server";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { failureResponse, isUuid, revalidateGalleryPaths } from "@/lib/cms/gallery/api";
import { reorderCategories } from "@/lib/cms/gallery/workflow";

export const runtime = "nodejs";

/** Saves the display order. Body: { ids: [categoryId, …] } in the desired order. */
export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.gallery.categories.manage" });
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const ids = Array.isArray(body?.ids) ? (body.ids as unknown[]) : null;
  if (!ids || ids.length === 0 || ids.length > 200 || !ids.every((id) => typeof id === "string" && isUuid(id))) {
    return apiError("Provide the category identifiers in order", 400);
  }
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const result = await reorderCategories(ids as string[], admin.id);
  if (result.ok === false) return failureResponse(result);
  revalidateGalleryPaths();
  return NextResponse.json({ data: { ids } });
}
