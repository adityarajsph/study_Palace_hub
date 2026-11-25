/**
 * One published country post, rendered as its former canonical address /mbbs-abroad/{slug} did (PostPublicView).
 * Used by the root URL `/{slug}`; `path` is the address it is served at. A custom canonical saved in the post's SEO
 * settings is kept.
 */
import type { Metadata } from "next";
import PostPublicView from "@/components/cms/public/PostPublicView";
import { getPublishedPost } from "@/lib/cms/posts";

const metadataBase = () => { try { return new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://studypalacehub.com"); } catch { return new URL("https://studypalacehub.com"); } };

export async function countryPostMetadata(slug: string, path: string): Promise<Metadata | null> {
  const post = await getPublishedPost(slug);
  if (!post) return null;
  const title = post.seoTitle || post.title; const description = post.seoDescription || post.shortDescription || undefined;
  return { metadataBase: metadataBase(), title, description, keywords: post.seoKeywords?.split(",").map((word) => word.trim()).filter(Boolean), alternates: { canonical: post.canonicalUrl || path }, openGraph: { title, description, type: "article", url: path, images: post.socialImage || post.featuredImage ? [post.socialImage || post.featuredImage!] : undefined, publishedTime: post.publishedAt?.toISOString() } };
}

export async function renderCountryPost(slug: string): Promise<React.ReactNode | null> {
  const post = await getPublishedPost(slug);
  return post ? <PostPublicView post={post} /> : null;
}
