/**
 * Editable fields of every Event component and of the Event Details and SEO panels. The keys are exactly the keys the
 * renderer reads (components/events/EventDetails.tsx and the shared Blog renderer). `target: "event"` fields write to
 * the event record itself (single source of truth), so a date, venue or contact entered once feeds every component.
 */
import { EVENT_TIMEZONES } from "@/lib/cms/events/dates";
import type { EventBlockType } from "@/lib/cms/events/blocks";
import { size, type ImageSizeGuide } from "@/lib/cms/image-guidance";

export type FieldKind = "text" | "textarea" | "number" | "select" | "toggle" | "media" | "url" | "datetime" | "repeat" | "list" | "imageGrid" | "videos";

export type FieldSpec = {
  key: string;
  label: string;
  kind: FieldKind;
  /** "event": the value lives in the event record (dot path). Default: the component's content. */
  target?: "event";
  options?: ReadonlyArray<{ value: string; label: string }>;
  hint?: string;
  /** media fields: recommended upload size (lib/cms/image-guidance.ts) */
  size?: ImageSizeGuide;
  min?: number;
  max?: number;
  /** Repeatable items: their fields (keys are relative to the item). */
  item?: FieldSpec[];
  addLabel?: string;
  placeholder?: string;
  /** Media Library folder for images. */
  folder?: string;
};

const ev = (spec: FieldSpec): FieldSpec => ({ ...spec, target: "event" });
const heading = (label = "Heading"): FieldSpec => ({ key: "heading", label, kind: "text" });
const items = (label: string, addLabel = "Add item"): FieldSpec => ({ key: "items", label, kind: "list", addLabel });
const repeat = (key: string, label: string, addLabel: string, item: FieldSpec[]): FieldSpec => ({ key, label, kind: "repeat", addLabel, item });
const EVENT_IMAGE_FOLDER = "/events/";

export const EVENT_MODES = [{ value: "offline", label: "In person" }, { value: "online", label: "Online" }, { value: "hybrid", label: "Online and in person" }];
export const LIFECYCLE_OVERRIDES = [{ value: "none", label: "Automatic (from the dates)" }, { value: "cancelled", label: "Cancelled" }, { value: "postponed", label: "Postponed" }];
export const ENTRY_TYPES = [{ value: "free", label: "Free entry" }, { value: "paid", label: "Paid entry" }];

/** Settings of each Event component (content keys) and the record fields it edits. */
export const COMPONENT_FIELDS: Record<EventBlockType, FieldSpec[]> = {
  "event-hero": [
    { key: "overlay", label: "Image darkness (%)", kind: "number", min: 0, max: 80 },
    { key: "align", label: "Text alignment", kind: "select", options: [{ value: "left", label: "Left" }, { value: "center", label: "Centred" }] },
    { key: "primaryButton", label: "Primary button label", kind: "text" },
    { key: "secondaryButton", label: "Secondary button label", kind: "text" },
  ],
  "event-quick-info": [],
  "event-overview": [heading(), { key: "text", label: "Overview text", kind: "textarea" }, { key: "image", label: "Image", kind: "media", folder: EVENT_IMAGE_FOLDER, size: size(1406, 1054) }, { key: "imageAlt", label: "Image alternative text", kind: "text" }, { key: "alignImage", label: "Image position", kind: "select", options: [{ value: "right", label: "Right" }, { value: "left", label: "Left" }] }],
  "event-highlights": [heading("Highlights heading"), items("Highlights (one per item)", "Add highlight")],
  "event-why-attend": [heading("Heading"), items("Reasons to attend (one per item)", "Add reason")],
  "event-who-should-attend": [heading("Heading"), items("Audience (one per item)", "Add audience")],
  "event-agenda": [heading("Heading"), repeat("sessions", "Agenda sessions", "Add session", [
    { key: "time", label: "Time", kind: "text", placeholder: "10:00 AM – 11:00 AM" }, { key: "title", label: "Session title", kind: "text" }, { key: "text", label: "Description", kind: "textarea" },
  ])],
  "event-speakers": [heading("Heading"), repeat("speakers", "Speakers", "Add speaker", [
    { key: "name", label: "Name", kind: "text" }, { key: "role", label: "Role or designation", kind: "text" }, { key: "image", label: "Photo", kind: "media", folder: EVENT_IMAGE_FOLDER, size: size(128, 128) }, { key: "bio", label: "Short bio", kind: "textarea" },
  ])],
  "event-universities": [heading("Heading"), repeat("items", "Participating universities", "Add university", [
    { key: "name", label: "University name", kind: "text" }, { key: "note", label: "Note (optional)", kind: "text" },
  ])],
  "event-countries": [heading("Heading"), repeat("items", "Participating countries", "Add country", [
    { key: "name", label: "Country", kind: "text" }, { key: "note", label: "Note (optional)", kind: "text" },
  ])],
  "event-services": [heading("Heading"), repeat("items", "Services", "Add service", [
    { key: "title", label: "Service", kind: "text" }, { key: "text", label: "Description", kind: "textarea" },
  ])],
  "event-venue": [heading("Heading")],
  "event-countdown": [],
  "event-gallery": [repeat("images", "Gallery images", "Add image", [
    { key: "image", label: "Image", kind: "media", folder: EVENT_IMAGE_FOLDER, size: size(726, 544) }, { key: "alt", label: "Alternative text", kind: "text" }, { key: "caption", label: "Caption", kind: "text" },
  ])],
  "event-image-grid": [{ key: "grid", label: "Image grid", kind: "imageGrid" }],
  "event-videos": [{ key: "videos", label: "YouTube videos", kind: "videos" }],
  "registration-cta": [heading("Heading"), { key: "text", label: "Text", kind: "textarea" }, { key: "buttonLabel", label: "Button label", kind: "text" }],
  "event-registration-form": [
    ev({ key: "registration.heading", label: "Form heading", kind: "text" }),
    ev({ key: "registration.description", label: "Form introduction", kind: "textarea" }),
    ev({ key: "registration.buttonLabel", label: "Submit button label", kind: "text" }),
    ev({ key: "registration.requireCourseInterest", label: "Course of interest is required", kind: "toggle" }),
    ev({ key: "registration.requireMessage", label: "Message is required", kind: "toggle" }),
    ev({ key: "registration.successMessage", label: "Message after registration", kind: "text" }),
    ev({ key: "registration.privacyNote", label: "Consent wording", kind: "textarea", hint: "Leave empty for the standard wording." }),
    ev({ key: "registrationOpen", label: "Registration open", kind: "toggle" }),
  ],
  "event-fees": [heading("Heading"),
    ev({ key: "entryType", label: "Entry", kind: "select", options: ENTRY_TYPES }),
    ev({ key: "entryFee", label: "Entry fee (amount)", kind: "number", min: 0, max: 10000000 }),
    ev({ key: "currency", label: "Currency", kind: "text", placeholder: "INR" }),
    ev({ key: "entryDescription", label: "Entry details", kind: "textarea" }),
    ev({ key: "includedServices", label: "What is included", kind: "list", addLabel: "Add item" }),
  ],
  "event-brochures": [heading("Heading"), repeat("documents", "Brochures and files", "Add file", [
    { key: "title", label: "Title", kind: "text" }, { key: "fileUrl", label: "File link", kind: "url", hint: "A Media Library PDF or an https link." },
  ])],
  "event-testimonials": [heading("Heading"), repeat("testimonials", "Testimonials", "Add testimonial", [
    { key: "quote", label: "Quotation", kind: "textarea" }, { key: "name", label: "Name", kind: "text" }, { key: "role", label: "Role or course", kind: "text" },
  ])],
  "event-faq": [heading("Heading"), repeat("panels", "Questions", "Add question", [
    { key: "heading", label: "Question", kind: "text" }, { key: "text", label: "Answer", kind: "textarea" },
  ])],
  "event-contact": [heading("Heading"),
    ev({ key: "contact.person", label: "Contact person", kind: "text" }),
    ev({ key: "contact.phone", label: "Phone", kind: "text" }),
    ev({ key: "contact.email", label: "Email", kind: "text" }),
    ev({ key: "contact.whatsapp", label: "WhatsApp", kind: "text" }),
    ev({ key: "contact.officeAddress", label: "Office address", kind: "textarea" }),
    ev({ key: "contact.workingHours", label: "Working hours", kind: "text" }),
  ],
  "related-events": [heading("Heading"), { key: "size", label: "Number of events", kind: "number", min: 1, max: 6 }],
  "social-share": [],
};

/** Event Details panel (event record). */
export const EVENT_DETAILS_FIELDS: FieldSpec[] = [
  ev({ key: "title", label: "Event title", kind: "text" }),
  ev({ key: "slug", label: "Web address (slug)", kind: "text", hint: "Lowercase letters, numbers and hyphens. Changing it after publication redirects the old address." }),
  ev({ key: "subtitle", label: "Subtitle", kind: "text" }),
  ev({ key: "category", label: "Category", kind: "text" }),
  ev({ key: "shortDescription", label: "Short description", kind: "textarea" }),
  ev({ key: "featuredImage", label: "Featured image", kind: "media", folder: EVENT_IMAGE_FOLDER }),
  ev({ key: "featuredImageAlt", label: "Featured image alternative text", kind: "text" }),
  ev({ key: "featuredImageCaption", label: "Featured image caption", kind: "text" }),
  ev({ key: "eventMode", label: "Event mode", kind: "select", options: EVENT_MODES }),
  ev({ key: "lifecycleOverride", label: "Event status override", kind: "select", options: LIFECYCLE_OVERRIDES }),
  ev({ key: "registrationOpen", label: "Registration open", kind: "toggle" }),
  ev({ key: "organizer", label: "Organiser", kind: "text" }),
];
export const EVENT_VENUE_FIELDS: FieldSpec[] = [
  ev({ key: "venueName", label: "Venue name", kind: "text" }),
  ev({ key: "venueAddress", label: "Full venue address", kind: "textarea" }),
  ev({ key: "city", label: "City", kind: "text" }),
  ev({ key: "state", label: "State", kind: "text" }),
  ev({ key: "country", label: "Country", kind: "text" }),
  ev({ key: "postalCode", label: "Postal code", kind: "text" }),
  ev({ key: "mapUrl", label: "Map link", kind: "url" }),
];
export const EVENT_TIME_FIELDS: FieldSpec[] = [
  ev({ key: "startAt", label: "Starts", kind: "datetime" }),
  ev({ key: "endAt", label: "Ends", kind: "datetime" }),
  ev({ key: "timezone", label: "Timezone", kind: "select", options: EVENT_TIMEZONES.map((zone) => ({ value: zone.value, label: zone.label })) }),
];
export const EVENT_SEO_FIELDS: FieldSpec[] = [
  ev({ key: "seo.title", label: "Meta title", kind: "text", hint: "Leave empty to use the event title." }),
  ev({ key: "seo.description", label: "Meta description", kind: "textarea" }),
  ev({ key: "seo.primaryKeyword", label: "Primary keyword", kind: "text" }),
  ev({ key: "seo.secondaryKeywords", label: "Secondary keywords", kind: "list", addLabel: "Add keyword" }),
  ev({ key: "seo.canonical", label: "Canonical URL", kind: "url", hint: "Leave empty to use the event's own address." }),
  ev({ key: "seo.robotsIndex", label: "Allow search engines to index", kind: "toggle" }),
  ev({ key: "seo.robotsFollow", label: "Allow search engines to follow links", kind: "toggle" }),
  ev({ key: "seo.ogTitle", label: "Social share title", kind: "text" }),
  ev({ key: "seo.ogDescription", label: "Social share description", kind: "textarea" }),
  ev({ key: "seo.ogImage", label: "Social share image", kind: "media", folder: EVENT_IMAGE_FOLDER }),
];

/** Reads a dot path from an object. */
export function readPath(source: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((value, key) => (value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined), source);
}

/** Returns a copy of `source` with `path` set (objects along the path are copied; the original is never mutated). */
export function writePath<T extends Record<string, unknown>>(source: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split(".");
  if (!rest.length) return { ...source, [head]: value };
  const child = (source[head] && typeof source[head] === "object" ? source[head] : {}) as Record<string, unknown>;
  return { ...source, [head]: writePath(child, rest.join("."), value) };
}
