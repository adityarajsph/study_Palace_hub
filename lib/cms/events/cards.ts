/**
 * Live Event data for every Upcoming and Previous Events display (the Upcoming Events page, the Website Pages version of
 * that page, the Collections Overview and its mirrors). Everything comes from PUBLISHED Event records; stored site-page
 * event rows and built-in demo cards are never shown.
 */
import { listCurrentPublishedEvents, listPublishedEvents } from "@/lib/cms/events/store";
import { eventToCard, type EventCard } from "@/lib/cms/events/public";
import { DEFAULT_EVENT_TIMEZONE, eventLifecycle, formatEventDay } from "@/lib/cms/events/dates";
import type { HomeSection } from "@/lib/cms/homepage/content";

export type LiveYearGroup = { year: string; events: Array<EventCard & { registerHref: string; archived: boolean }> };
export type LiveEvents = { upcoming: EventCard[]; previous: LiveYearGroup[] };

/** Current (upcoming, ongoing, postponed) published events as cards. */
export async function liveUpcomingCards(limit = 24): Promise<EventCard[]> {
  return (await listCurrentPublishedEvents(new Date(), limit)).map((item) => eventToCard(item.event));
}

/** Completed published events grouped by year (newest first), in the Previous Events card format. */
export async function livePreviousGroups(): Promise<LiveYearGroup[]> {
  const now = new Date();
  const completed = (await listPublishedEvents())
    .filter((item) => eventLifecycle(item.event, now) === "completed" && item.event.startAt)
    .sort((a, b) => b.event.startAt.localeCompare(a.event.startAt));
  const groups = new Map<string, LiveYearGroup>();
  for (const item of completed) {
    const zone = item.event.timezone || DEFAULT_EVENT_TIMEZONE;
    const start = new Date(item.event.startAt);
    const year = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric" }).format(start);
    const card = { ...eventToCard(item.event, now), date: formatEventDay(start, zone).toUpperCase(), time: "", registerHref: `/${item.slug}`, archived: false };
    const group = groups.get(year) ?? { year, events: [] };
    group.events.push(card);
    groups.set(year, group);
  }
  return [...groups.values()];
}

export async function liveEvents(limit = 24): Promise<LiveEvents> {
  const [upcoming, previous] = await Promise.all([liveUpcomingCards(limit), livePreviousGroups()]);
  return { upcoming, previous };
}

/**
 * Sections with the live data as render-time props (`__runtime`, never stored). Only sections the page already has are
 * changed. With `asSource`, a section that carries only the live data is provided when one is missing: the Collections
 * mirrors read their data from these sources and must never fall back to built-in demo rows.
 */
export function withLiveEvents(sections: HomeSection[] | null, live: LiveEvents, options: { asSource?: boolean } = {}): HomeSection[] {
  const runtimes: Record<string, Record<string, unknown>> = { "upcoming-events": { events: live.upcoming }, "previous-events": { groups: live.previous } };
  let result = [...(sections ?? [])];
  for (const [type, runtime] of Object.entries(runtimes)) {
    if (options.asSource && !result.some((section) => section.type === type)) {
      result.push({ id: `live-${type}`, type, visible: true, data: {} });
    }
    result = result.map((section) => section.type === type
      ? { ...section, data: { ...section.data, __runtime: { ...(typeof section.data.__runtime === "object" ? section.data.__runtime as object : {}), ...runtime } } }
      : section);
  }
  return result;
}
