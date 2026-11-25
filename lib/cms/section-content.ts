/**
 * Shared rules for "does this page component have content?", used by the public university
 * renderer, the builder's editor preview and its component counts. Dependency-free so it can run
 * on the server, in the browser and in tests.
 */
export type SectionLike = { type: string; visible: boolean; data: Record<string, unknown> };

/** True when a value holds no authored content (only empty strings, empty lists or empty objects). */
export function isEmptySectionData(value: unknown): boolean {
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.every(isEmptySectionData);
  if (value && typeof value === "object") return Object.values(value).every(isEmptySectionData);
  return typeof value !== "number";
}

/**
 * Components that render something meaningful without page-specific content: the Hero falls back
 * to the university record (name, description, featured image) and Free Counselling shows the
 * site's standard form.
 */
export const SELF_FILLING_SECTION_TYPES: ReadonlySet<string> = new Set(["hero", "free-counselling"]);

export function sectionHasContent(section: Pick<SectionLike, "type" | "data">): boolean {
  return SELF_FILLING_SECTION_TYPES.has(section.type) || !isEmptySectionData(section.data);
}

export type SectionDisplayState = "content" | "empty" | "hidden";

/**
 * How a component appears: "hidden" (switched off), "empty" (visible but nothing to show yet) or
 * "content". Pages built on the original designs (`clearDefaults === false`) render the design's
 * default copy for missing fields, so they are never "empty".
 */
export function sectionDisplayState(section: SectionLike, clearDefaults: boolean, noDefaultTypes?: ReadonlySet<string>): SectionDisplayState {
  if (!section.visible) return "hidden";
  // `noDefaultTypes`: components whose design defaults are empty for this university (another
  // university's sample facts are never shown), so without authored content they are empty too.
  const usesDefaults = !clearDefaults && !noDefaultTypes?.has(section.type);
  return !usesDefaults && !sectionHasContent(section) ? "empty" : "content";
}

/** Total / visible / hidden / empty counts, calculated from the actual section list. */
export function countSections(sections: SectionLike[], clearDefaults: boolean, noDefaultTypes?: ReadonlySet<string>) {
  const states = sections.map((section) => sectionDisplayState(section, clearDefaults, noDefaultTypes));
  return {
    total: sections.length,
    visible: sections.filter((section) => section.visible).length,
    hidden: states.filter((state) => state === "hidden").length,
    empty: states.filter((state) => state === "empty").length,
    /** Components a visitor actually sees. */
    published: states.filter((state) => state === "content").length,
  };
}
