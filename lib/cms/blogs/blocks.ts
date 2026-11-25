/**
 * Blog block catalogue shared by validation, the editor and the renderer: the 35 block types, their library
 * categories, labels, default content and which types are layout containers (one nesting level; containers
 * cannot contain containers).
 */
export const BLOG_BLOCK_TYPES = [
  // Approved Blog design (the reference article page /collections/blog/navigating-the-visa-process-step-by-step-guide)
  "article-lead", "article-heading", "article-text", "article-highlight", "article-gallery", "article-checklist", "article-figure",
  // Basic
  "heading", "paragraph", "rich-text", "quote", "divider", "spacer", "button",
  // Media
  "image", "gallery", "carousel", "video", "infographic", "download",
  // Layout
  "section", "container", "two-columns", "three-columns", "grid", "image-text",
  // Article
  "blog-hero", "author-box", "introduction", "toc", "bullet-list", "numbered-list", "table", "comparison-table",
  "callout", "warning", "accordion", "faq", "cta", "related", "enquiry", "references",
] as const;
export type BlogBlockType = (typeof BLOG_BLOCK_TYPES)[number];

/** Layout containers hold child blocks (max one level deep). */
export const LAYOUT_BLOCK_TYPES = new Set<string>(["section", "container", "two-columns", "three-columns", "grid"]);
export const MAX_CHILD_BLOCKS = 24;

export const BLOCK_CATEGORIES: ReadonlyArray<{ title: string; types: readonly BlogBlockType[] }> = [
  { title: "Approved Blog design", types: ["article-lead", "article-heading", "article-text", "article-highlight", "article-gallery", "article-checklist", "article-figure"] },
  { title: "Basic", types: ["heading", "paragraph", "rich-text", "quote", "divider", "spacer", "button"] },
  { title: "Media", types: ["image", "gallery", "carousel", "video", "infographic", "download"] },
  { title: "Layout", types: ["section", "container", "two-columns", "three-columns", "grid", "image-text"] },
  { title: "Article", types: ["blog-hero", "author-box", "introduction", "toc", "bullet-list", "numbered-list", "table", "comparison-table", "callout", "warning", "accordion", "faq", "cta", "related", "enquiry", "references"] },
];

export const BLOCK_LABELS: Record<string, string> = {
  "article-lead": "Lead paragraph", "article-heading": "Section heading", "article-text": "Paragraphs", "article-highlight": "Highlight quote",
  "article-gallery": "Image grid", "article-checklist": "Checklist", "article-figure": "Large image",
  heading: "Heading", paragraph: "Paragraph", "rich-text": "Rich text", quote: "Quote", divider: "Divider", spacer: "Spacer", button: "Button",
  image: "Image", gallery: "Gallery", carousel: "Carousel", video: "YouTube Video Embed", infographic: "Infographic", download: "Download attachment",
  section: "Section", container: "Container", "two-columns": "Two columns", "three-columns": "Three columns", grid: "Grid", "image-text": "Image with text",
  "blog-hero": "Blog hero", "author-box": "Author information", introduction: "Introduction", toc: "Table of contents",
  "bullet-list": "Bullet list", "numbered-list": "Numbered list", table: "Table", "comparison-table": "Comparison table",
  callout: "Information box", warning: "Warning box", accordion: "Accordion", faq: "FAQ", cta: "Call to action",
  related: "Related blogs", enquiry: "Enquiry form", references: "References & sources",
};

/** Image-grid arrangements of the approved design (slots per arrangement). */
export const ARTICLE_GALLERY_LAYOUTS: Record<string, { label: string; slots: number }> = {
  mosaic: { label: "Mosaic — 3 rows of 2 (equal, wide-left, wide-right)", slots: 6 },
  pair: { label: "Two equal images", slots: 2 },
  "wide-left": { label: "Wide + narrow", slots: 2 },
  "wide-right": { label: "Narrow + wide", slots: 2 },
  triple: { label: "Three portrait images", slots: 3 },
};

const DEFAULTS: Record<string, Record<string, unknown>> = {
  "article-heading": { divider: false }, "article-highlight": { divider: true }, "article-gallery": { images: [], arrangement: "two", gap: 16, aspect: "4:3", radius: 16, fit: "cover" }, "article-checklist": { items: [] },
  toc: { heading: "Contents" }, related: { heading: "Related articles", size: 4 }, references: { heading: "References and sources" },
  spacer: { size: 48 }, enquiry: { heading: "Ask our counsellors", buttonText: "Send enquiry" }, button: { buttonText: "Learn more", buttonUrl: "/contact-us" },
  video: { videos: [], aspect: "16:9", align: "center", videoSize: "medium", autoplay: false, mute: false, loop: false, controls: true, fullscreen: true },
  gallery: { images: [] }, carousel: { images: [] }, download: { buttonText: "Download", fileUrl: "" },
  accordion: { panels: [] }, "comparison-table": { rows: ["Criteria | Option A | Option B"], headerRow: true }, grid: { columns: 3 },
  /** New Table components start as an editable 3×3 grid (empty cells; the header row is row 1). */
  table: { rows: [" | | ", " | | ", " | | "], headerRow: true },
};

export function makeBlock(type: string): { id: string; type: string; content: Record<string, unknown>; style: Record<string, unknown>; responsive: Record<string, unknown>; visible: boolean; children?: never[] } {
  const block = {
    id: crypto.randomUUID(), type,
    content: { heading: "", text: "", image: "", imageAlt: "", caption: "", items: [], rows: [], buttonText: "", buttonUrl: "", videoUrl: "", anchor: "", ...(DEFAULTS[type] ?? {}) },
    style: {}, responsive: {}, visible: true,
  };
  return LAYOUT_BLOCK_TYPES.has(type) ? { ...block, children: [] } : block;
}
