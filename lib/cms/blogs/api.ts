/** Shared helpers for the Blog admin API routes (server only). */
import { and, eq, ne } from "drizzle-orm";
import { BLOG_POSTS } from "@/lib/blogPosts";
import { getDb } from "@/drizzle";
import { cmsBlogPosts } from "@/drizzle/schema";
import { getPublishedComponentData } from "@/lib/cms/site-pages/page";
import { isReservedBlogSlug } from "@/lib/cms/blogs/seo";
import type { Tx } from "@/lib/cms/blogs/workflow";
import { RootSlugConflictError, claimRootSlug } from "@/lib/cms/root-slugs/registry";

/**
 * Website-Pages listing check. It reads published site data through the connection pool, so it must run BEFORE a
 * write transaction opens: a transaction that holds a pooled connection while waiting for a second one can exhaust
 * the pool (5 connections) and hang every blog save. Returns the problem message, or null when the slug is free.
 */
export async function publishedListingSlugProblem(slug: string): Promise<string | null> {
  const listing = await getPublishedComponentData("blog", "blogs-grid");
  if (Array.isArray(listing?.posts) && listing.posts.some((item) => item && typeof item === "object" && (item as Record<string, unknown>).slug === slug)) return "This slug is used by an existing Blog page";
  return null;
}

/**
 * The slug of a stored draft and its Website-Pages listing problem, read BEFORE a write transaction (see
 * publishedListingSlugProblem). The caller re-checks that the locked draft still has this slug inside the transaction.
 */
export async function storedDraftSlugCheck(id: string): Promise<{ slug: string; listingProblem: string | null } | null> {
  const [row] = await getDb().select({ draft: cmsBlogPosts.draft }).from(cmsBlogPosts).where(eq(cmsBlogPosts.id, id)).limit(1);
  const slug = (row?.draft as { slug?: unknown } | null | undefined)?.slug;
  if (typeof slug !== "string" || !slug) return null;
  return { slug, listingProblem: await publishedListingSlugProblem(slug) };
}

/**
 * Why a slug cannot be used by this post (null = free). An imported built-in article may keep its own original
 * slug (its legacy key); every other built-in, Website-Pages or CMS article slug is taken. `listingProblem` is the
 * result of publishedListingSlugProblem(slug), computed by the caller before the transaction. Only transaction-
 * scoped queries run here.
 */
export async function slugProblem(tx: Tx, slug: string, post: { id: string; legacyKey: string | null } | null, listingProblem: string | null): Promise<string | null> {
  if (isReservedBlogSlug(slug)) return "This slug is reserved for Blog pages";
  const [other] = await tx.select({ id: cmsBlogPosts.id }).from(cmsBlogPosts).where(post ? and(eq(cmsBlogPosts.slug, slug), ne(cmsBlogPosts.id, post.id)) : eq(cmsBlogPosts.slug, slug)).limit(1);
  if (other) return "Another Blog article already uses this slug";
  if (post?.legacyKey === slug) return null;
  if (BLOG_POSTS.some((item) => item.slug === slug)) return "This slug is used by an existing Blog article";
  if (listingProblem) return listingProblem;
  return rootSlugProblem(tx, slug, post?.id ?? null);
}

/**
 * Site-wide check: Blog articles live at the root URL `/{slug}`, which no university, country, country post, event,
 * album, reserved route or redirect may already use. Locks the slug until the caller's transaction ends. An
 * article's own unchanged slug that already collides (pre-migration data) stays editable.
 */
export async function rootSlugProblem(tx: Tx, slug: string, postId: string | null): Promise<string | null> {
  try {
    const [current] = postId ? await tx.select({ slug: cmsBlogPosts.slug }).from(cmsBlogPosts).where(eq(cmsBlogPosts.id, postId)).limit(1) : [];
    await claimRootSlug(tx, slug, { type: "blog", id: postId }, { allowExistingCollision: current?.slug === slug });
    return null;
  } catch (error) {
    if (error instanceof RootSlugConflictError) return error.message;
    throw error;
  }
}

export const isUuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/** PostgreSQL SQLSTATE of a driver error. Drizzle wraps the driver error, so the code may sit on `cause`. */
export function pgErrorCode(error: unknown): string | null {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string") return code;
    current = (current as { cause?: unknown }).cause;
  }
  return null;
}

/** Name of the violated constraint (postgres.js `constraint_name`), looked up through Drizzle's `cause` wrapper. */
function pgConstraintName(error: unknown): string | null {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const name = (current as { constraint_name?: unknown }).constraint_name;
    if (typeof name === "string") return name;
    current = (current as { cause?: unknown }).cause;
  }
  return null;
}

/** The unique constraint on cms_blog_posts.slug (inline `UNIQUE` in migration 0011, so PostgreSQL's default name). */
const BLOG_SLUG_CONSTRAINT = "cms_blog_posts_slug_key";

/**
 * A confirmed slug conflict raised as an exception: a RootSlugConflictError, or a unique_violation (23505) on the
 * blog slug constraint itself (two writers racing for one URL). Any other unique violation or database error is a
 * server failure (500), never reported as a slug conflict.
 */
export function isBlogSlugConflict(error: unknown): boolean {
  if (error instanceof RootSlugConflictError) return true;
  return pgErrorCode(error) === "23505" && pgConstraintName(error) === BLOG_SLUG_CONSTRAINT;
}

/**
 * Server-log line for a failed blog write. Logs the SQLSTATE and the driver's own message only: the wrapping
 * query error carries the SQL text and bound parameters (article content), which must not reach the log.
 */
export function logBlogWriteFailure(label: string, error: unknown) {
  const driver = (error as { cause?: unknown })?.cause ?? error;
  const message = driver instanceof Error ? driver.message.split("\n")[0].slice(0, 240) : "Unknown error";
  console.error(label, { code: pgErrorCode(error) ?? "none", message });
}
