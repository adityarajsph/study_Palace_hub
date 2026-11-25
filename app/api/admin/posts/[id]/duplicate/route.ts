import { asc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { RootSlugConflictError, claimRootSlug } from "@/lib/cms/root-slugs/registry";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsPageUniversities, cmsPages, cmsPageVersions, cmsSections, cmsSeo } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { getPostForAdmin } from "@/lib/cms/posts";
import { slugSchema } from "@/lib/cms/validation";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const duplicateBody = z.object({ slug: slugSchema.optional() }).strict();

export async function POST(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.posts.write" });
  if (denied) return denied;
  const { id } = await context.params;
  const parsedSlug = duplicateBody.safeParse(await request.json().catch(() => null));
  if (!parsedSlug.success) return apiError("Invalid duplicate slug", 400);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const source = await getPostForAdmin(id);
    if (!source) return apiError("Post not found", 404);
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_posts_slug'), 1)`);
      const baseSlug = parsedSlug.data.slug ?? `${source.slug}-copy`;
      let slug = baseSlug;
      let suffix = 2;
      // Free in cms_pages and, since posts live at the root URL `/{slug}`, site-wide (no university, article, … uses it).
      const rootTaken = async (candidate: string) => { try { await claimRootSlug(tx, candidate, { type: "country-post", id: null }); return false; } catch (error) { if (error instanceof RootSlugConflictError) return true; throw error; } };
      while ((await tx.select({ id: cmsPages.id }).from(cmsPages).where(eq(cmsPages.slug, slug)).limit(1)).length || await rootTaken(slug)) {
        if (suffix > 50) throw new Error("No free slug for the copy");
        slug = `${baseSlug}-${suffix++}`;
      }
      const [page] = await tx.insert(cmsPages).values({
        title: `${source.title} (Copy)`, slug, description: source.shortDescription, featuredImage: source.featuredImage,
        status: "draft", countryId: source.countryId, contentType: "post", createdBy: admin.id, updatedBy: admin.id,
      }).returning();
      const sections = await tx.select().from(cmsSections).where(eq(cmsSections.pageId, id)).orderBy(asc(cmsSections.sortOrder));
      if (sections.length) await tx.insert(cmsSections).values(sections.map((section) => ({ pageId: page.id, sectionType: section.sectionType, sectionName: section.sectionName, content: section.content, sortOrder: section.sortOrder, isVisible: section.isVisible })));
      const links = await tx.select().from(cmsPageUniversities).where(eq(cmsPageUniversities.pageId, id));
      if (links.length) await tx.insert(cmsPageUniversities).values(links.map((link) => ({ pageId: page.id, universityId: link.universityId, sortOrder: link.sortOrder })));
      const [seo] = await tx.select().from(cmsSeo).where(eq(cmsSeo.pageId, id)).limit(1);
      if (seo) await tx.insert(cmsSeo).values({ pageId: page.id, metaTitle: seo.metaTitle, metaDescription: seo.metaDescription, metaKeywords: seo.metaKeywords, canonicalUrl: seo.canonicalUrl, ogImage: seo.ogImage });
      await tx.insert(cmsPageVersions).values({ pageId: page.id, versionNumber: 1, snapshot: { sourcePageId: id, status: "draft", slug }, createdBy: admin.id });
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "post.duplicated", entityType: "cms_post", entityId: page.id, newValues: { sourcePageId: id, slug } });
      return page;
    });
    return NextResponse.json({ data: result }, { status: 201 });
  } catch { return apiError("Unable to duplicate post", 500); }
}
