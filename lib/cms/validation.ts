import { z } from "zod";
import { isOwnCloudinaryUrl } from "@/lib/cms/cloudinary-url";
import { isSafeCountryImage } from "@/lib/cms/safe-image";

// Moved to a Zod-free module so public client components can use it without bundling Zod; re-exported for existing importers.
export { isSafeCountryImage };

// This module also runs in the browser, where the CSP forbids eval: skip Zod's `Function("")` probe (and the CSP
// violation report it causes) and use its non-compiled parser. Same validation results; Zod's global setting.
z.config({ jitless: true });

export const contentTypeSchema = z.enum(["universities", "countries"]);
export const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const MAX_JSON_BYTES = 500_000;
const COUNTRY_SECTION_TYPES = [
  "content",
  "country-intro",
  "why-russia",
  "country-eligibility",
  "country-documents",
  "country-admission-process",
  "about-country",
] as const;

const countrySectionSchema = z.object({
  id: z.uuid(),
  type: z.enum(COUNTRY_SECTION_TYPES),
  label: z.string().trim().min(1).max(120),
  visible: z.boolean(),
  data: z.object({
    heading: z.string().max(300).optional(),
    body: z.string().max(20_000).optional(),
  }).strict(),
}).strict();

export const countrySectionsSchema = z.array(countrySectionSchema).max(40)
  .refine((sections) => new Set(sections.map((section) => section.id)).size === sections.length, "Section IDs must be unique");

const isSafeCanonicalUrl = (value: string): boolean => {
  if (value === "") return true;
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") && !/[\u0000-\u001f]/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
};

const isSafeVideoUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password &&
      ["youtube.com", "www.youtube.com", "youtu.be", "youtube-nocookie.com", "www.youtube-nocookie.com", "vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(url.hostname);
  } catch {
    return false;
  }
};

const richNodeTypes = new Set([
  "doc", "paragraph", "heading", "text", "hardBreak", "blockquote", "bulletList", "orderedList", "listItem",
  "horizontalRule", "image", "table", "tableRow", "tableHeader", "tableCell", "youtube",
]);
const richMarkTypes = new Set(["bold", "italic", "strike", "underline", "code", "link", "textStyle"]);
const safeRichImage = (value: string) => isSafeCountryImage(value) && value.length <= 1_000;

const RICH_ALIGNMENTS = ["left", "center", "right", "justify"];
const isPlainObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/**
 * The rich text editor (Tiptap) serialises every unset attribute as `null`, for example
 * `{ textAlign: null }` on each paragraph. `null` carries no content, so it is removed before the
 * strict allowlist check, together with the empty `attrs`/`marks` containers and colourless
 * text-style marks this leaves behind. Everything that remains is validated exactly as before, and
 * the normalised document is what gets stored.
 */
export function normalizeRichContent(value: unknown, depth = 0): unknown {
  if (depth > 64 || !isPlainObject(value)) return value;
  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === "attrs" && (child === null || child === undefined)) continue;
    if (key === "attrs" && isPlainObject(child)) {
      const attrs = Object.fromEntries(Object.entries(child).filter(([, attr]) => attr !== null && attr !== undefined));
      if (Object.keys(attrs).length) result.attrs = attrs;
    } else if (key === "marks" && Array.isArray(child)) {
      const marks = child.map((mark) => normalizeRichContent(mark, depth + 1))
        .filter((mark) => !(isPlainObject(mark) && mark.type === "textStyle" && mark.attrs === undefined));
      if (marks.length) result.marks = marks;
    } else if (key === "content" && Array.isArray(child)) {
      result.content = child.map((node) => normalizeRichContent(node, depth + 1));
    } else result[key] = child;
  }
  return result;
}

/** Why a mark is rejected (phrased to follow "Rich content …"), or null when it is allowed. */
function richMarkProblem(value: unknown): string | null {
  if (!isPlainObject(value)) return "contains unsupported text formatting";
  const mark = value;
  if (typeof mark.type !== "string" || !richMarkTypes.has(mark.type) || Object.keys(mark).some((key) => !["type", "attrs"].includes(key))) return "contains unsupported text formatting";
  if (mark.type === "link") {
    const data = mark.attrs;
    const allowed = isPlainObject(data) && Object.keys(data).every((key) => ["href", "target", "rel"].includes(key)) &&
      typeof data.href === "string" && data.href.length <= 1_000 && isSafeCanonicalUrl(data.href) &&
      (data.target === undefined || data.target === "_blank" || data.target === "_self") &&
      (data.rel === undefined || data.rel === "noopener noreferrer nofollow");
    return allowed ? null : "contains a link that is not a site path or an HTTPS URL";
  }
  if (mark.type === "textStyle") {
    const data = mark.attrs;
    return isPlainObject(data) && Object.keys(data).length === 1 && typeof data.color === "string" && /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(data.color)
      ? null : "contains an unsupported text colour";
  }
  return mark.attrs === undefined || (isPlainObject(mark.attrs) && Object.keys(mark.attrs).length === 0) ? null : "contains unsupported text formatting";
}

/** Why a node (and its children) is rejected, or null when the whole tree is allowed. */
function richNodeProblem(value: unknown, depth = 0, counter = { nodes: 0 }): string | null {
  if (!isPlainObject(value)) return "contains unsupported data";
  if (depth > 24) return "is nested too deeply";
  counter.nodes += 1;
  if (counter.nodes > 2_000) return "has too many blocks";
  const node = value;
  if (typeof node.type !== "string" || !richNodeTypes.has(node.type)) {
    const name = typeof node.type === "string" ? node.type.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) : "";
    return name ? `contains an unsupported block type (${name})` : "contains unsupported data";
  }
  if (Object.keys(node).some((key) => !["type", "attrs", "content", "marks", "text"].includes(key))) return "contains unsupported data";
  if (node.type === "text") {
    if (typeof node.text !== "string" || node.text.length > 20_000 || node.content !== undefined || node.attrs !== undefined) return "contains invalid text";
  } else if (node.text !== undefined) return "contains invalid text";
  if (node.marks !== undefined) {
    if (!Array.isArray(node.marks) || node.marks.length > 8) return "contains unsupported text formatting";
    for (const mark of node.marks) { const problem = richMarkProblem(mark); if (problem) return problem; }
  }
  const attrs = node.attrs;
  if (attrs !== undefined && !isPlainObject(attrs)) return "contains unsupported data";
  const data = (attrs ?? {}) as Record<string, unknown>;
  const keys = Object.keys(data);
  const badAlignment = data.textAlign !== undefined && !RICH_ALIGNMENTS.includes(String(data.textAlign));
  if (node.type === "heading") {
    if (keys.some((key) => !["level", "textAlign"].includes(key)) || ![1, 2, 3, 4, 5, 6].includes(Number(data.level))) return "contains a heading with unsupported options";
    if (badAlignment) return "uses an unsupported text alignment";
  } else if (node.type === "paragraph") {
    if (keys.some((key) => key !== "textAlign")) return "contains a paragraph with unsupported options";
    if (badAlignment) return "uses an unsupported text alignment";
  } else if (node.type === "image") {
    if (keys.some((key) => !["src", "alt", "title", "width", "height"].includes(key)) || typeof data.src !== "string" || !safeRichImage(data.src)) return "contains an image that is not from the Media Library or an approved image host";
    if (data.alt !== undefined && (typeof data.alt !== "string" || data.alt.length > 500)) return "contains an image description that is too long";
    if (data.title !== undefined && (typeof data.title !== "string" || data.title.length > 500)) return "contains an image title that is too long";
    if (["width", "height"].some((key) => data[key] !== undefined && (!Number.isInteger(data[key]) || Number(data[key]) < 1 || Number(data[key]) > 5_000))) return "contains an image with an unsupported size";
  } else if (node.type === "youtube") {
    if (keys.some((key) => !["src", "width", "height", "start", "end"].includes(key)) || typeof data.src !== "string" || data.src.length > 1_000 || !isSafeVideoUrl(data.src) || !/(youtube\.com|youtu\.be|youtube-nocookie\.com)/i.test(data.src)) return "contains a video that is not an HTTPS YouTube link";
  } else if (node.type === "orderedList") {
    if (keys.some((key) => !["start", "type"].includes(key)) || (data.start !== undefined && (!Number.isInteger(data.start) || Number(data.start) < 1 || Number(data.start) > 10_000))) return "contains a numbered list with unsupported options";
  } else if (["tableCell", "tableHeader"].includes(node.type)) {
    if (keys.some((key) => !["colspan", "rowspan", "colwidth"].includes(key))) return "contains a table cell with unsupported options";
    if (["colspan", "rowspan"].some((key) => data[key] !== undefined && (!Number.isInteger(data[key]) || Number(data[key]) < 1 || Number(data[key]) > 20))) return "contains a table cell with an unsupported span";
    if (data.colwidth !== undefined && (!Array.isArray(data.colwidth) || data.colwidth.length > 20 || data.colwidth.some((width) => !Number.isInteger(width) || Number(width) < 1 || Number(width) > 2_000))) return "contains a table cell with an unsupported width";
  } else if (keys.length > 0) return `contains a ${node.type} block with unsupported options`;
  if (node.type === "doc" && !Array.isArray(node.content)) return "must be a document";
  if (node.content !== undefined) {
    if (!Array.isArray(node.content) || node.content.length > 1_000) return "has too many blocks";
    for (const child of node.content) { const problem = richNodeProblem(child, depth + 1, counter); if (problem) return problem; }
  }
  return null;
}

/**
 * Tiptap JSON is normalised (see normalizeRichContent), validated recursively against the allowlist
 * and rendered through an allowlisted React renderer. Rejections say what is wrong.
 */
export const richContentDocumentSchema = z.preprocess((value) => normalizeRichContent(value), z.custom<Record<string, unknown>>(isPlainObject, "Rich content must be a document")
  .superRefine((document, context) => {
    const problem = richNodeProblem(document);
    if (problem) context.addIssue({ code: "custom", message: `Rich content ${problem}` });
    else if (document.type !== "doc") context.addIssue({ code: "custom", message: "Rich content must be a document root" });
    else if (JSON.stringify(document).length > 500_000) context.addIssue({ code: "custom", message: "Rich content is too large" });
  }));

export const countryEntryDataSchema = z.object({
  description: z.string().max(5_000).optional(),
  overview: z.string().max(20_000).optional(),
  heroImage: z.string().max(1_000).refine(isSafeCountryImage, "Use a local image path or an approved HTTPS image host").optional(),
  cardImage: z.string().max(1_000).refine(isSafeCountryImage, "Use a local image path or an approved HTTPS image host").optional(),
  heroLanguages: z.string().max(200).optional(),
  heroCurrency: z.string().max(200).optional(),
  flagCode: z.union([z.literal(""), z.string().regex(/^[a-z]{2}$/)]).optional(),
  metaTitle: z.string().max(200).optional(),
  metaDescription: z.string().max(5_000).optional(),
  metaKeywords: z.string().max(1_000).optional(),
  canonicalUrl: z.string().max(1_000).refine(isSafeCanonicalUrl, "Use a site-relative path or HTTPS canonical URL").optional(),
  socialImage: z.string().max(1_000).refine(isSafeCountryImage, "Use a local image path or an approved HTTPS image host").optional(),
  sections: countrySectionsSchema.default([]),
}).strict().refine((data) => JSON.stringify(data).length <= MAX_JSON_BYTES, "Content is too large");

const baseEntry = {
  slug: slugSchema,
  title: z.string().trim().min(1).max(200),
  status: z.enum(["draft", "published", "archived"]).default("draft"),
};

/** Composed page ("CMS entry") body used by POST/PATCH /api/admin/content. */
export const entrySchema = z.discriminatedUnion("type", [
  z.object({ ...baseEntry, type: z.literal("countries"), data: countryEntryDataSchema }),
  z.object({
    ...baseEntry,
    type: z.literal("universities"),
    data: z.record(z.string(), z.unknown()).default({})
      .refine((data) => JSON.stringify(data).length <= MAX_JSON_BYTES, "Content is too large"),
  }),
]);

/** `{ [sectionType]: { [field]: string | string[] } }` - what the live editor can produce. */
export const overridesSchema = z
  .record(
    z.string().min(1).max(60),
    z.record(
      z.string().min(1).max(80),
      z.union([z.string().max(20_000), z.array(z.string().max(5_000)).max(200)]),
    ),
  )
  .refine((value) => JSON.stringify(value).length <= MAX_JSON_BYTES, "Content is too large");

export const pageOverridesBodySchema = z.object({
  type: contentTypeSchema,
  slug: slugSchema,
  overrides: overridesSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(200),
});

const optionalCmsText = (max: number) => z.string().trim().max(max).optional();
const isSafeHttpsUrl = (value: string) => {
  if (value === "") return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
};

export const countryRecordSchema = z.object({
  name: z.string().trim().min(1).max(160),
  slug: slugSchema,
  countryCode: z.union([z.literal(""), z.string().regex(/^[A-Z]{2}$/)]).optional(),
  flag: z.string().trim().max(1000).refine((value) => value === "" || isSafeCountryImage(value), "Use a local flag path or approved HTTPS image host").optional(),
  description: optionalCmsText(10_000),
  shortDescription: optionalCmsText(2_000),
  featuredImage: z.string().trim().max(1000).refine(isSafeCountryImage, "Use a local image path or approved HTTPS image host").optional(),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).max(1_000_000),
  seoTitle: optionalCmsText(200),
  seoDescription: optionalCmsText(5_000),
}).strict();

/**
 * POST /api/admin/countries. With `template` (Create Country) the country is always created inactive and last in the
 * order; without it, isActive and sortOrder apply as before.
 */
export const countryCreateSchema = countryRecordSchema.extend({ template: z.enum(["blank", "russia"]).optional() }).strict();

/** PATCH /api/admin/countries/[id] body that only activates or deactivates the country. */
export const countryStatusSchema = z.object({ isActive: z.boolean() }).strict();

/** PATCH /api/admin/countries/[id] body that only moves the country one place in the shared country order. */
export const countryMoveSchema = z.object({ move: z.enum(["up", "down"]) }).strict();

export const universityRecordSchema = z.object({
  name: z.string().trim().min(1).max(200),
  slug: slugSchema,
  countryId: z.uuid(),
  description: optionalCmsText(20_000),
  featuredImage: z.string().trim().max(1000).refine(isSafeCountryImage, "Use a local image path or approved HTTPS image host").optional(),
  logo: z.string().trim().max(1000).refine(isSafeCountryImage, "Use a local image path or approved HTTPS image host").optional(),
  establishedYear: z.number().int().min(1000).max(2100).nullable().optional(),
  universityType: optionalCmsText(100),
  city: optionalCmsText(160),
  website: z.string().trim().max(1000).refine(isSafeHttpsUrl, "Use an HTTPS website URL").optional(),
  tuitionFee: z.number().int().nonnegative().nullable().optional(),
  published: z.boolean(),
  sortOrder: z.number().int().min(0).max(1_000_000),
  seoTitle: optionalCmsText(200),
  seoDescription: optionalCmsText(5_000),
}).strict();

/** Component links: site paths, HTTPS URLs, or an in-page section anchor such as "#free-counselling". */
const isSafePageLink = (value: string): boolean => /^#[A-Za-z][\w-]{0,119}$/.test(value) || isSafeCanonicalUrl(value);

const universityPageSectionTypes = [
  "hero", "overview", "accreditation", "fmge-classes", "why-choose-us", "eligibility", "mbbs-duration",
  "admission-process", "documents", "benefits", "fees-structure", "faculty", "hostel-facilities", "events", "testimonials", "faq", "image-gallery", "free-counselling",
] as const;

const universityComponentTextKeys = [
  "sectionLabel", "title", "subtitle", "titleGreen", "titleBlue", "eyebrow", "quote", "checklistLabel",
  "highlightTitle", "highlightText", "videoTitle", "videoCaption", "footer", "totalLabel", "totalDuration",
  "totalUnit", "cardTitle", "cardIntro", "ctaLabel", "approxLabel", "approxTotal",
  "messChargeNote", "featuresHeading", "closingNote", "messEyebrow", "messTitle", "messIntro",
  "titleMain", "titleAccent", "rating", "ratingLabel", "consultationLabel", "consultationHref",
  "languagesLabel", "currencyLabel", "buttonText", "languages", "intro",
  "badgeCount", "badgeText", "pathwaysTitle", "standardsLabel", "videoBadge", "watchLabel",
  "footer", "footerHighlight", "trainingTitleGreen", "trainingTitleBlue", "trainingIntro",
] as const;

/** Embedded videos become iframe sources, so only HTTPS YouTube pages/embeds are accepted. */
const isSafeYouTubeUrl = (value: string): boolean => {
  if (value === "") return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password &&
      // youtu.be short links are accepted like the CMS field hints say; the renderers turn every supported form
      // into an embed through the shared parser (lib/cms/blogs/youtube.ts).
      ["www.youtube.com", "youtube.com", "youtu.be", "www.youtube-nocookie.com", "youtube-nocookie.com"].includes(url.hostname);
  } catch {
    return false;
  }
};
const contentLines = z.array(z.string().max(5_000)).max(60).optional();
const universityComponentTextShape = Object.fromEntries(universityComponentTextKeys.map((key) => [key, z.string().max(5_000).optional()]));

/** Card symbols the CMS can store. "inherit" keeps the legacy design's icon at the same position. */
export const UNIVERSITY_ITEM_ICONS = ["inherit", "badge-check", "building", "graduation-cap", "globe", "shield-check", "file-text", "plane", "book-open"] as const;
export type UniversityItemIcon = (typeof UNIVERSITY_ITEM_ICONS)[number];

const universityPageItemSchema = z.object({
  title: z.string().trim().min(1).max(300),
  description: z.string().max(4_000),
  department: z.string().max(300).optional(),
  designation: z.string().max(300).optional(),
  imageUrl: z.string().max(1_000).refine((value) => value === "" || isSafeCountryImage(value), "Choose an image from the approved Media Library").optional(),
  imageAlt: z.string().max(500).optional(),
  href: z.string().max(1_000).refine(isSafePageLink).optional(),
  icon: z.enum(UNIVERSITY_ITEM_ICONS).optional(),
  date: z.string().max(120).optional(),
  /** MBBS duration stages: the large duration figure, e.g. "5 YEARS". Server-owned: accepted, then recomputed on save. */
  duration: z.string().max(120).optional(),
  /** "Reviewed and verified" mark. Ignored on input: only the server issues it (see lib/cms/university-verification.ts). */
  verified: z.unknown().optional(),
}).strict();
export type UniversityPageItem = z.infer<typeof universityPageItemSchema>;

export const universityPageSectionSchema = z.object({
  id: z.uuid(),
  type: z.enum(universityPageSectionTypes),
  label: z.string().trim().min(1).max(120),
  visible: z.boolean(),
  data: z.object({
    ...universityComponentTextShape,
    heading: z.string().max(300).optional(),
    body: z.string().max(20_000).optional(),
    imageUrl: z.string().max(1_000).refine(isSafeCountryImage, "Choose an image from the approved Media Library").optional(),
    imageAlt: z.string().max(500).optional(),
    items: z.array(universityPageItemSchema).max(40).optional(),
    checklist: z.array(z.string().max(1_000)).max(40).optional(),
    pathwaysParagraphs: contentLines,
    messPoints: contentLines,
    trainingHighlights: contentLines,
    videoUrl: z.string().trim().max(1_000).refine(isSafeYouTubeUrl, "Use an HTTPS YouTube link").optional(),
    feeRows: z.array(z.object({ label: z.string().trim().min(1).max(120), value: z.string().max(200) }).strict()).max(40).optional(),
    feeCards: z.array(z.object({ year: z.string().max(120), tag: z.string().max(120).optional(), rows: z.array(z.object({ label: z.string().max(120), value: z.string().max(200) }).strict()).max(40), total: z.string().max(200).optional(), highlight: z.boolean().optional() }).strict()).max(20).optional(),
    feeTotal: z.string().max(200).optional(),
    currency: z.string().trim().max(16).optional(),
    faqs: z.array(z.object({ question: z.string().trim().min(1).max(500), answer: z.string().max(5_000) }).strict()).max(60).optional(),
    testimonials: z.array(z.object({ name: z.string().max(200), role: z.string().max(300), quote: z.string().max(5_000), image: z.string().max(1_000).refine((value) => value === "" || isSafeCountryImage(value), "Choose an image from the approved Media Library"), rating: z.number().min(0).max(5).optional(), videoUrl: z.string().max(1_000).refine(isSafeYouTubeUrl, "Use an HTTPS YouTube link").optional() }).strict()).max(40).optional(),
    ctaHref: z.string().max(1_000).refine(isSafePageLink).optional(),
    consultationHref: z.string().max(1_000).refine(isSafePageLink).optional(),
    paragraphs: z.array(z.string().max(5_000)).max(60).optional(),
    buttonText: z.string().max(120).optional(),
    buttonUrl: z.string().max(1_000).refine(isSafePageLink).optional(),
    languages: z.string().max(500).optional(),
    galleryImages: z.array(z.object({ url: z.string().max(1_000).refine((value) => value === "" || isSafeCountryImage(value), "Choose an image from the approved Media Library"), caption: z.string().max(1_000).optional(), alt: z.string().max(500).optional() }).strict()).max(40).optional(),
  }).strict(),
}).strict();

export const universityPageSectionsSchema = z.array(universityPageSectionSchema).max(40)
  .refine((sections) => new Set(sections.map((section) => section.id)).size === sections.length, "Section IDs must be unique")
  .refine((sections) => sections.filter((section) => section.type === "hero").length <= 1, "A university page can contain only one Hero");

/**
 * Saving one university component as a reusable, approved template. The admin
 * must confirm the content is generic; the API also rejects content that names
 * the source university. Hero banners are always university-specific.
 */
export const componentTemplateSaveSchema = z.object({
  name: z.string().trim().min(1).max(150),
  sourceUniversityId: z.uuid(),
  confirmedGeneric: z.literal(true),
  section: universityPageSectionSchema.refine((section) => section.type !== "hero", "Hero banners cannot be saved as templates"),
}).strict();

export const universityPageSaveSchema = z.object({
  status: z.enum(["draft", "published", "unpublished"]),
  /** Version the editor loaded. Informational: the last save wins (decisions.md, 2026-12-31). */
  expectedVersion: z.number().int().min(0).max(1_000_000),
  /** Echo of the loaded value; the server keeps its own record ("master-template" is never accepted from a client). */
  contentSource: z.enum(["inherited-legacy", "master-template"]).nullable().optional(),
  /** No longer required to publish; still accepted (and recorded) so editors opened before the change can save. */
  inheritedReviewConfirmed: z.boolean().optional(),
  /** Explicit verification requests for inherited sample claims (the only way a verification mark is set or removed). */
  verification: z.object({
    grant: z.array(z.object({ sectionId: z.uuid(), itemIndex: z.number().int().min(0).max(39), item: z.record(z.string(), z.unknown()) }).strict()).max(100).optional(),
    revoke: z.array(z.object({ sectionId: z.uuid(), itemIndex: z.number().int().min(0).max(39) }).strict()).max(100).optional(),
  }).strict().optional(),
  university: z.object({
    name: z.string().trim().min(1).max(200),
    slug: slugSchema,
    description: optionalCmsText(20_000),
    featuredImage: z.string().trim().max(1000).refine(isSafeCountryImage, "Use a local image path or approved HTTPS image host").optional(),
    logo: z.string().trim().max(1000).refine(isSafeCountryImage, "Use a local image path or approved HTTPS image host").optional(),
    city: optionalCmsText(160),
    establishedYear: z.number().int().min(1000).max(2100).nullable().optional(),
    website: z.string().trim().max(1000).refine(isSafeHttpsUrl, "Use an HTTPS website URL").optional(),
    heroButtonText: optionalCmsText(120),
    heroButtonUrl: z.string().trim().max(1000).refine((value) => value === "" || isSafeCanonicalUrl(value), "Use a site-relative path or HTTPS URL").optional(),
  }).strict(),
  sections: universityPageSectionsSchema,
  seo: z.object({
    title: optionalCmsText(255),
    description: optionalCmsText(5_000),
    keywords: optionalCmsText(2_000),
  }).strict(),
}).strict();

const postSectionTypes = [
  "introduction", "why-country", "eligibility", "admission-process", "fee-structure",
  "top-universities", "advantages", "disadvantages", "faq", "text", "country-overview", "required-documents",
  "student-life", "related-posts", "cta", "quote", "callout", "table", "image", "video", "country-info", "university-cards",
] as const;

const countryFactSchema = z.object({ label: z.string().trim().min(1).max(120), value: z.string().max(500) }).strict();
const tableRowSchema = z.array(z.string().max(2_000)).min(1).max(12);
const sectionContentSchema = z.object({
  heading: z.string().max(240).optional(),
  body: z.string().max(20_000).optional(),
  items: z.array(z.string().max(2_000)).max(100).optional(),
  faqs: z.array(z.object({ question: z.string().trim().min(1).max(500), answer: z.string().max(5_000) }).strict()).max(60).optional(),
  imageUrl: z.string().max(1_000).refine(safeRichImage, "Use a local media path or approved HTTPS image host").optional(),
  imageAlt: z.string().max(500).optional(),
  caption: z.string().max(1_000).optional(),
  videoUrl: z.string().max(1_000).refine((value) => value === "" || isSafeVideoUrl(value), "Use an HTTPS YouTube or Vimeo URL").optional(),
  buttonText: z.string().max(120).optional(),
  buttonUrl: z.string().max(1_000).refine(isSafeCanonicalUrl, "Use a site-relative path or HTTPS URL").optional(),
  quote: z.string().max(5_000).optional(),
  attribution: z.string().max(200).optional(),
  tone: z.enum(["neutral", "success", "warning", "info"]).optional(),
  rows: z.array(tableRowSchema).max(60).optional(),
  facts: z.array(countryFactSchema).max(60).optional(),
  universityIds: z.array(z.uuid()).max(100).optional(),
  postSlugs: z.array(slugSchema).max(30).optional(),
  columns: z.number().int().min(1).max(4).optional(),
  layout: z.enum(["grid", "list", "featured"]).optional(),
}).strict();

export const cmsPostSectionSchema = z.object({
  id: z.uuid(),
  type: z.enum(postSectionTypes),
  name: z.string().trim().min(1).max(120),
  visible: z.boolean(),
  content: sectionContentSchema,
}).strict();

export const cmsPostSchema = z.object({
  title: z.string().trim().min(1).max(255),
  slug: slugSchema,
  countryId: z.uuid(),
  shortDescription: z.string().trim().max(2_000),
  featuredImage: z.string().trim().max(1_000).refine(isSafeCountryImage, "Use a local image path or approved HTTPS image host").or(z.literal("")),
  mainContent: z.string().max(50_000),
  contentDocument: richContentDocumentSchema.optional(),
  universityIds: z.array(z.uuid()).max(100),
  sections: z.array(cmsPostSectionSchema).max(60),
  seoTitle: z.string().trim().max(255),
  seoDescription: z.string().trim().max(5_000),
  seoKeywords: z.string().trim().max(2_000),
  canonicalUrl: z.string().trim().max(1_000).refine(isSafeCanonicalUrl, "Use a site-relative path or HTTPS canonical URL").or(z.literal("")),
  socialImage: z.string().trim().max(1_000).refine(isSafeCountryImage, "Use a local image path or approved HTTPS image host").or(z.literal("")),
  status: z.enum(["draft", "published", "archived"]),
  publishedAt: z.string().datetime().nullable(),
}).strict().superRefine((post, context) => {
  if (new Set(post.universityIds).size !== post.universityIds.length) {
    context.addIssue({ code: "custom", path: ["universityIds"], message: "Choose each university only once" });
  }
  if (new Set(post.sections.map((section) => section.id)).size !== post.sections.length) {
    context.addIssue({ code: "custom", path: ["sections"], message: "Section IDs must be unique" });
  }
  if (JSON.stringify(post).length > MAX_JSON_BYTES) {
    context.addIssue({ code: "custom", message: "Post content is too large" });
  }
});

const POST_FIELD_NAMES: Record<string, string> = {
  title: "Post title", slug: "URL slug", countryId: "Country", shortDescription: "Short description", featuredImage: "Featured image",
  mainContent: "Plain-text content", contentDocument: "Rich page content", universityIds: "Universities", seoTitle: "SEO title",
  seoDescription: "Meta description", seoKeywords: "Keywords", canonicalUrl: "Canonical URL", socialImage: "Social image",
  status: "Status", publishedAt: "Publication date", sections: "Page Builder",
};
const POST_SECTION_FIELD_NAMES: Record<string, string> = {
  id: "Component ID", name: "Component name", type: "Component type", visible: "Visibility", heading: "Heading", body: "Body", items: "List items", faqs: "FAQs",
  imageUrl: "Image URL", imageAlt: "Alternative text", caption: "Caption", videoUrl: "Video URL", buttonText: "Button text",
  buttonUrl: "Button URL", quote: "Quote", attribution: "Attribution", tone: "Style", rows: "Table rows", facts: "Facts",
  universityIds: "Universities", postSlugs: "Related post slugs", columns: "Columns", layout: "Layout",
  question: "Question", answer: "Answer", label: "Label", value: "Value",
};
const POST_ROW_NAMES: Record<string, string> = { items: "item", faqs: "question", rows: "row", facts: "fact", universityIds: "university", postSlugs: "slug" };

/**
 * Turns post validation issues into editor-readable messages such as
 * "Page Builder › FAQs › question 2 › Question is required" or "URL slug must use lowercase letters…".
 * Component names come from the submitted payload; submitted values are never echoed back.
 */
export function describePostIssues(issues: z.core.$ZodIssue[], input: unknown): string[] {
  const body = (isPlainObject(input) ? input : {}) as { sections?: unknown };
  const sections = Array.isArray(body.sections) ? body.sections : [];
  const messages = issues.map((issue) => {
    const path = issue.path.map(String);
    const parts: string[] = [];
    let field = "";
    let key = path[0] ?? "";
    if (path[0] === "sections" && /^\d+$/.test(path[1] ?? "")) {
      const section = sections[Number(path[1])];
      const name = isPlainObject(section) && typeof section.name === "string" && section.name.trim() ? section.name.trim().slice(0, 120) : `component ${Number(path[1]) + 1}`;
      parts.push("Page Builder", name);
      for (let index = path[2] === "content" ? 3 : 2; index < path.length; index += 1) {
        key = path[index];
        if (/^\d+$/.test(key)) parts.push(`${POST_ROW_NAMES[path[index - 1]] ?? "entry"} ${Number(key) + 1}`);
        else if (POST_ROW_NAMES[key] && /^\d+$/.test(path[index + 1] ?? "")) continue;
        else field = POST_SECTION_FIELD_NAMES[key] ?? "Content";
      }
    if (issue.code === "unrecognized_keys" && !field && path.includes("content")) field = "Content";
    } else if (path.length) {
      field = POST_FIELD_NAMES[path[0]] ?? "Post";
      if (/^\d+$/.test(path[1] ?? "")) { parts.push(field); field = `${POST_ROW_NAMES[path[0]] ?? "entry"} ${Number(path[1]) + 1}`; }
    }
    if (field) parts.push(field);
    const where = parts.join(" › ") || "Post";
    const isImage = ["featuredImage", "socialImage", "imageUrl"].includes(key);
    const isSlug = key === "slug" || path.includes("postSlugs");
    const problem = issue.code === "too_small" && issue.origin === "string" ? "is required"
      : issue.code === "too_small" ? "needs more entries"
      : issue.code === "too_big" && issue.origin === "string" ? `is too long (maximum ${Number(issue.maximum).toLocaleString("en-US")} characters)`
      : issue.code === "too_big" ? `has too many entries (maximum ${Number(issue.maximum)})`
      : issue.code === "unrecognized_keys" ? "contains unsupported fields"
      : isSlug && issue.code === "invalid_format" ? "must use lowercase letters, numbers and hyphens (for example mbbs-in-russia)"
      : key === "publishedAt" ? "must be a valid date and time"
      : key === "countryId" ? "must be an existing country"
      : key === "universityIds" || path.includes("universityIds") ? (issue.code === "custom" ? issue.message : "must be an existing university")
      : isImage ? "must be an image from the Media Library, a local image path or an approved HTTPS image host"
      : key === "canonicalUrl" || key === "buttonUrl" ? "must be a site path or an HTTPS URL"
      : issue.code === "custom" && issue.message && issue.message !== "Invalid input" ? issue.message
      : issue.code === "invalid_value" || issue.code === "invalid_type" ? "has an unsupported value"
      : issue.code === "invalid_format" ? "has an invalid format"
      : "is not valid";
    const sentence = key === "contentDocument" && problem.startsWith("Rich content ") ? problem.slice("Rich content ".length) : problem;
    return /^(is|must|has|contains|needs|uses) /.test(sentence) ? `${where} ${sentence}` : `${where} › ${sentence}`;
  });
  return [...new Set(messages)].slice(0, 20);
}

const FIELD_NAMES: Record<string, string> = {
  title: "Title", description: "Description", question: "Question", answer: "Answer", label: "Name", value: "Amount",
  name: "Name", slug: "Slug", website: "Website", establishedYear: "Established year", featuredImage: "Featured image",
  logo: "Logo", imageUrl: "Image", imageAlt: "Image description", href: "Link", ctaHref: "Button link",
  buttonUrl: "Button link", consultationHref: "Button link", heroButtonUrl: "Hero button link", videoUrl: "YouTube video URL",
  url: "Image", year: "Year", city: "City", keywords: "Keywords",
};
const ROW_NAMES: Record<string, string> = { items: "item", faqs: "question", feeRows: "fee row", feeCards: "fee table", rows: "row", testimonials: "testimonial", galleryImages: "image" };

/**
 * Turns University Page Builder validation issues into editor-readable messages such as
 * "Accreditation › item 1 › Title is required". Labels come from the submitted payload.
 */
export function describeUniversityPageIssues(issues: z.core.$ZodIssue[], input: unknown): string[] {
  const body = (input && typeof input === "object" ? input : {}) as { sections?: Array<{ label?: unknown }> };
  const messages = issues.map((issue) => {
    const path = issue.path.map(String);
    const parts: string[] = [];
    let index = 0;
    if (path[0] === "sections" && path[1] !== undefined) {
      const label = body.sections?.[Number(path[1])]?.label;
      parts.push(typeof label === "string" && label.trim() ? label.trim() : `Component ${Number(path[1]) + 1}`);
      index = path[2] === "data" ? 3 : 2;
    } else if (path[0] === "university") { parts.push("University details"); index = 1; }
    else if (path[0] === "seo") { parts.push("Search preview"); index = 1; }
    let field = "";
    for (; index < path.length; index += 1) {
      const key = path[index];
      if (/^\d+$/.test(key)) parts.push(`${ROW_NAMES[path[index - 1]] ?? "entry"} ${Number(key) + 1}`);
      else if (ROW_NAMES[key] && /^\d+$/.test(path[index + 1] ?? "")) continue;
      else field = FIELD_NAMES[key] ?? key;
    }
    if (field) parts.push(field);
    const where = parts.join(" › ") || "Page";
    const problem = issue.code === "too_small" && "origin" in issue && issue.origin === "string" ? "is required"
      : issue.code === "too_big" ? "is too long"
      : issue.code === "unrecognized_keys" ? "contains unsupported fields"
      : issue.code === "invalid_format" ? (field === "Slug" ? "must use lowercase letters, numbers and hyphens" : "has an invalid format")
      : issue.code === "invalid_value" || issue.code === "invalid_type" ? "has an unsupported value"
      : issue.code === "custom" && issue.message && issue.message !== "Invalid input" ? issue.message
      : field.includes("link") || field === "Link" ? "must be a site path, #section anchor or HTTPS link"
      : issue.message;
    // "Title is required" reads as one phrase; full sentences ("Use an HTTPS website URL") keep the separator.
    return /^(is|must|has|contains) /.test(problem) ? `${where} ${problem}` : `${where} › ${problem}`;
  });
  return [...new Set(messages)].slice(0, 20);
}
