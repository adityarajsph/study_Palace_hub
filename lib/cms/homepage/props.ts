/**
 * CMS data -> component props for the public homepage/site-page renderers (pure, Zod-free: these run in client
 * components, and lib/cms/homepage/content.ts — which re-exports them — would pull Zod into the browser bundle).
 */
import type { HomeField } from "@/lib/cms/homepage-fields";
import { isSafeCountryImage } from "@/lib/cms/safe-image";

/** An empty rich text document (one empty paragraph). */
export const EMPTY_RICH_DOCUMENT = { type: "doc", content: [{ type: "paragraph" }] };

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
