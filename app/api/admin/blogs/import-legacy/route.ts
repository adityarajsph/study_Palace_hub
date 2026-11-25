import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { importLegacyBlogs, legacyImportPlan } from "@/lib/cms/blogs/legacy";
import { DeletionMarkersUnavailableError } from "@/lib/cms/blogs/store";

const UNVERIFIED = "Blog deletion status could not be verified, so no original article was listed or imported. Try again shortly.";

export const runtime = "nodejs";

/** Dry run: what the import would do (nothing is written). */
export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.blog.publish" }); if (denied) return denied;
  try {
    return NextResponse.json({ data: await legacyImportPlan() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof DeletionMarkersUnavailableError) return apiError(UNVERIFIED, 503);
    throw error;
  }
}

/** Imports the original articles that are not yet Blog CMS records (idempotent; existing records untouched). */
export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.publish" }); if (denied) return denied;
  const admin = await requireAdmin(); if (!admin) return apiError("Unauthorized", 401);
  try {
    const results = await importLegacyBlogs(admin.id);
    revalidatePath("/collections/blog");
    for (const item of results) if (item.action === "import") revalidatePath(`/collections/blog/${item.slug}`);
    return NextResponse.json({ data: results }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof DeletionMarkersUnavailableError) return apiError(UNVERIFIED, 503);
    console.error("Legacy Blog import failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("The import failed; nothing was partially imported for the failing article", 500);
  }
}
