import { NextResponse } from "next/server";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { failureResponse, revalidateGalleryPaths } from "@/lib/cms/gallery/api";
import { listAdminCategories } from "@/lib/cms/gallery/store";
import { createCategory } from "@/lib/cms/gallery/workflow";

export const runtime = "nodejs";

/** Every category with its album counts (the admin category manager). */
export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.gallery.write" });
  if (denied) return denied;
  return NextResponse.json({ data: await listAdminCategories() }, { headers: { "Cache-Control": "no-store" } });
}

/** Creates a category. Body: { name, slug?, description?, sortOrder?, isVisible? }. */
export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.gallery.categories.manage" });
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const result = await createCategory(body, admin.id);
  if (result.ok === false) return failureResponse(result);
  revalidateGalleryPaths();
  return NextResponse.json({ data: result.row });
}
