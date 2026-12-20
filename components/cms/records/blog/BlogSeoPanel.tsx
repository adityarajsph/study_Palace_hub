"use client";

/**
 * Search Preview (SEO) inspector of the Blog builder. Basic, always-visible controls: Content Readiness, Focus Keyword,
 * SEO Title, SEO Description, an approximate search preview and short suggestions. Collapsed: Advanced SEO Settings
 * (supporting keywords, preferred URL, search visibility, link following, redirect information, article data type)
 * and Social Sharing. Every value is either automatic (derived from the article) or a clearly marked manual override
 * with "Reset to automatic". Readiness is an internal editorial checklist, never a ranking score, and never blocks
 * publishing except for the real problems the server also rejects.
 *
 * The UI itself is the shared SeoPanel (also used by the MBBS Country Posts); this adapter supplies the article's
 * values, checklist and Blog wording.
 */
import SeoPanel, { seoHelpClass, type SeoPanelCopy } from "@/components/cms/records/seo/SeoPanel";
import type { BlogArticle } from "@/lib/cms/blogs/public";
import { autoSeoDescription, autoSeoTitle, blogPath, contentReadiness } from "@/lib/cms/blogs/seo";

const BLOG_COPY: SeoPanelCopy = {
  titleReset: "Use Blog Title", titlePlaceholder: "Uses the Blog title", titleFallback: (autoTitle) => `${autoTitle || "Article title"} | Study Palace Hub Blog`,
  descriptionReset: "Use Blog Summary", descriptionPlaceholder: "Uses the Blog summary", descriptionFallback: "Add a summary so search engines have a description.",
  descriptionHelp: "A short summary of your article for search results.",
  keywordHelp: "The main topic of your article. Use it naturally; repeating it does not help.",
  canonicalHelp: "Leave automatic unless your SEO specialist requests a different preferred URL. An article that points elsewhere is left out of the sitemap.",
  visibilityName: "blog-search-visibility", followLabel: "Let search engines follow the links in this article",
  schemaLabel: "Article type for search engines", schemaDefault: "BlogPosting",
  schemaOptions: [["BlogPosting", "Blog post (recommended)"], ["Article", "Article"], ["NewsArticle", "News article"]],
  schemaHelp: "Article details (headline, author, dates, image, breadcrumbs) are generated automatically from the published article.",
  socialImageHelp: (custom, fallback) => custom ? "A separate social image is set." : fallback ? "Uses the featured image automatically." : "Add a featured image or a social image.",
  socialHelp: "Used when the article is shared on social networks and messaging apps (large image card).",
  mediaFolder: "/blog/articles/",
};

export default function BlogSeoPanel({ article, onChange, errors, onOpenSettings, publishedSlug = null }: {
  article: BlogArticle; onChange: (next: BlogArticle) => void; errors: Record<string, string>; onOpenSettings: (field: string) => void;
  /** Slug of the currently published revision (null when never published), for the redirect explanation. */
  publishedSlug?: string | null;
}) {
  const seo = article.seo as Record<string, unknown>;
  const path = blogPath(article.slug || "your-article");
  return <SeoPanel
    seo={seo} onSeoChange={(next) => onChange({ ...article, seo: next as BlogArticle["seo"] })}
    primaryKeyword={article.primaryKeyword ?? ""} onPrimaryKeywordChange={(primaryKeyword) => onChange({ ...article, primaryKeyword })}
    secondaryKeywords={article.secondaryKeywords ?? []} onSecondaryKeywordsChange={(secondaryKeywords) => onChange({ ...article, secondaryKeywords })}
    readiness={contentReadiness(article)} autoTitle={autoSeoTitle(article)} autoDescription={autoSeoDescription(article)}
    path={path} fallbackImage={article.featuredImage} errors={errors} onOpenSettings={onOpenSettings} copy={BLOG_COPY}
    rootProps={{ "data-blog-seo-panel": true }}
    addressExtra={<>
      <button type="button" onClick={() => onOpenSettings("slug")} className="mt-1 text-[11px] font-semibold text-emerald-800 underline">Edit in Blog Details</button>
      {publishedSlug && article.slug && publishedSlug !== article.slug && (
        <p className="mt-1 rounded-md bg-amber-50 px-2 py-1.5 text-[11px] leading-4 text-amber-900">When you publish, the old address {blogPath(publishedSlug)} will permanently redirect to {blogPath(article.slug)}.</p>
      )}
      {publishedSlug && publishedSlug === article.slug && <span className={seoHelpClass}>If you change a published address, the old address redirects to the new one automatically when you publish.</span>}
    </>}
  />;
}
