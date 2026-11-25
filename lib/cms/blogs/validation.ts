import { z } from "zod";
import { BLOG_POSTS } from "@/lib/blogPosts";
import { isSafeCountryImage } from "@/lib/cms/validation";
import { isCmsMediaUrl } from "@/lib/cms/media";
import { getPublishedComponentData } from "@/lib/cms/site-pages/page";
import { isSafeDocumentUrl } from "@/lib/cms/homepage/content";
import { ARTICLE_GALLERY_LAYOUTS, BLOG_BLOCK_TYPES, LAYOUT_BLOCK_TYPES, MAX_CHILD_BLOCKS } from "@/lib/cms/blogs/blocks";
import { richTextReferences } from "@/lib/cms/blogs/rich-text";
import { isValidPublicationDate } from "@/lib/cms/blogs/dates";
import { MAX_VIDEOS_PER_BLOCK, VIDEO_ASPECTS, VIDEO_SIZES, parseYouTubeId } from "@/lib/cms/blogs/youtube";
import { MAX_TABLE_COLUMNS, MAX_TABLE_ROWS, splitTableRow } from "@/lib/cms/blogs/table";

const isSlug = (value: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 120;
export { BLOG_BLOCK_TYPES };
const blockTypes = BLOG_BLOCK_TYPES;
const safeLink = (value: string) => !value || (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) || (() => { try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password; } catch { return false; } })();
const styleRules: Record<string, (value: unknown) => boolean> = {
  alignment: (value) => ["left", "center", "right"].includes(String(value)),
  fontFamily: (value) => ["inherit", "Inter", "Work Sans", "DM Sans", "Georgia", "Arial", "serif", "sans-serif"].includes(String(value)),
  color: (value) => typeof value === "string" && /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value),
  backgroundColor: (value) => value === "" || (typeof value === "string" && /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value)),
  borderColor: (value) => value === "" || (typeof value === "string" && /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value)),
  shadow: (value) => ["none", "small", "medium", "large"].includes(String(value)),
  fontSize: (value) => typeof value === "number" && value >= 10 && value <= 72,
  fontWeight: (value) => typeof value === "number" && value >= 300 && value <= 900 && value % 100 === 0,
  lineHeight: (value) => typeof value === "number" && value >= 1 && value <= 2.5,
  letterSpacing: (value) => typeof value === "number" && value >= -2 && value <= 12,
  width: (value) => typeof value === "number" && value >= 25 && value <= 1200,
  maxWidth: (value) => typeof value === "number" && value >= 200 && value <= 1200,
  padding: (value) => typeof value === "number" && value >= 0 && value <= 160,
  margin: (value) => typeof value === "number" && value >= 0 && value <= 160,
  borderWidth: (value) => typeof value === "number" && value >= 0 && value <= 16,
  borderRadius: (value) => typeof value === "number" && value >= 0 && value <= 48,
  columnCount: (value) => typeof value === "number" && value >= 1 && value <= 3,
  columnGap: (value) => typeof value === "number" && value >= 0 && value <= 80,
  rowGap: (value) => typeof value === "number" && value >= 0 && value <= 80,
};

const blockFields = {
  id: z.uuid(), type: z.enum(blockTypes), content: z.record(z.string(), z.unknown()),
  style: z.record(z.string(), z.unknown()).default({}), responsive: z.record(z.string(), z.unknown()).default({}), visible: z.boolean().default(true),
};
const safeImage = (value: string) => isSafeCountryImage(value) && (!value.includes("/cms/") || isCmsMediaUrl(value));
type BlockInput = { type: string; content: Record<string, unknown>; style: Record<string, unknown>; responsive: Record<string, unknown> };
function refineBlock(block: BlockInput, context: z.RefinementCtx) {
  for (const [key, value] of Object.entries(block.style)) {
    const validate = styleRules[key];
    if (!validate || !validate(value)) context.addIssue({ code: "custom", path: ["style", key], message: `Invalid or unsupported ${key} setting` });
  }
  for (const [key, value] of Object.entries(block.responsive)) if (!["hiddenMobile", "hiddenTablet", "hiddenDesktop"].includes(key) || typeof value !== "boolean") context.addIssue({ code: "custom", path: ["responsive", key], message: "Choose a supported device visibility setting" });
  for (const key of ["image", "url"]) if (typeof block.content[key] === "string") {
    const value = block.content[key] as string;
    if (!isSafeCountryImage(value) || value.includes("/cms/") && !isCmsMediaUrl(value)) context.addIssue({ code: "custom", path: ["content", key], message: "Use a local image path or valid Media Library image" });
  }
  for (const key of ["buttonUrl", "href"]) if (typeof block.content[key] === "string" && !safeLink(block.content[key] as string)) context.addIssue({ code: "custom", path: ["content", key], message: "Use a site path or HTTPS URL" });
  if (block.type === "rich-text" && typeof block.content.text === "string") {
    const links = [...block.content.text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)];
    for (const link of links) if (!safeLink(link[1])) context.addIssue({ code: "custom", path: ["content", "text"], message: "Rich text links must use a site path or HTTPS URL" });
  }
  // YouTube Video Embed (type "video"): every link is parsed on the server; the saved settings are checked too.
  if (block.type === "video") {
    const bad = "Use a YouTube watch, youtu.be, Shorts, embed or live link";
    if (typeof block.content.videoUrl === "string" && block.content.videoUrl.trim() && !parseYouTubeId(block.content.videoUrl)) context.addIssue({ code: "custom", path: ["content", "videoUrl"], message: bad });
    if (block.content.videos !== undefined) {
      const videos = block.content.videos;
      if (!Array.isArray(videos) || videos.length > MAX_VIDEOS_PER_BLOCK) context.addIssue({ code: "custom", path: ["content", "videos"], message: `Use up to ${MAX_VIDEOS_PER_BLOCK} videos` });
      else videos.forEach((item, index) => {
        const entry = (item ?? {}) as Record<string, unknown>;
        if (typeof entry.url !== "string" || (entry.url.trim() !== "" && !parseYouTubeId(entry.url))) context.addIssue({ code: "custom", path: ["content", "videos", index, "url"], message: bad });
        if (typeof entry.title !== "string" || entry.title.length > 200 || typeof entry.description !== "string" || entry.description.length > 1000) context.addIssue({ code: "custom", path: ["content", "videos", index], message: "Title (max 200) and description (max 1000) must be text" });
      });
    }
    if (block.content.aspect !== undefined && !VIDEO_ASPECTS.some((item) => item.value === block.content.aspect)) context.addIssue({ code: "custom", path: ["content", "aspect"], message: "Choose a supported video aspect ratio" });
    if (block.content.align !== undefined && !["left", "center", "right"].includes(String(block.content.align))) context.addIssue({ code: "custom", path: ["content", "align"], message: "Choose left, centre or right" });
    if (block.content.videoSize !== undefined && !VIDEO_SIZES.some((item) => item.value === block.content.videoSize)) context.addIssue({ code: "custom", path: ["content", "videoSize"], message: "Choose a supported video size" });
    for (const key of ["autoplay", "mute", "loop", "controls", "fullscreen"]) if (block.content[key] !== undefined && typeof block.content[key] !== "boolean") context.addIssue({ code: "custom", path: ["content", key], message: "Use on or off" });
  }
  // Rich text: every link, inline image and style token is whitelisted (the text is never rendered as HTML).
  if (block.type === "rich-text" && typeof block.content.text === "string") {
    const refs = richTextReferences(block.content.text);
    if (refs.images.some((src) => !src || !safeImage(src))) context.addIssue({ code: "custom", path: ["content", "text"], message: "Rich text images must come from the Media Library" });
    if (refs.invalidStyles.length) context.addIssue({ code: "custom", path: ["content", "text"], message: `Unsupported formatting: ${refs.invalidStyles.slice(0, 3).join(", ")}` });
  }
  // Gallery / carousel images.
  if (block.content.images !== undefined) {
    const images = block.content.images;
    if (!Array.isArray(images) || images.length > 24) context.addIssue({ code: "custom", path: ["content", "images"], message: "Use up to 24 images" });
    else images.forEach((item, index) => {
      const entry = (item ?? {}) as Record<string, unknown>;
      // An empty slot is allowed (the grid shows it as a placeholder and never publishes it); a chosen image must be a Media Library image.
      if (typeof entry.image !== "string" || (entry.image !== "" && !safeImage(entry.image))) context.addIssue({ code: "custom", path: ["content", "images", index, "image"], message: "Choose an image from the Media Library" });
      if (typeof entry.alt !== "string" || entry.alt.length > 300 || (entry.caption !== undefined && (typeof entry.caption !== "string" || entry.caption.length > 500))) context.addIssue({ code: "custom", path: ["content", "images", index], message: "Alternative text (max 300) and caption (max 500) must be text" });
    });
  }
  // Accordion panels.
  if (block.content.panels !== undefined) {
    const panels = block.content.panels;
    if (!Array.isArray(panels) || panels.length > 30 || panels.some((panel) => { const entry = (panel ?? {}) as Record<string, unknown>; return typeof entry.heading !== "string" || entry.heading.length > 300 || typeof entry.text !== "string" || entry.text.length > 5000; })) context.addIssue({ code: "custom", path: ["content", "panels"], message: "Use up to 30 panels with a title (max 300) and text (max 5000)" });
  }
  // Download attachment: a Media Library / site PDF or an HTTPS document URL.
  if (block.content.fileUrl !== undefined) {
    const fileUrl = block.content.fileUrl;
    if (typeof fileUrl !== "string" || !isSafeDocumentUrl(fileUrl.trim()) || (fileUrl.includes("/cms/") && !isCmsMediaUrl(fileUrl))) context.addIssue({ code: "custom", path: ["content", "fileUrl"], message: "Choose a PDF from the Media Library or an HTTPS document URL" });
  }
  if (block.content.divider !== undefined && typeof block.content.divider !== "boolean") context.addIssue({ code: "custom", path: ["content", "divider"], message: "Divider must be on or off" });
  if (block.content.layout !== undefined && !(typeof block.content.layout === "string" && ARTICLE_GALLERY_LAYOUTS[block.content.layout])) context.addIssue({ code: "custom", path: ["content", "layout"], message: "Choose a supported image arrangement" });
  if (block.type === "article-gallery") {
    const arrangements = ["single", "two", "three", "four", "grid-2x2", "grid-3x2", "mosaic-left", "mosaic-right", "mosaic-alternating", "auto"];
    const aspects = ["4:3", "16:9", "1:1", "3:4"];
    const inRange = (value: unknown, min: number, max: number) => value === undefined || (typeof value === "number" && Number.isFinite(value) && value >= min && value <= max);
    if (block.content.arrangement !== undefined && !arrangements.includes(String(block.content.arrangement))) context.addIssue({ code: "custom", path: ["content", "arrangement"], message: "Choose a supported image arrangement" });
    if (block.content.aspect !== undefined && !aspects.includes(String(block.content.aspect))) context.addIssue({ code: "custom", path: ["content", "aspect"], message: "Choose a supported aspect ratio" });
    if (block.content.fit !== undefined && !["cover", "contain"].includes(String(block.content.fit))) context.addIssue({ code: "custom", path: ["content", "fit"], message: "Choose cover or contain" });
    if (!inRange(block.content.gap, 0, 48)) context.addIssue({ code: "custom", path: ["content", "gap"], message: "Spacing must be between 0 and 48 px" });
    if (!inRange(block.content.radius, 0, 32)) context.addIssue({ code: "custom", path: ["content", "radius"], message: "Corner radius must be between 0 and 32 px" });
  }
  if (block.content.columns !== undefined && !(typeof block.content.columns === "number" && Number.isInteger(block.content.columns) && block.content.columns >= 2 && block.content.columns <= 4)) context.addIssue({ code: "custom", path: ["content", "columns"], message: "Use 2 to 4 columns" });
  // Table / Comparison Table (visual editor): the pipe-separated row list keeps the site table limits.
  if (block.type === "table" || block.type === "comparison-table") {
    if (block.content.headerRow !== undefined && typeof block.content.headerRow !== "boolean") context.addIssue({ code: "custom", path: ["content", "headerRow"], message: "Header row must be on or off" });
    if (block.content.rows !== undefined) {
      const rows = block.content.rows;
      if (!Array.isArray(rows) || rows.some((row) => typeof row !== "string")) context.addIssue({ code: "custom", path: ["content", "rows"], message: "Table rows must be text" });
      else if (rows.length > MAX_TABLE_ROWS) context.addIssue({ code: "custom", path: ["content", "rows"], message: `Use up to ${MAX_TABLE_ROWS} rows (found ${rows.length})` });
      else rows.forEach((row, index) => {
        const cells = splitTableRow(row);
        if (cells.length > MAX_TABLE_COLUMNS) context.addIssue({ code: "custom", path: ["content", "rows", String(index)], message: `Row ${index + 1}: use up to ${MAX_TABLE_COLUMNS} columns (found ${cells.length})` });
        const tooLong = cells.findIndex((cell) => cell.length > 2000);
        if (tooLong >= 0) context.addIssue({ code: "custom", path: ["content", "rows", String(index)], message: `Row ${index + 1} column ${tooLong + 1}: keep cell text under 2000 characters` });
      });
    }
  }
}

/** A block inside a layout container: never itself a container (one nesting level). */
const childBlockSchema = z.object(blockFields).strict().superRefine((block, context) => {
  refineBlock(block, context);
  if (LAYOUT_BLOCK_TYPES.has(block.type)) context.addIssue({ code: "custom", path: ["type"], message: "Layout blocks cannot be placed inside another layout block" });
});
export const blogComponentSchema = z.object({ ...blockFields, children: z.array(childBlockSchema).max(MAX_CHILD_BLOCKS).optional() }).strict().superRefine((block, context) => {
  refineBlock(block, context);
  if (block.children && !LAYOUT_BLOCK_TYPES.has(block.type)) context.addIssue({ code: "custom", path: ["children"], message: "Only layout blocks can contain other blocks" });
  if (block.children && new Set(block.children.map((child) => child.id)).size !== block.children.length) context.addIssue({ code: "custom", path: ["children"], message: "Component IDs must be unique" });
});

const uuidOrEmpty = z.union([z.uuid(), z.literal("")]).default("");
/** Canonical override: a site path or an HTTPS URL (validated again when metadata is generated). */
const canonical = z.string().max(500).default("").refine((value) => !value || (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) || /^https:\/\/[^\s]+$/i.test(value), "Use a site path or HTTPS URL");
export const blogSeoSchema = z.object({
  title: z.string().max(200).default(""), description: z.string().max(400).default(""), canonical,
  robotsIndex: z.boolean().default(true), robotsFollow: z.boolean().default(true),
  ogTitle: z.string().max(200).default(""), ogDescription: z.string().max(400).default(""),
  ogImage: z.string().max(1000).default("").refine((value) => !value || isSafeCountryImage(value), "Choose an image from the Media Library"),
  schemaType: z.enum(["BlogPosting", "Article", "NewsArticle"]).default("BlogPosting"),
}); // unknown keys from older drafts are dropped
const tocSchema = z.object({
  enabled: z.boolean().default(true), mode: z.enum(["auto", "manual"]).default("auto"),
  items: z.array(z.object({ label: z.string().trim().min(1).max(160), anchor: z.string().trim().regex(/^[a-z0-9-]{1,80}$/, "Use a heading anchor") }).strict()).max(40).default([]),
}).strict();

/** Page-level parts of the approved article design (banner and the optional page sections around the body). */
export const blogPageSchema = z.object({
  bannerTitle: z.string().trim().max(120).default("Blog Detail"),
  bannerSubtitle: z.string().trim().max(200).default("Grow Together in Excellence"),
  bannerImage: z.string().max(1000).default("").refine((value) => !value || (isSafeCountryImage(value) && (!value.includes("/cms/") || isCmsMediaUrl(value))), "Choose a banner image from the Media Library"),
  showBanner: z.boolean().default(true), showShareBar: z.boolean().default(true), showAuthorCard: z.boolean().default(true),
  showTags: z.boolean().default(true), showRelated: z.boolean().default(true), showSidebar: z.boolean().default(true), showNewsletter: z.boolean().default(true),
  showCta: z.boolean().default(true), ctaTitle: z.string().trim().max(160).default("Plan your study abroad journey"),
  ctaText: z.string().trim().max(400).default(""), ctaButton: z.string().trim().max(60).default("Talk to a counsellor"),
  ctaUrl: z.string().trim().max(300).default("/contact-us").refine((value) => !value || (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) || /^https:\/\/[^\s]+$/i.test(value), "Use a site path or HTTPS URL"),
}).strict();

export const articleSchema = z.object({
  title: z.string().trim().min(1).max(255), slug: z.string().trim().refine(isSlug, "Use lowercase letters, numbers and hyphens"),
  subtitle: z.string().max(3000).default(""), category: z.string().max(120).default(""), author: z.string().max(200).default(""),
  authorImage: z.string().max(1000).default("").refine((value) => !value || isSafeCountryImage(value)),
  publishDate: z.string().trim().max(40).refine(isValidPublicationDate, "Choose a valid publication date (or leave it empty for the date of publication)").default(""), readTime: z.number().int().min(0).max(1000).default(0),
  tags: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  featuredImage: z.string().max(1000).refine((value) => !value || isSafeCountryImage(value)),
  featuredImageAlt: z.string().max(300).default(""), featuredImageCaption: z.string().max(500).default(""),
  seo: blogSeoSchema.default(blogSeoSchema.parse({})),
  // Blog CMS completion fields (all optional with defaults, so earlier drafts stay valid).
  featured: z.boolean().default(false), featuredOrder: z.number().int().min(0).max(999).default(0),
  authorId: uuidOrEmpty, categoryId: uuidOrEmpty, countryId: uuidOrEmpty,
  tagIds: z.array(z.uuid()).max(30).default([]),
  primaryKeyword: z.string().trim().max(120).default(""), secondaryKeywords: z.array(z.string().trim().min(1).max(120)).max(10).default([]),
  introduction: z.string().max(3000).default(""),
  toc: tocSchema.default(tocSchema.parse({})),
  page: blogPageSchema.default(blogPageSchema.parse({})),
  /** Original built-in article (slug) whose shared body is shown while the article has no blocks. */
  legacySource: z.string().max(160).default("").refine((value) => !value || isSlug(value)),
  components: z.array(blogComponentSchema).max(120).refine((blocks) => { const ids = blocks.flatMap((block) => [block.id, ...(block.children ?? []).map((child) => child.id)]); return new Set(ids).size === ids.length && ids.length <= 400; }, "Component IDs must be unique (max 400 blocks including nested ones)"),
}).strict().superRefine((article, context) => {
  if (article.featuredImage.includes("/cms/") && !isCmsMediaUrl(article.featuredImage)) context.addIssue({ code: "custom", path: ["featuredImage"], message: "Select an image from the Media Library" });
  if (article.authorImage.includes("/cms/") && !isCmsMediaUrl(article.authorImage)) context.addIssue({ code: "custom", path: ["authorImage"], message: "Select an author photo from the Media Library" });
  if (JSON.stringify(article).length > 500_000) context.addIssue({ code: "custom", message: "Article content exceeds the 500 KB limit" });
});

export async function conflictsWithLegacyBlog(slug: string) {
  if (BLOG_POSTS.some((post) => post.slug === slug)) return true;
  const listing = await getPublishedComponentData("blog", "blogs-grid");
  return Array.isArray(listing?.posts) && listing.posts.some((item) => item && typeof item === "object" && (item as Record<string, unknown>).slug === slug);
}
