/**
 * Image Gallery album model: component catalogue and saved designs, the album record (draft and published JSON),
 * validation and normalisation. Photographs are references to cms_media (mediaId + url copied at selection); image
 * binaries never enter JSON. Pure module: no database access, safe to import from client and server.
 */
import { z } from "zod";
import { parseYouTubeId } from "@/lib/cms/blogs/youtube";

export const GALLERY_COMPONENT_TYPES = [
  "album-header", "cover-image", "photo-grid", "masonry-gallery", "mosaic-grid", "photo-carousel", "related-albums",
  "single-image", "image-caption", "section-heading", "short-description", "paragraph", "youtube-embed", "youtube-video-grid",
  "divider", "spacer",
] as const;
export type GalleryComponentType = (typeof GALLERY_COMPONENT_TYPES)[number];

/** Components loaded automatically into every new album (saved designs; they never contain photographs). */
export const STANDARD_COMPONENT_TYPES: GalleryComponentType[] = [
  "album-header", "cover-image", "photo-grid", "masonry-gallery", "mosaic-grid", "photo-carousel", "related-albums",
];
/** Standard components that start hidden: the administrator turns on the arrangement that suits the album. */
const STARTS_HIDDEN = new Set<GalleryComponentType>(["masonry-gallery", "mosaic-grid", "photo-carousel"]);

export const GALLERY_COMPONENT_LABELS: Record<GalleryComponentType, string> = {
  "album-header": "Album Header", "cover-image": "Cover Image", "photo-grid": "Photo Grid",
  "masonry-gallery": "Masonry Gallery", "mosaic-grid": "Mosaic Gallery", "photo-carousel": "Photo Carousel",
  "related-albums": "Related Albums", "single-image": "Single Image", "image-caption": "Image with Caption",
  "section-heading": "Section Heading", "short-description": "Short Description", "paragraph": "Paragraph",
  "youtube-embed": "YouTube Embed", "youtube-video-grid": "YouTube Video Grid",
  "divider": "Divider", "spacer": "Spacer",
};

export const ASPECTS = ["1:1", "4:3", "3:2", "16:9", "original"] as const;
export const ARRANGEMENTS = ["auto", "two-equal", "three-equal", "four-equal", "grid-2x2", "grid-3x2", "wide-left", "wide-right", "alternating"] as const;
export const RADII = ["none", "sm", "md", "lg"] as const;
export const GAPS = ["none", "sm", "md", "lg"] as const;

/** Saved presentation defaults per component type (copied into each new component; photos and text are never saved here). */
export const COMPONENT_DEFAULTS: Record<GalleryComponentType, Record<string, unknown>> = {
  "album-header": { align: "left", background: "tint", backgroundPhotoId: "", overlay: "medium", bgPosition: "center", spacing: "normal", showCategory: true, showDate: true, showLocation: true, showCount: true, showDescription: true },
  "cover-image": { photoId: "", aspect: "16:9", fit: "cover", radius: "lg", showCaption: true, caption: "" },
  "photo-grid": { photoIds: [], columns: 3, gap: "md", aspect: "4:3", radius: "lg", fit: "cover", showCaptions: false, lightbox: true },
  "masonry-gallery": { photoIds: [], columns: 3, gap: "md", radius: "lg", showCaptions: false, lightbox: true },
  "mosaic-grid": { photoIds: [], arrangement: "auto", gap: "sm", radius: "lg", showCaptions: false, lightbox: true },
  "photo-carousel": { photoIds: [], aspect: "16:9", fit: "contain", showCaptions: true, arrows: true, dots: true, autoplay: false, interval: 6 },
  "related-albums": { title: "More Albums", max: 3, sameCategory: false },
  "single-image": { photoId: "", aspect: "original", radius: "lg", showCaption: true, caption: "" },
  "image-caption": { photoId: "", aspect: "4:3", radius: "md", caption: "" },
  "section-heading": { text: "", align: "left" },
  "short-description": { text: "" },
  "paragraph": { text: "", align: "left", size: "normal" },
  "youtube-embed": { url: "", title: "", caption: "", aspect: "16:9", align: "center" },
  "youtube-video-grid": { videos: [], columns: 3, aspect: "16:9", gap: "md" },
  "divider": { style: "line" },
  "spacer": { height: "md" },
};

export type GalleryPhoto = {
  id: string;
  mediaId: string | null;
  url: string;
  thumbUrl: string;
  alt: string;
  caption: string;
  decorative: boolean;
  width: number | null;
  height: number | null;
};

export type GalleryComponent = { id: string; type: GalleryComponentType; visible: boolean; data: Record<string, unknown> };

export type GallerySeo = { metaTitle: string; metaDescription: string; canonical: string; robots: "index" | "noindex"; ogImage: string };

export type GalleryAlbumRecord = {
  title: string;
  slug: string;
  categoryId: string;
  albumDate: string;
  location: string;
  shortDescription: string;
  featured: boolean;
  /** Optional link to an existing Event (only its title and public address are shown; nothing is published from it). */
  eventId: string | null;
  /** Album photo library (order = upload order); components reference photos by id. */
  photos: GalleryPhoto[];
  coverPhotoId: string;
  components: GalleryComponent[];
  seo: GallerySeo;
};

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const slugify = (value: string) => value.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 160);
export const isSlug = (value: string) => SLUG.test(value) && value.length <= 160;

/** Accepted image sources: site-relative media paths or https URLs (no protocol-relative, javascript: or data: URLs). */
export function isSafeImageUrl(value: string): boolean {
  if (!value) return true;
  if (value.length > 2048) return false;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

const str = (max: number) => z.string().trim().max(max);
const photoSchema = z.object({
  id: z.string().min(1).max(64),
  mediaId: z.string().uuid().nullable(),
  url: z.string().max(2048).refine(isSafeImageUrl, "Photo address is not allowed"),
  thumbUrl: z.string().max(2048).refine(isSafeImageUrl, "Thumbnail address is not allowed").default(""),
  alt: str(300).default(""),
  caption: str(300).default(""),
  decorative: z.boolean().default(false),
  width: z.number().int().positive().nullable().default(null),
  height: z.number().int().positive().nullable().default(null),
});
const componentSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(GALLERY_COMPONENT_TYPES),
  visible: z.boolean(),
  data: z.record(z.string(), z.unknown()).default({}),
});
const seoSchema = z.object({
  metaTitle: str(70).default(""),
  metaDescription: str(180).default(""),
  canonical: str(300).default(""),
  robots: z.enum(["index", "noindex"]).default("index"),
  ogImage: z.string().max(2048).refine(isSafeImageUrl, "Social image address is not allowed").default(""),
});

/** Strict album input. Component data is sanitised per type by `normalizeAlbum`, so unknown keys never reach storage. */
export const gallerySaveSchema = z.object({
  title: str(160).min(1, "Album title is required"),
  slug: str(160).default(""),
  categoryId: z.string().uuid("Choose a category"),
  albumDate: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, "Use a valid album date").default(""),
  location: str(200).default(""),
  shortDescription: str(400).default(""),
  featured: z.boolean().default(false),
  eventId: z.string().uuid().nullable().default(null),
  photos: z.array(photoSchema).max(500, "An album can hold up to 500 photographs"),
  coverPhotoId: z.string().max(64).default(""),
  components: z.array(componentSchema).max(60, "An album can hold up to 60 components"),
  seo: seoSchema.default({ metaTitle: "", metaDescription: "", canonical: "", robots: "index", ogImage: "" }),
}).strict();

const int = (value: unknown, min: number, max: number, fallback: number) => {
  const number = typeof value === "number" ? Math.round(value) : Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};
const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T => (allowed as readonly string[]).includes(String(value)) ? value as T : fallback;
const bool = (value: unknown, fallback: boolean) => typeof value === "boolean" ? value : fallback;
const text = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
const ids = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.length > 0 && item.length <= 64).slice(0, 500) : [];

/** One YouTube Video Grid item. The editor saves objects; earlier drafts may hold bare URL strings, read as the URL. */
export type GalleryVideo = { url: string; title: string; caption: string };
export const MAX_GALLERY_VIDEOS = 50;

/**
 * The grid's items in the canonical shape. Invalid or incomplete items are KEPT (the editor shows their validation
 * message, and nothing the administrator typed is discarded); only the playable ones are rendered.
 */
export function galleryVideosOf(d: Record<string, unknown>): GalleryVideo[] {
  if (!Array.isArray(d.videos)) return [];
  return d.videos.slice(0, MAX_GALLERY_VIDEOS).flatMap((item): GalleryVideo[] => {
    if (typeof item === "string") return item.trim() ? [{ url: item.trim().slice(0, 300), title: "", caption: "" }] : [];
    if (!item || typeof item !== "object") return [];
    const entry = item as Record<string, unknown>;
    const video = { url: String(entry.url ?? "").trim().slice(0, 300), title: String(entry.title ?? "").slice(0, 200), caption: String(entry.caption ?? "").slice(0, 500) };
    return video.url || video.title || video.caption ? [video] : [];
  });
}

/** The grid items that can actually be played (a valid YouTube URL). The renderer and the editor counter both use this. */
export function playableVideosOf(d: Record<string, unknown>): Array<GalleryVideo & { id: string }> {
  return galleryVideosOf(d).flatMap((video) => { const id = parseYouTubeId(video.url); return id ? [{ ...video, id }] : []; });
}

/** Text alignment of the text components (Section Heading, Short Description, Paragraph). */
const TEXT_ALIGNS = ["left", "center", "right", "justify"];

/** Keeps only the known settings of a component type, clamped to their allowed values. */
export function normalizeComponentData(type: GalleryComponentType, input: Record<string, unknown>): Record<string, unknown> {
  const d = { ...COMPONENT_DEFAULTS[type], ...input };
  switch (type) {
    case "album-header":
      return { align: pick(d.align, ["left", "center"], "left"), background: pick(d.background, ["plain", "tint", "dark", "image"], "tint"), backgroundPhotoId: text(d.backgroundPhotoId, 64), overlay: pick(d.overlay, ["light", "medium", "strong"], "medium"), bgPosition: pick(d.bgPosition, ["center", "top", "bottom"], "center"), spacing: pick(d.spacing, ["compact", "normal", "relaxed"], "normal"), showCategory: bool(d.showCategory, true), showDate: bool(d.showDate, true), showLocation: bool(d.showLocation, true), showCount: bool(d.showCount, true), showDescription: bool(d.showDescription, true) };
    case "cover-image":
      return { photoId: text(d.photoId, 64), aspect: pick(d.aspect, ASPECTS, "16:9"), fit: pick(d.fit, ["cover", "contain"], "cover"), radius: pick(d.radius, RADII, "lg"), showCaption: bool(d.showCaption, true), caption: text(d.caption, 300) };
    case "photo-grid":
      return { photoIds: ids(d.photoIds), columns: int(d.columns, 2, 5, 3), gap: pick(d.gap, GAPS, "md"), aspect: pick(d.aspect, ASPECTS, "4:3"), radius: pick(d.radius, RADII, "lg"), fit: pick(d.fit, ["cover", "contain"], "cover"), showCaptions: bool(d.showCaptions, false), lightbox: bool(d.lightbox, true) };
    case "masonry-gallery":
      return { photoIds: ids(d.photoIds), columns: int(d.columns, 2, 4, 3), gap: pick(d.gap, GAPS, "md"), radius: pick(d.radius, RADII, "lg"), showCaptions: bool(d.showCaptions, false), lightbox: bool(d.lightbox, true) };
    case "mosaic-grid":
      return { photoIds: ids(d.photoIds), arrangement: pick(d.arrangement, ARRANGEMENTS, "auto"), gap: pick(d.gap, GAPS, "sm"), radius: pick(d.radius, RADII, "lg"), showCaptions: bool(d.showCaptions, false), lightbox: bool(d.lightbox, true) };
    case "photo-carousel":
      return { photoIds: ids(d.photoIds), aspect: pick(d.aspect, ASPECTS, "16:9"), fit: pick(d.fit, ["cover", "contain"], "contain"), showCaptions: bool(d.showCaptions, true), arrows: bool(d.arrows, true), dots: bool(d.dots, true), autoplay: bool(d.autoplay, false), interval: int(d.interval, 3, 15, 6) };
    case "related-albums":
      return { title: text(d.title, 120), max: int(d.max, 1, 6, 3), sameCategory: bool(d.sameCategory, false) };
    case "single-image":
      return { photoId: text(d.photoId, 64), aspect: pick(d.aspect, ASPECTS, "original"), radius: pick(d.radius, RADII, "lg"), showCaption: bool(d.showCaption, true), caption: text(d.caption, 300) };
    case "image-caption":
      return { photoId: text(d.photoId, 64), aspect: pick(d.aspect, ASPECTS, "4:3"), radius: pick(d.radius, RADII, "md"), caption: text(d.caption, 300) };
    case "section-heading":
      return { text: text(d.text, 160), align: pick(d.align, TEXT_ALIGNS, "left") };
    case "short-description":
      return { text: String(d.text ?? "").trim(), align: pick(d.align, TEXT_ALIGNS, "left") };
    case "paragraph":
      return { text: text(d.text, 10000), align: pick(d.align, TEXT_ALIGNS, "left"), size: pick(d.size, ["normal", "large"], "normal") };
    case "youtube-embed":
      return { url: text(d.url, 300), title: text(d.title, 200), caption: text(d.caption, 500), aspect: pick(d.aspect, ["16:9", "4:3", "1:1", "9:16"], "16:9"), align: pick(d.align, ["left", "center", "right"], "center") };
    case "youtube-video-grid":
      return { videos: galleryVideosOf(d), columns: int(d.columns, 1, 4, 3), aspect: pick(d.aspect, ["16:9", "4:3", "1:1", "9:16"], "16:9"), gap: pick(d.gap, GAPS, "md") };
    case "divider":
      return { style: pick(d.style, ["line", "space"], "line") };
    case "spacer":
      return { height: pick(d.height, ["sm", "md", "lg"], "md") };
  }
}

/** Fresh component for the Add Component library or a duplicate (the caller supplies the id at the creation boundary). */
export function makeComponent(type: GalleryComponentType, id: string, visible = true): GalleryComponent {
  return { id, type, visible, data: normalizeComponentData(type, {}) };
}

/** The seven standard components a new album starts with (saved designs; empty photo slots stay private). */
export function standardComponents(newId: () => string): GalleryComponent[] {
  return STANDARD_COMPONENT_TYPES.map((type) => makeComponent(type, newId(), !STARTS_HIDDEN.has(type)));
}

/** Empty album (the draft shape before the first save). `categoryId` is chosen by the administrator. */
export function emptyAlbum(categoryId: string, newId: () => string): GalleryAlbumRecord {
  return {
    title: "", slug: "", categoryId, albumDate: "", location: "", shortDescription: "", featured: false, eventId: null,
    photos: [], coverPhotoId: "", components: standardComponents(newId),
    seo: { metaTitle: "", metaDescription: "", canonical: "", robots: "index", ogImage: "" },
  };
}

/**
 * The album has ONE canonical cover. Priority: (1) the explicit Cover Image selection (the Cover Image component's photo),
 * (2) the album cover field, (3) the first album photograph, only when neither explicit value is valid. The result is
 * written to both places, so the Cover Image component, the album cover field, the listing card and the public album
 * details always show the same photograph. Pure: used by saves, publication and the editor.
 */
export function resolveCover(photos: GalleryPhoto[], coverPhotoId: string, components: GalleryComponent[]): { coverPhotoId: string; components: GalleryComponent[] } {
  const ids = new Set(photos.map((photo) => photo.id));
  const slot = components.find((component) => component.type === "cover-image");
  const slotPhoto = typeof slot?.data.photoId === "string" && ids.has(slot.data.photoId) ? slot.data.photoId : "";
  const explicit = slotPhoto || (ids.has(coverPhotoId) ? coverPhotoId : "");
  const resolvedCover = explicit || photos[0]?.id || "";
  // The Cover Image component stores only an explicit choice; "" means it follows the album cover.
  return {
    coverPhotoId: resolvedCover,
    components: components.map((component) => component.type === "cover-image" ? { ...component, data: { ...component.data, photoId: explicit } } : component),
  };
}

/**
 * Editor rule, applied after every change: whichever cover field the administrator changed wins, and both fields are set
 * to that photograph at once. Changing other photographs, the order, or the photo lists never changes the cover.
 */
export function syncAlbumCover<T extends { coverPhotoId: string; components: GalleryComponent[] }>(previous: T, next: T): T {
  const slotPhoto = (record: T) => record.components.find((component) => component.type === "cover-image")?.data.photoId ?? "";
  const coverChanged = previous.coverPhotoId !== next.coverPhotoId;
  const slotChanged = slotPhoto(previous) !== slotPhoto(next);
  if (!coverChanged && !slotChanged) return next;
  const explicit = slotChanged && slotPhoto(next) ? slotPhoto(next) : next.coverPhotoId;
  return {
    ...next,
    coverPhotoId: explicit,
    components: next.components.map((component) => component.type === "cover-image" ? { ...component, data: { ...component.data, photoId: explicit } } : component),
  };
}

/** Sanitises a validated save body into the stored album record. */
export function normalizeAlbum(input: z.infer<typeof gallerySaveSchema>): GalleryAlbumRecord {
  const photos = input.photos.map((photo) => ({
    id: photo.id, mediaId: photo.mediaId, url: photo.url, thumbUrl: photo.thumbUrl, alt: photo.alt, caption: photo.caption,
    decorative: photo.decorative, width: photo.width, height: photo.height,
  }));
  const photoIds = new Set(photos.map((photo) => photo.id));
  if (new Set(photos.map((photo) => photo.id)).size !== photos.length) throw new Error("Duplicate photo identifiers");
  const components = input.components.map((component) => ({
    id: component.id, type: component.type, visible: component.visible,
    data: sanitizeReferences(normalizeComponentData(component.type, component.data), photoIds),
  }));
  if (new Set(components.map((component) => component.id)).size !== components.length) throw new Error("Duplicate component identifiers");
  // Component text limits: short-description is capped at 400 chars; paragraph at 10000.
  for (const component of components) {
    const text = String(component.data.text ?? "");
    if (component.type === "short-description" && text.length > 400) {
      throw new Error(`Short description exceeds 400 characters (${text.length} provided). Use the Paragraph component for longer text.`);
    }
    if (component.type === "paragraph" && text.length > 10000) {
      throw new Error(`Paragraph text exceeds 10000 characters (${text.length} provided).`);
    }
  }
  const resolved = resolveCover(photos, input.coverPhotoId, components);
  const coverPhotoId = resolved.coverPhotoId;
  return {
    title: input.title.trim(), slug: input.slug.trim(), categoryId: input.categoryId, albumDate: input.albumDate,
    location: input.location.trim(), shortDescription: input.shortDescription.trim(), featured: input.featured, eventId: input.eventId ?? null,
    photos, coverPhotoId, components: resolved.components, seo: input.seo,
  };
}

/** Photo references that point at photos no longer in the album are dropped (never silently re-linked). */
function sanitizeReferences(data: Record<string, unknown>, photoIds: Set<string>): Record<string, unknown> {
  const next = { ...data };
  for (const key of ["photoId"] as const) if (typeof next[key] === "string" && next[key] !== "" && !photoIds.has(next[key] as string)) next[key] = "";
  if (Array.isArray(next.photoIds)) next.photoIds = (next.photoIds as string[]).filter((id) => photoIds.has(id));
  return next;
}

/** Photo resolution for rendering: the photo object for a reference, or null when it is missing. */
export function findPhoto(album: Pick<GalleryAlbumRecord, "photos">, id: string): GalleryPhoto | null {
  return album.photos.find((photo) => photo.id === id) ?? null;
}

/** Number of photographs that a published or draft album holds (library size). */
export const photoCountOf = (album: Pick<GalleryAlbumRecord, "photos">) => album.photos.length;

/** Reads a stored JSON record defensively (the database is the source; a malformed row must not crash a page). */
export function readAlbumRecord(value: unknown): GalleryAlbumRecord | null {
  if (!value || typeof value !== "object") return null;
  const parsed = gallerySaveSchema.safeParse({
    ...(value as Record<string, unknown>),
  });
  if (parsed.success) return normalizeAlbum(parsed.data);
  return null;
}

/** Validates an album save body; the caller then supplies the normalised record to the database layer. */
export function parseAlbumInput(body: unknown) {
  return gallerySaveSchema.safeParse(body);
}

export function issueList(error: z.ZodError) {
  return error.issues.map((issue) => ({ path: issue.path.map(String), message: issue.message }));
}

/** Publication needs a title, a slug, a category and at least one visible photograph in a visible component. */
export function publishProblems(record: GalleryAlbumRecord): Array<{ path: string[]; message: string }> {
  const problems: Array<{ path: string[]; message: string }> = [];
  if (!record.title) problems.push({ path: ["title"], message: "Album title is required" });
  if (!isSlug(record.slug)) problems.push({ path: ["slug"], message: "Use lowercase letters, numbers and hyphens for the web address" });
  if (!record.categoryId) problems.push({ path: ["categoryId"], message: "Choose a category" });
  if (record.photos.length === 0) problems.push({ path: ["photos"], message: "Upload at least one photograph before publishing" });
  return problems;
}
