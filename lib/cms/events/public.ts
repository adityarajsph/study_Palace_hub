/**
 * The shared event record shape (draft AND published revisions) and the conversion to the public card /
 * page view. Pure module: used by the editor, the server routes and the public pages, so the preview is
 * always the published rendering.
 */
import { DEFAULT_EVENT_TIMEZONE, cardDateParts, eventLifecycle, formatEventTime } from "@/lib/cms/events/dates";

export type EventBlock = { id: string; type: string; content: Record<string, unknown>; style: Record<string, unknown>; responsive: Record<string, unknown>; visible: boolean; children?: EventBlock[] };

export type EventSeoSettings = {
  title: string; description: string; canonical: string; primaryKeyword: string; secondaryKeywords: string[];
  robotsIndex: boolean; robotsFollow: boolean;
  ogTitle: string; ogDescription: string; ogImage: string;
};

export type EventRegistrationSettings = {
  heading: string; description: string; buttonLabel: string;
  requireCourseInterest: boolean; requireMessage: boolean;
  successMessage: string; privacyNote: string;
};

export type EventRecord = {
  title: string; slug: string; subtitle: string; category: string; shortDescription: string;
  city: string; state: string; country: string;
  venueName: string; venueAddress: string; postalCode: string; mapUrl: string;
  /** ISO timestamps with offset (absolute); "" when not set yet. */
  startAt: string; endAt: string; timezone: string;
  featuredImage: string; featuredImageAlt: string; featuredImageCaption: string;
  eventMode: "offline" | "online" | "hybrid";
  entryType: "free" | "paid"; entryFee: number; currency: string; entryDescription: string; includedServices: string[];
  registrationOpen: boolean; registration: EventRegistrationSettings;
  organizer: string;
  contact: { person: string; phone: string; email: string; whatsapp: string; officeAddress: string; workingHours: string };
  lifecycleOverride: "none" | "cancelled" | "postponed";
  /** Participating universities reference EXISTING university records (ids), never copies. */
  universityIds: string[];
  seo: EventSeoSettings;
  components: EventBlock[];
};

export const DEFAULT_REGISTRATION: EventRegistrationSettings = {
  heading: "Register for this event", description: "", buttonLabel: "Register now",
  requireCourseInterest: false, requireMessage: false, successMessage: "", privacyNote: "",
};

/** The empty shell every new event starts from (no factual content — the admin fills everything in). */
export const emptyEvent = (): EventRecord => ({
  title: "", slug: "", subtitle: "", category: "", shortDescription: "",
  city: "", state: "", country: "India",
  venueName: "", venueAddress: "", postalCode: "", mapUrl: "",
  startAt: "", endAt: "", timezone: DEFAULT_EVENT_TIMEZONE,
  featuredImage: "", featuredImageAlt: "", featuredImageCaption: "",
  eventMode: "offline",
  entryType: "free", entryFee: 0, currency: "INR", entryDescription: "", includedServices: [],
  registrationOpen: true, registration: { ...DEFAULT_REGISTRATION },
  organizer: "Study Palace Hub",
  contact: { person: "", phone: "", email: "", whatsapp: "", officeAddress: "", workingHours: "" },
  lifecycleOverride: "none",
  universityIds: [],
  seo: { title: "", description: "", canonical: "", primaryKeyword: "", secondaryKeywords: [], robotsIndex: true, robotsFollow: true, ogTitle: "", ogDescription: "", ogImage: "" },
  components: [],
});

const string = (value: unknown) => typeof value === "string" ? value : "";
const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : 0;
const array = (value: unknown) => Array.isArray(value) ? value : [];

/** Normalises a stored draft/published JSON into a complete EventRecord (older drafts keep working). */
export function normalizeEvent(value: unknown): EventRecord {
  const row = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const base = emptyEvent();
  const contact = (row.contact && typeof row.contact === "object" ? row.contact : {}) as Record<string, unknown>;
  const registration = (row.registration && typeof row.registration === "object" ? row.registration : {}) as Record<string, unknown>;
  const seo = (row.seo && typeof row.seo === "object" ? row.seo : {}) as Record<string, unknown>;
  return {
    ...base,
    title: string(row.title), slug: string(row.slug), subtitle: string(row.subtitle),
    category: string(row.category), shortDescription: string(row.shortDescription),
    city: string(row.city), state: string(row.state), country: string(row.country) || base.country,
    venueName: string(row.venueName), venueAddress: string(row.venueAddress), postalCode: string(row.postalCode), mapUrl: string(row.mapUrl),
    startAt: string(row.startAt), endAt: string(row.endAt),
    timezone: string(row.timezone) || base.timezone,
    featuredImage: string(row.featuredImage), featuredImageAlt: string(row.featuredImageAlt), featuredImageCaption: string(row.featuredImageCaption),
    eventMode: row.eventMode === "online" || row.eventMode === "hybrid" ? row.eventMode : "offline",
    entryType: row.entryType === "paid" ? "paid" : "free",
    entryFee: number(row.entryFee), currency: string(row.currency) || "INR",
    entryDescription: string(row.entryDescription),
    includedServices: array(row.includedServices).filter((item): item is string => typeof item === "string" && item.trim() !== ""),
    registrationOpen: row.registrationOpen !== false,
    registration: {
      heading: string(registration.heading) || DEFAULT_REGISTRATION.heading,
      description: string(registration.description), buttonLabel: string(registration.buttonLabel) || DEFAULT_REGISTRATION.buttonLabel,
      requireCourseInterest: registration.requireCourseInterest === true, requireMessage: registration.requireMessage === true,
      successMessage: string(registration.successMessage), privacyNote: string(registration.privacyNote),
    },
    organizer: string(row.organizer) || base.organizer,
    contact: {
      person: string(contact.person), phone: string(contact.phone), email: string(contact.email), whatsapp: string(contact.whatsapp),
      officeAddress: string(contact.officeAddress), workingHours: string(contact.workingHours),
    },
    lifecycleOverride: row.lifecycleOverride === "cancelled" || row.lifecycleOverride === "postponed" ? row.lifecycleOverride : "none",
    universityIds: array(row.universityIds).filter((item): item is string => typeof item === "string"),
    seo: {
      title: string(seo.title), description: string(seo.description), canonical: string(seo.canonical),
      primaryKeyword: string(seo.primaryKeyword), secondaryKeywords: array(seo.secondaryKeywords).filter((item): item is string => typeof item === "string"),
      robotsIndex: seo.robotsIndex !== false, robotsFollow: seo.robotsFollow !== false,
      ogTitle: string(seo.ogTitle), ogDescription: string(seo.ogDescription), ogImage: string(seo.ogImage),
    },
    components: array(row.components).map((block) => {
      if (!block || typeof block !== "object") return null;
      const b = block as EventBlock;
      if (b.type === "event-fees" && Array.isArray(b.content.includedServices)) {
        return { ...b, content: { ...b.content, includedServices: b.content.includedServices.filter((s: string) => s.trim() !== "") } };
      }
      return b;
    }).filter(Boolean) as EventBlock[],
  };
}

/** One event → the card the homepage/collections UpcomingEventsGrid renders. */
export type EventCard = {
  slug: string; title: string; category: string; city: string; venue: string; address: string;
  date: string; month: string; time: string; image: string; imageAlt: string;
  registerHref: string; archived: boolean; lifecycle: string;
};

export function eventToCard(event: EventRecord, now: Date = new Date()): EventCard {
  const parts = cardDateParts(event.startAt, event.timezone || DEFAULT_EVENT_TIMEZONE);
  const start = event.startAt ? new Date(event.startAt) : null;
  return {
    slug: event.slug, title: event.title, category: event.category, city: event.city,
    venue: event.venueName, address: event.venueAddress,
    date: parts.date, month: parts.month,
    time: start && !Number.isNaN(start.getTime()) ? `${formatEventTime(start, event.timezone || DEFAULT_EVENT_TIMEZONE)} ONWARDS` : "",
    image: event.featuredImage, imageAlt: event.featuredImageAlt || event.city,
    registerHref: `/${event.slug}`,
    archived: false,
    lifecycle: eventLifecycle(event, now),
  };
}
