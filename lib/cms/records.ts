import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { countries, universities } from "@/drizzle/schema";
import { databaseErrorSummary, publicDataFailure } from "@/lib/cms/public-data";
import { hiddenCatalogue, NOTHING_HIDDEN, type HiddenCatalogue } from "@/lib/cms/hidden-catalogue";

export const countrySlugAlias = (slug: string) =>
  slug === "russia" ? "mbbs-in-russia" : slug === "kyrgyzstan" ? "mbbs-in-kyrgyzstan" : slug;

export async function getCountryRecord(slug: string) {
  try {
    const canonical = countrySlugAlias(slug);
    const [row] = await getDb().select().from(countries).where(eq(countries.slug, canonical)).limit(1);
    return row ?? null;
  } catch (error) {
    publicDataFailure("getCountryRecord", error);
  }
}

export async function listActiveCountryRecordsResult() {
  try {
    const data = await getDb().select().from(countries).where(eq(countries.isActive, true))
      .orderBy(asc(countries.sortOrder), asc(countries.name), asc(countries.id));
    return { available: true, data };
  } catch (error) {
    console.error(`[public-data] listActiveCountryRecordsResult failed: ${databaseErrorSummary(error)}`);
    return { available: false, data: [] };
  }
}
export async function listActiveCountryRecords() {
  try {
    return await getDb().select().from(countries).where(eq(countries.isActive, true))
      .orderBy(asc(countries.sortOrder), asc(countries.name), asc(countries.id));
  } catch (error) {
    publicDataFailure("listActiveCountryRecords", error);
  }
}

/**
 * The public Countries catalogue as GET /api/content/countries lists it (active countries, same order and
 * card fields), for server-rendered pages. Throws on a database error (lib/cms/public-data.ts).
 */
export async function listPublicCountryCatalogue(): Promise<Array<{ id: string; slug: string; title: string; countryCode: string | null; flag: string | null; image: string | null }>> {
  try {
    const rows = await getDb().select({
      id: countries.id, name: countries.name, slug: countries.slug, countryCode: countries.countryCode,
      flag: countries.flag, featuredImage: countries.featuredImage,
    }).from(countries).where(eq(countries.isActive, true))
      .orderBy(asc(countries.sortOrder), asc(countries.name), asc(countries.id));
    return rows.map((row) => ({ id: row.id, slug: row.slug, title: `MBBS in ${row.name}`, countryCode: row.countryCode, flag: row.flag, image: row.featuredImage }));
  } catch (error) {
    publicDataFailure("listPublicCountryCatalogue", error);
  }
}

/**
 * Inactive countries and their published universities, to filter public lists that are not read from the catalogue
 * (lib/cms/hidden-catalogue.ts). Read by the site layout, so like its Navbar/Footer loaders it never throws.
 */
export async function getHiddenCatalogue(): Promise<HiddenCatalogue> {
  try {
    const rows = await getDb().select({ name: countries.name, slug: countries.slug, universityName: universities.name, universitySlug: universities.slug })
      .from(countries).leftJoin(universities, and(eq(universities.countryId, countries.id), eq(universities.published, true)))
      .where(eq(countries.isActive, false));
    return hiddenCatalogue(rows, rows.flatMap((row) => row.universityName && row.universitySlug ? [{ name: row.universityName, slug: row.universitySlug }] : []));
  } catch (error) {
    console.error(`[public-data] getHiddenCatalogue failed: ${databaseErrorSummary(error)}`);
    return NOTHING_HIDDEN;
  }
}

export async function listActiveUniversityRecords(countrySlug?: string) {
  try {
    const db = getDb();
    const canonicalCountry = countrySlug ? countrySlugAlias(countrySlug) : undefined;
    const country = canonicalCountry
      ? await db.select({ id: countries.id }).from(countries)
          .where(and(eq(countries.slug, canonicalCountry), eq(countries.isActive, true))).limit(1)
      : null;
    if (canonicalCountry && !country?.[0]) return [];
    return await db.select({
      id: universities.id, name: universities.name, slug: universities.slug, country: universities.country,
      countryId: universities.countryId, description: universities.description, featuredImage: universities.featuredImage,
      logo: universities.logo,
      universityType: universities.universityType, city: universities.city, website: universities.website,
      tuitionFee: universities.tuitionFee, published: universities.published, sortOrder: universities.sortOrder,
      seoTitle: universities.seoTitle, seoDescription: universities.seoDescription,
      createdAt: universities.createdAt, updatedAt: universities.updatedAt,
      countryName: countries.name, countrySlug: countries.slug, countryCode: countries.countryCode, countryFlag: countries.flag,
    }).from(universities).innerJoin(countries, eq(universities.countryId, countries.id))
      .where(and(eq(universities.published, true), eq(countries.isActive, true), country?.[0] ? eq(universities.countryId, country[0].id) : undefined))
      .orderBy(asc(universities.sortOrder), asc(universities.name), asc(universities.id));
  } catch (error) {
    publicDataFailure("listActiveUniversityRecords", error);
  }
}

export async function getUniversityRecord(slug: string) {
  try {
    const [row] = await getDb().select({
      id: universities.id, name: universities.name, slug: universities.slug, country: universities.country,
      countryId: universities.countryId, description: universities.description, featuredImage: universities.featuredImage,
      universityType: universities.universityType, city: universities.city, website: universities.website,
      tuitionFee: universities.tuitionFee, published: universities.published, sortOrder: universities.sortOrder,
      seoTitle: universities.seoTitle, seoDescription: universities.seoDescription,
      countryName: countries.name, countrySlug: countries.slug, countryCode: countries.countryCode, countryFlag: countries.flag,
      countryActive: countries.isActive,
    }).from(universities).innerJoin(countries, eq(universities.countryId, countries.id))
      .where(eq(universities.slug, slug)).limit(1);
    return row ?? null;
  } catch (error) {
    publicDataFailure("getUniversityRecord", error);
  }
}

