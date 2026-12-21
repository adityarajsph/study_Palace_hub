/**
 * Server-side reads for the public Blog (listing, article, author pages, sitemap). Only PUBLISHED revisions are
 * returned; drafts, archived and scheduled-but-unpublished articles never leave this module.
 */
import { and, asc, desc, eq, inArray, isNotNull, or } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsBlogAuthors, cmsBlogPosts, cmsBlogVersions, cmsPageRedirects } from "@/drizzle/schema";
import type { BlogArticle, BlogAuthorProfile } from "@/lib/cms/blogs/public";
import { BLOG_POSTS } from "@/lib/blogPosts";
import { publicDataFailure } from "@/lib/cms/public-data";
import type { DbReader } from "@/lib/cms/homepage/page";

export type PublishedBlog = { id: string; article: BlogArticle; publishedAt: Date | null; updatedAt: Date; authorProfile: BlogAuthorProfile | null };

/**
 * The meaningful "updated" date of a published article: when its CURRENT published revision was published (the
 * creation time of that version snapshot), never earlier than the first publication. Draft saves and workflow actions
 * change the row's updated_at, but not this date, so the public updated date, dateModified and the sitemap lastmod only
 * move when published content changes.
 */
const publishedSelection = {
  id: cmsBlogPosts.id, published: cmsBlogPosts.published, publishedAt: cmsBlogPosts.publishedAt, rowUpdatedAt: cmsBlogPosts.updatedAt,
  revisionAt: cmsBlogVersions.createdAt,
};
const revisionJoin = and(eq(cmsBlogVersions.postId, cmsBlogPosts.id), eq(cmsBlogVersions.version, cmsBlogPosts.publishedVersion));
function contentUpdatedAt(row: { publishedAt: Date | null; rowUpdatedAt: Date; revisionAt: Date | null }): Date {
  const candidate = row.revisionAt ?? row.publishedAt ?? row.rowUpdatedAt;
  return row.publishedAt && candidate < row.publishedAt ? row.publishedAt : candidate;
}

function article(value: unknown): BlogArticle | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.title !== "string" || typeof row.slug !== "string" || !Array.isArray(row.components)) return null;
  return row as unknown as BlogArticle;
}

async function authorProfiles(ids: string[]): Promise<Map<string, BlogAuthorProfile>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const rows = await getDb().select().from(cmsBlogAuthors).where(and(inArray(cmsBlogAuthors.id, unique), eq(cmsBlogAuthors.status, "active")));
  return new Map(rows.map((row) => [row.id, { name: row.name, slug: row.slug, designation: row.designation, bio: row.bio, photo: row.photo }]));
}

/** Published articles, newest publication first (the listing's default order). */
export async function getPublishedBlogs(limit?: number): Promise<PublishedBlog[]> {
  try {
    const query = getDb().select(publishedSelection)
      .from(cmsBlogPosts).leftJoin(cmsBlogVersions, revisionJoin).where(eq(cmsBlogPosts.status, "published")).orderBy(desc(cmsBlogPosts.publishedAt));
    const rows = limit ? await query.limit(limit) : await query;
    const articles = rows.map((row) => ({ row, article: article(row.published) })).filter((item): item is { row: typeof rows[number]; article: BlogArticle } => item.article !== null);
    const profiles = await authorProfiles(articles.map(({ article: value }) => value.authorId ?? ""));
    return articles.map(({ row, article: value }) => ({ id: row.id, article: value, publishedAt: row.publishedAt, updatedAt: contentUpdatedAt(row), authorProfile: profiles.get(value.authorId ?? "") ?? null }));
  } catch (error) {
    publicDataFailure("getPublishedBlogs", error);
  }
}

export async function getPublishedBlogPosts(): Promise<BlogArticle[]> {
  return (await getPublishedBlogs()).map((item) => item.article);
}

export async function getPublishedBlog(slug: string): Promise<PublishedBlog | null> {
  try {
    const [row] = await getDb().select(publishedSelection)
      .from(cmsBlogPosts).leftJoin(cmsBlogVersions, revisionJoin).where(and(eq(cmsBlogPosts.slug, slug), eq(cmsBlogPosts.status, "published"))).limit(1);
    const value = article(row?.published);
    if (!row || !value) return null;
    const profiles = await authorProfiles([value.authorId ?? ""]);
    return { id: row.id, article: value, publishedAt: row.publishedAt, updatedAt: contentUpdatedAt(row), authorProfile: profiles.get(value.authorId ?? "") ?? null };
  } catch (error) {
    publicDataFailure("getPublishedBlog", error);
  }
}

export async function getPublishedBlogPostBySlug(slug: string): Promise<BlogArticle | null> {
  return (await getPublishedBlog(slug))?.article ?? null;
}

const BUILT_IN_SLUGS = new Set(BLOG_POSTS.map((post) => post.slug));
/**
 * Built-in (static) article slugs that a CMS record has taken over — in ANY status. Their static version must not
 * be shown: an imported article that is unpublished or archived must not reappear through the legacy registry.
 */
/** Raised when the deletion markers cannot be read: legacy Blog content must then be neither shown nor imported. */
export class DeletionMarkersUnavailableError extends Error {
  constructor() {
    super("Blog deletion status could not be verified");
    this.name = "DeletionMarkersUnavailableError";
  }
}

const errorCode = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "no error code";
};

/**
 * Legacy keys of articles permanently deleted from the Blog CMS. Each marker is the audit entry the permanent-delete route
 * writes in the same transaction as the deletion. Never returns an empty set on failure: a failed read throws
 * DeletionMarkersUnavailableError (the logged message carries no database detail).
 */
export async function readDeletionMarkers(db: DbReader = getDb()): Promise<Set<string>> {
  try {
    const rows = await db.select({ oldValues: cmsAuditLogs.oldValues }).from(cmsAuditLogs).where(eq(cmsAuditLogs.action, "blog.permanently_deleted"));
    return new Set(rows.map((row) => String(row.oldValues?.legacyKey ?? "")).filter(Boolean));
  } catch (error) {
    console.error(`Blog deletion markers could not be read; legacy Blog content is hidden and not imported (${errorCode(error)})`);
    throw new DeletionMarkersUnavailableError();
  }
}

export type LegacyVisibility = { verified: true; hidden: Set<string> } | { verified: false };

/**
 * Which original (built-in or imported) articles may be shown or imported. Fail-closed: if the CMS records or the deletion
 * markers cannot be read, the result is `verified: false` and callers show no legacy article at all. CMS-managed articles
 * are unaffected by this result.
 */
export async function getLegacyVisibility(readMarkers?: () => Promise<Set<string>>, db: DbReader = getDb()): Promise<LegacyVisibility> {
  try {
    const rows = await db.select({ slug: cmsBlogPosts.slug, legacyKey: cmsBlogPosts.legacyKey }).from(cmsBlogPosts)
      .where(or(isNotNull(cmsBlogPosts.legacyKey), inArray(cmsBlogPosts.slug, [...BUILT_IN_SLUGS])));
    const taken = rows.flatMap((row) => [row.slug, row.legacyKey ?? ""]).filter((slug) => BUILT_IN_SLUGS.has(slug));
    const deleted = await (readMarkers ?? (() => readDeletionMarkers(db)))();
    return { verified: true, hidden: new Set([...taken, ...deleted]) };
  } catch (error) {
    if (!(error instanceof DeletionMarkersUnavailableError)) console.error(`Blog legacy visibility could not be verified; legacy Blog content is hidden (${errorCode(error)})`);
    return { verified: false };
  }
}

/** Permanent Blog redirect for an old article path (created when a published slug changes). */
export async function getBlogRedirect(path: string): Promise<string | null> {
  try {
    const [row] = await getDb().select({ newPath: cmsPageRedirects.newPath }).from(cmsPageRedirects).where(eq(cmsPageRedirects.oldPath, path)).limit(1);
    return row?.newPath && row.newPath !== path && row.newPath.startsWith("/collections/blog/") ? row.newPath : null;
  } catch (error) { publicDataFailure("getBlogRedirect", error); }
}

export async function getActiveAuthorBySlug(slug: string) {
  try {
    const [row] = await getDb().select().from(cmsBlogAuthors).where(and(eq(cmsBlogAuthors.slug, slug), eq(cmsBlogAuthors.status, "active"))).limit(1);
    return row ?? null;
  } catch (error) { publicDataFailure("getActiveAuthorBySlug", error); }
}

export async function getActiveAuthors() {
  try { return await getDb().select().from(cmsBlogAuthors).where(eq(cmsBlogAuthors.status, "active")).orderBy(asc(cmsBlogAuthors.name)); }
  catch (error) { publicDataFailure("getActiveAuthors", error); }
}
