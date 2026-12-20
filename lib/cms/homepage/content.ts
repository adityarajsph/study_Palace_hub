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

// Defined in the Zod-free props module (used by public client renderers); re-exported for existing importers.
export { EMPTY_RICH_DOCUMENT, editableFromDefaults, propsFromData } from "@/lib/cms/homepage/props";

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

/** URL of an original image for previews in the editor (static imports expose `.src`). */
export function previewSrc(value: unknown): string {
  if (typeof value === "string") return value;
  return isStaticImage(value) ? value.src : "";
}
