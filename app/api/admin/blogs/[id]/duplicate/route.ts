import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsBlogPosts, cmsBlogVersions } from "@/drizzle/schema";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { isBlogSlugConflict, isUuid, logBlogWriteFailure, rootSlugProblem } from "@/lib/cms/blogs/api";
import { recordEvent, syncArticleRelations } from "@/lib/cms/blogs/workflow";
import type { BlogArticle } from "@/lib/cms/blogs/public";

/** Independent copy of the current draft: fresh block IDs, unique slug, never featured, scheduled or imported. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.write" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Blog not found", 404);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const [source] = await getDb().select().from(cmsBlogPosts).where(eq(cmsBlogPosts.id, id)).limit(1);
  if (!source) return apiError("Blog not found", 404);
  const article = structuredClone(source.draft) as unknown as BlogArticle;
  const suffix = randomUUID().slice(0, 8);
  article.title = `${source.title} (copy)`.slice(0, 255);
  article.slug = `${String(article.slug ?? source.slug).slice(0, 100)}-copy-${suffix}`;
  article.featured = false; article.featuredOrder = 0; article.legacySource = "";
  if (Array.isArray(article.components)) article.components = article.components.map((component) => ({ ...component, id: randomUUID() }));
  try {
    const result = await getDb().transaction(async (tx) => {
      // Same lock order as every blog write (media references, then the URL claim). The copy references the source's
      // media, so a concurrent media deletion must not slip between the check and this insert.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      // The copy's root-level URL must be free site-wide (the random suffix makes a clash unlikely, not impossible).
      const slugIssue = await rootSlugProblem(tx, article.slug, null);
      if (slugIssue) throw new DuplicateRejected(409, slugIssue, [{ path: ["slug"], message: slugIssue }]);
      const [row] = await tx.insert(cmsBlogPosts).values({ title: article.title, slug: article.slug, subtitle: source.subtitle, category: source.category, author: source.author, featuredImage: source.featuredImage, seo: source.seo, draft: article as unknown as Record<string, unknown>, createdBy: admin.id, updatedBy: admin.id, writerId: admin.id }).returning();
      const relations = await syncArticleRelations(tx, row.id, article);
      // Thrown (not returned) so the insert above is rolled back.
      if ("issues" in relations) throw new DuplicateRejected(400, "This article refers to an author, category, country or tag that no longer exists. Correct it before duplicating.", relations.issues);
      await tx.insert(cmsBlogVersions).values({ postId: row.id, version: 1, snapshot: article as unknown as Record<string, unknown>, createdBy: admin.id });
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "blog.duplicated", entityType: "blog", entityId: row.id, newValues: { sourceId: id, slug: row.slug } });
      await recordEvent(tx, row.id, admin.id, "duplicated", null, "draft", 1, `Copy of ${source.slug}`);
      return row;
    });
    return NextResponse.json({ data: result }, { status: 201 });
  } catch (error) {
    if (error instanceof DuplicateRejected) return apiError(error.message, error.status, error.issues.length ? { issues: error.issues } : undefined);
    if (isBlogSlugConflict(error)) return apiError("This URL slug is already in use. Choose another slug.", 409, { issues: [{ path: ["slug"], message: "This URL slug is already in use." }] });
    logBlogWriteFailure("Blog duplicate failed", error);
    return apiError("Unable to save changes. Please try again.", 500);
  }
}

/** A business rejection inside the duplicate transaction: thrown so the transaction rolls back. */
class DuplicateRejected extends Error {
  constructor(readonly status: 400 | 409, message: string, readonly issues: Array<{ path: string[]; message: string }> = []) { super(message); }
}
