/**
 * The live Blog article lists shared by the Blog detail routes (`/{slug}` and the legacy `/collections/blog/{slug}`).
 * Moved unchanged from app/(site)/collections/blog/[slug]/page.tsx so both routes use the same rules.
 */
import { BUILT_IN_BLOG_POSTS, blogPostsFromRows, type BlogPostRecord } from "@/lib/cms/site-pages/blog";
import { getPublishedComponentData } from "@/lib/cms/site-pages/page";
import { getLegacyVisibility, getPublishedBlogs } from "@/lib/cms/blogs/store";
import { articleToBlogPost } from "@/lib/cms/blogs/public";
import type { DbReader } from "@/lib/cms/homepage/page";

/**
 * The live legacy list: the published Website-Pages Blog posts when the Blog page is published, otherwise the
 * built-in registry — minus every original taken over by a Blog CMS record or permanently deleted. When the deletion
 * status cannot be verified, `verified` is false and the list is empty: no original article is shown.
 */
export async function legacyPosts(db?: DbReader): Promise<{ posts: BlogPostRecord[]; verified: boolean }> {
  const [data, visibility] = await Promise.all([getPublishedComponentData("blog", "blogs-grid", db), getLegacyVisibility(undefined, db)]);
  if (!visibility.verified) return { posts: [], verified: false };
  const base = data ? blogPostsFromRows(data.posts).filter((post) => post.slug && !post.archived) : BUILT_IN_BLOG_POSTS;
  // Unchanged array when nothing is taken over (keeps the original related-posts behaviour of built-in posts).
  return { posts: visibility.hidden.size ? base.filter((post) => !visibility.hidden.has(post.slug)) : base, verified: true };
}

/**
 * Slugs of the original articles that are currently public (empty when their status cannot be verified). Pass the open
 * write transaction when called inside one (see DbReader).
 */
export async function liveLegacyBlogSlugs(db?: DbReader): Promise<Set<string>> {
  try { return new Set((await legacyPosts(db)).posts.map((post) => post.slug)); }
  catch { return new Set(); }
}

/** Every live article for "related posts" (CMS articles first). */
export async function livePosts(): Promise<BlogPostRecord[]> {
  const [published, legacy] = await Promise.all([getPublishedBlogs(), legacyPosts()]);
  const dedicated = published.map(({ article, authorProfile }) => articleToBlogPost(article, { authorProfile }));
  const slugs = new Set(dedicated.map((post) => post.slug));
  return [...dedicated, ...legacy.posts.filter((post) => !slugs.has(post.slug))];
}
