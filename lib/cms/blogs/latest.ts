/**
 * Latest published Blogs for the homepage "Our Latest Blogs" carousel. Reads the same published revisions as the
 * public Blog listing (lib/cms/blogs/store.ts), so drafts, unpublished, archived and scheduled articles never appear.
 * Server-only; the carousel receives plain data as props.
 */
import { getPublishedBlogs } from "@/lib/cms/blogs/store";
import { blogPostHref } from "@/lib/blogPosts";

export type LatestBlogCard = { slug: string; title: string; category: string; description: string; image: string; href: string };

export const LATEST_BLOG_DEFAULT_COUNT = 6;
export const LATEST_BLOG_MAX_COUNT = 12;

/** The "Number of latest Blogs displayed" setting: a whole number from 1 to 12, default 6. */
export function latestBlogCount(value: unknown): number {
  const number = typeof value === "string" ? Number(value) : value;
  if (typeof number !== "number" || !Number.isFinite(number)) return LATEST_BLOG_DEFAULT_COUNT;
  return Math.min(LATEST_BLOG_MAX_COUNT, Math.max(1, Math.round(number)));
}

/** Newest published Blogs (by publication time), mapped to carousel cards. Empty when none are published. */
export async function getLatestBlogCards(count: number = LATEST_BLOG_DEFAULT_COUNT): Promise<LatestBlogCard[]> {
  const items = await getPublishedBlogs(latestBlogCount(count));
  return items.map(({ article }) => ({
    slug: article.slug,
    title: article.title,
    category: article.category ?? "",
    // The article's own summary; nothing is invented when it has none.
    description: article.subtitle || article.introduction || "",
    image: article.featuredImage || "",
    href: blogPostHref(article.slug),
  }));
}
