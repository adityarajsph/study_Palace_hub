/**
 * Inactive countries and their universities, for the few public lists that are not read from the catalogue: the
 * Navbar's built-in country list and the homepage/"Study in Abroad" cards (built in or saved in the CMS). They are
 * filtered while rendering; saved CMS content is never changed.
 *
 * Pure and client-safe. The list travels to the browser as hashes, because an inactive country can be an unannounced
 * draft whose name must not appear in the page source.
 */
export type HiddenCatalogue = { countries: number[]; universities: number[] };
export type CatalogueItem = { name?: string | null; href?: string | null };
type NamedRecord = { name: string; slug: string };

export const NOTHING_HIDDEN: HiddenCatalogue = { countries: [], universities: [] };

const slugOf = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** "MBBS in Russia", "mbbs-in-russia" and "russia" are the same country. */
const countryKey = (value: string) => slugOf(value).replace(/^mbbs-in-/, "");
/** 32-bit FNV-1a. */
function hash(value: string): number {
  let result = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) result = Math.imul(result ^ value.charCodeAt(index), 0x01000193);
  return result >>> 0;
}

export function hiddenCatalogue(countries: NamedRecord[], universities: NamedRecord[]): HiddenCatalogue {
  const keys = (rows: NamedRecord[], key: (value: string) => string) => [...new Set(rows.flatMap((row) => [hash(key(row.name)), hash(key(row.slug))]))];
  return { countries: keys(countries, countryKey), universities: keys(universities, slugOf) };
}

/** Record slugs a site link opens: `/{slug}`, the older nested addresses, and `/universities?country={slug}`. */
function linkedSlugs(href: string): string[] {
  if (!href.startsWith("/") || href.startsWith("//")) return [];
  const [path, query = ""] = href.split("#")[0].split("?");
  const segments = path.split("/").filter(Boolean);
  const country = segments[0] === "universities" ? new URLSearchParams(query).get("country") : null;
  const slugs = segments.length === 1 ? segments : ["countries", "universities", "mbbs-abroad"].includes(segments[0]) ? segments.slice(1) : [];
  return country ? [...slugs, country] : slugs;
}

/** True when the item is, or links to, an inactive country or one of its universities. */
export function isHiddenItem(hidden: HiddenCatalogue, { name, href }: CatalogueItem): boolean {
  if (!hidden.countries.length) return false;
  return [name ?? "", ...linkedSlugs(href ?? "")].some((value) => value !== "" &&
    (hidden.countries.includes(hash(countryKey(value))) || hidden.universities.includes(hash(slugOf(value)))));
}

/** A comma-separated country list ("Russia, Georgia, Nepal") without the inactive countries. */
export function visibleCountryNames(hidden: HiddenCatalogue, text: string): string {
  const names = text.split(",").map((name) => name.trim());
  const visible = names.filter((name) => !isHiddenItem(hidden, { name }));
  return visible.length === names.length ? text : visible.join(", ");
}
