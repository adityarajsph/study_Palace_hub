import type { BlogPostRecord } from "@/lib/cms/site-pages/blog";
import { formatPublicDate } from "@/lib/cms/blogs/dates";
import { videoOptionsOf, videosOf } from "@/lib/cms/blogs/youtube";

export type BlogArticleBlock = { id: string; type: string; content: Record<string, unknown>; style: Record<string, unknown>; responsive: Record<string, unknown>; visible: boolean; children?: BlogArticleBlock[] };
export type BlogTocSettings = { enabled: boolean; mode: "auto" | "manual"; items: Array<{ label: string; anchor: string }> };
export type BlogArticle = {
  title: string; slug: string; subtitle: string; category: string; author: string;
  authorImage: string; publishDate: string; readTime: number; tags: string[];
  featuredImage: string; featuredImageAlt: string; featuredImageCaption: string; seo: Record<string, unknown>;
  components: BlogArticleBlock[];
  // Blog CMS completion fields (optional so earlier drafts keep working; validation supplies defaults).
  featured?: boolean; featuredOrder?: number;
  authorId?: string; categoryId?: string; countryId?: string; tagIds?: string[];
  primaryKeyword?: string; secondaryKeywords?: string[]; introduction?: string;
  toc?: BlogTocSettings; legacySource?: string; page?: BlogPageSettings;
};
/** Page-level parts of the approved design (banner text/image and which page sections are shown). */
export type BlogPageSettings = { bannerTitle: string; bannerSubtitle: string; bannerImage: string; showBanner: boolean; showShareBar: boolean; showAuthorCard: boolean; showTags: boolean; showRelated: boolean; showSidebar: boolean; showNewsletter: boolean; showCta: boolean; ctaTitle: string; ctaText: string; ctaButton: string; ctaUrl: string };
export const DEFAULT_PAGE_SETTINGS: BlogPageSettings = { bannerTitle: "Blog Detail", bannerSubtitle: "Grow Together in Excellence", bannerImage: "", showBanner: true, showShareBar: true, showAuthorCard: true, showTags: true, showRelated: true, showSidebar: true, showNewsletter: true, showCta: true, ctaTitle: "Plan your study abroad journey", ctaText: "Talk to our counsellors about programmes, eligibility, visas and application steps.", ctaButton: "Talk to a counsellor", ctaUrl: "/contact-us" };
/** Public author profile shown on an article (genuine profile data only; never invented). */
export type BlogAuthorProfile = { name: string; slug: string; designation: string; bio: string; photo: string };

const string = (value: unknown) => typeof value === "string" ? value : "";
const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : 0;
const array = (value: unknown) => Array.isArray(value) ? value : [];

/** Heading text of a block that produces an article heading (used for the TOC and anchors). */
export const blockHeading = (block: BlogArticleBlock) => string(block.content.heading || block.content.title);

export function bodyOf(blocks: BlogArticleBlock[]): BlogPostRecord["body"] {
  return blocks.filter((block) => block.visible).map((block) => {
    const content = block.content;
    return {
      // Empty slots are kept (the editor shows them in their place); the renderers drop them for the public page.
      images: array(content.images).map((item) => (item ?? {}) as Record<string, unknown>).map((item) => ({ image: string(item.image), alt: string(item.alt), caption: string(item.caption), decorative: item.decorative === true })),
      videos: block.type === "video" ? videosOf(content) : undefined, videoOptions: block.type === "video" ? videoOptionsOf(content) : undefined,
      panels: array(content.panels).map((item) => (item ?? {}) as Record<string, unknown>).map((item) => ({ heading: string(item.heading), text: string(item.text) })).filter((item) => item.heading || item.text),
      fileUrl: string(content.fileUrl), columns: number(content.columns) || undefined,
      caption: string(content.caption), divider: content.divider === true, layout: string(content.layout), decorative: content.decorative === true, grid: { arrangement: content.arrangement, gap: content.gap, aspect: content.aspect, radius: content.radius, fit: content.fit },
      children: block.children?.length ? bodyOf(block.children) : undefined,
      type: block.type,
      id: block.id,
      anchor: string(content.anchor),
      heading: string(content.heading || content.title),
      text: string(content.text || content.body || content.caption),
      image: string(content.image || content.url), imageAlt: string(content.imageAlt || content.alt),
      items: array(content.items).filter((item): item is string => typeof item === "string"),
      rows: array(content.rows).filter((item): item is string => typeof item === "string"),
      headerRow: content.headerRow !== false,
      buttonText: string(content.buttonText), buttonUrl: string(content.buttonUrl), videoUrl: string(content.videoUrl),
      size: number(content.size),
      alignment: ["left", "center", "right"].includes(String(block.style.alignment)) ? String(block.style.alignment) as "left" | "center" | "right" : undefined,
      borderRadius: typeof block.style.borderRadius === "number" && block.style.borderRadius >= 0 && block.style.borderRadius <= 48 ? block.style.borderRadius : undefined,
      style: block.style,
      responsive: { hiddenMobile: block.responsive.hiddenMobile === true, hiddenTablet: block.responsive.hiddenTablet === true, hiddenDesktop: block.responsive.hiddenDesktop === true },
    };
  });
}

/**
 * One article → the record BlogPostView renders. Used by the public page AND the editor canvas, so the preview
 * is the published rendering. An imported built-in article without blocks keeps rendering its original body.
 */
export function articleToBlogPost(article: BlogArticle, extra: { authorProfile?: BlogAuthorProfile | null; updatedDate?: string } = {}): BlogPostRecord {
  const body = bodyOf(article.components);
  const legacyBody = Boolean(article.legacySource) && body.length === 0;
  const seo = article.seo ?? {};
  return {
    slug: article.slug, title: article.title, subtitle: article.subtitle, category: article.category,
    author: extra.authorProfile?.name || article.author, authorImg: string(extra.authorProfile?.photo) || string(article.authorImage),
    date: formatPublicDate(string(article.publishDate)), readTime: number(article.readTime), views: 0, coverImg: article.featuredImage,
    featuredImageAlt: string(article.featuredImageAlt), featuredImageCaption: string(article.featuredImageCaption),
    featured: article.featured === true, featuredOrder: number(article.featuredOrder),
    tags: array(article.tags).filter((tag): tag is string => typeof tag === "string"),
    seoTitle: string(seo.title), seoDescription: string(seo.description),
    archived: false, customArticle: !legacyBody,
    introduction: string(article.introduction), toc: article.toc, authorProfile: extra.authorProfile ?? null,
    page: { ...DEFAULT_PAGE_SETTINGS, ...(article.page ?? {}) }, legacyArticle: Boolean(article.legacySource),
    updatedDate: extra.updatedDate ?? "",
    body,
  } as BlogPostRecord;
}

/**
 * Listing order: CMS articles replace any built-in article with the same slug (and any built-in they were
 * imported from), so a card is never shown twice and an unpublished import cannot reappear from the registry.
 */
export function mergeDedicatedBlogPosts(base: BlogPostRecord[], articles: BlogArticle[], suppressed: Iterable<string> = []) {
  const dedicated = articles.map((article) => articleToBlogPost(article));
  const hidden = new Set([...dedicated.map((post) => post.slug), ...suppressed]);
  return [...dedicated, ...base.filter((post) => !hidden.has(post.slug))];
}

/**
 * Exactly one featured card: the featured post with the lowest featured order, newest first among equals
 * (array order = publication order). Explicit `featured: false` is respected; without any featured post the
 * listing keeps its original first-card behaviour.
 */
export function orderFeatured(posts: BlogPostRecord[]): BlogPostRecord[] {
  const featured = posts.map((post, index) => ({ post, index })).filter(({ post }) => post.featured === true)
    .sort((a, b) => number((a.post as { featuredOrder?: number }).featuredOrder) - number((b.post as { featuredOrder?: number }).featuredOrder) || a.index - b.index);
  const winner = featured[0]?.post;
  return posts.map((post) => post === winner ? post : post.featured ? { ...post, featured: false } : post);
}
