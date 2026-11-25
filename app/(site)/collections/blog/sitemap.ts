import type { MetadataRoute } from "next";
import { BUILT_IN_BLOG_POSTS, blogPostsFromRows } from "@/lib/cms/site-pages/blog";
import { getPublishedComponentData } from "@/lib/cms/site-pages/page";
import { getActiveAuthors, getLegacyVisibility, getPublishedBlogs } from "@/lib/cms/blogs/store";
import { blogPath, canonicalUrl, legacyBlogPath, siteOrigin } from "@/lib/cms/blogs/seo";
import { ambiguousRootSlugs } from "@/lib/cms/root-slugs/registry";

export const dynamic = "force-dynamic";

/**
 * /collections/blog/sitemap.xml — the Blog listing, every PUBLISHED and indexable Blog CMS article, the original
 * articles that are still live, and author pages with at least one published article. Drafts, scheduled
 * (not yet published), archived, noindex, redirected and deleted articles are never listed. Articles are listed at
 * their root URL `/{slug}` (or the previous address while the slug is shared with another record).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const [published, visibility, listing, authors] = await Promise.all([getPublishedBlogs(), getLegacyVisibility(), getPublishedComponentData("blog", "blogs-grid"), getActiveAuthors()]);
  const ambiguous = await ambiguousRootSlugs();
  const suppressed = visibility.verified ? visibility.hidden : new Set<string>();
  const entries: MetadataRoute.Sitemap = [{ url: `${origin}/collections/blog`, changeFrequency: "daily", priority: 0.7 }];
  const seen = new Set<string>();
  for (const { article, updatedAt } of published) {
    // noindex articles and articles whose preferred (canonical) URL is another address are not listed.
    const path = ambiguous.has(article.slug) ? legacyBlogPath(article.slug) : blogPath(article.slug);
    if (article.seo?.robotsIndex === false || canonicalUrl(article, path) !== `${origin}${path}` || seen.has(article.slug)) continue;
    seen.add(article.slug);
    entries.push({ url: `${origin}${path}`, lastModified: updatedAt, changeFrequency: "weekly", priority: 0.6 });
  }
  // Unverified deletion status: no original articles are listed (the CMS articles above are unaffected).
  const legacy = !visibility.verified ? [] : listing ? blogPostsFromRows(listing.posts).filter((post) => post.slug && !post.archived) : BUILT_IN_BLOG_POSTS;
  for (const post of legacy) {
    if (seen.has(post.slug) || suppressed.has(post.slug)) continue;
    seen.add(post.slug);
    entries.push({ url: `${origin}${blogPath(post.slug)}`, changeFrequency: "monthly", priority: 0.5 });
  }
  const withArticles = new Set(published.filter(({ article }) => article.seo?.robotsIndex !== false).map(({ article }) => article.authorId).filter(Boolean));
  for (const author of authors) if (withArticles.has(author.id)) entries.push({ url: `${origin}/collections/blog/author/${author.slug}`, changeFrequency: "monthly", priority: 0.3 });
  return entries;
}
