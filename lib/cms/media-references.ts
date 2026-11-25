import { inArray, sql } from "drizzle-orm";
import { cmsMedia } from "@/drizzle/schema";
import { collectCmsMediaUrls } from "@/lib/cms/media";

type Tx = Parameters<Parameters<ReturnType<typeof import("@/drizzle").getDb>["transaction"]>[0]>[0];

/** Called inside a cms_media_references advisory-locked transaction. */
export async function cmsMediaReferencesExist(tx: Tx, value: unknown): Promise<boolean> {
  const urls = [...collectCmsMediaUrls(value)];
  if (!urls.length) return true;
  const rows = await tx.select({ fileUrl: cmsMedia.fileUrl }).from(cmsMedia).where(inArray(cmsMedia.fileUrl, urls)).for("key share");
  const existing = new Set(rows.map((row) => row.fileUrl));
  return urls.every((url) => existing.has(url));
}

/**
 * Tables never searched by findMediaReferences(): cms_media itself, and history/credential/personal-data tables
 * where an old URL records the past rather than content. Shared with the migration tool
 * (scripts/lib/media-references.mts).
 */
export const MEDIA_REFERENCE_EXCLUDED_TABLES: ReadonlySet<string> = new Set([
  "cms_media", "cms_audit_logs", "admin_users", "admin_sessions", "admin_login_attempts", "admin_roles", "admin_permissions",
  "admin_role_permissions", "admin_user_roles", "leads", "lead_notifications", "cms_event_registrations", "users",
]);

/**
 * Where CMS media URLs are still used, for the media delete route: "table.column" list per url, absent when unused.
 * Every text, varchar, json and jsonb column of every public table is searched (columns discovered from the schema;
 * json searched as text, so drafts, published snapshots, version history, gallery thumbnails/covers and nested
 * content all count), in ONE statement over a parameterised url list. Empty urls are ignored.
 */
export async function findMediaReferences(tx: Tx, urls: string[]): Promise<Map<string, string[]>> {
  const unique = [...new Set(urls.filter((url) => url.length > 0))];
  const found = new Map<string, string[]>();
  if (unique.length === 0) return found;
  const columns = [...await tx.execute(sql`
    select table_name, column_name, data_type from information_schema.columns
    where table_schema = 'public' and data_type in ('text', 'character varying', 'jsonb', 'json')
    order by table_name, column_name`)]
    .filter((row) => !MEDIA_REFERENCE_EXCLUDED_TABLES.has(String(row.table_name)))
    .map((row) => ({ table: String(row.table_name), column: String(row.column_name), json: row.data_type === "jsonb" || row.data_type === "json" }));
  if (columns.length === 0) return found;
  const parts = columns.map((c) => {
    const value = c.json ? sql`s.${sql.identifier(c.column)}::text` : sql`s.${sql.identifier(c.column)}`;
    return sql`select distinct ${`${c.table}.${c.column}`}::text as col, n.url
      from public.${sql.identifier(c.table)} s join needles n on position(n.url in ${value}) > 0`;
  });
  const rows = await tx.execute(sql`
    with needles(url) as (select unnest(array[${sql.join(unique.map((url) => sql`${url}::text`), sql`, `)}]))
    ${sql.join(parts, sql` union all `)}`);
  for (const row of rows) {
    const url = String(row.url);
    found.set(url, [...(found.get(url) ?? []), String(row.col)]);
  }
  return found;
}
