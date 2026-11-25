/**
 * Image Gallery write workflow: album create, draft save, publish, update, unpublish, archive, restore, duplicate and
 * delete, plus category create/update/reorder/delete. Each write runs in one transaction on locked rows, checks the
 * expected draft version (no silent overwrite), stores an exact revision and writes an audit record. A failed write
 * returns an error result; callers never report success for it.
 */
import { randomUUID } from "node:crypto";
import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsEvents, cmsGalleryAlbums, cmsGalleryCategories, cmsGalleryVersions, cmsPageRedirects } from "@/drizzle/schema";
import { RootSlugConflictError, claimRootSlug, recordRootSlugChange } from "@/lib/cms/root-slugs/registry";
import { legacyAlbumPath, rootPath } from "@/lib/cms/root-slugs/rules";
import {
  gallerySaveSchema, issueList, isSlug, normalizeAlbum, publishProblems, readAlbumRecord, slugify, type GalleryAlbumRecord,
} from "@/lib/cms/gallery/model";

export type AlbumRow = typeof cmsGalleryAlbums.$inferSelect;
export type CategoryRow = typeof cmsGalleryCategories.$inferSelect;
type Issue = { path: string[]; message: string };
export type GalleryFailure = { ok: false; status: number; message: string; issues?: Issue[] };
export type AlbumResult = { ok: true; row: AlbumRow; previousSlug?: string | null; photoEntriesRemoved?: number } | GalleryFailure;
export type CategoryResult = { ok: true; row: CategoryRow } | GalleryFailure;
type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/** Public path of an album: the root-level URL `/{slug}` (lib/cms/root-slugs). */
export const albumPath = (slug: string) => rootPath(slug);

const CATEGORY_NAME_MAX = 120;

/** Writes one audit record (entity type gallery_album or gallery_category). */
async function audit(tx: Tx, entry: { adminId: string; action: string; entityType: "gallery_album" | "gallery_category"; entityId: string; oldValues?: Record<string, unknown> | null; newValues?: Record<string, unknown> | null }) {
  await tx.insert(cmsAuditLogs).values({ adminId: entry.adminId, action: entry.action, entityType: entry.entityType, entityId: entry.entityId, oldValues: entry.oldValues ?? null, newValues: entry.newValues ?? null });
}

/** Revision snapshot of a draft version (content + SEO), written with the same transaction as the save. */
async function snapshot(tx: Tx, albumId: string, version: number, record: GalleryAlbumRecord, adminId: string) {
  await tx.insert(cmsGalleryVersions).values({ albumId, versionNumber: version, content: record as unknown as Record<string, unknown>, seo: record.seo as unknown as Record<string, unknown>, createdBy: adminId });
}

/** Admin-list mirrors of a record (filters, sorting, card thumbnails). */
function mirror(record: GalleryAlbumRecord) {
  const cover = record.photos.find((photo) => photo.id === record.coverPhotoId) ?? record.photos[0];
  return {
    title: record.title,
    categoryId: record.categoryId,
    albumDate: record.albumDate || null,
    location: record.location,
    coverUrl: cover ? (cover.thumbUrl || cover.url) : "",
    photoCount: record.photos.length,
    featured: record.featured,
  };
}

/**
 * Why `slug` cannot be this album's address (null = free): another album uses it, or — albums live at the root URL
 * `/{slug}` — a university, country, post, article, event, reserved route or redirect does. Locks the slug until the
 * transaction ends. An album's own unchanged slug that already collides (pre-migration data) stays editable.
 */
async function slugConflict(tx: Tx, slug: string, exceptId: string | null): Promise<string | null> {
  const rows = await tx.select({ id: cmsGalleryAlbums.id }).from(cmsGalleryAlbums)
    .where(exceptId ? and(eq(cmsGalleryAlbums.slug, slug), ne(cmsGalleryAlbums.id, exceptId)) : eq(cmsGalleryAlbums.slug, slug)).limit(1);
  if (rows.length > 0) return "Another album already uses this web address";
  try {
    const [self] = exceptId ? await tx.select({ slug: cmsGalleryAlbums.slug }).from(cmsGalleryAlbums).where(eq(cmsGalleryAlbums.id, exceptId)).limit(1) : [];
    await claimRootSlug(tx, slug, { type: "gallery-album", id: exceptId }, { allowExistingCollision: self?.slug === slug });
    return null;
  } catch (error) {
    if (error instanceof RootSlugConflictError) return error.message;
    throw error;
  }
}

/** Unique address for a new album: the requested slug or the title, with -2, -3… when already used. */
async function uniqueSlug(tx: Tx, base: string): Promise<string> {
  const root = isSlug(base) ? base : slugify(base) || "album";
  let candidate = root;
  for (let n = 2; await slugConflict(tx, candidate, null); n += 1) {
    if (n > 50) throw new RootSlugConflictError("Could not find a free web address for this album. Enter a different one.");
    candidate = `${root.slice(0, 150)}-${n}`;
  }
  return candidate;
}

function parseAlbum(body: unknown): { ok: true; record: GalleryAlbumRecord } | { ok: false; status: number; message: string; issues: Issue[] } {
  const parsed = gallerySaveSchema.safeParse(body);
  if (parsed.success === false) return { ok: false, status: 400, message: "Check the highlighted album details", issues: issueList(parsed.error) };
  return { ok: true, record: normalizeAlbum(parsed.data) };
}

/** An optional Event link must name an existing Event (any status). Events are never changed by a Gallery write. */
async function eventExists(tx: Tx, id: string | null): Promise<boolean> {
  if (!id) return true;
  const rows = await tx.select({ id: cmsEvents.id }).from(cmsEvents).where(eq(cmsEvents.id, id)).limit(1);
  return rows.length > 0;
}

/** Category must exist and be usable; a visible category is required for public display but not for drafts. */
async function categoryExists(tx: Tx, id: string): Promise<boolean> {
  const rows = await tx.select({ id: cmsGalleryCategories.id }).from(cmsGalleryCategories).where(eq(cmsGalleryCategories.id, id)).limit(1);
  return rows.length > 0;
}

/** Creates a new draft album. Slug is set here (or derived from the title); the public page does not exist yet. */
export async function createAlbum(body: unknown, adminId: string): Promise<AlbumResult> {
  const parsed = parseAlbum(body);
  if (parsed.ok === false) return parsed;
  return getDb().transaction(async (tx): Promise<AlbumResult> => {
    if (!await categoryExists(tx, parsed.record.categoryId)) return { ok: false, status: 400, message: "Choose an existing category" };
    if (!await eventExists(tx, parsed.record.eventId)) return { ok: false, status: 400, message: "Choose an existing Event (or none)" };
    const slug = await uniqueSlug(tx, parsed.record.slug || parsed.record.title);
    const record = { ...parsed.record, slug };
    const [row] = await tx.insert(cmsGalleryAlbums).values({
      ...mirror(record), slug, status: "draft", draft: record as unknown as Record<string, unknown>, draftVersion: 1,
      seo: record.seo as unknown as Record<string, unknown>, createdBy: adminId, updatedBy: adminId,
    }).returning();
    await snapshot(tx, row.id, 1, record, adminId);
    await audit(tx, { adminId, action: "created", entityType: "gallery_album", entityId: row.id, newValues: { slug, status: "draft", version: 1 } });
    return { ok: true, row };
  });
}

/** Saves the draft (the public page never changes). `expectedVersion` prevents overwriting a newer save. */
export async function saveAlbumDraft(id: string, body: unknown, expectedVersion: number, adminId: string): Promise<AlbumResult> {
  const parsed = parseAlbum(body);
  if (parsed.ok === false) return parsed;
  return getDb().transaction(async (tx): Promise<AlbumResult> => {
    const [row] = await tx.select().from(cmsGalleryAlbums).where(eq(cmsGalleryAlbums.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Album not found" };
    if (row.draftVersion !== expectedVersion) return { ok: false, status: 409, message: "This album was changed elsewhere. Reload before saving." };
    if (row.status === "archived") return { ok: false, status: 409, message: "Restore the album before editing it" };
    if (!await categoryExists(tx, parsed.record.categoryId)) return { ok: false, status: 400, message: "Choose an existing category" };
    if (!await eventExists(tx, parsed.record.eventId)) return { ok: false, status: 400, message: "Choose an existing Event (or none)" };
    // The draft may hold a new address; the live address changes only at publication (see publishAlbum).
    const draftSlug = parsed.record.slug || slugify(parsed.record.title);
    if (!isSlug(draftSlug)) return { ok: false, status: 400, message: "Check the highlighted album details", issues: [{ path: ["slug"], message: "Use lowercase letters, numbers and hyphens for the web address" }] };
    const conflict = row.status !== "published" && draftSlug !== row.slug ? await slugConflict(tx, draftSlug, id) : null;
    if (conflict) return { ok: false, status: 409, message: conflict, issues: [{ path: ["slug"], message: conflict }] };
    const record: GalleryAlbumRecord = { ...parsed.record, slug: draftSlug };
    const next = row.draftVersion + 1;
    const [saved] = await tx.update(cmsGalleryAlbums).set({
      ...mirror(record), slug: row.status === "published" ? row.slug : draftSlug, draft: record as unknown as Record<string, unknown>,
      seo: record.seo as unknown as Record<string, unknown>, draftVersion: next, updatedBy: adminId, updatedAt: new Date(),
    }).where(eq(cmsGalleryAlbums.id, id)).returning();
    await snapshot(tx, id, next, record, adminId);
    await audit(tx, { adminId, action: "draft_saved", entityType: "gallery_album", entityId: id, newValues: { version: next, status: row.status } });
    return { ok: true, row: saved };
  });
}

/**
 * Publishes the current draft: the published JSON is an exact copy of the draft at that version, and the live
 * address (slug) is set from it. A changed live address keeps the old URL redirecting to the new one.
 */
export async function publishAlbum(id: string, expectedVersion: number, adminId: string): Promise<AlbumResult> {
  return getDb().transaction(async (tx): Promise<AlbumResult> => {
    const [row] = await tx.select().from(cmsGalleryAlbums).where(eq(cmsGalleryAlbums.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Album not found" };
    if (row.draftVersion !== expectedVersion) return { ok: false, status: 409, message: "This album was changed elsewhere. Reload before publishing." };
    if (row.status === "archived") return { ok: false, status: 409, message: "Restore the album before publishing it" };
    const parsed = parseAlbum(row.draft);
    if (parsed.ok === false) return { ok: false, status: 400, message: "The saved draft is incomplete. Save it again before publishing.", issues: parsed.issues };
    const record = { ...parsed.record, slug: parsed.record.slug || row.slug };
    const problems = publishProblems(record);
    if (problems.length) return { ok: false, status: 400, message: "Complete the required fields before publishing", issues: problems };
    if (!await categoryExists(tx, record.categoryId)) return { ok: false, status: 400, message: "Choose an existing category" };
    if (!await eventExists(tx, record.eventId)) return { ok: false, status: 400, message: "The linked Event no longer exists. Choose another Event or none." };
    const conflict = await slugConflict(tx, record.slug, id);
    if (conflict) return { ok: false, status: 409, message: conflict, issues: [{ path: ["slug"], message: conflict }] };
    const [saved] = await tx.update(cmsGalleryAlbums).set({
      ...mirror(record), slug: record.slug, status: "published", published: record as unknown as Record<string, unknown>,
      publishedVersion: row.draftVersion, publishedAt: new Date(), updatedBy: adminId, updatedAt: new Date(),
    }).where(eq(cmsGalleryAlbums.id, id)).returning();
    await audit(tx, { adminId, action: "published", entityType: "gallery_album", entityId: id, oldValues: { status: row.status }, newValues: { status: "published", version: row.draftVersion, slug: record.slug } });
    if (row.publishedVersion !== null && row.slug !== record.slug) {
      // Root-level /old → /new (the legacy /gallery/images/old address reaches it in one hop as well).
      await recordRootSlugChange(tx, row.slug, record.slug, adminId);
    }
    return { ok: true, row: saved, previousSlug: row.slug !== record.slug ? row.slug : null };
  });
}

/** Takes a published album off the public site. Its draft and published revision are kept. */
export async function unpublishAlbum(id: string, adminId: string): Promise<AlbumResult> {
  return getDb().transaction(async (tx): Promise<AlbumResult> => {
    const [row] = await tx.select().from(cmsGalleryAlbums).where(eq(cmsGalleryAlbums.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Album not found" };
    if (row.status !== "published") return { ok: false, status: 409, message: "Only a published album can be unpublished" };
    const [saved] = await tx.update(cmsGalleryAlbums).set({ status: "draft", updatedBy: adminId, updatedAt: new Date() }).where(eq(cmsGalleryAlbums.id, id)).returning();
    await audit(tx, { adminId, action: "unpublished", entityType: "gallery_album", entityId: id, oldValues: { status: "published" }, newValues: { status: "draft" } });
    return { ok: true, row: saved };
  });
}

/** Removes a published or draft album from the public site and from the admin lists (it can be restored). */
export async function archiveAlbum(id: string, adminId: string): Promise<AlbumResult> {
  return getDb().transaction(async (tx): Promise<AlbumResult> => {
    const [row] = await tx.select().from(cmsGalleryAlbums).where(eq(cmsGalleryAlbums.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Album not found" };
    if (row.status === "archived") return { ok: false, status: 409, message: "The album is already archived" };
    const [saved] = await tx.update(cmsGalleryAlbums).set({ status: "archived", updatedBy: adminId, updatedAt: new Date() }).where(eq(cmsGalleryAlbums.id, id)).returning();
    await audit(tx, { adminId, action: "archived", entityType: "gallery_album", entityId: id, oldValues: { status: row.status }, newValues: { status: "archived" } });
    return { ok: true, row: saved };
  });
}

/** Restores an archived album to draft (it is not published automatically). */
export async function restoreAlbum(id: string, adminId: string): Promise<AlbumResult> {
  return getDb().transaction(async (tx): Promise<AlbumResult> => {
    const [row] = await tx.select().from(cmsGalleryAlbums).where(eq(cmsGalleryAlbums.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Album not found" };
    if (row.status !== "archived") return { ok: false, status: 409, message: "Only an archived album can be restored" };
    const [saved] = await tx.update(cmsGalleryAlbums).set({ status: "draft", updatedBy: adminId, updatedAt: new Date() }).where(eq(cmsGalleryAlbums.id, id)).returning();
    await audit(tx, { adminId, action: "restored", entityType: "gallery_album", entityId: id, oldValues: { status: "archived" }, newValues: { status: "draft" } });
    return { ok: true, row: saved };
  });
}

/**
 * Copies an album's draft as a new draft (new component and photo identifiers; the same media references, so no
 * photograph is duplicated in storage). The copy's title and address get a "copy" suffix.
 */
export async function duplicateAlbum(id: string, adminId: string): Promise<AlbumResult> {
  return getDb().transaction(async (tx): Promise<AlbumResult> => {
    const [row] = await tx.select().from(cmsGalleryAlbums).where(eq(cmsGalleryAlbums.id, id)).limit(1);
    if (!row) return { ok: false, status: 404, message: "Album not found" };
    const parsed = parseAlbum(row.draft);
    if (parsed.ok === false) return { ok: false, status: 409, message: "The saved draft is incomplete and cannot be copied. Save it first." };
    const photoMap = new Map(parsed.record.photos.map((photo) => [photo.id, randomUUID()]));
    const remap = (value: unknown) => typeof value === "string" && photoMap.has(value) ? photoMap.get(value) : value;
    const source = parsed.record;
    const copy: GalleryAlbumRecord = {
      ...source,
      title: `${source.title} (copy)`.slice(0, 160),
      slug: await uniqueSlug(tx, `${source.slug}-copy`),
      photos: source.photos.map((photo) => ({ ...photo, id: photoMap.get(photo.id) ?? randomUUID() })),
      coverPhotoId: (remap(source.coverPhotoId) as string) ?? "",
      components: source.components.map((component) => ({
        ...component, id: randomUUID(),
        data: Object.fromEntries(Object.entries(component.data).map(([key, value]) => [key, key === "photoIds" && Array.isArray(value) ? value.map(remap) : key === "photoId" ? remap(value) : value])),
      })),
    };
    const [saved] = await tx.insert(cmsGalleryAlbums).values({
      ...mirror(copy), slug: copy.slug, status: "draft", draft: copy as unknown as Record<string, unknown>, draftVersion: 1,
      seo: copy.seo as unknown as Record<string, unknown>, createdBy: adminId, updatedBy: adminId,
    }).returning();
    await snapshot(tx, saved.id, 1, copy, adminId);
    await audit(tx, { adminId, action: "duplicated", entityType: "gallery_album", entityId: saved.id, newValues: { from: id } });
    return { ok: true, row: saved };
  });
}

/**
 * Permanently deletes an album in any state. A never-published draft needs write permission; every other album also
 * needs publish permission. Its revisions are removed with it, but shared Media Library assets and Event/category rows remain.
 */
export async function deleteAlbum(id: string, adminId: string, permissions: { canWrite: boolean; canPublish: boolean }): Promise<AlbumResult> {
  return getDb().transaction(async (tx): Promise<AlbumResult> => {
    const [row] = await tx.select().from(cmsGalleryAlbums).where(eq(cmsGalleryAlbums.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Album not found" };
    const neverPublishedDraft = row.status === "draft" && row.publishedVersion === null;
    if (!permissions.canWrite || (!neverPublishedDraft && !permissions.canPublish)) {
      return { ok: false, status: 403, message: neverPublishedDraft ? "You do not have permission to delete Gallery albums." : "Deleting a published, archived or previously published album requires publish permission." };
    }
    const draft = readAlbumRecord(row.draft);
    const published = readAlbumRecord(row.published);
    const photoCount = draft?.photos.length ?? published?.photos.length ?? row.photoCount;
    // Redirects from or to the album's address: the root-level one and the pre-migration /gallery/images/… one.
    const addresses = [rootPath(row.slug), legacyAlbumPath(row.slug)];
    const redirects = await tx.delete(cmsPageRedirects)
      .where(or(inArray(cmsPageRedirects.oldPath, addresses), inArray(cmsPageRedirects.newPath, addresses)))
      .returning({ id: cmsPageRedirects.id });
    // Photos are JSON associations owned by the album; media rows and physical assets are shared and untouched.
    // Gallery version rows cascade from this album row; category and Event rows are independent.
    await tx.insert(cmsAuditLogs).values({
      adminId, action: "gallery.permanently_deleted", entityType: "gallery_album", entityId: id,
      oldValues: { slug: row.slug, status: row.status, title: row.title, publishedVersion: row.publishedVersion },
      newValues: { photoEntriesRemoved: photoCount, redirectsRemoved: redirects.length, deletedAt: new Date().toISOString() },
    });
    await tx.delete(cmsGalleryAlbums).where(eq(cmsGalleryAlbums.id, id));
    return { ok: true, row, photoEntriesRemoved: photoCount };
  });
}

// ── Categories ──────────────────────────────────────────────────────────────────────────────

export type CategoryInput = { name: string; slug?: string; description?: string; sortOrder?: number; isVisible?: boolean };

function parseCategory(body: unknown): { ok: true; value: { name: string; slug: string; description: string; sortOrder: number; isVisible: boolean } } | GalleryFailure {
  if (!body || typeof body !== "object") return { ok: false, status: 400, message: "Invalid request body" };
  const input = body as Record<string, unknown>;
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name || name.length > CATEGORY_NAME_MAX) return { ok: false, status: 400, message: "Check the highlighted category details", issues: [{ path: ["name"], message: `Enter a name of up to ${CATEGORY_NAME_MAX} characters` }] };
  const rawSlug = typeof input.slug === "string" && input.slug.trim() ? input.slug.trim() : slugify(name);
  if (!isSlug(rawSlug)) return { ok: false, status: 400, message: "Check the highlighted category details", issues: [{ path: ["slug"], message: "Use lowercase letters, numbers and hyphens for the web address" }] };
  const description = typeof input.description === "string" ? input.description.trim().slice(0, 300) : "";
  const sortOrder = Number.isInteger(input.sortOrder) && (input.sortOrder as number) >= 0 && (input.sortOrder as number) <= 10000 ? input.sortOrder as number : 0;
  const isVisible = typeof input.isVisible === "boolean" ? input.isVisible : true;
  return { ok: true, value: { name, slug: rawSlug, description, sortOrder, isVisible } };
}

/** Creates a category. Duplicate names (case-insensitive) and slugs are rejected by the database and reported as conflicts. */
export async function createCategory(body: unknown, adminId: string): Promise<CategoryResult> {
  const parsed = parseCategory(body);
  if (parsed.ok === false) return parsed;
  try {
    return await getDb().transaction(async (tx): Promise<CategoryResult> => {
      const [row] = await tx.insert(cmsGalleryCategories).values({ ...parsed.value, updatedAt: new Date() }).returning();
      await audit(tx, { adminId, action: "created", entityType: "gallery_category", entityId: row.id, newValues: { name: row.name, slug: row.slug } });
      return { ok: true, row };
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, status: 409, message: "A category with this name or web address already exists" };
    throw error;
  }
}

/** Updates a category's name, slug, description, order or visibility. */
export async function updateCategory(id: string, body: unknown, adminId: string): Promise<CategoryResult> {
  const parsed = parseCategory(body);
  if (parsed.ok === false) return parsed;
  try {
    return await getDb().transaction(async (tx): Promise<CategoryResult> => {
      const [before] = await tx.select().from(cmsGalleryCategories).where(eq(cmsGalleryCategories.id, id)).for("update");
      if (!before) return { ok: false, status: 404, message: "Category not found" };
      const [row] = await tx.update(cmsGalleryCategories).set({ ...parsed.value, updatedAt: new Date() }).where(eq(cmsGalleryCategories.id, id)).returning();
      await audit(tx, { adminId, action: "updated", entityType: "gallery_category", entityId: id, oldValues: { name: before.name, slug: before.slug, isVisible: before.isVisible }, newValues: { name: row.name, slug: row.slug, isVisible: row.isVisible } });
      return { ok: true, row };
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, status: 409, message: "A category with this name or web address already exists" };
    throw error;
  }
}

/** Saves a new display order for the categories (ids in the desired order). */
export async function reorderCategories(ids: string[], adminId: string): Promise<{ ok: true } | GalleryFailure> {
  if (new Set(ids).size !== ids.length) return { ok: false, status: 400, message: "Each category may appear only once" };
  return getDb().transaction(async (tx): Promise<{ ok: true } | GalleryFailure> => {
    const existing = await tx.select({ id: cmsGalleryCategories.id }).from(cmsGalleryCategories).where(inArray(cmsGalleryCategories.id, ids));
    if (existing.length !== ids.length) return { ok: false, status: 409, message: "The category list changed. Reload and try again." };
    for (const [index, id] of ids.entries()) {
      await tx.update(cmsGalleryCategories).set({ sortOrder: index + 1, updatedAt: new Date() }).where(eq(cmsGalleryCategories.id, id));
    }
    await audit(tx, { adminId, action: "reordered", entityType: "gallery_category", entityId: ids[0] ?? randomUUID(), newValues: { order: ids } });
    return { ok: true };
  });
}

/**
 * Deletes a category. A category that still holds albums is refused unless `moveTo` names another category, in which
 * case every album (drafts, published and archived) moves there in the same transaction.
 */
export async function deleteCategory(id: string, moveTo: string | null, adminId: string): Promise<{ ok: true; moved: number } | GalleryFailure> {
  return getDb().transaction(async (tx): Promise<{ ok: true; moved: number } | GalleryFailure> => {
    const [row] = await tx.select().from(cmsGalleryCategories).where(eq(cmsGalleryCategories.id, id)).for("update");
    if (!row) return { ok: false, status: 404, message: "Category not found" };
    const [{ count }] = await tx.select({ count: sql<number>`count(*)::int` }).from(cmsGalleryAlbums).where(eq(cmsGalleryAlbums.categoryId, id));
    let moved = 0;
    if (count > 0) {
      if (!moveTo || moveTo === id) return { ok: false, status: 409, message: `${count} album${count === 1 ? "" : "s"} use this category. Choose another category to move them to before deleting.` };
      const [target] = await tx.select({ id: cmsGalleryCategories.id }).from(cmsGalleryCategories).where(eq(cmsGalleryCategories.id, moveTo)).limit(1);
      if (!target) return { ok: false, status: 400, message: "Choose an existing category to move the albums to" };
      await tx.update(cmsGalleryAlbums).set({ categoryId: moveTo, updatedAt: new Date() }).where(eq(cmsGalleryAlbums.categoryId, id));
      moved = count;
    }
    await tx.delete(cmsGalleryCategories).where(eq(cmsGalleryCategories.id, id));
    await audit(tx, { adminId, action: "deleted", entityType: "gallery_category", entityId: id, oldValues: { name: row.name, slug: row.slug }, newValues: { movedAlbums: moved, movedTo: moveTo } });
    return { ok: true, moved };
  });
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";
}
