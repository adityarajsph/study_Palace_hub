/**
 * Blog workflow on the server: relation sync, the single transactional publish step (used by "Publish now" and
 * the scheduler), slug redirects, and the allowed review transitions. Every route checks permissions itself;
 * the transition table below is enforced on the server, never only by hiding buttons.
 */
import { todayIsoDate } from "@/lib/cms/blogs/dates";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { getDb } from "@/drizzle";
import { recordRootSlugChange } from "@/lib/cms/root-slugs/registry";
import { cmsAuditLogs, cmsBlogAuthors, cmsBlogCategories, cmsBlogPostTags, cmsBlogPosts, cmsBlogReviewEvents, cmsBlogTags, cmsBlogVersions, countries } from "@/drizzle/schema";
import type { BlogArticle } from "@/lib/cms/blogs/public";
import { readingMinutes } from "@/lib/cms/blogs/seo";

export type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
export type WorkflowStatus = "draft" | "in_review" | "changes_requested" | "approved";
export type WorkflowAction = "submit_review" | "request_changes" | "approve";

/** Allowed review transitions and the permission each needs (publishers may still publish directly). */
export const TRANSITIONS: Record<WorkflowAction, { from: WorkflowStatus[]; to: WorkflowStatus; permission: "cms.blog.write" | "cms.blog.publish" }> = {
  submit_review: { from: ["draft", "changes_requested", "approved"], to: "in_review", permission: "cms.blog.write" },
  request_changes: { from: ["in_review", "approved"], to: "changes_requested", permission: "cms.blog.publish" },
  approve: { from: ["in_review"], to: "approved", permission: "cms.blog.publish" },
};

type RelationResult = { ok: true; article: BlogArticle } | { ok: false; issues: Array<{ path: string[]; message: string }> };

/**
 * Validates the referenced author / category / country / tags, fills the article's display names from those
 * records (so the article cannot claim an author name that differs from the profile), and mirrors them into the
 * relational columns + tag links of the post (draft-level; used by admin filters).
 */
export async function syncArticleRelations(tx: Tx, postId: string | null, input: BlogArticle): Promise<RelationResult> {
  const article = structuredClone(input);
  const issues: Array<{ path: string[]; message: string }> = [];
  if (article.authorId) {
    const [author] = await tx.select().from(cmsBlogAuthors).where(eq(cmsBlogAuthors.id, article.authorId)).limit(1);
    if (!author) issues.push({ path: ["authorId"], message: "Choose an existing author profile" });
    else { article.author = author.name; if (author.photo) article.authorImage = author.photo; }
  }
  if (article.categoryId) {
    const [category] = await tx.select().from(cmsBlogCategories).where(eq(cmsBlogCategories.id, article.categoryId)).limit(1);
    if (!category) issues.push({ path: ["categoryId"], message: "Choose an existing category" });
    else { article.category = category.name; if (!article.countryId && category.countryId) article.countryId = category.countryId; }
  }
  if (article.countryId) {
    const [country] = await tx.select({ id: countries.id }).from(countries).where(eq(countries.id, article.countryId)).limit(1);
    if (!country) issues.push({ path: ["countryId"], message: "Choose an existing country" });
  }
  const tagIds = [...new Set(article.tagIds ?? [])];
  if (tagIds.length) {
    const tags = await tx.select().from(cmsBlogTags).where(inArray(cmsBlogTags.id, tagIds));
    if (tags.length !== tagIds.length) issues.push({ path: ["tagIds"], message: "One or more tags no longer exist" });
    else { const byId = new Map(tags.map((tag) => [tag.id, tag.name])); article.tags = tagIds.map((id) => byId.get(id)!); }
  }
  if (issues.length) return { ok: false, issues };
  if (!article.readTime) article.readTime = readingMinutes(article);
  if (postId) {
    await tx.update(cmsBlogPosts).set({ authorId: article.authorId || null, categoryId: article.categoryId || null, countryId: article.countryId || null }).where(eq(cmsBlogPosts.id, postId));
    await tx.delete(cmsBlogPostTags).where(eq(cmsBlogPostTags.postId, postId));
    if (tagIds.length) await tx.insert(cmsBlogPostTags).values(tagIds.map((tagId) => ({ postId, tagId })));
  }
  return { ok: true, article };
}

export async function recordEvent(tx: Tx, postId: string, adminId: string | null, action: string, from: string | null, to: string | null, version: number | null, note = "") {
  await tx.insert(cmsBlogReviewEvents).values({ postId, adminId, action, fromStatus: from, toStatus: to, version, note: note.slice(0, 2000) });
}

/**
 * Publishes an exact article revision in the caller's transaction. `draftVersion` is untouched when publishing a
 * scheduled revision, so later unpublished edits stay a draft. Creates a 301 redirect when the slug changed.
 */
export async function publishRevision(tx: Tx, row: typeof cmsBlogPosts.$inferSelect, draftArticle: BlogArticle, version: number, adminId: string | null, source: "manual" | "schedule") {
  const previous = row.published as BlogArticle | null;
  // Automatic publication date: recorded on the published revision when none was chosen (the draft is not changed).
  const article: BlogArticle = draftArticle.publishDate ? draftArticle : { ...draftArticle, publishDate: todayIsoDate() };
  const [saved] = await tx.update(cmsBlogPosts).set({
    // The live slug/listing fields change only now (a draft slug edit of a published article waits for publication).
    slug: article.slug, title: article.title, subtitle: article.subtitle, category: article.category, author: article.author,
    featuredImage: article.featuredImage, seo: article.seo,
    status: "published", published: article as unknown as Record<string, unknown>, publishedVersion: version,
    publishedAt: row.publishedAt ?? sql`now()`, featured: article.featured === true, featuredOrder: article.featuredOrder ?? 0,
    scheduledFor: null, scheduledVersion: null, scheduledBy: null, scheduleError: null,
    workflowStatus: "approved", updatedBy: adminId, updatedAt: sql`now()`,
  }).where(eq(cmsBlogPosts.id, row.id)).returning();
  const oldSlug = previous?.slug && previous.slug !== article.slug ? previous.slug : row.status === "published" && row.slug !== article.slug ? row.slug : null;
  if (oldSlug) {
    // Root-level redirect /old → /new; older redirects are re-pointed at the new URL (no chains) and a redirect from
    // the new URL is dropped (no loop when renaming back). The legacy /collections/blog/old address reaches the new
    // URL in one hop through the same redirect (app/(site)/collections/blog/[slug]/page.tsx).
    await recordRootSlugChange(tx, oldSlug, article.slug, adminId);
  }
  await tx.insert(cmsAuditLogs).values({ adminId, action: source === "schedule" ? "blog.published_scheduled" : "blog.published", entityType: "blog", entityId: row.id, newValues: { slug: saved.slug, publishedVersion: version, ...(oldSlug ? { redirectedFrom: oldSlug } : {}) } });
  await recordEvent(tx, row.id, adminId, source === "schedule" ? "published_scheduled" : "published", row.workflowStatus, "approved", version);
  return saved;
}

/** The version snapshot stored for an exact revision of a post. */
export async function versionSnapshot(tx: Tx, postId: string, version: number) {
  const [row] = await tx.select().from(cmsBlogVersions).where(and(eq(cmsBlogVersions.postId, postId), eq(cmsBlogVersions.version, version))).limit(1);
  return row?.snapshot ?? null;
}
