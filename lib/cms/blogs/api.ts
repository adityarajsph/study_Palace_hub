/** Shared helpers for the Blog admin API routes (server only). */
import { and, eq, ne } from "drizzle-orm";
import { BLOG_POSTS } from "@/lib/blogPosts";
import { cmsBlogPosts } from "@/drizzle/schema";
import { getPublishedComponentData } from "@/lib/cms/site-pages/page";
import { isReservedBlogSlug } from "@/lib/cms/blogs/seo";
import type { Tx } from "@/lib/cms/blogs/workflow";
import { RootSlugConflictError, claimRootSlug } from "@/lib/cms/root-slugs/registry";

/**
 * Why a slug cannot be used by this post (null = free). An imported built-in article may keep its own original
 * slug (its legacy key); every other built-in, Website-Pages or CMS article slug is taken.
 */
export async function slugProblem(tx: Tx, slug: string, post: { id: string; legacyKey: string | null } | null): Promise<string | null> {
  if (isReservedBlogSlug(slug)) return "This slug is reserved for Blog pages";
  const [other] = await tx.select({ id: cmsBlogPosts.id }).from(cmsBlogPosts).where(post ? and(eq(cmsBlogPosts.slug, slug), ne(cmsBlogPosts.id, post.id)) : eq(cmsBlogPosts.slug, slug)).limit(1);
  if (other) return "Another Blog article already uses this slug";
  if (post?.legacyKey === slug) return null;
  if (BLOG_POSTS.some((item) => item.slug === slug)) return "This slug is used by an existing Blog article";
  const listing = await getPublishedComponentData("blog", "blogs-grid");
  if (Array.isArray(listing?.posts) && listing.posts.some((item) => item && typeof item === "object" && (item as Record<string, unknown>).slug === slug)) return "This slug is used by an existing Blog page";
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
