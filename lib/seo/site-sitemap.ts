/**
 * Site-wide sitemap entries for the pages that have no sitemap of their own: the homepage, the Website Pages, the
 * public listing pages, active country pages, and published country posts and university pages. Blog, Events and the
 * Image Gallery keep their own sitemaps (listed in robots.txt), so their URLs are not repeated here.
 *
 * Rules: only public, published, active content; only self-canonical URLs (a page whose canonical points elsewhere is
 * left out); lastModified only where a genuine publication date exists (never "now" on every request).
 * Individual records are listed at their root URL `/{slug}` (lib/cms/root-slugs); a record whose slug is shared with
 * another record keeps its previous address until an administrator resolves the collision.
 */
import { and, eq, isNull, lte, or } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsPages, cmsSeo, countries, universities } from "@/drizzle/schema";
import { SITE_PAGES } from "@/lib/cms/site-pages/registry";
import { getPublishedSitePage } from "@/lib/cms/site-pages/page";
import { listActiveCountryRecords } from "@/lib/cms/records";
import { siteOrigin } from "@/lib/cms/blogs/seo";
import { ambiguousRootSlugs } from "@/lib/cms/root-slugs/registry";
import { legacyCountryPath, legacyCountryPostPath, publicPathFor } from "@/lib/cms/root-slugs/rules";
import { publicDataFailure } from "@/lib/cms/public-data";
import { isMbbsCountryPageSlug } from "@/lib/cms/country-page-seo";
import { publishedCountryPageIndexing } from "@/lib/cms/country-pages";

export type SitemapEntry = { url: string; lastModified?: Date; changeFrequency?: "daily" | "weekly" | "monthly"; priority?: number };

/** Routes listed by another sitemap (Blog, Events, Image Gallery). */
const COVERED_ELSEWHERE = new Set(["/collections/blog", "/collections/events", "/gallery/images"]);

/** A canonical is "self" when it is empty or resolves to the page's own path on this site. */
function isSelf(canonical: string | null | undefined, path: string): boolean {
  const value = (canonical ?? "").trim();
  if (!value) return true;
  if (value.startsWith("/") && !value.startsWith("//")) return value.replace(/\/+$/, "") === path;
  try {
    const url = new URL(value);
    return `${url.protocol}//${url.host}` === siteOrigin() && url.pathname.replace(/\/+$/, "") === path;
  } catch { return false; }
}

export async function siteSitemapEntries(): Promise<SitemapEntry[]> {
  const origin = siteOrigin();
  const entries: SitemapEntry[] = [{ url: `${origin}/`, changeFrequency: "weekly", priority: 1 }];
  const seen = new Set<string>(["/"]);
  const push = (path: string, extra: Omit<SitemapEntry, "url"> = {}) => {
    if (seen.has(path) || COVERED_ELSEWHERE.has(path)) return;
    seen.add(path);
    entries.push({ url: `${origin}${path}`, ...extra });
  };

  // Website Pages and public listing pages (their content is edited in the CMS; no per-page date is recorded).
  const listings = ["/countries", "/universities", "/mbbs-abroad"];
  for (const page of SITE_PAGES) {
    if (!page.route || !page.route.startsWith("/") || listings.includes(page.route)) continue;
    // Legal pages without a published version show a "being prepared" notice marked noindex (InformationPage): not listed.
    if (page.group === "legal" && !(await getPublishedSitePage(page.key))) continue;
    push(page.route, { changeFrequency: "monthly", priority: 0.6 });
  }
  for (const path of listings) push(path, { changeFrequency: "weekly", priority: 0.7 });

  const ambiguous = await ambiguousRootSlugs();
  // Active country landing pages (canonical /<slug>; /countries/<slug> while the slug is shared).
  const activeCountries = await listActiveCountryRecords();
  // The 13 MBBS country pages honour their published SEO: "hide from search results" and a canonical pointing
  // elsewhere both leave the page out (other countries are listed exactly as before).
  let mbbsIndexing = new Map<string, { robotsIndex?: boolean; canonical?: string }>();
  try { mbbsIndexing = await publishedCountryPageIndexing(activeCountries.filter((country) => isMbbsCountryPageSlug(country.slug)).map((country) => country.id)); }
  catch (error) { publicDataFailure("siteSitemapEntries", error); }
  for (const country of activeCountries) {
    const path = ambiguous.has(country.slug) ? legacyCountryPath(country.slug) : publicPathFor("country", country.slug);
    const seo = isMbbsCountryPageSlug(country.slug) ? mbbsIndexing.get(country.id) : undefined;
    if (seo && (seo.robotsIndex === false || !isSelf(seo.canonical, path))) continue;
    push(path, { changeFrequency: "weekly", priority: 0.7 });
  }

  try {
    const db = getDb();
    const now = new Date();
    // Published country posts (/<slug>; /mbbs-abroad/<slug> while the slug is shared), self-canonical only.
    const posts = await db.select({ slug: cmsPages.slug, publishedAt: cmsPages.publishedAt, canonical: cmsSeo.canonicalUrl })
      .from(cmsPages).innerJoin(countries, eq(cmsPages.countryId, countries.id)).leftJoin(cmsSeo, eq(cmsSeo.pageId, cmsPages.id))
      .where(and(eq(cmsPages.contentType, "post"), eq(cmsPages.status, "published"), eq(countries.isActive, true), or(isNull(cmsPages.publishedAt), lte(cmsPages.publishedAt, now))));
    for (const post of posts) {
      const path = ambiguous.has(post.slug) ? legacyCountryPostPath(post.slug) : publicPathFor("country-post", post.slug);
      if (isSelf(post.canonical, path)) push(path, { lastModified: post.publishedAt ?? undefined, changeFrequency: "weekly", priority: 0.7 });
    }
    // Published university pages (canonical /<university>; /mbbs-abroad/<country>/<university> while the slug is shared), self-canonical only.
    const pages = await db.select({ countrySlug: countries.slug, universitySlug: universities.slug, publishedAt: cmsPages.publishedAt, canonical: cmsSeo.canonicalUrl })
      .from(cmsPages).innerJoin(universities, eq(cmsPages.universityId, universities.id)).innerJoin(countries, eq(universities.countryId, countries.id))
      .leftJoin(cmsSeo, eq(cmsSeo.pageId, cmsPages.id))
      .where(and(eq(cmsPages.contentType, "page"), eq(cmsPages.status, "published"), eq(universities.published, true), eq(countries.isActive, true)));
    for (const page of pages) {
      const path = ambiguous.has(page.universitySlug) ? `/mbbs-abroad/${page.countrySlug}/${page.universitySlug}` : publicPathFor("university", page.universitySlug);
      if (isSelf(page.canonical, path)) push(path, { lastModified: page.publishedAt ?? undefined, changeFrequency: "monthly", priority: 0.6 });
    }
  } catch (error) {
    // Never serve a partial sitemap (search engines would drop the missing URLs); a 500 is retried by crawlers.
    publicDataFailure("siteSitemapEntries", error);
  }
  return entries;
}
