import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsPageUniversities, cmsPages } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { revalidatePath } from "next/cache";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string; universityId: string }> };
const uuid = z.uuid();

export async function DELETE(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.posts.write" });
  if (denied) return denied;
  const { id, universityId } = await context.params;
  if (!uuid.safeParse(id).success || !uuid.safeParse(universityId).success) return apiError("Post or university not found", 404);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_post_universities'), hashtext(${id}))`);
      const [page] = await tx.select({ slug: cmsPages.slug }).from(cmsPages).where(and(eq(cmsPages.id, id), eq(cmsPages.contentType, "post"))).for("update").limit(1);
      if (!page) return { missing: true as const };
      const [link] = await tx.select({ universityId: cmsPageUniversities.universityId }).from(cmsPageUniversities)
        .where(and(eq(cmsPageUniversities.pageId, id), eq(cmsPageUniversities.universityId, universityId))).limit(1);
      if (!link) return { missing: true as const };
      await tx.delete(cmsPageUniversities).where(and(eq(cmsPageUniversities.pageId, id), eq(cmsPageUniversities.universityId, universityId)));
      await tx.execute(sql`with ordered as (
        select university_id, row_number() over (order by sort_order, university_id) - 1 as next_order
        from public.cms_page_universities where page_id = ${id}::uuid
      ) update public.cms_page_universities target set sort_order = ordered.next_order
        from ordered where target.page_id = ${id}::uuid and target.university_id = ordered.university_id`);
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "post.university.removed", entityType: "cms_post", entityId: id, oldValues: { universityId } });
      return { slug: page.slug };
    });
    if ("missing" in result) return apiError("Post or university association not found", 404);
    revalidatePath("/posts"); revalidatePath(`/posts/${result.slug}`); revalidatePath(`/mbbs-abroad/${result.slug}`);
    return NextResponse.json({ success: true });
  } catch { return apiError("Unable to remove university from post", 500); }
}
