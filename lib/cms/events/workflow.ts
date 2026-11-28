/**
 * Event write workflow: create, save draft, publish, unpublish, archive, cancel, duplicate and delete.
 * Every change runs in one transaction on a locked row, checks the expected draft version, stores the exact
 * revision snapshot and writes the audit records. Drafts and published revisions are independent JSON copies.
 */
import { randomUUID } from "node:crypto";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsEventRegistrations, cmsEventReviewEvents, cmsEventVersions, cmsEvents, cmsGalleryAlbums, cmsPageRedirects } from "@/drizzle/schema";
import { isNeverPublished } from "@/lib/cms/events/store";
import { localToIso } from "@/lib/cms/events/dates";
import { emptyEvent, normalizeEvent, type EventBlock, type EventRecord } from "@/lib/cms/events/public";
import { eventSchema } from "@/lib/cms/events/validation";
import { SCHEDULING_DISABLED_MESSAGE, scheduledPublishingEnabled } from "@/lib/cms/scheduling";
import { RootSlugConflictError, claimRootSlug, recordRootSlugChange } from "@/lib/cms/root-slugs/registry";
import { legacyEventPath, rootPath } from "@/lib/cms/root-slugs/rules";

export type EventRow = typeof cmsEvents.$inferSelect;
type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
export type WorkflowFailure = { ok: false; status: number; message: string; issues?: Array<{ path: string[]; message: string }> };
export type WorkflowSuccess = { ok: true; row: EventRow; previousSlug?: string | null; unlinkedGallerySlugs?: string[]; registrationsDeleted?: number };
export type WorkflowResult = WorkflowSuccess | WorkflowFailure;

/** Public path of an event: the root-level URL `/{slug}` (lib/cms/root-slugs). */
export const eventPath = (slug: string) => rootPath(slug);

const WALL_CLOCK = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Datetime-local values are resolved in the event's timezone; anything else must already be a valid timestamp. */
function absoluteTime(value: string, timezone: string): string {
  if (!value) return "";
  if (WALL_CLOCK.test(value)) return localToIso(value, timezone) ?? "";
  return new Date(value).toISOString();
}

/** Validates a submitted event body and returns the complete record with absolute timestamps, or the issues. */
export function parseEventBody(body: unknown): { ok: true; record: EventRecord } | { ok: false; issues: Array<{ path: string[]; message: string }> } {
  // Normalize optional includedServices before Zod validation so older browser
  // sessions submitting [""] or whitespace-only entries save successfully.
  const normalizedBody = normalizeIncludedServices(body);
  const parsed = eventSchema.safeParse(normalizedBody);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.map((issue) => ({ path: issue.path.map(String), message: issue.message })) };
  }
  const record = normalizeEvent(parsed.data);
  const timezone = record.timezone || "Asia/Kolkata";
  const startAt = absoluteTime(record.startAt, timezone);
  const endAt = absoluteTime(record.endAt, timezone);
  return { ok: true, record: { ...record, startAt, endAt } };
}

/** Recursively normalizes includedServices at top level and inside event-fees components. */
function normalizeIncludedServices(body: unknown): unknown {
  if (!body || typeof body !== "object") return body;
  const b = body as Record<string, unknown>;
  const next: Record<string, unknown> = { ...b };
  // Top-level includedServices: drop empty/whitespace-only entries.
  if (Array.isArray(b.includedServices)) {
    next.includedServices = b.includedServices.filter((s): s is string => typeof s === "string" && s.trim() !== "");
  }
  // Inside each event-fees component's content.
  if (Array.isArray(b.components)) {
    next.components = b.components.map((block) => {
      if (!block || typeof block !== "object") return block;
      const blk = block as Record<string, unknown>;
      if (blk.type === "event-fees" && blk.content && typeof blk.content === "object") {
        const content = { ...blk.content } as Record<string, unknown>;
        if (Array.isArray(content.includedServices)) {
          content.includedServices = content.includedServices.filter((s): s is string => typeof s === "string" && s.trim() !== "");
        }
        return { ...blk, content };
      }
      return blk;
    });
  }
  return next;
}

/** Required before publication: a title, a slug, a start time and a place (city or venue). */
export function publishProblems(record: EventRecord): Array<{ path: string[]; message: string }> {
  const problems: Array<{ path: string[]; message: string }> = [];
  if (!record.title.trim()) problems.push({ path: ["title"], message: "Enter the event title" });
  if (!record.slug.trim()) problems.push({ path: ["slug"], message: "Enter the event web address (slug)" });
  if (!record.startAt) problems.push({ path: ["startAt"], message: "Choose the start date and time" });
  if (!record.city.trim() && !record.venueName.trim()) problems.push({ path: ["city"], message: "Enter the city or the venue" });
  return problems;
}

/** Fresh IDs for every component (duplicates and copies must never share component identities). */
function withNewIds(blocks: EventBlock[]): EventBlock[] {
  return blocks.map((block) => ({ ...block, id: randomUUID(), ...(block.children ? { children: withNewIds(block.children) } : {}) }));
}

/** Mirror columns used by the admin list and uniqueness; public pages read the published JSON. */
function mirror(record: EventRecord) {
  return {
    title: record.title.slice(0, 255), city: record.city.slice(0, 120), state: record.state.slice(0, 120), country: (record.country || "India").slice(0, 120),
    venueName: record.venueName.slice(0, 200), venueAddress: record.venueAddress, subtitle: record.subtitle,
    category: record.category.slice(0, 120), featuredImage: record.featuredImage, eventMode: record.eventMode,
    registrationOpen: record.registrationOpen, lifecycleOverride: record.lifecycleOverride,
    startAt: record.startAt ? new Date(record.startAt) : null, endAt: record.endAt ? new Date(record.endAt) : null,
    timezone: record.timezone || "Asia/Kolkata", seo: record.seo as unknown as Record<string, unknown>,
  };
}

/**
 * Why `slug` cannot be this event's address (null = free): another event uses it, or — events live at the root URL
 * `/{slug}` — a university, country, post, article, album, reserved route or redirect does. Locks the slug until the
 * transaction ends. An event's own unchanged slug that already collides (pre-migration data) stays editable.
 */
async function slugConflict(tx: Tx, slug: string, exceptId: string | null): Promise<string | null> {
  const rows = await tx.select({ id: cmsEvents.id, slug: cmsEvents.slug }).from(cmsEvents).where(exceptId ? or(eq(cmsEvents.slug, slug), eq(cmsEvents.id, exceptId)) : eq(cmsEvents.slug, slug)).limit(3);
  if (rows.some((row) => row.slug === slug && row.id !== exceptId)) return "Another event already uses this web address";
  try {
    await claimRootSlug(tx, slug, { type: "event", id: exceptId }, { allowExistingCollision: rows.some((row) => row.id === exceptId && row.slug === slug) });
    return null;
  } catch (error) {
    if (error instanceof RootSlugConflictError) return error.message;
    throw error;
  }
}

async function audit(tx: Tx, input: { eventId: string; adminId: string | null; action: string; from: string | null; to: string | null; version: number | null; note?: string }) {
  await tx.insert(cmsEventReviewEvents).values({ eventId: input.eventId, adminId: input.adminId, action: input.action, fromStatus: input.from, toStatus: input.to, version: input.version, note: input.note ?? "" });
  await tx.insert(cmsAuditLogs).values({ adminId: input.adminId, action: `event.${input.action}`, entityType: "cms_event", entityId: input.eventId, newValues: { status: input.to, version: input.version } });
}

async function snapshot(tx: Tx, eventId: string, version: number, record: unknown, adminId: string | null) {
  await tx.insert(cmsEventVersions).values({ eventId, version, snapshot: record as Record<string, unknown>, createdBy: adminId });
}

/** Creates a new draft event. The slug must be free; the record is independent of every other event. */
export async function createEvent(body: unknown, adminId: string): Promise<WorkflowResult> {
  const parsed = parseEventBody(body);
  if (parsed.ok === false) return { ok: false, status: 400, message: "Check the highlighted event details", issues: parsed.issues };
  return getDb().transaction(async (tx): Promise<WorkflowResult> => {
    const conflict = await slugConflict(tx, parsed.record.slug, null);
    if (conflict) return { ok: false, status: 409, message: conflict };
    const [row] = await tx.insert(cmsEvents).values({
      ...mirror(parsed.record), slug: parsed.record.slug, status: "draft", draft: parsed.record as unknown as Record<string, unknown>,
      draftVersion: 1, createdBy: adminId, updatedBy: adminId,
    }).returning();
    await snapshot(tx, row.id, 1, parsed.record, adminId);
    await audit(tx, { eventId: row.id, adminId, action: "created", from: null, to: "draft", version: 1 });
    return { ok: true, row };
  });
}

/** Saves the draft (never changes the public page). `expectedVersion` prevents overwriting a newer save. */
export async function saveEventDraft(id: string, body: unknown, expectedVersion: number, adminId: string): Promise<WorkflowResult> {
  const parsed = parseEventBody(body);
  if (parsed.ok === false) return { ok: false, status: 400, message: "Check the highlighted event details", issues: parsed.issues };
  return getDb().transaction(async (tx): Promise<WorkflowResult> => {
    const [row] = await tx.select().from(cmsEvents).where(eq(cmsEvents.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Event not found" };
    if (row.draftVersion !== expectedVersion) return { ok: false, status: 409, message: "This event was changed elsewhere. Reload before saving." };
    if (row.status === "archived") return { ok: false, status: 409, message: "Restore the event before editing it" };
    // The draft keeps the address that was typed. The live address (column) changes only at publication, so the
    // published page keeps its URL while the draft is being edited.
    const draftSlug = parsed.record.slug;
    const conflict = row.status !== "published" && draftSlug !== row.slug ? await slugConflict(tx, draftSlug, id) : null;
    if (conflict) return { ok: false, status: 409, message: conflict };
    const next = row.draftVersion + 1;
    const record = parsed.record;
    const [saved] = await tx.update(cmsEvents).set({ ...mirror(record), slug: row.status === "published" ? row.slug : draftSlug, draft: record as unknown as Record<string, unknown>, draftVersion: next, updatedBy: adminId, updatedAt: new Date() })
      .where(eq(cmsEvents.id, id)).returning();
    await snapshot(tx, id, next, record, adminId);
    await audit(tx, { eventId: id, adminId, action: "draft_saved", from: row.status, to: row.status, version: next });
    return { ok: true, row: saved };
  });
}

/**
 * Publishes the current draft. The published JSON is an exact copy of the draft at that version. The public
 * address (slug) is set from the draft here; the published page is then the same record the homepage reads.
 */
export async function publishEvent(id: string, expectedVersion: number, adminId: string, fromSchedule = false): Promise<WorkflowResult> {
  return getDb().transaction(async (tx): Promise<WorkflowResult> => {
    const [row] = await tx.select().from(cmsEvents).where(eq(cmsEvents.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Event not found" };
    if (row.draftVersion !== expectedVersion) return { ok: false, status: 409, message: "This event was changed elsewhere. Reload before publishing." };
    // A scheduled publication runs only while its schedule is still pending for this exact version (idempotent).
    if (fromSchedule && (row.scheduledFor === null || row.scheduledVersion !== expectedVersion)) return { ok: false, status: 409, message: "The schedule was already processed or cancelled." };
    if (row.status === "archived") return { ok: false, status: 409, message: "Restore the event before publishing it" };
    const record = normalizeEvent(row.draft);
    const problems = publishProblems(record);
    if (problems.length) return { ok: false, status: 400, message: "Complete the required fields before publishing", issues: problems };
    const conflict = await slugConflict(tx, record.slug, id);
    if (conflict) return { ok: false, status: 409, message: conflict };
    const [saved] = await tx.update(cmsEvents).set({
      ...mirror(record), slug: record.slug, status: "published", published: record as unknown as Record<string, unknown>,
      publishedVersion: row.draftVersion, publishedAt: new Date(), scheduledFor: null, scheduledVersion: null, scheduledBy: null, scheduleError: null,
      updatedBy: adminId, updatedAt: new Date(),
    }).where(eq(cmsEvents.id, id)).returning();
    await audit(tx, { eventId: id, adminId, action: "published", from: row.status, to: "published", version: row.draftVersion });
    // Slug change of a live event: the old address redirects to the new one (no redirect chains).
    if (row.publishedVersion !== null && row.slug !== record.slug) {
      // Root-level /old → /new (the legacy /collections/events/old address reaches it in one hop as well).
      await recordRootSlugChange(tx, row.slug, record.slug, adminId);
    }
    return { ok: true, row: saved, previousSlug: row.slug !== record.slug ? row.slug : null };
  });
}

/** Takes the published event off the public site (its draft is kept). */
export async function unpublishEvent(id: string, adminId: string): Promise<WorkflowResult> {
  return getDb().transaction(async (tx): Promise<WorkflowResult> => {
    const [row] = await tx.select().from(cmsEvents).where(eq(cmsEvents.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Event not found" };
    if (row.status !== "published") return { ok: false, status: 409, message: "Only a published event can be unpublished" };
    const [saved] = await tx.update(cmsEvents).set({ status: "draft", published: null, publishedVersion: null, publishedAt: null, updatedBy: adminId, updatedAt: new Date() })
      .where(eq(cmsEvents.id, id)).returning();
    await audit(tx, { eventId: id, adminId, action: "unpublished", from: "published", to: "draft", version: row.draftVersion });
    return { ok: true, row: saved, previousSlug: row.slug };
  });
}

/** Archives the event: it leaves every public list and its page returns not found. Restorable as a draft. */
export async function archiveEvent(id: string, adminId: string): Promise<WorkflowResult> {
  return getDb().transaction(async (tx): Promise<WorkflowResult> => {
    const [row] = await tx.select().from(cmsEvents).where(eq(cmsEvents.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Event not found" };
    if (row.status === "archived") return { ok: false, status: 409, message: "The event is already archived" };
    const [saved] = await tx.update(cmsEvents).set({ status: "archived", updatedBy: adminId, updatedAt: new Date() }).where(eq(cmsEvents.id, id)).returning();
    await audit(tx, { eventId: id, adminId, action: "archived", from: row.status, to: "archived", version: row.draftVersion });
    return { ok: true, row: saved, previousSlug: row.slug };
  });
}

/**
 * Cancels the event: a visible "Cancelled" state on the draft and, when published, on the live page at once.
 * Registration closes so no new registrations are accepted for a cancelled event.
 */
export async function cancelEvent(id: string, expectedVersion: number, adminId: string): Promise<WorkflowResult> {
  return getDb().transaction(async (tx): Promise<WorkflowResult> => {
    const [row] = await tx.select().from(cmsEvents).where(eq(cmsEvents.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Event not found" };
    if (row.draftVersion !== expectedVersion) return { ok: false, status: 409, message: "This event was changed elsewhere. Reload before cancelling." };
    const next = row.draftVersion + 1;
    const draft = { ...normalizeEvent(row.draft), lifecycleOverride: "cancelled" as const, registrationOpen: false };
    const published = row.published ? { ...normalizeEvent(row.published), lifecycleOverride: "cancelled" as const, registrationOpen: false } : null;
    const [saved] = await tx.update(cmsEvents).set({
      draft: draft as unknown as Record<string, unknown>, published: published as unknown as Record<string, unknown> | null,
      lifecycleOverride: "cancelled", registrationOpen: false, draftVersion: next, publishedVersion: row.published ? next : row.publishedVersion,
      updatedBy: adminId, updatedAt: new Date(),
    }).where(eq(cmsEvents.id, id)).returning();
    await snapshot(tx, id, next, draft, adminId);
    await audit(tx, { eventId: id, adminId, action: "cancelled", from: row.status, to: row.status, version: next });
    return { ok: true, row: saved, previousSlug: row.slug };
  });
}

/** Creates a draft copy of an event: all content and component designs, new IDs, never its registrations. */
export async function duplicateEvent(id: string, adminId: string): Promise<WorkflowResult> {
  return getDb().transaction(async (tx): Promise<WorkflowResult> => {
    const [row] = await tx.select().from(cmsEvents).where(eq(cmsEvents.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Event not found" };
    const base = normalizeEvent(row.draft);
    let slug = `${base.slug || "event"}-copy`;
    for (let n = 2; await slugConflict(tx, slug, null); n += 1) {
      if (n > 50) return { ok: false, status: 409, message: "Could not find a free web address for the copy" };
      slug = `${base.slug || "event"}-copy-${n}`;
    }
    const copy: EventRecord = {
      ...emptyEvent(), ...base, title: `Copy of ${base.title}`.slice(0, 255), slug,
      registrationOpen: false, lifecycleOverride: "none", components: withNewIds(base.components),
    };
    const [created] = await tx.insert(cmsEvents).values({ ...mirror(copy), slug, status: "draft", draft: copy as unknown as Record<string, unknown>, draftVersion: 1, createdBy: adminId, updatedBy: adminId }).returning();
    await snapshot(tx, created.id, 1, copy, adminId);
    await audit(tx, { eventId: created.id, adminId, action: "duplicated", from: null, to: "draft", version: 1, note: `copied from ${id}` });
    return { ok: true, row: created };
  });
}

/** Deletes a draft that was never published and has no registrations. Anything else must be archived instead. */
/**
 * Permanently deletes an event, whatever its publication or lifecycle state. Permission (checked on the locked row): a
 * draft that was never published needs cms.events.write; any other event needs cms.events.write AND cms.events.publish.
 * The event's registrations are deleted in the same transaction (owner-approved policy); the registration rows are the
 * only dependent records of an event. Shared leads, contacts, universities, media and audit history are never touched. Gallery albums that link to the event lose ONLY that optional
 * link (draft and live copies), keeping the album, its images and all other content; the album is not deleted.
 * Redirects to the event address are removed. Shared records (universities, media, admin accounts) and the audit
 * entry are kept. Everything runs in one transaction, so a failure removes nothing.
 */
export async function deleteEvent(id: string, adminId: string, permissions: { canWrite: boolean; canPublish: boolean }): Promise<WorkflowResult> {
  return getDb().transaction(async (tx): Promise<WorkflowResult> => {
    const [row] = await tx.select().from(cmsEvents).where(eq(cmsEvents.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "This event no longer exists." };
    const [history] = await tx.select({ id: cmsEventReviewEvents.id }).from(cmsEventReviewEvents)
      .where(and(eq(cmsEventReviewEvents.eventId, id), eq(cmsEventReviewEvents.action, "published"))).limit(1);
    const neverPublished = isNeverPublished(row, history !== undefined);
    const allowed = neverPublished ? permissions.canWrite : permissions.canWrite && permissions.canPublish;
    if (!allowed) {
      return { ok: false, status: 403, message: neverPublished ? "You do not have permission to delete events." : "Deleting a published, archived or previously published event requires publish permission." };
    }
    // Registrations owned by this event are deleted with it (owner-approved policy). The row lock above blocks new
    // registration inserts until this transaction ends, so no registration can be orphaned or added mid-delete.
    const deletedRegistrations = await tx.delete(cmsEventRegistrations).where(eq(cmsEventRegistrations.eventId, id)).returning({ id: cmsEventRegistrations.id });
    // Gallery albums with this optional link: remove only the link from the draft and the live copy.
    const albums = await tx.select({ id: cmsGalleryAlbums.id, slug: cmsGalleryAlbums.slug, draft: cmsGalleryAlbums.draft, published: cmsGalleryAlbums.published }).from(cmsGalleryAlbums)
      .where(or(sql`${cmsGalleryAlbums.draft}->>'eventId' = ${id}`, sql`${cmsGalleryAlbums.published}->>'eventId' = ${id}`)).for("update");
    for (const album of albums) {
      await tx.update(cmsGalleryAlbums).set({ draft: withoutEventLink(album.draft, id), published: album.published ? withoutEventLink(album.published, id) : null, updatedAt: new Date() })
        .where(eq(cmsGalleryAlbums.id, album.id));
    }
    // Redirects from or to the event's address: the root-level one and the pre-migration /collections/events/… one.
    const addresses = [rootPath(row.slug), legacyEventPath(row.slug)];
    const removedRedirects = await tx.delete(cmsPageRedirects).where(or(inArray(cmsPageRedirects.oldPath, addresses), inArray(cmsPageRedirects.newPath, addresses))).returning({ id: cmsPageRedirects.id });
    await tx.insert(cmsAuditLogs).values({
      adminId, action: "event.permanently_deleted", entityType: "cms_event", entityId: id,
      oldValues: { title: row.title, slug: row.slug, status: row.status, draftVersion: row.draftVersion, publishedVersion: row.publishedVersion, neverPublished },
      newValues: { registrationsDeleted: deletedRegistrations.length, redirectsRemoved: removedRedirects.length, galleryAlbumsUnlinked: albums.map((album) => album.id), deletedAt: new Date().toISOString() },
    });
    await tx.delete(cmsEvents).where(eq(cmsEvents.id, id));
    return { ok: true, row, previousSlug: row.slug, unlinkedGallerySlugs: albums.map((album) => album.slug), registrationsDeleted: deletedRegistrations.length };
  });
}

/** Removes an event link from one saved Gallery record; every other field is kept as it was. */
function withoutEventLink(record: Record<string, unknown> | null, eventId: string): Record<string, unknown> {
  if (!record) return {};
  return record.eventId === eventId ? { ...record, eventId: null } : record;
}

/** Schedules publication of the CURRENT draft version at a future time. The public page is unchanged until then. */
export async function scheduleEvent(id: string, scheduledFor: string, expectedVersion: number, adminId: string): Promise<WorkflowResult> {
  if (!scheduledPublishingEnabled()) return { ok: false, status: 409, message: SCHEDULING_DISABLED_MESSAGE };
  const when = new Date(scheduledFor);
  if (Number.isNaN(when.getTime())) return { ok: false, status: 400, message: "Choose a valid publication date and time", issues: [{ path: ["scheduledFor"], message: "Choose a valid publication date and time" }] };
  if (when.getTime() <= Date.now() + 60_000) return { ok: false, status: 400, message: "The scheduled time must be at least a minute in the future", issues: [{ path: ["scheduledFor"], message: "Choose a time in the future" }] };
  if (when.getTime() > Date.now() + 3 * 365 * 86_400_000) return { ok: false, status: 400, message: "Schedule no more than three years ahead", issues: [{ path: ["scheduledFor"], message: "Too far in the future" }] };
  return getDb().transaction(async (tx): Promise<WorkflowResult> => {
    const [row] = await tx.select().from(cmsEvents).where(eq(cmsEvents.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Event not found" };
    if (row.draftVersion !== expectedVersion) return { ok: false, status: 409, message: "This event was changed elsewhere. Reload before scheduling." };
    if (row.status === "archived") return { ok: false, status: 409, message: "Restore the event before scheduling it" };
    const problems = publishProblems(normalizeEvent(row.draft));
    if (problems.length) return { ok: false, status: 400, message: "Complete the required fields before scheduling", issues: problems };
    const [saved] = await tx.update(cmsEvents).set({ scheduledFor: when, scheduledVersion: row.draftVersion, scheduledBy: adminId, scheduleError: null, updatedBy: adminId, updatedAt: new Date() })
      .where(eq(cmsEvents.id, id)).returning();
    await audit(tx, { eventId: id, adminId, action: "scheduled", from: row.status, to: row.status, version: row.draftVersion, note: when.toISOString() });
    return { ok: true, row: saved };
  });
}

/** Removes a pending schedule. The draft stays as it is. */
export async function cancelSchedule(id: string, adminId: string): Promise<WorkflowResult> {
  return getDb().transaction(async (tx): Promise<WorkflowResult> => {
    const [row] = await tx.select().from(cmsEvents).where(eq(cmsEvents.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Event not found" };
    if (row.scheduledFor === null) return { ok: false, status: 409, message: "This event is not scheduled" };
    const [saved] = await tx.update(cmsEvents).set({ scheduledFor: null, scheduledVersion: null, scheduledBy: null, updatedBy: adminId, updatedAt: new Date() })
      .where(eq(cmsEvents.id, id)).returning();
    await audit(tx, { eventId: id, adminId, action: "schedule_cancelled", from: row.status, to: row.status, version: row.draftVersion });
    return { ok: true, row: saved };
  });
}

/**
 * Runs due schedules (called by the protected internal route). Each due event is published through the normal
 * publication service, which re-checks the schedule under a row lock, so repeated or overlapping runs publish once.
 * A failed schedule records its error and is cleared (the draft stays private and can be scheduled again).
 */
export async function runDueEventSchedules(now: Date = new Date(), limit = 25): Promise<Array<{ id: string; outcome: "published" | "failed"; message?: string }>> {
  const due = await getDb().select({ id: cmsEvents.id, scheduledVersion: cmsEvents.scheduledVersion, scheduledBy: cmsEvents.scheduledBy })
    .from(cmsEvents).where(sql`${cmsEvents.scheduledFor} is not null and ${cmsEvents.scheduledFor} <= ${now} and ${cmsEvents.status} <> 'archived'`)
    .orderBy(cmsEvents.scheduledFor).limit(limit);
  const outcomes: Array<{ id: string; outcome: "published" | "failed"; message?: string }> = [];
  for (const item of due) {
    if (item.scheduledVersion === null || !item.scheduledBy) {
      await getDb().update(cmsEvents).set({ scheduledFor: null, scheduledVersion: null, scheduledBy: null, scheduleError: "The schedule had no owner and was cleared." }).where(eq(cmsEvents.id, item.id));
      outcomes.push({ id: item.id, outcome: "failed", message: "no owner" });
      continue;
    }
    const result = await publishEvent(item.id, item.scheduledVersion, item.scheduledBy, true);
    if (result.ok === false) {
      // Duplicate runs land here after the first publication: they are not failures, just no-ops.
      if (result.status === 409 && result.message.includes("already processed")) continue;
      await getDb().update(cmsEvents).set({ scheduledFor: null, scheduledVersion: null, scheduledBy: null, scheduleError: result.message }).where(eq(cmsEvents.id, item.id));
      outcomes.push({ id: item.id, outcome: "failed", message: result.message });
    } else {
      outcomes.push({ id: item.id, outcome: "published" });
    }
  }
  return outcomes;
}
