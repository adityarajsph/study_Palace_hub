/**
 * Homepage CMS data model (pure; client- and server-safe).
 *
 * The homepage is an ordered list of component instances `{ id, type, visible, data }`. `data`
 * holds the component's editable fields (see lib/cms/homepage/fields/*). Images are strings; ""
 * keeps the component's original image. Rows that came from the original content carry `_origin`
 * (their index in the component's DEFAULT_CONTENT list) so "keep original image" still resolves
 * correctly after rows are reordered or duplicated.
 */
import { z } from "zod";
import type { HomeField, HomeLinkKind } from "@/lib/cms/homepage-fields";
import { isYouTubeLink } from "@/lib/cms/youtube";
import { isSafeCountryImage, richContentDocumentSchema } from "@/lib/cms/validation";

// This module also runs in the browser, where the CSP forbids eval: skip Zod's `Function("")` probe (and the CSP
// violation report it causes) and use its non-compiled parser. Same validation results; Zod's global setting.
z.config({ jitless: true });

export const HOMEPAGE_SLUG = "__homepage";
/** The shared site footer (Global Components > Footer); post slugs cannot contain "_", so neither slug can collide. */
export const FOOTER_SLUG = "__footer";
/** The shared site navbar (Global Components > Navbar). */
export const NAVBAR_SLUG = "__navbar";
export type HomeSection = { id: string; type: string; visible: boolean; data: Record<string, unknown> };
export type HomeSnapshot = { status: "draft" | "published"; sections: HomeSection[] };

/** Link destinations admins may enter: site paths, in-page anchors, https, mailto and tel (or the subset in `allow`). */
export function isSafeHomeLink(value: string, allow?: readonly HomeLinkKind[]): boolean {
  if (value === "") return true;
  const allowed = (kind: HomeLinkKind) => !allow || allow.includes(kind);
  if (/[\u0000-\u001f\\]/.test(value)) return false;
  if (value.startsWith("/")) return allowed("path") && !value.startsWith("//");
  if (/^#[A-Za-z][\w-]{0,119}$/.test(value)) return allowed("anchor");
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(value)) return allowed("mailto");
  if (/^tel:\+?[0-9 ()-]{3,30}$/i.test(value)) return allowed("tel");
  try {
    const url = new URL(value);
    return allowed("https") && url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

const LINK_KIND_NAMES: Record<HomeLinkKind, string> = { path: "a site path (/contact-us)", anchor: "#anchor", https: "https://", mailto: "mailto:", tel: "tel:" };
/** Human description of the accepted link kinds, e.g. "Use a site path (/contact-us), https:// or mailto: link". */
export function linkRule(allow?: readonly HomeLinkKind[]): string {
  const names = (allow ?? (Object.keys(LINK_KIND_NAMES) as HomeLinkKind[])).map((kind) => LINK_KIND_NAMES[kind]);
  return `Use ${names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}` : names[0]} link`;
}

/** URL segment: lowercase letters, digits and single hyphens (e.g. "mbbs-in-russia"). */
export const isSlug = (value: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 120;

/**
 * Downloadable document link: "" (none), a site path to a .pdf under public/ or the Media Library
 * (never an app route, API or build asset), or an https:// URL without credentials.
 */
export function isSafeDocumentUrl(value: string): boolean {
  if (value === "") return true;
  if (/[\u0000-\u001f\\\s]/.test(value)) return false;
  if (value.startsWith("/")) return /^\/(?!api\/|_next\/|admin\/)[A-Za-z0-9._~/-]+\.pdf$/i.test(value) && !value.includes("..") && !value.startsWith("//");
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function zodForField(field: HomeField): z.ZodTypeAny {
  switch (field.kind) {
    case "text": return z.string().max(500);
    case "textarea": return z.string().max(10_000);
    case "legacy": return z.unknown();
    case "url": return z.string().trim().max(1_000).refine((value) => isSafeHomeLink(value, field.allow), linkRule(field.allow));
    case "youtube": return z.string().trim().max(1_000).refine(isYouTubeLink, "Use a YouTube video link (youtube.com/watch?v=…, youtu.be/…, /embed/… or /shorts/…)");
    case "image": return z.string().trim().max(1_000).refine((value) => value === "" || isSafeCountryImage(value), "Choose an image from the Media Library");
    case "number": return z.number().finite().min(-1_000_000).max(1_000_000);
    case "boolean": return z.boolean();
    case "richtext": return richContentDocumentSchema;
    case "select": return z.string().refine((value) => field.options.some((option) => option.value === value), "Choose one of the listed options");
    case "strings": return z.array(z.string().max(2_000)).max(field.maxItems ?? 60);
    case "slug": return z.string().trim().max(120).refine((value) => value === "" || isSlug(value), "Use lowercase letters, numbers and hyphens (e.g. study-mbbs-in-russia)");
    case "blog-articles": return z.object({
      order: z.array(z.string().max(160).refine(isSlug, "Use article slugs")).max(200),
      featuredSlug: z.string().max(160).refine((value) => value === "" || isSlug(value), "Use an article slug"),
    }).strict();
    case "file": return z.string().trim().max(1_000).refine(isSafeDocumentUrl, "Upload a PDF to the Media Library, or use a site path to a .pdf or an https:// link");
    case "rows": {
      const slugKeys = field.fields.filter((child) => child.kind === "slug").map((child) => child.key);
      return z.array(schemaForFields(field.fields, true, field.itemLabel)).max(field.maxItems ?? 60).superRefine((rows, context) => {
        for (const key of slugKeys) {
          const seen = new Set<string>();
          rows.forEach((row, index) => {
            const value = (row as Record<string, unknown>)[key];
            if (typeof value !== "string" || value === "") return;
            if (seen.has(value)) context.addIssue({ code: "custom", path: [index, key], message: `“${value}” is already used by another ${field.itemLabel.toLowerCase()}` });
            seen.add(value);
          });
        }
      });
    }
  }
}

/** An empty rich text document (one empty paragraph). */
export const EMPTY_RICH_DOCUMENT = { type: "doc", content: [{ type: "paragraph" }] };

/** Strict object schema for a component's editable fields (unknown keys are rejected). */
export function schemaForFields(fields: HomeField[], row = false, rowLabel?: string) {
  const shape: Record<string, z.ZodTypeAny> = Object.fromEntries(fields.map((field) => [field.key, zodForField(field).optional()]));
  if (row) {
    shape._origin = z.number().int().min(0).max(1_000).optional();
    if (rowLabel?.toLowerCase() === "event") shape._id = z.uuid().optional();
  }
  return z.object(shape).strict();
}

/** Remove unknown keys from component data (backward compatibility for schema changes). */
export function normalizeComponentData(fields: HomeField[], data: Record<string, unknown>, row = false): Record<string, unknown> {
  const allowedKeys = new Set(fields.map((f) => f.key));
  if (row) {
    allowedKeys.add("_origin");
    allowedKeys.add("_id");
  }
  const normalized: Record<string, unknown> = {};
  for (const key of allowedKeys) {
    if (key in data) normalized[key] = data[key];
  }
  return normalized;
}

type StaticLike = { src: string };
const isStaticImage = (value: unknown): value is StaticLike => typeof value === "object" && value !== null && typeof (value as StaticLike).src === "string";

/** Original content -> editable data: images become "" (= keep original), rows get `_origin`. */
export function editableFromDefaults(fields: HomeField[], defaults: Record<string, unknown>): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const field of fields) {
    const value = defaults[field.key];
    // Catalogue-backed rows stay absent (= the live catalogue) until the editor loads them.
    if (field.kind === "rows" && field.source && !(field.key in defaults)) continue;
    // Original images that are not storable sources (static imports, build-asset URLs) stay "" =
    // "keep the original image", which propsFromData resolves back to the original.
    if (field.kind === "image") data[field.key] = typeof value === "string" && isSafeCountryImage(value) ? value : "";
    // "#" was the original placeholder for "no destination": it loads as an empty link.
    else if ((field.kind === "url" || field.kind === "file") && value === "#") data[field.key] = "";
    else if (field.kind === "rows") data[field.key] = Array.isArray(value) ? value.map((row, index) => ({ ...editableFromDefaults(field.fields, (row ?? {}) as Record<string, unknown>), _origin: index })) : [];
    else if (field.kind === "strings") data[field.key] = Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
    else if (field.kind === "number") data[field.key] = typeof value === "number" ? value : 0;
    else if (field.kind === "boolean") data[field.key] = Boolean(value);
    else if (field.kind === "richtext") data[field.key] = value && typeof value === "object" && !Array.isArray(value) ? value : EMPTY_RICH_DOCUMENT;
    else if (field.kind === "blog-articles") { const record = (value && typeof value === "object" ? value : {}) as Record<string, unknown>; data[field.key] = { order: Array.isArray(record.order) ? record.order.filter((slug) => typeof slug === "string") : [], featuredSlug: typeof record.featuredSlug === "string" ? record.featuredSlug : "" }; }
    else if (field.kind === "select") data[field.key] = typeof value === "string" && field.options.some((option) => option.value === value) ? value : field.options[0]?.value ?? "";
    else data[field.key] = typeof value === "string" ? value : "";
  }
  return data;
}

/**
 * Editable data -> component props: empty images resolve to the original image (by `_origin` for
 * rows), `_origin` is removed, and keys absent from the data keep the component's own default.
 */
export function propsFromData(fields: HomeField[], data: Record<string, unknown>, defaults: Record<string, unknown>): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  for (const field of fields) {
    if (!(field.key in data)) continue;
    const value = data[field.key];
    if (field.kind === "image") {
      const original = defaults[field.key];
      props[field.key] = typeof value === "string" && value.trim() ? value.trim() : original;
    } else if (field.kind === "rows" && Array.isArray(value)) {
      const originals = Array.isArray(defaults[field.key]) ? defaults[field.key] as Array<Record<string, unknown>> : [];
      props[field.key] = value.map((row) => {
        const record = (row ?? {}) as Record<string, unknown>;
        const origin = typeof record._origin === "number" ? originals[record._origin] ?? {} : {};
        return { ...origin, ...propsFromData(field.fields, record, origin) };
      });
    } else if (field.kind !== "legacy") props[field.key] = value; // legacy = kept as stored, never passed to a component
  }
  return props;
}

/** URL of an original image for previews in the editor (static imports expose `.src`). */
export function previewSrc(value: unknown): string {
  if (typeof value === "string") return value;
  return isStaticImage(value) ? value.src : "";
}
