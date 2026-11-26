/**
 * Server-side reads for Events. Public reads return ONLY published revisions; drafts, archived and unpublished
 * events never leave this module. Admin reads may include drafts. Lifecycle (upcoming / ongoing / completed /
 * cancelled / postponed) is derived from the record each reader is allowed to see, at request time.
 */
import { and, asc, desc, eq, ilike, inArray, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsEventRegistrations, cmsEventReviewEvents, cmsEvents, cmsPageRedirects } from "@/drizzle/schema";
import { eventLifecycle, type EventLifecycle } from "@/lib/cms/events/dates";
import { normalizeEvent, type EventRecord } from "@/lib/cms/events/public";
import { publicDataFailure } from "@/lib/cms/public-data";

export type PublishedEvent = { id: string; slug: string; event: EventRecord; publishedAt: Date | null; lifecycle: EventLifecycle };

const PUBLIC_COLUMNS = { id: cmsEvents.id, slug: cmsEvents.slug, published: cmsEvents.published, publishedAt: cmsEvents.publishedAt };

function toPublished(row: { id: string; slug: string; published: Record<string, unknown> | null; publishedAt: Date | null }, now: Date): PublishedEvent | null {
  if (!row.published) return null;
  const event = normalizeEvent(row.published);
  if (!event.title || !event.slug) return null;
  return { id: row.id, slug: row.slug, event, publishedAt: row.publishedAt, lifecycle: eventLifecycle(event, now) };
}

/** One published event by its public slug (any lifecycle: a cancelled event keeps its page). */
export async function getPublishedEvent(slug: string, now: Date = new Date()): Promise<PublishedEvent | null> {
  try {
    const [row] = await getDb().select(PUBLIC_COLUMNS).from(cmsEvents)
      .where(and(eq(cmsEvents.slug, slug), eq(cmsEvents.status, "published"))).limit(1);
    return row ? toPublished(row, now) : null;
  } catch (error) {
    publicDataFailure("getPublishedEvent", error);
  }
}

/** Published events that are still current: upcoming, ongoing or postponed. Completed and cancelled ones are excluded. */
export async function listCurrentPublishedEvents(now: Date = new Date(), limit = 24): Promise<PublishedEvent[]> {
  try {
    const rows = await getDb().select(PUBLIC_COLUMNS).from(cmsEvents)
      .where(eq(cmsEvents.status, "published")).orderBy(asc(cmsEvents.startAt)).limit(300);
    return rows
      .map((row) => toPublished(row, now))
      .filter((item): item is PublishedEvent => item !== null && ["upcoming", "ongoing", "postponed"].includes(item.lifecycle))
      .slice(0, Math.min(60, Math.max(1, limit)));
  } catch (error) {
    publicDataFailure("listCurrentPublishedEvents", error);
  }
}

/** Published events for the public listing and sitemap (every lifecycle). */
export async function listPublishedEvents(): Promise<PublishedEvent[]> {
  try {
    const rows = await getDb().select(PUBLIC_COLUMNS).from(cmsEvents).where(eq(cmsEvents.status, "published")).orderBy(asc(cmsEvents.startAt)).limit(500);
    return rows.map((row) => toPublished(row, new Date())).filter((item): item is PublishedEvent => item !== null);
  } catch (error) {
    publicDataFailure("listPublishedEvents", error);
  }
}

export type AdminEventStatus = "all" | "draft" | "published" | "archived" | "scheduled";
export type AdminEventSort = "updated" | "start" | "title";
export type AdminEventFilters = { q: string; status: AdminEventStatus; lifecycle: "all" | EventLifecycle; page: number; pageSize: number; category?: string; city?: string; from?: string; to?: string; sort?: AdminEventSort };

/**
 * "Never published" decides which permission a permanent deletion needs: a draft that was never published (no
 * live revision now, none before, and no "published" entry in the review log) may be deleted by an editor; anything
 * else needs publish permission. Unpublishing clears the live revision, so the review log is the only memory of it.
 */
export function isNeverPublished(row: { status: string; published: unknown; publishedVersion: number | null }, everPublished: boolean): boolean {
  return row.status === "draft" && row.published === null && row.publishedVersion === null && !everPublished;
}

/** The subset of the given events that has a "published" entry in the review log. */
export async function everPublishedEventIds(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await getDb().selectDistinct({ eventId: cmsEventReviewEvents.eventId }).from(cmsEventReviewEvents)
    .where(and(inArray(cmsEventReviewEvents.eventId, ids), eq(cmsEventReviewEvents.action, "published")));
  return new Set(rows.map((row) => row.eventId));
}

export type AdminEventListItem = {
  id: string; slug: string; title: string; status: string; lifecycle: EventLifecycle; hasDraftChanges: boolean; category: string;
  startAt: string; endAt: string; timezone: string; city: string; venueName: string; featuredImage: string;
  registrations: number; draftVersion: number; publishedVersion: number | null; updatedAt: string; scheduledFor: string | null;
  /** True for a draft that was never published: deletable with editor permission (see isNeverPublished). */
  neverPublished: boolean;
};

/**
 * Admin list: search (title, slug, city), status and lifecycle filters, pagination, and dashboard statistics.
 * Lifecycle depends on the derived time window, so it is filtered in memory over the (bounded) event set.
 */
export async function listAdminEvents(filters: AdminEventFilters, now: Date = new Date()) {
  const where: SQL[] = [];
  if (filters.status === "draft") where.push(eq(cmsEvents.status, "draft"));
  else if (filters.status === "published" || filters.status === "archived") where.push(eq(cmsEvents.status, filters.status));
  else if (filters.status === "scheduled") where.push(isNotNull(cmsEvents.scheduledFor));
  if (filters.q) where.push(or(ilike(cmsEvents.title, `%${filters.q}%`), ilike(cmsEvents.slug, `%${filters.q}%`), ilike(cmsEvents.city, `%${filters.q}%`))!);
  if (filters.category) where.push(eq(cmsEvents.category, filters.category));
  if (filters.city) where.push(eq(cmsEvents.city, filters.city));
  if (filters.from) where.push(sql`${cmsEvents.startAt} >= ${new Date(filters.from)}`);
  if (filters.to) where.push(sql`${cmsEvents.startAt} <= ${new Date(filters.to)}`);
  const rows = await getDb().select().from(cmsEvents).where(where.length ? and(...where) : undefined).orderBy(desc(cmsEvents.updatedAt)).limit(1000);

  const records = rows.map((row) => {
    const record = normalizeEvent(row.published ?? row.draft);
    return { row, record, lifecycle: eventLifecycle(record, now) };
  });
  const filtered = records.filter((item) => filters.lifecycle === "all" || item.lifecycle === filters.lifecycle);
  if (filters.sort === "start") filtered.sort((a, b) => (a.record.startAt || "￿").localeCompare(b.record.startAt || "￿"));
  else if (filters.sort === "title") filtered.sort((a, b) => a.record.title.localeCompare(b.record.title));
  const pageRows = filtered.slice((filters.page - 1) * filters.pageSize, filters.page * filters.pageSize);

  const counts = pageRows.length
    ? await getDb().select({ eventId: cmsEventRegistrations.eventId, total: sql<number>`count(*)::int` }).from(cmsEventRegistrations)
      .where(inArray(cmsEventRegistrations.eventId, pageRows.map((item) => item.row.id))).groupBy(cmsEventRegistrations.eventId)
    : [];
  const registrationsByEvent = new Map(counts.map((item) => [item.eventId, item.total]));
  const everPublished = await everPublishedEventIds(pageRows.map((item) => item.row.id));

  const items: AdminEventListItem[] = pageRows.map(({ row, record, lifecycle }) => ({
    id: row.id, slug: row.slug, title: record.title || row.title, status: row.status, lifecycle, category: record.category,
    hasDraftChanges: row.publishedVersion !== null && row.draftVersion > row.publishedVersion,
    startAt: record.startAt, endAt: record.endAt, timezone: record.timezone, city: record.city, venueName: record.venueName,
    featuredImage: record.featuredImage, registrations: registrationsByEvent.get(row.id) ?? 0,
    draftVersion: row.draftVersion, publishedVersion: row.publishedVersion, updatedAt: row.updatedAt.toISOString(),
    scheduledFor: row.scheduledFor ? row.scheduledFor.toISOString() : null,
    neverPublished: isNeverPublished(row, everPublished.has(row.id)),
  }));

  const stats = {
    total: rows.length,
    published: rows.filter((row) => row.status === "published").length,
    drafts: rows.filter((row) => row.status === "draft").length,
    archived: rows.filter((row) => row.status === "archived").length,
    scheduled: rows.filter((row) => row.scheduledFor !== null).length,
    upcoming: records.filter((item) => item.row.status === "published" && item.lifecycle === "upcoming").length,
    ongoing: records.filter((item) => item.row.status === "published" && item.lifecycle === "ongoing").length,
    past: records.filter((item) => item.row.status === "published" && item.lifecycle === "completed").length,
    cancelled: records.filter((item) => item.row.status === "published" && item.lifecycle === "cancelled").length,
  };
  return { items, total: filtered.length, page: filters.page, pageSize: filters.pageSize, stats };
}

/** One event row for the admin editor (draft and published JSON). */
export async function getEventRow(id: string) {
  const [row] = await getDb().select().from(cmsEvents).where(eq(cmsEvents.id, id)).limit(1);
  return row ?? null;
}

export type RegistrationFilters = { eventId?: string; status?: string; q?: string; page: number; pageSize: number };

/** Event registrations (personal data). Callers must hold `cms.events.registrations.read`. */
export async function listRegistrations(filters: RegistrationFilters) {
  const where: SQL[] = [];
  if (filters.eventId) where.push(eq(cmsEventRegistrations.eventId, filters.eventId));
  if (filters.status) where.push(eq(cmsEventRegistrations.status, filters.status));
  if (filters.q) where.push(or(ilike(cmsEventRegistrations.fullName, `%${filters.q}%`), ilike(cmsEventRegistrations.email, `%${filters.q}%`), ilike(cmsEventRegistrations.phone, `%${filters.q}%`))!);
  const condition = where.length ? and(...where) : undefined;
  const [rows, [{ total }]] = await Promise.all([
    getDb().select().from(cmsEventRegistrations).where(condition).orderBy(desc(cmsEventRegistrations.createdAt))
      .limit(filters.pageSize).offset((filters.page - 1) * filters.pageSize),
    getDb().select({ total: sql<number>`count(*)::int` }).from(cmsEventRegistrations).where(condition),
  ]);
  return { items: rows, total, page: filters.page, pageSize: filters.pageSize };
}

/** Permanent redirect for an old event address (created when a published event's slug changes). */
export async function getEventRedirect(path: string): Promise<string | null> {
  try {
    const [row] = await getDb().select({ newPath: cmsPageRedirects.newPath }).from(cmsPageRedirects).where(eq(cmsPageRedirects.oldPath, path)).limit(1);
    return row?.newPath && row.newPath !== path && row.newPath.startsWith("/collections/events/") ? row.newPath : null;
  } catch (error) { publicDataFailure("getEventRedirect", error); }
}
