import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsPageVersions, cmsPages, cmsSections, cmsSeo, countries, universities } from "@/drizzle/schema";
import { universityPageSectionsSchema } from "@/lib/cms/validation";
import { publicDataFailure } from "@/lib/cms/public-data";

export async function getPublishedUniversityPage(countrySlug: string, universitySlug: string) {
  try {
    const db = getDb();
    const [row] = await db.select({
      pageId: cmsPages.id,
      pageTitle: cmsPages.title,
      pageDescription: cmsPages.description,
      universityId: universities.id,
      universityName: universities.name,
      universitySlug: universities.slug,
      universityDescription: universities.description,
      featuredImage: universities.featuredImage,
      logo: universities.logo,
      city: universities.city,
      website: universities.website,
      establishedYear: universities.establishedYear,
      seoTitle: universities.seoTitle,
      seoDescription: universities.seoDescription,
      countryId: countries.id,
      countryName: countries.name,
      countrySlug: countries.slug,
    }).from(cmsPages)
      .innerJoin(universities, eq(cmsPages.universityId, universities.id))
      .innerJoin(countries, eq(universities.countryId, countries.id))
      .where(and(
        eq(cmsPages.contentType, "page"),
        eq(cmsPages.status, "published"),
        eq(universities.published, true),
        eq(countries.isActive, true),
        eq(countries.slug, countrySlug),
        eq(universities.slug, universitySlug),
      )).limit(1);
    if (!row) return null;
    const [sectionRows, seoRows, versionRows] = await Promise.all([
      db.select().from(cmsSections).where(eq(cmsSections.pageId, row.pageId)).orderBy(asc(cmsSections.sortOrder), asc(cmsSections.id)),
      db.select().from(cmsSeo).where(eq(cmsSeo.pageId, row.pageId)).limit(1),
      db.select().from(cmsPageVersions).where(eq(cmsPageVersions.pageId, row.pageId)).orderBy(desc(cmsPageVersions.versionNumber)),
    ]);
    const parsedSections = universityPageSectionsSchema.safeParse(sectionRows.map((section) => ({
      id: section.id,
      type: section.sectionType,
      label: section.sectionName || section.sectionType,
      visible: section.isVisible,
      data: section.content,
    })));
    if (!parsedSections.success) return null;
    const publishedSnapshot = versionRows.find((version) => version.snapshot.status === "published")?.snapshot;
    const publishedUniversity = publishedSnapshot && typeof publishedSnapshot.university === "object" && publishedSnapshot.university !== null
      ? publishedSnapshot.university as Record<string, unknown>
      : {};
    const seo = seoRows[0];
    return {
      ...row,
      sections: parsedSections.data,
      heroButtonText: typeof publishedUniversity.heroButtonText === "string" ? publishedUniversity.heroButtonText : "Apply Now",
      heroButtonUrl: typeof publishedUniversity.heroButtonUrl === "string" ? publishedUniversity.heroButtonUrl : "/contact-us",
      /** Inherited legacy pages render over the original component defaults, exactly as previewed. */
      contentSource: publishedSnapshot?.contentSource === "inherited-legacy" ? "inherited-legacy" as const : null,
      metaTitle: seo?.metaTitle || row.seoTitle || row.pageTitle,
      metaDescription: seo?.metaDescription || row.seoDescription || row.universityDescription || row.pageDescription || undefined,
      metaKeywords: seo?.metaKeywords || undefined,
      canonicalUrl: seo?.canonicalUrl || `/mbbs-abroad/${row.countrySlug}/${row.universitySlug}`,
      /** The administrator's own canonical URL, if any (the root route then keeps it instead of `/{slug}`). */
      customCanonical: seo?.canonicalUrl || null,
      ogImage: seo?.ogImage || row.featuredImage || undefined,
    };
  } catch (error) {
    publicDataFailure("getPublishedUniversityPage", error);
  }
}

export async function hasUniversityPage(countrySlug: string, universitySlug: string) {
  try {
    const [row] = await getDb().select({ id: cmsPages.id }).from(cmsPages)
      .innerJoin(universities, eq(cmsPages.universityId, universities.id))
      .innerJoin(countries, eq(universities.countryId, countries.id))
      .where(and(eq(cmsPages.contentType, "page"), eq(countries.slug, countrySlug), eq(universities.slug, universitySlug)))
      .limit(1);
    return Boolean(row);
  } catch (error) {
    publicDataFailure("hasUniversityPage", error);
  }
}

export async function getUniversityPageBySlug(slug: string) {
  try {
    const [row] = await getDb().select({ countrySlug: countries.slug, universitySlug: universities.slug })
      .from(cmsPages).innerJoin(universities, eq(cmsPages.universityId, universities.id))
      .innerJoin(countries, eq(universities.countryId, countries.id))
      .where(and(eq(cmsPages.contentType, "page"), eq(cmsPages.status, "published"), eq(universities.published, true), eq(countries.isActive, true), eq(universities.slug, slug)))
      .limit(1);
    return row ?? null;
  } catch (error) {
    publicDataFailure("getUniversityPageBySlug", error);
  }
}

export async function getPublishedUniversitiesForCountry(countrySlug: string) {
  try {
    const db = getDb();
    const [country] = await db.select({ id: countries.id, name: countries.name, slug: countries.slug, flag: countries.flag })
      .from(countries).where(and(eq(countries.slug, countrySlug), eq(countries.isActive, true))).limit(1);
    if (!country) return null;
    const data = await db.select({
      id: universities.id,
      name: universities.name,
      slug: universities.slug,
      description: universities.description,
      featuredImage: universities.featuredImage,
      logo: universities.logo,
      city: universities.city,
      countrySlug: countries.slug,
    }).from(cmsPages)
      .innerJoin(universities, eq(cmsPages.universityId, universities.id))
      .innerJoin(countries, eq(universities.countryId, countries.id))
      .where(and(eq(cmsPages.contentType, "page"), eq(cmsPages.status, "published"), eq(universities.published, true), eq(countries.isActive, true), eq(countries.id, country.id)))
      .orderBy(asc(universities.sortOrder), asc(universities.name), asc(universities.id));
    return { country, universities: data };
  } catch (error) {
    publicDataFailure("getPublishedUniversitiesForCountry", error);
  }
}
