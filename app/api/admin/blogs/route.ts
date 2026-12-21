import { NextResponse } from "next/server";
import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsBlogPostTags, cmsBlogPosts, cmsBlogVersions } from "@/drizzle/schema";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { inlineRichTextImages } from "@/lib/cms/blogs/rich-text";
import { articleSchema } from "@/lib/cms/blogs/validation";
import { isBlogSlugConflict, isUuid, logBlogWriteFailure, publishedListingSlugProblem, slugProblem } from "@/lib/cms/blogs/api";
import { recordEvent, syncArticleRelations } from "@/lib/cms/blogs/workflow";
import type { BlogArticle } from "@/lib/cms/blogs/public";

export const runtime = "nodejs";

/**
 * Blog management list. Filters: q (title/slug), status (all|draft|published|scheduled|in_review|archived),
 * categoryId, authorId, countryId, tagId; sort (updated|published|title); page/pageSize. `counts` always reflects
 * every Blog record (dashboard summary cards), independent of the filters.
 */
export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.blog.write" });
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const status = params.get("status") ?? "all";
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.get("pageSize") ?? "20", 10) || 20));
  const q = (params.get("q") ?? "").trim().slice(0, 120);
  const filters: SQL[] = [];
  if (status === "draft") filters.push(or(eq(cmsBlogPosts.status, "draft"), sql`${cmsBlogPosts.publishedVersion} is not null and ${cmsBlogPosts.draftVersion} > ${cmsBlogPosts.publishedVersion}`)!);
  else if (status === "scheduled") filters.push(isNotNull(cmsBlogPosts.scheduledFor));
  else if (status === "in_review") filters.push(eq(cmsBlogPosts.workflowStatus, "in_review"));
  else if (["published", "archived"].includes(status)) filters.push(eq(cmsBlogPosts.status, status));
  else if (status !== "all") return apiError("Unknown status filter", 400);
  if (q) filters.push(or(ilike(cmsBlogPosts.title, `%${q}%`), ilike(cmsBlogPosts.slug, `%${q}%`))!);
  for (const [key, column] of [["categoryId", cmsBlogPosts.categoryId], ["authorId", cmsBlogPosts.authorId], ["countryId", cmsBlogPosts.countryId]] as const) {
    const value = params.get(key);
    if (value === "none") filters.push(isNull(column));
    else if (value) { if (!isUuid(value)) return apiError(`Invalid ${key}`, 400); filters.push(eq(column, value)); }
  }
  const tagId = params.get("tagId");
  if (tagId) {
    if (!isUuid(tagId)) return apiError("Invalid tagId", 400);
    filters.push(inArray(cmsBlogPosts.id, getDb().select({ id: cmsBlogPostTags.postId }).from(cmsBlogPostTags).where(eq(cmsBlogPostTags.tagId, tagId))));
  }
  const sort = params.get("sort") ?? "updated";
  const order = sort === "title" ? [asc(cmsBlogPosts.title)] : sort === "published" ? [sql`${cmsBlogPosts.publishedAt} desc nulls last`] : [desc(cmsBlogPosts.updatedAt)];
  const where = filters.length ? and(...filters) : undefined;
  try {
    const [rows, [{ total }], [counts]] = await Promise.all([
      getDb().select().from(cmsBlogPosts).where(where).orderBy(...order, desc(cmsBlogPosts.id)).limit(pageSize).offset((page - 1) * pageSize),
      getDb().select({ total: sql<number>`count(*)::int` }).from(cmsBlogPosts).where(where),
      getDb().select({
        total: sql<number>`count(*)::int`,
        published: sql<number>`count(*) filter (where ${cmsBlogPosts.status} = 'published')::int`,
        drafts: sql<number>`count(*) filter (where ${cmsBlogPosts.status} = 'draft' or (${cmsBlogPosts.publishedVersion} is not null and ${cmsBlogPosts.draftVersion} > ${cmsBlogPosts.publishedVersion}))::int`,
        scheduled: sql<number>`count(*) filter (where ${cmsBlogPosts.scheduledFor} is not null)::int`,
        inReview: sql<number>`count(*) filter (where ${cmsBlogPosts.workflowStatus} = 'in_review')::int`,
        archived: sql<number>`count(*) filter (where ${cmsBlogPosts.status} = 'archived')::int`,
      }).from(cmsBlogPosts),
    ]);
    return NextResponse.json({ data: rows, counts, pagination: { page, pageSize, total } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Blog list failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Blog articles could not be loaded", 503);
  }
}

export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.write" });
  if (denied) return denied;
  const parsed = articleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Please correct the highlighted Blog article fields", 400, { issues: parsed.error.issues });
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  // A new article is never featured or imported by the client; those are set by the workflow / importer.
  const input = { ...parsed.data, legacySource: "" } as unknown as BlogArticle;
  const listingProblem = await publishedListingSlugProblem(input.slug);
  try {
    const result = await getDb().transaction(async (tx) => {
      // Lock order is media references first, then the URL claim: the same order as every blog update, so the two never deadlock.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      const problem = await slugProblem(tx, input.slug, null, listingProblem);
      if (problem) return { error: 409, message: problem, issues: [{ path: ["slug"], message: problem }] };
      if (!(await cmsMediaReferencesExist(tx, [input, inlineRichTextImages(input)]))) return { error: 400, message: "One or more selected images are not in the Media Library" };
      const relations = await syncArticleRelations(tx, null, input);
      if ("issues" in relations) return { error: 400, message: "Please correct the highlighted Blog article fields", issues: relations.issues };
      const article = relations.article;
      const [created] = await tx.insert(cmsBlogPosts).values({ title: article.title, slug: article.slug, subtitle: article.subtitle, category: article.category, author: article.author, featuredImage: article.featuredImage, seo: article.seo, draft: article as unknown as Record<string, unknown>, createdBy: admin.id, updatedBy: admin.id, writerId: admin.id }).returning();
      await syncArticleRelations(tx, created.id, article);
      await tx.insert(cmsBlogVersions).values({ postId: created.id, version: 1, snapshot: article as unknown as Record<string, unknown>, createdBy: admin.id });
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "blog.created", entityType: "blog", entityId: created.id, newValues: { slug: created.slug, title: created.title } });
      await recordEvent(tx, created.id, admin.id, "created", null, "draft", 1);
      const [row] = await tx.select().from(cmsBlogPosts).where(eq(cmsBlogPosts.id, created.id));
      return { row };
    });
    if ("error" in result) return apiError(result.message ?? "Request failed", result.error ?? 400, result.issues ? { issues: result.issues } : undefined);
    return NextResponse.json({ data: result.row }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    // Two creators racing for the same URL: the unique index rejects the second insert. Anything else is a server failure.
    if (isBlogSlugConflict(error)) return apiError("This URL slug is already in use. Choose another slug.", 409, { issues: [{ path: ["slug"], message: "This URL slug is already in use." }] });
    logBlogWriteFailure("Blog create failed", error);
    return apiError("Unable to save changes. Please try again.", 500);
  }
}
