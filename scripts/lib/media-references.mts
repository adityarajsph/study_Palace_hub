// Reference search for CMS media URLs, used by scripts/migrate-media-to-cloudinary.mts (and its test).
//
// A media URL is "referenced" by a row when the column's text (jsonb/json cast to text, so any nesting depth is
// covered) contains the URL as a substring — position(url in text) > 0. A reference is "embedded" (unsafe to rewrite)
// when the URL is directly preceded by a host/path character, i.e. it sits inside a longer absolute URL.
//
// findReferences() answers this for MANY urls in ONE statement: every content column is scanned once and joined
// against the parameterised url list, so the cost no longer multiplies by (urls × columns). Results are identical
// to the per-url, per-column form kept below as findReferencesPerUrl() (the test oracle).
import type postgres from "postgres";
import { MEDIA_REFERENCE_EXCLUDED_TABLES } from "@/lib/cms/media-references";

export type Column = { table: string; column: string; type: string };
export type RefCounts = { rows: number; embedded: number };
/** column key "table.column" → counts; only columns with at least one referencing row are present. */
export type References = Record<string, RefCounts>;
/** Tagged-template SQL handle: the pool or a transaction. */
export type Q = postgres.TransactionSql;

/** Never searched or rewritten — the same list the media delete route uses (lib/cms/media-references.ts). */
export const EXCLUDED_TABLES = MEDIA_REFERENCE_EXCLUDED_TABLES;

export async function contentColumns(tx: Q): Promise<Column[]> {
  const rows = await tx<{ table_name: string; column_name: string; data_type: string }[]>`
    select table_name, column_name, data_type from information_schema.columns
    where table_schema = 'public' and data_type in ('text', 'character varying', 'jsonb', 'json') order by table_name, column_name`;
  return rows.filter((r) => !EXCLUDED_TABLES.has(r.table_name)).map((r) => ({ table: r.table_name, column: r.column_name, type: r.data_type }));
}

export const asText = (tx: Q, c: Column) => (c.type === "jsonb" || c.type === "json" ? tx`${tx(c.column)}::text` : tx`${tx(c.column)}`);
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const embeddedPattern = (url: string) => `[A-Za-z0-9._~:%-]${escapeRegex(url)}`;

/**
 * References of every url in `urls`, per column — one SQL statement for all urls and columns. Columns are scanned
 * once each (UNION ALL of one aggregate per column over the shared, parameterised url list); only matching
 * (url, column) counts are returned, so memory is bounded by urls × referencing columns.
 */
export async function findReferences(tx: Q, columns: Column[], urls: string[]): Promise<Map<string, References>> {
  const unique = [...new Set(urls.filter((u) => u.length > 0))];
  const out = new Map<string, References>(unique.map((u) => [u, {}]));
  if (unique.length === 0 || columns.length === 0) return out;
  const patterns = unique.map(embeddedPattern);
  const parts = columns.map((c) => tx`
    select ${`${c.table}.${c.column}`}::text as col, n.url, count(*)::int as rows, count(*) filter (where s.v ~ n.re)::int as embedded
    from (select ${asText(tx, c)} as v from public.${tx(c.table)}) s
    join needles n on position(n.url in s.v) > 0
    group by n.url`);
  const unionAll = parts.reduce((acc, part) => tx`${acc} union all ${part}`);
  const rows = await tx<{ col: string; url: string; rows: number; embedded: number }[]>`
    with needles(url, re) as (select * from unnest(${unique}::text[], ${patterns}::text[]))
    ${unionAll}`;
  for (const r of rows) out.get(r.url)![r.col] = { rows: r.rows, embedded: r.embedded };
  return out;
}

/** Original per-url, per-column search (urls × columns round trips). Kept only as the oracle for tests. */
export async function findReferencesPerUrl(tx: Q, columns: Column[], url: string): Promise<References> {
  const found: References = {};
  const embedded = embeddedPattern(url);
  for (const c of columns) {
    const [r] = await tx<{ n: number; e: number }[]>`
      select count(*)::int as n, count(*) filter (where ${asText(tx, c)} ~ ${embedded})::int as e
      from public.${tx(c.table)} where position(${url} in ${asText(tx, c)}) > 0`;
    if (r.n > 0) found[`${c.table}.${c.column}`] = { rows: r.n, embedded: r.e };
  }
  return found;
}

/** Replaces `from` with `to` in the given columns (exact substring, all occurrences); returns rows changed per column. */
export async function rewrite(tx: Q, columns: Column[], from: string, to: string) {
  const counts: Record<string, number> = {};
  for (const c of columns) {
    const value = c.type === "jsonb" ? tx`replace(${tx(c.column)}::text, ${from}, ${to})::jsonb`
      : c.type === "json" ? tx`replace(${tx(c.column)}::text, ${from}, ${to})::json`
      : tx`replace(${tx(c.column)}, ${from}, ${to})`;
    const result = await tx`update public.${tx(c.table)} set ${tx(c.column)} = ${value} where position(${from} in ${asText(tx, c)}) > 0`;
    if (result.count > 0) counts[`${c.table}.${c.column}`] = result.count;
  }
  return counts;
}
