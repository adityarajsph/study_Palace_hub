/**
 * Blog SEO: the editor's advisory checklist and the public page's metadata / structured data, computed from the
 * same saved article so they agree. Pure (no server APIs): used by the editor (client) and the article route.
 * Nothing here promises rankings or rich results; checks are guidance, not publication blockers.
 */
import type { BlogArticle, BlogAuthorProfile } from "@/lib/cms/blogs/public";
import { jsonLdText } from "@/lib/seo/jsonld";


const text = (value: unknown) => typeof value === "string" ? value : "";
const plain = (value: string) => value.replace(/\[\[\/?[a-z]+(?:=[^\]]*)?\]\]/g, " ").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_~#>]/g, " ").replace(/\s+/g, " ").trim();
/**
 * Absolute site origin for canonicals, Open Graph, JSON-LD and sitemaps. Same policy as the other public routes:
 * NEXT_PUBLIC_SITE_URL; without it the production domain in production builds (never localhost in public metadata),
 * and localhost only in development.
 */
export const siteOrigin = () => (process.env.NEXT_PUBLIC_SITE_URL || (process.env.NODE_ENV === "production" ? "https://studypalacehub.com" : "http://localhost:3000")).replace(/\/+$/, "");
/** Canonical public path of a Blog article: root-level `/{slug}` (lib/cms/root-slugs). */
export const blogPath = (slug: string) => `/${slug}`;
/** The pre-migration article address; it permanently redirects to blogPath(slug). */
export const legacyBlogPath = (slug: string) => `/collections/blog/${slug}`;
export const HEADING_BLOCKS = new Set(["heading", "article-heading", "paragraph", "rich-text", "image-text"]);
const RESERVED_SLUGS =new Set(["author", "category", "tag", "page", "sitemap.xml", "feed", "preview", "new", "drafts"]);
export const isReservedBlogSlug = (slug: string) => RESERVED_SLUGS.has(slug);

/** Visible blocks including the visible children of layout blocks. */
export function visibleBlocks(article: BlogArticle) {
  return article.components.filter((block) => block.visible).flatMap((block) => [block, ...(block.children ?? []).filter((child) => child.visible)]);
}

/** All readable text of the visible blocks (headings, paragraphs, list items, table cells, FAQ answers). */
export function articleText(article: BlogArticle): string {
  return visibleBlocks(article).map((block) => {
    const content = block.content;
    return [text(content.heading), text(content.text), ...(Array.isArray(content.items) ? content.items.map(text) : []), ...(Array.isArray(content.rows) ? content.rows.map(text) : []), ...(Array.isArray(content.panels) ? content.panels.flatMap((panel) => [text((panel as Record<string, unknown>)?.heading), text((panel as Record<string, unknown>)?.text)]) : [])].join(" ");
  }).join(" ");
}
export const wordCount = (value: string) => plain(value).split(" ").filter(Boolean).length;
/** Reading time at ~200 words per minute (at least 1 minute for any content). */
export const readingMinutes = (article: BlogArticle) => { const words = wordCount(`${article.introduction ?? ""} ${articleText(article)}`); return words ? Math.max(1, Math.round(words / 200)) : 0; };

function linksOf(article: BlogArticle): string[] {
  const urls: string[] = [];
  for (const block of visibleBlocks(article)) {
    for (const match of text(block.content.text).matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) urls.push(match[1]);
    for (const key of ["buttonUrl", "href"]) if (text(block.content[key])) urls.push(text(block.content[key]));
    if (block.type === "references" && Array.isArray(block.content.items)) for (const item of block.content.items) { const url = text(item).split("|").at(-1)?.trim(); if (url) urls.push(url); }
  }
  return urls;
}

/** good = satisfied · improve = optional editorial suggestion (amber) · fix = a real publishing, validation or safety problem (red). */
export type SeoStatus = "good" | "improve" | "fix";
export type ReadinessCategory = "title" | "description" | "url" | "content" | "images" | "internal" | "external" | "technical" | "author";
export type SeoCheck = {
  id: string; label: string; status: SeoStatus; detail: string;
  /** Editor field to open when the item is clicked; "component:<id>" selects that article component. */
  field: string;
  category: ReadinessCategory;
};
export type ContentReadiness = { score: number; checks: SeoCheck[]; passed: number; improvements: number; critical: number };

/** Internal weighting (100 points). Not a search-engine score: an editorial checklist. */
export const READINESS_WEIGHTS: Record<ReadinessCategory, number> = {
  title: 15, description: 10, url: 5, content: 15, images: 10, internal: 10, external: 10, technical: 15, author: 10,
};
const CREDIT: Record<SeoStatus, number> = { good: 1, improve: 0.5, fix: 0 };

/** Automatic SEO title: the article title (the page adds the site name). */
export const autoSeoTitle = (article: BlogArticle) => article.title.trim();

/** Automatic SEO description: the summary, else a clean excerpt of the introduction or first paragraph (word boundary, ~155). */
export function autoSeoDescription(article: BlogArticle): string {
  const source = article.subtitle.trim() || (article.introduction ?? "").trim() || text(visibleBlocks(article).find((block) => text(block.content.text).trim())?.content.text);
  const clean = plain(source);
  if (clean.length <= 158) return clean;
  const cut = clean.slice(0, 155);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 120)).trim()}…`;
}
/** Effective values (manual override, else automatic). */
export const effectiveSeoTitle = (article: BlogArticle) => text(article.seo?.title).trim() || autoSeoTitle(article);
export const effectiveSeoDescription = (article: BlogArticle) => text(article.seo?.description).trim() || autoSeoDescription(article);

const SAFE_PROTOCOL = /^(https?:|mailto:|tel:)/i;
const unsafeLink = (value: string) => /^\s*(javascript|data|vbscript):/i.test(value) || value.startsWith("//") || value.includes("\\") || (!value.startsWith("/") && !value.startsWith("#") && !SAFE_PROTOCOL.test(value));

/** Images that need ALT text: article image blocks and gallery/grid entries that are not marked decorative. */
function imagesWithoutAlt(article: BlogArticle): Array<{ componentId: string }> {
  const missing: Array<{ componentId: string }> = [];
  for (const block of visibleBlocks(article)) {
    const content = block.content;
    if ((block.type === "image" || block.type === "image-text") && text(content.image) && content.decorative !== true && !text(content.imageAlt).trim()) missing.push({ componentId: block.id });
    if (Array.isArray(content.images)) for (const entry of content.images as Array<Record<string, unknown>>) {
      if (entry && text(entry.image) && entry.decorative !== true && !text(entry.alt).trim()) { missing.push({ componentId: block.id }); break; }
    }
  }
  return missing;
}

/**
 * Content Readiness: a local, transparent editorial checklist with an internal weighted score (0–100). It never
 * blocks publishing (except the real problems marked "fix", which the server also rejects), never rewards keyword
 * repetition and never presents itself as a search-engine ranking. Checks that do not apply are left out and their
 * weight is redistributed.
 */
export function contentReadiness(article: BlogArticle, context: { slugTaken?: boolean } = {}): ContentReadiness {
  const seo = article.seo ?? {};
  const keyword = (article.primaryKeyword ?? "").trim().toLowerCase();
  const title = effectiveSeoTitle(article);
  const description = effectiveSeoDescription(article);
  const visible = visibleBlocks(article);
  const headings = visible.filter((block) => HEADING_BLOCKS.has(block.type)).map((block) => text(block.content.heading)).filter(Boolean);
  const links = linksOf(article);
  const internal = links.filter((url) => url.startsWith("/") && !url.startsWith("//"));
  const external = links.filter((url) => /^https:\/\//i.test(url));
  const unsafe = links.filter(unsafeLink);
  const words = wordCount(`${article.introduction ?? ""} ${articleText(article)}`);
  const duplicates = headings.filter((heading, index) => headings.findIndex((other) => other.toLowerCase() === heading.toLowerCase()) !== index);
  const h1InBody = visible.some((block) => /^#\s/m.test(text(block.content.text)));
  const noAlt = imagesWithoutAlt(article);
  const canonical = text(seo.canonical).trim();
  const checks: SeoCheck[] = [];
  const add = (category: ReadinessCategory, id: string, label: string, status: SeoStatus, detail: string, field: string) => checks.push({ id, label, status, detail, field, category });

  // Title and keyword relevance
  if (!article.title.trim()) add("title", "title", "Blog title", "fix", "Enter a title for the article.", "title");
  else add("title", "title", "Blog title", article.title.trim().length >= 15 ? "good" : "improve", article.title.trim().length >= 15 ? "Your Blog title looks good." : "A slightly more descriptive title helps readers.", "title");
  if (keyword) add("title", "keyword-title", "Focus keyword in title", title.toLowerCase().includes(keyword) ? "good" : "improve", title.toLowerCase().includes(keyword) ? "The SEO title mentions your focus keyword." : "Consider using the focus keyword naturally in the title.", "seo.title");
  else add("title", "keyword", "Focus keyword", "improve", "Add a focus keyword to get topic suggestions (optional).", "primaryKeyword");

  // Description (automatic summary counts)
  if (!description) add("description", "description", "SEO description", "improve", "Add a summary or an SEO description for search results.", "seo.description");
  else add("description", "description", "SEO description", "good", text(seo.description).trim() ? "Your SEO description is available." : "Using your Blog summary automatically.", "seo.description");

  // URL
  if (!article.slug) add("url", "slug", "Web address", "fix", "Enter a web address (slug).", "slug");
  else if (context.slugTaken) add("url", "slug", "Web address", "fix", "Another article already uses this web address.", "slug");
  else if (isReservedBlogSlug(article.slug)) add("url", "slug", "Web address", "fix", "This web address is reserved. Choose another one.", "slug");
  else add("url", "slug", "Web address", article.slug.length > 75 ? "improve" : "good", article.slug.length > 75 ? "A shorter web address is easier to share." : blogPath(article.slug), "slug");

  // Content organisation (short, complete articles are not penalised)
  add("content", "h1", "One main heading", h1InBody ? "improve" : "good", h1InBody ? "The body contains a top-level heading; the title is already the main heading." : "The article title is the only main heading.", "components");
  if (words > 300) add("content", "headings", "Section headings", headings.length ? "good" : "improve", headings.length ? `${headings.length} section headings.` : "Long article without section headings: add a few headings.", "components");
  if (duplicates.length) add("content", "duplicate-headings", "Repeated headings", "improve", `Repeated: ${[...new Set(duplicates)].slice(0, 3).join(", ")}.`, "components");
  add("content", "introduction", "Introduction", (article.introduction ?? "").trim() || article.subtitle.trim() ? "good" : "improve", (article.introduction ?? "").trim() || article.subtitle.trim() ? "The article has an introduction or summary." : "Add a short summary or introduction.", "subtitle");

  // Images
  add("images", "featured-image", "Featured image", article.featuredImage ? "good" : "improve", article.featuredImage ? "A featured image is set." : "Add a featured image (also used when sharing).", "featuredImage");
  if (article.featuredImage) add("images", "featured-alt", "Featured image description", article.featuredImageAlt.trim() ? "good" : "improve", article.featuredImageAlt.trim() ? "The featured image has ALT text." : "Briefly describe what the featured image shows.", "featuredImageAlt");
  const imageCount = visible.filter((block) => ((block.type === "image" || block.type === "image-text") && text(block.content.image)) || (Array.isArray(block.content.images) && block.content.images.length)).length;
  if (imageCount) add("images", "image-alt", "Image descriptions", noAlt.length ? "improve" : "good", noAlt.length ? `Add a description to ${noAlt.length === 1 ? "one image" : `${noAlt.length} images`}.` : "All article images are described (decorative images may stay empty).", noAlt.length ? `component:${noAlt[0].componentId}` : "components");

  // Links
  add("internal", "internal-links", "Internal links", internal.length ? "good" : "improve", internal.length ? `${internal.length} link(s) to other StudyPalaceHub pages.` : "Add a link to a related university, country or Blog page where useful.", "components");
  add("external", "external-links", "Official references", external.length ? "good" : "improve", external.length ? `${external.length} external reference(s).` : "Add an official reference where appropriate (optional).", "components");

  // Technical
  if (unsafe.length) add("technical", "unsafe-links", "Link safety", "fix", `${unsafe.length} link(s) use an unsafe or unsupported address.`, "components");
  if (canonical && !(canonical.startsWith("/") && !canonical.startsWith("//")) && !/^https:\/\/[^\s]+$/i.test(canonical)) add("technical", "canonical", "Preferred URL", "fix", "The preferred (canonical) URL must be a site path or an HTTPS address.", "seo.canonical");
  else add("technical", "canonical", "Preferred URL", "good", canonical ? "Custom preferred URL set (advanced)." : "Automatic: this article's own address.", "seo.canonical");
  add("technical", "indexing", "Search visibility", seo.robotsIndex === false ? "improve" : "good", seo.robotsIndex === false ? "Hidden from search results (noindex); it is also left out of the sitemap." : "Shown in search results.", "seo.robotsIndex");
  add("technical", "structured-data", "Article details for search engines", article.title && article.featuredImage && (article.authorId || article.author.trim()) ? "good" : "improve", "Generated automatically from the title, featured image, author and dates.", "featuredImage");

  // Author and credibility
  if (!article.author.trim() && !article.authorId) add("author", "author", "Author", "fix", "Choose an author before publishing.", "author");
  else add("author", "author", "Author", article.authorId ? "good" : "improve", article.authorId ? "Linked to an author profile." : "Choose an author profile instead of free text.", "author");
  if (!article.category.trim()) add("author", "category", "Category", "fix", "Choose a category before publishing.", "category");

  return scoreReadiness(checks);
}

/**
 * Weighted 0–100 readiness from a checklist (only categories with applicable checks count; their weight is
 * redistributed). Shared by the Blog checklist above and the MBBS Country Page checklist (lib/cms/country-page-seo).
 */
export function scoreReadiness(checks: SeoCheck[]): ContentReadiness {
  // Weighted score per category (only applicable checks count).
  let earned = 0;
  let possible = 0;
  for (const category of Object.keys(READINESS_WEIGHTS) as ReadinessCategory[]) {
    const items = checks.filter((check) => check.category === category);
    if (!items.length) continue;
    const credit = items.reduce((sum, check) => sum + CREDIT[check.status], 0) / items.length;
    earned += READINESS_WEIGHTS[category] * credit;
    possible += READINESS_WEIGHTS[category];
  }
  const score = possible ? Math.round((earned / possible) * 100) : 0;
  return {
    score, checks,
    passed: checks.filter((check) => check.status === "good").length,
    improvements: checks.filter((check) => check.status === "improve").length,
    critical: checks.filter((check) => check.status === "fix").length,
  };
}

/** FAQ entries from VISIBLE FAQ blocks (structured data only mirrors content readers can see). */
export function faqEntries(article: BlogArticle) {
  return article.components.filter((block) => block.visible && block.type === "faq" && text(block.content.heading).trim() && text(block.content.text).trim())
    .map((block) => ({ question: plain(text(block.content.heading)), answer: plain(text(block.content.text)) }));
}

/** Absolute URL for a custom canonical (site path or HTTPS), or null when it is empty/invalid. Shared with Country Posts. */
export function customCanonicalUrl(custom: string): string | null {
  if (custom.startsWith("/") && !custom.startsWith("//")) return `${siteOrigin()}${custom}`;
  if (/^https:\/\/[^\s]+$/i.test(custom)) return custom;
  return null;
}

/** Absolute canonical URL: custom (validated) or self-referencing. */
export function canonicalUrl(article: BlogArticle, path = blogPath(article.slug)): string {
  const custom = text(article.seo?.canonical);
  if (custom.startsWith("/") && !custom.startsWith("//")) return `${siteOrigin()}${custom}`;
  if (/^https:\/\/[^\s]+$/i.test(custom)) return custom;
  return `${siteOrigin()}${path}`;
}

/** True when the article's canonical is its own address (the default). A canonical pointing elsewhere is left out of the sitemap. */
export const isSelfCanonical = (article: BlogArticle) => canonicalUrl(article) === `${siteOrigin()}${blogPath(article.slug)}`;

const absolute = (value: string) => !value ? "" : value.startsWith("/") ? `${siteOrigin()}${value}` : value;

/** JSON-LD objects (serialised with escaping by the page; never contains executable code). */
export function structuredData(article: BlogArticle, meta: { publishedAt: Date | null; updatedAt: Date; author: BlogAuthorProfile | null }, path = blogPath(article.slug)) {
  const url = `${siteOrigin()}${path}`;
  const type = ["Article", "NewsArticle"].includes(text(article.seo?.schemaType)) ? text(article.seo?.schemaType) : "BlogPosting";
  const authorName = meta.author?.name || article.author;
  const graph: Record<string, unknown>[] = [{
    "@context": "https://schema.org", "@type": type, headline: article.title.slice(0, 110), description: effectiveSeoDescription(article) || undefined,
    mainEntityOfPage: url, url, image: article.featuredImage ? [absolute(article.featuredImage)] : undefined,
    datePublished: meta.publishedAt?.toISOString(), dateModified: meta.updatedAt.toISOString(),
    author: authorName ? { "@type": "Person", name: authorName, ...(meta.author ? { url: `${siteOrigin()}/collections/blog/author/${meta.author.slug}` } : {}) } : undefined,
    publisher: { "@type": "Organization", name: "Study Palace Hub", url: `${siteOrigin()}/` },
    articleSection: article.category || undefined, keywords: article.tags.length ? article.tags.join(", ") : undefined,
  }, {
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${siteOrigin()}/` },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${siteOrigin()}/collections/blog` },
      { "@type": "ListItem", position: 3, name: article.title, item: url },
    ],
  }];
  const faqs = faqEntries(article);
  if (faqs.length >= 2) graph.push({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map((faq) => ({ "@type": "Question", name: faq.question, acceptedAnswer: { "@type": "Answer", text: faq.answer } })) });
  return graph;
}

/** JSON for a <script type="application/ld+json">: "<" is escaped so content can never close the script tag. */
/** Safe inline JSON-LD text (shared serializer). */
export const jsonLd = jsonLdText;

/** Next.js metadata for a published article (no meta keywords tag is generated). */
export function articleMetadata(article: BlogArticle, meta: { publishedAt: Date | null; updatedAt: Date; author: BlogAuthorProfile | null }, path = blogPath(article.slug)) {
  const seo = article.seo ?? {};
  const title = text(seo.title) || `${article.title} | Study Palace Hub Blog`;
  const description = effectiveSeoDescription(article);
  const image = absolute(text(seo.ogImage) || article.featuredImage);
  return {
    title, description,
    alternates: { canonical: canonicalUrl(article, path) },
    robots: { index: seo.robotsIndex !== false, follow: seo.robotsFollow !== false },
    openGraph: {
      type: "article" as const, title: text(seo.ogTitle) || title, description: text(seo.ogDescription) || description,
      url: `${siteOrigin()}${path}`, siteName: "Study Palace Hub",
      images: image ? [{ url: image, alt: article.featuredImageAlt || article.title }] : undefined,
      publishedTime: meta.publishedAt?.toISOString(), modifiedTime: meta.updatedAt.toISOString(),
      authors: meta.author?.name || article.author ? [meta.author?.name || article.author] : undefined,
      section: article.category || undefined, tags: article.tags.length ? article.tags : undefined,
    },
    twitter: { card: image ? "summary_large_image" as const : "summary" as const, title: text(seo.ogTitle) || title, description: text(seo.ogDescription) || description, images: image ? [image] : undefined },
  };
}
