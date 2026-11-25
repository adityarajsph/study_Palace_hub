import PageBanner from "@/components/ui/PageBanner";
import BlogsGrid from "@/components/blog-details/BlogsGrid";
import MBBSAbroadHero from "@/components/homepage/MBBSAbroadHero";
import SitePageRenderer from "@/components/site-pages/SitePageRenderer";
import { getPublishedSitePage } from "@/lib/cms/site-pages/page";
import { BUILT_IN_BLOG_POSTS, blogPostsFromRows } from "@/lib/cms/site-pages/blog";
import { articleToBlogPost } from "@/lib/cms/blogs/public";
import { getLegacyVisibility, getPublishedBlogs } from "@/lib/cms/blogs/store";
import { siteOrigin } from "@/lib/cms/blogs/seo";
import { applyListingQuery, composeListing, type ListingQuery, type ListingSettings } from "@/lib/cms/blogs/listing";
import { listingHref } from "@/components/blog-details/BlogListingControls";
import type { BlogPostRecord } from "@/lib/cms/site-pages/blog";
import type { BlogPostRow } from "@/components/blog-details/BlogsGrid";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
const BASE = "/collections/blog";
type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const queryOf = (params: Record<string, string | string[] | undefined>): ListingQuery => ({ q: first(params.q), category: first(params.category), tag: first(params.tag), page: first(params.page) });

/** Paginated and filtered views are self-canonical; search results are not indexed (but links are followed). */
export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const query = queryOf(await searchParams);
  const page = Math.max(1, Number.parseInt(String(query.page || "1"), 10) || 1);
  const canonical = `${siteOrigin()}${listingHref({ basePath: BASE, q: "", category: String(query.category ?? ""), tag: String(query.tag ?? "") }, { page })}`;
  const suffix = [query.category, query.tag ? `#${query.tag}` : "", page > 1 ? `Page ${page}` : ""].filter(Boolean).join(" · ");
  return {
    title: `Blog${suffix ? ` — ${suffix}` : ""} | Study Palace Hub`,
    description: "Read the latest blogs and articles about studying abroad, visa guides, scholarships, student life, and more from Study Palace Hub.",
    alternates: { canonical },
    robots: query.q ? { index: false, follow: true } : undefined,
  };
}

/**
 * Cards: every published Blog CMS article appears automatically (newest first) — publishing an article is enough,
 * the listing page does not need to be republished — followed by the original articles not taken over by a CMS
 * record. The Listing Page Designer controls presentation only (pinned order, featured override, card settings).
 */
async function listing(base: BlogPostRecord[], settings: ListingSettings, query: ListingQuery) {
  const [published, visibility] = await Promise.all([getPublishedBlogs(), getLegacyVisibility()]);
  const dedicated = published.map(({ article, authorProfile }) => articleToBlogPost(article, { authorProfile }));
  // Unverified deletion status: original articles are left out; CMS-managed articles are listed as usual.
  const result = applyListingQuery(composeListing(visibility.verified ? base : [], dedicated, visibility.verified ? visibility.hidden : [], settings), query, settings);
  return { posts: result.posts, info: { ...result.info, basePath: BASE } };
}

export default async function BlogPage({ searchParams }: { searchParams: SearchParams }) {
  const query = queryOf(await searchParams);
  const published = await getPublishedSitePage("blog");
  if (published) {
    const sections = await Promise.all(published.map(async (section) => {
      if (section.type !== "blogs-grid") return section;
      const { posts, info } = await listing(blogPostsFromRows(section.data.posts), section.data as ListingSettings, query);
      return { ...section, data: { ...section.data, __runtime: { posts, listing: info } } };
    }));
    return <SitePageRenderer pageKey="blog" sections={sections} />;
  }
  const { posts, info } = await listing(BUILT_IN_BLOG_POSTS, {}, query);
  return (
    <div className="flex flex-col @container" style={{ backgroundColor: "#f6f7fb" }}>
      <PageBanner
        title="Blog"
        subtitle="Insights, guides, and stories to help you navigate your journey of studying abroad."
        backgroundImage="/home/about-graduation.jpg"
        overlayOpacity={0.5}
      />
      <BlogsGrid posts={posts as BlogPostRow[]} listing={info} />
      <MBBSAbroadHero />
    </div>
  );
}
