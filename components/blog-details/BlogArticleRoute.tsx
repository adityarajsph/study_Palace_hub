/**
 * One published Blog article (Blog CMS record or live original article), rendered exactly as the former
 * app/(site)/collections/blog/[slug]/page.tsx did. Shared by the root URL `/{slug}` and the legacy
 * `/collections/blog/{slug}` route (which only renders it when the root URL cannot, e.g. a slug collision).
 * `path` is the address the article is served at: canonical, Open Graph and JSON-LD use it.
 */
import type { Metadata } from "next";
import BlogPostView from "@/components/blog-details/BlogPostView";
import JsonLd from "@/components/seo/JsonLd";
import { BUILT_IN_BLOG_POSTS } from "@/lib/cms/site-pages/blog";
import { getPublishedBlog, getPublishedBlogs } from "@/lib/cms/blogs/store";
import { articleToBlogPost } from "@/lib/cms/blogs/public";
import { articleMetadata, siteOrigin, structuredData } from "@/lib/cms/blogs/seo";
import { legacyPosts, livePosts } from "@/lib/cms/blogs/live";

export async function blogArticleMetadata(slug: string, path: string): Promise<Metadata | null> {
  const blog = await getPublishedBlog(slug);
  if (blog) return articleMetadata(blog.article, { publishedAt: blog.publishedAt, updatedAt: blog.updatedAt, author: blog.authorProfile }, path);
  const post = (await legacyPosts()).posts.find((item) => item.slug === slug);
  if (!post) return null;
  const url = `${siteOrigin()}${path}`;
  const title = post.seoTitle || `${post.title} | Study Palace Hub Blog`;
  const description = post.seoDescription || post.subtitle;
  const image = post.coverImg && !post.coverImg.startsWith("data:") ? post.coverImg : undefined;
  return {
    title, description,
    alternates: { canonical: url },
    openGraph: { type: "article", url, title, description, siteName: "Study Palace Hub", ...(image ? { images: [{ url: image, alt: post.featuredImageAlt || post.title }] } : {}) },
    twitter: { card: image ? "summary_large_image" : "summary", title, description },
  };
}

/**
 * The article page, or `{ missing: true, verified }` when no published article has this slug.
 * `verified` is false when the original articles' deletion status could not be checked (the caller must fail closed).
 */
export async function renderBlogArticle(slug: string, path: string): Promise<{ page: React.ReactNode } | { missing: true; verified: boolean }> {
  const blog = await getPublishedBlog(slug);
  if (blog) {
    const post = articleToBlogPost(blog.article, { authorProfile: blog.authorProfile, updatedDate: blog.updatedAt.toISOString().slice(0, 10) });
    const data = structuredData(blog.article, { publishedAt: blog.publishedAt, updatedAt: blog.updatedAt, author: blog.authorProfile }, path);
    return { page: <>
      {data.map((item, index) => <JsonLd key={index} id={`blog-structured-data-${index}`} data={item} />)}
      <BlogPostView post={post} posts={await livePosts()} breadcrumbs={[{ label: "Home", href: "/" }, { label: "Blog", href: "/collections/blog" }, { label: post.title }]} />
    </> };
  }
  const { posts: legacy, verified } = await legacyPosts();
  const post = legacy.find((item) => item.slug === slug);
  if (!post) return { missing: true, verified };
  // Built-in posts keep the original related-posts source; CMS posts relate to the live CMS list.
  const original = legacy === BUILT_IN_BLOG_POSTS && (await getPublishedBlogs()).length === 0;
  return { page: <BlogPostView post={post} posts={original ? undefined : await livePosts()} /> };
}
