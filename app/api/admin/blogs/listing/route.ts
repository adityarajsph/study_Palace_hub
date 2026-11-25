import { NextResponse } from "next/server";
import { apiError, authorizeAdmin } from "@/lib/cms/auth";
import { getLegacyVisibility, getPublishedBlogs } from "@/lib/cms/blogs/store";
import { articleToBlogPost } from "@/lib/cms/blogs/public";
import { BUILT_IN_BLOG_POSTS } from "@/lib/cms/site-pages/blog";

export const runtime = "nodejs";

/**
 * Published Blog articles for the Listing Page Designer (the "Blog posts" component manager and its preview):
 * the same records and suppression rules the public /collections/blog listing uses. Published content only —
 * drafts and scheduled revisions are never included. Any signed-in admin (Website Pages editors included).
 */
export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false }); if (denied) return denied;
  const [published, visibility] = await Promise.all([getPublishedBlogs(), getLegacyVisibility()]);
  if (!visibility.verified) return apiError("Blog deletion status could not be verified. Try again shortly.", 503);
  const suppressed = visibility.hidden;
  const hidden = new Set([...published.map((item) => item.article.slug), ...suppressed]);
  return NextResponse.json({
    data: {
      articles: published.map(({ id, article, publishedAt }) => ({ id, slug: article.slug, title: article.title, category: article.category, author: article.author, coverImg: article.featuredImage, featured: article.featured === true, featuredOrder: article.featuredOrder ?? 0, publishedAt: publishedAt?.toISOString() ?? null })),
      cards: published.map(({ article, authorProfile }) => articleToBlogPost(article, { authorProfile })),
      suppressed: [...suppressed],
      legacyRemaining: BUILT_IN_BLOG_POSTS.filter((post) => !hidden.has(post.slug)).length,
    },
  }, { headers: { "Cache-Control": "no-store" } });
}
