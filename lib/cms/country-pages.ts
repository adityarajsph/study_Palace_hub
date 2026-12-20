import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsPageVersions, cmsPages, cmsSections, cmsSeo } from "@/drizzle/schema";
import { COUNTRY_PAGE_SECTIONS, countryPageContentSchema, type CountryPageContent } from "@/lib/cms/country-page-schema";
import { publicDataFailure } from "@/lib/cms/public-data";
import { readCountryPageSeoExtra, type CountryPageSeoExtra } from "@/lib/cms/country-page-seo";

/**
 * Country landing pages are `cms_pages` rows owned by one country (`country_id`, no university) with
 * the fixed slug `country-<countryId>`. Drafts are version snapshots (`cms_page_versions`);
 * publishing writes one `cms_sections` row per component plus `cms_seo`. Status: draft / published / archived.
 */
export const countryPageSlug = (countryId: string) => `country-${countryId}`;

/** Published content as stored in cms_sections, or null when there is no valid published page. */
export function contentFromSections(rows: Array<{ sectionType: string; content: Record<string, unknown> }>): CountryPageContent | null {
  const byKey = Object.fromEntries(rows.map((row) => [row.sectionType, row.content]));
  const parsed = countryPageContentSchema.safeParse(Object.fromEntries(COUNTRY_PAGE_SECTIONS.map(({ key }) => [key, byKey[key]])));
  return parsed.success ? parsed.data : null;
}

/**
 * Blog-parity SEO extras of the PUBLISHED version: the newest snapshot with status "published" is written in the same
 * transaction as cms_sections/cms_seo, so it is exactly what visitors see (later draft snapshots are ignored).
 */
async function publishedSeoExtra(pageId: string): Promise<CountryPageSeoExtra> {
  const [row] = await getDb().select({ seo: sql<unknown>`${cmsPageVersions.snapshot} -> 'seo'` }).from(cmsPageVersions)
    .where(and(eq(cmsPageVersions.pageId, pageId), sql`${cmsPageVersions.snapshot} ->> 'status' = 'published'`))
    .orderBy(desc(cmsPageVersions.versionNumber)).limit(1);
  return readCountryPageSeoExtra(row?.seo);
}

/**
 * Sitemap helper for the 13 MBBS pages: published-version canonical and search visibility per country id (countries
 * without a published CMS page are absent). One query.
 */
export async function publishedCountryPageIndexing(countryIds: string[]): Promise<Map<string, CountryPageSeoExtra>> {
  if (!countryIds.length) return new Map();
  const rows = await getDb().selectDistinctOn([cmsPages.countryId], { countryId: cmsPages.countryId, seo: sql<unknown>`${cmsPageVersions.snapshot} -> 'seo'` })
    .from(cmsPages).innerJoin(cmsPageVersions, eq(cmsPageVersions.pageId, cmsPages.id))
    .where(and(inArray(cmsPages.countryId, countryIds), isNull(cmsPages.universityId), eq(cmsPages.contentType, "page"), eq(cmsPages.status, "published"),
      sql`${cmsPages.slug} = 'country-' || ${cmsPages.countryId}::text`, sql`${cmsPageVersions.snapshot} ->> 'status' = 'published'`))
    .orderBy(cmsPages.countryId, desc(cmsPageVersions.versionNumber));
  return new Map(rows.filter((row) => row.countryId).map((row) => [row.countryId as string, readCountryPageSeoExtra(row.seo)]));
}

/**
 * For the public route: null when no valid page is published (the existing country page is shown); throws on a database
 * error. `withSeoExtra` (the 13 MBBS pages only) also returns the published Blog-parity SEO values and dates.
 */
export async function getPublishedCountryPage(countryId: string, options: { withSeoExtra?: boolean } = {}) {
  try {
    const db = getDb();
    const [page] = await db.select({ id: cmsPages.id, title: cmsPages.title, featuredImage: cmsPages.featuredImage, publishedAt: cmsPages.publishedAt, updatedAt: cmsPages.updatedAt }).from(cmsPages)
      .where(and(eq(cmsPages.slug, countryPageSlug(countryId)), eq(cmsPages.countryId, countryId), isNull(cmsPages.universityId), eq(cmsPages.contentType, "page"), eq(cmsPages.status, "published")))
      .limit(1);
    if (!page) return null;
    const [rows, seoRows] = await Promise.all([
      db.select({ sectionType: cmsSections.sectionType, content: cmsSections.content }).from(cmsSections).where(eq(cmsSections.pageId, page.id)).orderBy(asc(cmsSections.sortOrder)),
      db.select().from(cmsSeo).where(eq(cmsSeo.pageId, page.id)).limit(1),
    ]);
    const content = contentFromSections(rows);
    if (!content) {
      console.error("getPublishedCountryPage rejected malformed country page", { countryId });
      return null;
    }
    const seo = seoRows[0];
    const extra = options.withSeoExtra ? await publishedSeoExtra(page.id) : null;
    return {
      content, seo: { title: seo?.metaTitle ?? "", description: seo?.metaDescription ?? "", keywords: seo?.metaKeywords ?? "", ogImage: seo?.ogImage ?? "" },
      ...(extra ? { seoExtra: extra, publishedAt: page.publishedAt, updatedAt: page.updatedAt } : {}),
    };
  } catch (error) {
    publicDataFailure("getPublishedCountryPage", error);
  }
}
