import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsPages, cmsSections, cmsSeo } from "@/drizzle/schema";
import { COUNTRY_PAGE_SECTIONS, countryPageContentSchema, type CountryPageContent } from "@/lib/cms/country-page-schema";
import { publicDataFailure } from "@/lib/cms/public-data";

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

/** For the public route: null when no valid page is published (the existing country page is shown); throws on a database error. */
export async function getPublishedCountryPage(countryId: string) {
  try {
    const db = getDb();
    const [page] = await db.select({ id: cmsPages.id, title: cmsPages.title, featuredImage: cmsPages.featuredImage }).from(cmsPages)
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
    return { content, seo: { title: seo?.metaTitle ?? "", description: seo?.metaDescription ?? "", keywords: seo?.metaKeywords ?? "", ogImage: seo?.ogImage ?? "" } };
  } catch (error) {
    publicDataFailure("getPublishedCountryPage", error);
  }
}
