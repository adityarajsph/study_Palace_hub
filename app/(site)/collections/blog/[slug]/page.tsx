import { notFound, permanentRedirect } from "next/navigation";
import { BLOG_POSTS } from "@/lib/blogPosts";
import { getBlogRedirect } from "@/lib/cms/blogs/store";
import { legacyBlogPath } from "@/lib/cms/blogs/seo";
import { blogArticleMetadata, renderBlogArticle } from "@/components/blog-details/BlogArticleRoute";
import { resolveRootSlug, typedRootRedirect, withQuery } from "@/lib/cms/root-slugs/registry";

/**
 * Legacy Blog article address. Articles now live at the root URL `/{slug}`: this route permanently redirects there
 * whenever the root URL renders this article, and only renders the article itself when it cannot (a slug shared
 * with another content type — see work/root-slug-migration/). Renamed articles keep their permanent redirects.
 */
export const dynamic = "force-dynamic";

export interface BlogPageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export function generateStaticParams() {
  return BLOG_POSTS.map(post => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: BlogPageProps) {
  const { slug } = await params;
  return (await blogArticleMetadata(slug, legacyBlogPath(slug))) ?? { title: "Blog | Study Palace Hub" };
}

export default async function BlogDetailPage({ params, searchParams }: BlogPageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const owner = await resolveRootSlug(slug);
  if (owner?.type === "blog" || owner?.type === "blog-legacy") permanentRedirect(withQuery(`/${slug}`, query));
  const result = await renderBlogArticle(slug, legacyBlogPath(slug));
  if ("page" in result) return result.page;
  // A renamed article: permanent redirect to its current URL (legacy nested redirects, then root-level ones).
  const target = await getBlogRedirect(legacyBlogPath(slug));
  if (target) {
    // An old nested redirect whose target article now lives at the root: one hop, straight to the root URL.
    const targetSlug = target.slice("/collections/blog/".length);
    const targetOwner = await resolveRootSlug(targetSlug);
    permanentRedirect(withQuery(targetOwner?.type === "blog" || targetOwner?.type === "blog-legacy" ? `/${targetSlug}` : target, query));
  }
  const rootTarget = await typedRootRedirect(slug, ["blog", "blog-legacy"]);
  if (rootTarget) permanentRedirect(withQuery(rootTarget, query));
  // Deletion status unknown: this may be a deleted original, so neither show it nor claim 404. Controlled failure.
  if (!result.verified) throw new Error("Blog article temporarily unavailable");
  notFound(); // unknown, unpublished or archived slugs → 404 page
}
