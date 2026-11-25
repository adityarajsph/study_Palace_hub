import { z } from "zod";
import { isSafeCountryImage } from "@/lib/cms/validation";
import { isCmsMediaUrl } from "@/lib/cms/media";
import { isSafeDocumentUrl } from "@/lib/cms/homepage/content";
import { richTextReferences } from "@/lib/cms/blogs/rich-text";
import { MAX_VIDEOS_PER_BLOCK, VIDEO_ASPECTS, VIDEO_SIZES, parseYouTubeId } from "@/lib/cms/blogs/youtube";
import { ARTICLE_GALLERY_LAYOUTS, LAYOUT_BLOCK_TYPES, MAX_CHILD_BLOCKS } from "@/lib/cms/blogs/blocks";
import { ALL_EVENT_BLOCK_TYPES, EVENT_BLOCK_TYPES } from "@/lib/cms/events/blocks";
import { DEFAULT_EVENT_TIMEZONE, EVENT_TIMEZONES, localToIso } from "@/lib/cms/events/dates";

const isSlug = (value: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 120;

const safeLink = (value: string) => !value || (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) || (() => { try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password; } catch { return false; } })();
const safeImage = (value: string) => isSafeCountryImage(value) && (!value.includes("/cms/") || isCmsMediaUrl(value));

/** Style keys an event block may carry (same allow-list as the Blog builder). */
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
  id: z.uuid(), type: z.enum(ALL_EVENT_BLOCK_TYPES as [string, ...string[]]), content: z.record(z.string(), z.unknown()),
  style: z.record(z.string(), z.unknown()).default({}), responsive: z.record(z.string(), z.unknown()).default({}), visible: z.boolean().default(true),
};

type BlockInput = { type: string; content: Record<string, unknown>; style: Record<string, unknown>; responsive: Record<string, unknown> };

function refineBlock(block: BlockInput, context: z.RefinementCtx) {
  for (const [key, value] of Object.entries(block.style)) {
    const validate = styleRules[key];
    if (!validate || !validate(value)) context.addIssue({ code: "custom", path: ["style", key], message: `Invalid or unsupported ${key} setting` });
  }
  for (const [key, value] of Object.entries(block.responsive)) if (!["hiddenMobile", "hiddenTablet", "hiddenDesktop"].includes(key) || typeof value !== "boolean") context.addIssue({ code: "custom", path: ["responsive", key], message: "Choose a supported device visibility setting" });
  for (const key of ["image", "url"]) if (typeof block.content[key] === "string") {
    const value = block.content[key] as string;
    if (!safeImage(value)) context.addIssue({ code: "custom", path: ["content", key], message: "Use a local image path or valid Media Library image" });
  }
  for (const key of ["buttonUrl", "href", "mapUrl", "profileUrl"]) if (typeof block.content[key] === "string" && !safeLink(block.content[key] as string)) context.addIssue({ code: "custom", path: ["content", key], message: "Use a site path or HTTPS URL" });
  if (block.type === "rich-text" && typeof block.content.text === "string") {
    const refs = richTextReferences(block.content.text);
    if (refs.images.some((src) => !src || !safeImage(src))) context.addIssue({ code: "custom", path: ["content", "text"], message: "Rich text images must come from the Media Library" });
    if (refs.invalidStyles.length) context.addIssue({ code: "custom", path: ["content", "text"], message: `Unsupported formatting: ${refs.invalidStyles.slice(0, 3).join(", ")}` });
    const links = [...(block.content.text as string).matchAll(/\[[^\]]*\]\(([^)]+)\)/g)];
    for (const link of links) if (!safeLink(link[1])) context.addIssue({ code: "custom", path: ["content", "text"], message: "Rich text links must use a site path or HTTPS URL" });
  }
  // YouTube videos (the shared "event-videos" component and the general "video" block): every link is parsed server-side.
  if (block.type === "event-videos" || block.type === "video") {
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
  // Gallery / image-grid images (empty slots are editor-only and never published).
  if (block.content.images !== undefined) {
    const images = block.content.images;
    if (!Array.isArray(images) || images.length > 24) context.addIssue({ code: "custom", path: ["content", "images"], message: "Use up to 24 images" });
    else images.forEach((item, index) => {
      const entry = (item ?? {}) as Record<string, unknown>;
      if (typeof entry.image !== "string" || (entry.image !== "" && !safeImage(entry.image))) context.addIssue({ code: "custom", path: ["content", "images", index, "image"], message: "Choose an image from the Media Library" });
      if (typeof entry.alt !== "string" || entry.alt.length > 300 || (entry.caption !== undefined && (typeof entry.caption !== "string" || entry.caption.length > 500))) context.addIssue({ code: "custom", path: ["content", "images", index], message: "Alternative text (max 300) and caption (max 500) must be text" });
    });
  }
  // Repeatable speaker / agenda / testimonial / highlight entries (text-only fields, length-capped).
  const listChecks: Array<[string, number, number]> = [
    ["speakers", 20, 400], ["sessions", 40, 400], ["testimonials", 30, 400], ["documents", 20, 400],
  ];
  for (const [key, max, textMax] of listChecks) {
    if (block.content[key] === undefined) continue;
    const items = block.content[key];
    if (!Array.isArray(items) || items.length > max) { context.addIssue({ code: "custom", path: ["content", key], message: `Use up to ${max} entries` }); continue; }
    items.forEach((item, index) => {
      const entry = (item ?? {}) as Record<string, unknown>;
      for (const [field, fieldMax] of Object.entries(entry)) {
        if (typeof fieldMax === "string" && fieldMax.length > textMax) context.addIssue({ code: "custom", path: ["content", key, index, field], message: `Text is limited to ${textMax} characters` });
        if (field === "image" && typeof fieldMax === "string" && fieldMax !== "" && !safeImage(fieldMax)) context.addIssue({ code: "custom", path: ["content", key, index, field], message: "Choose an image from the Media Library" });
        if ((field === "fileUrl" || field === "url") && typeof fieldMax === "string" && !safeLink(fieldMax)) context.addIssue({ code: "custom", path: ["content", key, index, field], message: "Use a site path or HTTPS URL" });
      }
    });
  }
  if (block.content.panels !== undefined) {
    const panels = block.content.panels;
    if (!Array.isArray(panels) || panels.length > 30 || panels.some((panel) => { const entry = (panel ?? {}) as Record<string, unknown>; return typeof entry.heading !== "string" || entry.heading.length > 300 || typeof entry.text !== "string" || entry.text.length > 5000; })) context.addIssue({ code: "custom", path: ["content", "panels"], message: "Use up to 30 panels with a title (max 300) and text (max 5000)" });
  }
  if (block.content.fileUrl !== undefined) {
    const fileUrl = block.content.fileUrl;
    if (typeof fileUrl !== "string" || !isSafeDocumentUrl(fileUrl.trim()) || (fileUrl.includes("/cms/") && !isCmsMediaUrl(fileUrl))) context.addIssue({ code: "custom", path: ["content", "fileUrl"], message: "Choose a PDF from the Media Library or an HTTPS document URL" });
  }
  if (block.content.divider !== undefined && typeof block.content.divider !== "boolean") context.addIssue({ code: "custom", path: ["content", "divider"], message: "Divider must be on or off" });
  if (block.content.layout !== undefined && !(typeof block.content.layout === "string" && ARTICLE_GALLERY_LAYOUTS[block.content.layout])) context.addIssue({ code: "custom", path: ["content", "layout"], message: "Choose a supported image arrangement" });
  if (block.type === "event-image-grid") {
    const arrangements = ["single", "two", "three", "four", "grid-2x2", "grid-3x2", "mosaic-left", "mosaic-right", "mosaic-alternating", "auto"];
    const aspects = ["4:3", "16:9", "1:1", "3:4"];
    const inRange = (value: unknown, min: number, max: number) => value === undefined || (typeof value === "number" && Number.isFinite(value) && value >= min && value <= max);
    if (block.content.arrangement !== undefined && !arrangements.includes(String(block.content.arrangement))) context.addIssue({ code: "custom", path: ["content", "arrangement"], message: "Choose a supported image arrangement" });
    if (block.content.aspect !== undefined && !aspects.includes(String(block.content.aspect))) context.addIssue({ code: "custom", path: ["content", "aspect"], message: "Choose a supported aspect ratio" });
    if (block.content.fit !== undefined && !["cover", "contain"].includes(String(block.content.fit))) context.addIssue({ code: "custom", path: ["content", "fit"], message: "Choose cover or contain" });
    if (!inRange(block.content.gap, 0, 48)) context.addIssue({ code: "custom", path: ["content", "gap"], message: "Spacing must be between 0 and 48 px" });
    if (!inRange(block.content.radius, 0, 32)) context.addIssue({ code: "custom", path: ["content", "radius"], message: "Corner radius must be between 0 and 32 px" });
  }
  if (block.content.columns !== undefined && !(typeof block.content.columns === "number" && Number.isInteger(block.content.columns) && block.content.columns >= 1 && block.content.columns <= 4)) context.addIssue({ code: "custom", path: ["content", "columns"], message: "Use 1 to 4 columns" });
}

/** A block inside a layout container: never itself a container (one nesting level). */
const childBlockSchema = z.object(blockFields).strict().superRefine((block, context) => {
  refineBlock(block, context);
  if (LAYOUT_BLOCK_TYPES.has(block.type)) context.addIssue({ code: "custom", path: ["type"], message: "Layout blocks cannot be placed inside another layout block" });
});
export const eventComponentSchema = z.object({ ...blockFields, children: z.array(childBlockSchema).max(MAX_CHILD_BLOCKS).optional() }).strict().superRefine((block, context) => {
  refineBlock(block, context);
  if (block.children && !LAYOUT_BLOCK_TYPES.has(block.type)) context.addIssue({ code: "custom", path: ["children"], message: "Only layout blocks can contain other blocks" });
  if (block.children && new Set(block.children.map((child) => child.id)).size !== block.children.length) context.addIssue({ code: "custom", path: ["children"], message: "Component IDs must be unique" });
});

const uuidOrEmpty = z.union([z.uuid(), z.literal("")]).default("");
const canonical = z.string().max(500).default("").refine((value) => !value || (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) || /^https:\/\/[^\s]+$/i.test(value), "Use a site path or HTTPS URL");

export const eventSeoSchema = z.object({
  title: z.string().max(200).default(""), description: z.string().max(400).default(""), canonical,
  robotsIndex: z.boolean().default(true), robotsFollow: z.boolean().default(true),
  primaryKeyword: z.string().max(120).default(""), secondaryKeywords: z.array(z.string().trim().min(1).max(120)).max(15).default([]),
  ogTitle: z.string().max(200).default(""), ogDescription: z.string().max(400).default(""),
  ogImage: z.string().max(1000).default("").refine((value) => !value || safeImage(value), "Choose an image from the Media Library"),
});

export const eventRegistrationSchema = z.object({
  heading: z.string().max(200).default("Register for this event"),
  description: z.string().max(1000).default(""),
  buttonLabel: z.string().max(60).default("Register now"),
  requireCourseInterest: z.boolean().default(false),
  requireMessage: z.boolean().default(false),
  successMessage: z.string().max(500).default(""),
  privacyNote: z.string().max(1000).default(""),
}).strict();

/** ISO timestamps must be parseable absolute times; a datetime-local pair in one zone is also accepted. */

export const eventSchema = z.object({
  title: z.string().trim().min(1).max(255),
  slug: z.string().trim().refine(isSlug, "Use lowercase letters, numbers and hyphens"),
  subtitle: z.string().max(3000).default(""),
  category: z.string().max(120).default(""),
  shortDescription: z.string().max(3000).default(""),
  city: z.string().max(120).default(""),
  state: z.string().max(120).default(""),
  country: z.string().max(120).default("India"),
  venueName: z.string().max(200).default(""),
  venueAddress: z.string().max(500).default(""),
  postalCode: z.string().max(20).default(""),
  mapUrl: z.string().max(1000).default("").refine((value) => !value || safeLink(value), "Use a site path or HTTPS URL"),
  /** Wall-clock strings ("YYYY-MM-DDTHH:mm") are resolved against `timezone`; ISO strings pass through. */
  startAt: z.string().max(40).default(""),
  endAt: z.string().max(40).default(""),
  timezone: z.string().max(60).default(DEFAULT_EVENT_TIMEZONE).refine((value) => EVENT_TIMEZONES.some((zone) => zone.value === value) || /^[A-Za-z_]+\/[A-Za-z_]+$/.test(value), "Choose a supported timezone"),
  featuredImage: z.string().max(1000).default("").refine((value) => !value || safeImage(value), "Choose an image from the Media Library"),
  featuredImageAlt: z.string().max(300).default(""),
  featuredImageCaption: z.string().max(500).default(""),
  eventMode: z.enum(["offline", "online", "hybrid"]).default("offline"),
  entryType: z.enum(["free", "paid"]).default("free"),
  entryFee: z.number().min(0).max(10_000_000).default(0),
  currency: z.string().max(8).default("INR"),
  entryDescription: z.string().max(2000).default(""),
  includedServices: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  registrationOpen: z.boolean().default(true),
  registration: eventRegistrationSchema.default(eventRegistrationSchema.parse({})),
  organizer: z.string().max(200).default("Study Palace Hub"),
  contact: z.object({
    person: z.string().max(200).default(""), phone: z.string().max(40).default(""), email: z.string().max(254).default(""),
    whatsapp: z.string().max(100).default(""), officeAddress: z.string().max(500).default(""), workingHours: z.string().max(200).default(""),
  }).strict().default({ person: "", phone: "", email: "", whatsapp: "", officeAddress: "", workingHours: "" }),
  lifecycleOverride: z.enum(["none", "cancelled", "postponed"]).default("none"),
  universityIds: z.array(uuidOrEmpty).max(40).default([]),
  seo: eventSeoSchema.default(eventSeoSchema.parse({})),
  components: z.array(eventComponentSchema).max(120).refine((blocks) => { const ids = blocks.flatMap((block) => [block.id, ...(block.children ?? []).map((child) => child.id)]); return new Set(ids).size === ids.length && ids.length <= 400; }, "Component IDs must be unique (max 400 blocks including nested ones)"),
}).strict().superRefine((event, context) => {
  if (event.featuredImage.includes("/cms/") && !isCmsMediaUrl(event.featuredImage)) context.addIssue({ code: "custom", path: ["featuredImage"], message: "Select an image from the Media Library" });
  // Resolve wall-clock times against the event timezone, then enforce the window ordering.
  const zone = event.timezone || DEFAULT_EVENT_TIMEZONE;
  const startIso = localToIso(event.startAt, zone);
  const endIso = localToIso(event.endAt, zone);
  if (event.startAt && !startIso) context.addIssue({ code: "custom", path: ["startAt"], message: "Choose a valid start date and time" });
  if (event.endAt && !endIso) context.addIssue({ code: "custom", path: ["endAt"], message: "Choose a valid end date and time" });
  if (startIso && endIso && new Date(endIso).getTime() <= new Date(startIso).getTime()) {
    context.addIssue({ code: "custom", path: ["endAt"], message: "The end must be after the start" });
  }
  if (JSON.stringify(event).length > 500_000) context.addIssue({ code: "custom", message: "Event content exceeds the 500 KB limit" });
});

export { EVENT_BLOCK_TYPES };
export type ParsedEvent = z.infer<typeof eventSchema>;
