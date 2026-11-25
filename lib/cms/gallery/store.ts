/**
 * Image Gallery reads. Public reads return only PUBLISHED albums in VISIBLE categories, from the published revision.
 * Admin reads return drafts, archived albums and statistics. Nothing here writes.
 */
import { and, asc, desc, eq, ilike, isNotNull, ne, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsEvents, cmsGalleryAlbums, cmsGalleryCategories } from "@/drizzle/schema";
import { findPhoto, readAlbumRecord, type GalleryAlbumRecord, type GallerySeo } from "@/lib/cms/gallery/model";
import type { AlbumRow, CategoryRow } from "@/lib/cms/gallery/workflow";

export type PublicAlbum = {
  id: string;
  slug: string;
  title: string;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  /** "YYYY-MM-DD" or "". */
  albumDate: string;
  /** Long, human-readable date (UTC calendar date, so it never shifts a day) or "". */
  dateLabel: string;
  location: string;
  shortDescription: string;
  photoCount: number;
  coverUrl: string;
  coverAlt: string;
  /** Sort keys for the default order (album date, then publication time). */
  dateValue: number;
  publishedValue: number;
  record: GalleryAlbumRecord;
  seo: GallerySeo;
};

export const formatAlbumDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};

/** Converts a published row and its category into the public album view (null when the stored record is unreadable). */
export function toPublicAlbum(row: AlbumRow, category: Pick<CategoryRow, "name" | "slug" | "id">): PublicAlbum | null {
  const record = readAlbumRecord(row.published);
  if (!record || row.publishedVersion === null) return null;
  const cover = findPhoto(record, record.coverPhotoId) ?? record.photos[0] ?? null;
  return {
    id: row.id,
    slug: row.slug,
    title: record.title,
    categoryId: category.id,
    categoryName: category.name,
    categorySlug: category.slug,
    albumDate: record.albumDate,
    dateLabel: formatAlbumDate(record.albumDate),
    location: record.location,
    shortDescription: record.shortDescription,
    photoCount: record.photos.length,
    coverUrl: cover ? (cover.thumbUrl || cover.url) : "",
    coverAlt: cover ? cover.alt : "",
    dateValue: record.albumDate ? Date.parse(`${record.albumDate}T00:00:00Z`) : 0,
    publishedValue: row.publishedAt ? row.publishedAt.getTime() : 0,
    record,
    seo: record.seo,
  };
}

/** Default public order: newest album date first, publication time as the deterministic tie-breaker. */
export function sortAlbumsDefault(albums: PublicAlbum[]): PublicAlbum[] {
  return [...albums].sort((a, b) => (b.dateValue - a.dateValue) || (b.publishedValue - a.publishedValue) || a.slug.localeCompare(b.slug));
}

/** Published albums in visible categories, in the default order. */
export async function listPublicAlbums(): Promise<PublicAlbum[]> {
  const rows = await getDb().select({ album: cmsGalleryAlbums, category: cmsGalleryCategories })
    .from(cmsGalleryAlbums)
    .innerJoin(cmsGalleryCategories, eq(cmsGalleryCategories.id, cmsGalleryAlbums.categoryId))
    .where(and(eq(cmsGalleryAlbums.status, "published"), eq(cmsGalleryCategories.isVisible, true)));
  return sortAlbumsDefault(rows.map(({ album, category }) => toPublicAlbum(album, category)).filter((item): item is PublicAlbum => item !== null));
}

/** One public album by its live address, or null (drafts, archived albums and hidden categories are not public). */
export async function getPublicAlbum(slug: string): Promise<PublicAlbum | null> {
  const rows = await getDb().select({ album: cmsGalleryAlbums, category: cmsGalleryCategories })
    .from(cmsGalleryAlbums)
    .innerJoin(cmsGalleryCategories, eq(cmsGalleryCategories.id, cmsGalleryAlbums.categoryId))
    .where(and(eq(cmsGalleryAlbums.slug, slug), eq(cmsGalleryAlbums.status, "published"), eq(cmsGalleryCategories.isVisible, true)))
    .limit(1);
  const [first] = rows;
  return first ? toPublicAlbum(first.album, first.category) : null;
}

/** Visible categories in display order (the public filter). */
export async function listPublicCategories(): Promise<CategoryRow[]> {
  return getDb().select().from(cmsGalleryCategories).where(eq(cmsGalleryCategories.isVisible, true)).orderBy(asc(cmsGalleryCategories.sortOrder), asc(cmsGalleryCategories.name));
}

/** Other public albums (never the current one), optionally from the same category. */
export function relatedAlbums(all: PublicAlbum[], current: PublicAlbum, options: { max: number; sameCategory: boolean }): PublicAlbum[] {
  return all.filter((album) => album.id !== current.id && (!options.sameCategory || album.categoryId === current.categoryId)).slice(0, options.max);
}

// ── Admin reads ─────────────────────────────────────────────────────────────────────────────

export type AdminAlbumStatus = "all" | "draft" | "published" | "archived";
export type AdminAlbumSort = "updated" | "date" | "title";
export type AdminAlbumQuery = { q: string; status: AdminAlbumStatus; categoryId?: string; from?: string; to?: string; sort: AdminAlbumSort; page: number; pageSize: number };

export type AdminAlbumItem = {
  id: string; slug: string; title: string; categoryId: string; categoryName: string; albumDate: string | null; location: string;
  coverUrl: string; photoCount: number; status: string; featured: boolean; publishedVersion: number | null; draftVersion: number;
  createdAt: string; updatedAt: string; publishedAt: string | null;
};

const toAdminItem = (row: AlbumRow, categoryName: string): AdminAlbumItem => ({
  id: row.id, slug: row.slug, title: row.title, categoryId: row.categoryId, categoryName, albumDate: row.albumDate, location: row.location,
  coverUrl: row.coverUrl, photoCount: row.photoCount, status: row.status, featured: row.featured, publishedVersion: row.publishedVersion,
  draftVersion: row.draftVersion, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(), publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
});

/** Admin album list with search, category, status, date range, sorting and pagination, plus overview statistics. */
export async function listAdminAlbums(query: AdminAlbumQuery) {
  const conditions: SQL[] = [];
  if (query.status !== "all") conditions.push(eq(cmsGalleryAlbums.status, query.status));
  if (query.categoryId) conditions.push(eq(cmsGalleryAlbums.categoryId, query.categoryId));
  if (query.q) conditions.push(or(ilike(cmsGalleryAlbums.title, `%${escapeLike(query.q)}%`), ilike(cmsGalleryAlbums.slug, `%${escapeLike(query.q)}%`))!);
  if (query.from) conditions.push(sql`${cmsGalleryAlbums.albumDate} >= ${query.from}::date`);
  if (query.to) conditions.push(sql`${cmsGalleryAlbums.albumDate} <= ${query.to}::date`);
  const where = conditions.length ? and(...conditions) : undefined;
  const order = query.sort === "title" ? [asc(cmsGalleryAlbums.title), desc(cmsGalleryAlbums.id)]
    : query.sort === "date" ? [sql`${cmsGalleryAlbums.albumDate} DESC NULLS LAST`, desc(cmsGalleryAlbums.id)]
    : [desc(cmsGalleryAlbums.updatedAt), desc(cmsGalleryAlbums.id)];
  const db = getDb();
  const [rows, [{ total }], statusRows, categoryRows, photoRows] = await Promise.all([
    db.select({ album: cmsGalleryAlbums, categoryName: cmsGalleryCategories.name }).from(cmsGalleryAlbums)
      .innerJoin(cmsGalleryCategories, eq(cmsGalleryCategories.id, cmsGalleryAlbums.categoryId))
      .where(where).orderBy(...order).limit(query.pageSize).offset((query.page - 1) * query.pageSize),
    db.select({ total: sql<number>`count(*)::int` }).from(cmsGalleryAlbums).where(where),
    db.select({ status: cmsGalleryAlbums.status, count: sql<number>`count(*)::int` }).from(cmsGalleryAlbums).groupBy(cmsGalleryAlbums.status),
    db.select({ count: sql<number>`count(*)::int` }).from(cmsGalleryCategories),
    db.select({ photos: sql<number>`coalesce(sum(${cmsGalleryAlbums.photoCount}), 0)::int` }).from(cmsGalleryAlbums).where(ne(cmsGalleryAlbums.status, "archived")),
  ]);
  const byStatus = Object.fromEntries(statusRows.map((row) => [row.status, row.count]));
  const stats = {
    totalAlbums: statusRows.reduce((sum, row) => sum + row.count, 0),
    published: byStatus.published ?? 0,
    drafts: byStatus.draft ?? 0,
    archived: byStatus.archived ?? 0,
    totalPhotos: photoRows[0]?.photos ?? 0,
    totalCategories: categoryRows[0]?.count ?? 0,
  };
  return { items: rows.map(({ album, categoryName }) => toAdminItem(album, categoryName)), total, stats };
}

/** The album row for the editor (drafts included). */
export async function getAdminAlbum(id: string): Promise<AlbumRow | null> {
  const [row] = await getDb().select().from(cmsGalleryAlbums).where(eq(cmsGalleryAlbums.id, id)).limit(1);
  return row ?? null;
}

/** All categories with the number of albums in each (admin category management). */
export async function listAdminCategories() {
  const rows = await getDb().select({
    category: cmsGalleryCategories,
    albumCount: sql<number>`(select count(*)::int from ${cmsGalleryAlbums} where ${cmsGalleryAlbums.categoryId} = ${cmsGalleryCategories.id})`,
    publishedCount: sql<number>`(select count(*)::int from ${cmsGalleryAlbums} where ${cmsGalleryAlbums.categoryId} = ${cmsGalleryCategories.id} and ${cmsGalleryAlbums.status} = 'published')`,
  }).from(cmsGalleryCategories).orderBy(asc(cmsGalleryCategories.sortOrder), asc(cmsGalleryCategories.name));
  return rows.map(({ category, albumCount, publishedCount }) => ({ ...category, createdAt: category.createdAt.toISOString(), updatedAt: category.updatedAt.toISOString(), albumCount, publishedCount }));
}

/** Published albums' slugs and dates for the sitemap (visible categories only). */
export async function publishedAlbumEntries(): Promise<Array<{ slug: string; updatedAt: Date }>> {
  const rows = await getDb().select({ slug: cmsGalleryAlbums.slug, updatedAt: cmsGalleryAlbums.updatedAt, publishedAt: cmsGalleryAlbums.publishedAt, published: cmsGalleryAlbums.published })
    .from(cmsGalleryAlbums)
    .innerJoin(cmsGalleryCategories, eq(cmsGalleryCategories.id, cmsGalleryAlbums.categoryId))
    .where(and(eq(cmsGalleryAlbums.status, "published"), eq(cmsGalleryCategories.isVisible, true), isNotNull(cmsGalleryAlbums.publishedAt)));
  return rows
    .filter((row) => readAlbumRecord(row.published)?.seo.robots !== "noindex")
    .map((row) => ({ slug: row.slug, updatedAt: row.publishedAt ?? row.updatedAt }));
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

// ── Event links (optional) ──────────────────────────────────────────────────────────────────

/** Event choices for an album link: a title search (up to `limit`) plus, always, the currently linked Event by identifier. Title, status and date only. */
export async function searchEventOptions(options: { q: string; selectedId: string | null; limit: number }): Promise<Array<{ id: string; title: string; status: string; startAt: string | null }>> {
  const db = getDb();
  const cols = { id: cmsEvents.id, title: cmsEvents.title, status: cmsEvents.status, startAt: cmsEvents.startAt };
  const rows = await db.select(cols).from(cmsEvents)
    .where(options.q ? ilike(cmsEvents.title, `%${escapeLike(options.q)}%`) : undefined)
    .orderBy(desc(cmsEvents.startAt), asc(cmsEvents.title)).limit(options.limit);
  const linked = options.selectedId && !rows.some((row) => row.id === options.selectedId)
    ? await db.select(cols).from(cmsEvents).where(eq(cmsEvents.id, options.selectedId)).limit(1)
    : [];
  return [...linked, ...rows].map((row) => ({ id: row.id, title: row.title, status: row.status, startAt: row.startAt ? row.startAt.toISOString() : null }));
}

/** The public address and title of a linked Event, only when that Event is published. Null otherwise. */
export async function publicEventLink(eventId: string | null): Promise<{ title: string; href: string } | null> {
  if (!eventId) return null;
  const [row] = await getDb().select({ title: cmsEvents.title, slug: cmsEvents.slug }).from(cmsEvents)
    .where(and(eq(cmsEvents.id, eventId), eq(cmsEvents.status, "published"))).limit(1);
  return row ? { title: row.title, href: `/${row.slug}` } : null;
}
