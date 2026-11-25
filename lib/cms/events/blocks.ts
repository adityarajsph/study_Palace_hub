/**
 * Event block catalogue shared by validation, the editor and the renderer, mirroring lib/cms/blogs/blocks.ts.
 * The 25 EVENT components are listed first (the standard saved Event Details design); every general-purpose
 * component reuses the existing Blog block types (heading, gallery, video, FAQ, …) so the same implementations
 * render them and no duplicate component versions exist.
 */
import { BLOCK_LABELS, BLOG_BLOCK_TYPES, makeBlock } from "@/lib/cms/blogs/blocks";

export const EVENT_BLOCK_TYPES = [
  "event-hero", "event-quick-info", "event-overview", "event-highlights", "event-why-attend",
  "event-who-should-attend", "event-agenda", "event-speakers", "event-universities", "event-countries",
  "event-services", "event-venue", "event-countdown", "event-gallery", "event-image-grid",
  "event-videos", "registration-cta", "event-registration-form", "event-fees", "event-brochures",
  "event-testimonials", "event-faq", "event-contact", "related-events", "social-share",
] as const;

export type EventBlockType = (typeof EVENT_BLOCK_TYPES)[number];

/** The standard saved design, in rendering order (loaded for every new event). */
export const DEFAULT_EVENT_DESIGN: EventBlockType[] = [
  "event-hero", "event-quick-info", "event-countdown", "event-overview", "event-highlights",
  "event-why-attend", "event-who-should-attend", "event-agenda", "event-speakers", "event-universities",
  "event-countries", "event-services", "event-venue", "event-gallery", "event-image-grid", "event-videos",
  "event-fees", "registration-cta", "event-registration-form", "event-brochures", "event-testimonials",
  "event-faq", "event-contact", "related-events", "social-share",
];

/** Layout containers keep the same behaviour as the Blog builder (one nesting level). */
export const LAYOUT_BLOCK_TYPES = new Set<string>(["section", "container", "two-columns", "three-columns", "grid"]);
export const MAX_CHILD_BLOCKS = 24;

export const EVENT_BLOCK_LABELS: Record<string, string> = {
  "event-hero": "Event hero banner", "event-quick-info": "Event quick information", "event-overview": "Event overview",
  "event-highlights": "Key event highlights", "event-why-attend": "Why attend this event", "event-who-should-attend": "Who should attend",
  "event-agenda": "Event agenda and schedule", "event-speakers": "Speakers and experts", "event-universities": "Participating universities",
  "event-countries": "Participating countries", "event-services": "Admission and counselling services", "event-venue": "Event venue and location",
  "event-countdown": "Event countdown timer", "event-gallery": "Event image gallery", "event-image-grid": "Event image grid",
  "event-videos": "YouTube video embed", "registration-cta": "Registration CTA", "event-registration-form": "Event registration form",
  "event-fees": "Event fees or entry details", "event-brochures": "Event brochure and downloads", "event-testimonials": "Student testimonials",
  "event-faq": "Frequently asked questions", "event-contact": "Event contact information", "related-events": "Related and upcoming events",
  "social-share": "Social sharing",
};

/** Label of any block type an event may contain (Event components first, then the shared general components). */
export function blockLabel(type: string): string {
  return EVENT_BLOCK_LABELS[type] ?? BLOCK_LABELS[type] ?? type;
}

/** Add-component categories: the standard Event components, then the shared general components. */
export const EVENT_BLOCK_CATEGORIES: ReadonlyArray<{ title: string; types: readonly string[] }> = [
  { title: "Event components", types: EVENT_BLOCK_TYPES },
];

const DEFAULTS: Record<string, Record<string, unknown>> = {
  "event-hero": { overlay: 55, align: "center", primaryButton: "Register now", secondaryButton: "Contact us" },
  "event-quick-info": {},
  "event-overview": { alignImage: "right" },
  "event-highlights": { items: [] },
  "event-why-attend": { items: [] },
  "event-who-should-attend": { items: [] },
  "event-agenda": { sessions: [] },
  "event-speakers": { speakers: [] },
  "event-universities": { universities: [] },
  "event-countries": { countries: [] },
  "event-services": { items: [] },
  "event-venue": {},
  "event-countdown": {},
  "event-gallery": { images: [], columns: 3 },
  "event-image-grid": { images: [], arrangement: "auto", aspect: "4:3", fit: "cover", radius: 16, gap: 16 },
  "event-videos": { videos: [], aspect: "16:9", align: "center", videoSize: "medium", autoplay: false, mute: false, loop: false, controls: true, fullscreen: true },
  "registration-cta": { buttonLabel: "Register now" },
  "event-registration-form": { requireCourseInterest: false, requireMessage: false },
  "event-fees": { included: [] },
  "event-brochures": { documents: [] },
  "event-testimonials": { testimonials: [] },
  "event-faq": { panels: [] },
  "event-contact": {},
  "related-events": { size: 3, sameCity: false, sameCategory: false, upcomingOnly: true },
  "social-share": {},
};

/**
 * One empty block of `type`. The general block types reuse the Blog defaults (makeBlock) so both builders
 * create identical structures.
 */
export function makeEventBlock(type: string): { id: string; type: string; content: Record<string, unknown>; style: Record<string, unknown>; responsive: Record<string, unknown>; visible: boolean; children?: never[] } {
  if (!EVENT_BLOCK_TYPES.includes(type as EventBlockType)) return makeBlock(type);
  const block = {
    id: crypto.randomUUID(), type,
    content: { heading: "", text: "", image: "", imageAlt: "", caption: "", buttonText: "", buttonUrl: "", ...(DEFAULTS[type] ?? {}) },
    style: {}, responsive: {}, visible: true,
  };
  return LAYOUT_BLOCK_TYPES.has(type) ? { ...block, children: [] } : block;
}

/** All block types an event may contain (Event components + every shared general component). */
export const ALL_EVENT_BLOCK_TYPES: readonly string[] = [...EVENT_BLOCK_TYPES, ...BLOG_BLOCK_TYPES];
