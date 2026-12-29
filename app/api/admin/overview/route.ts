import { desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/drizzle";
import { countries, universities } from "@/drizzle/schema";
import { apiError, authorizeAdmin } from "@/lib/cms/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false });
  if (denied) return denied;
  try {
    const db = getDb();
    const [countryCounts, universityCounts, latestCountry, latestUniversity, componentCount] = await Promise.all([
      db.select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${countries.isActive})::int`,
        inactive: sql<number>`count(*) filter (where not ${countries.isActive})::int`,
      }).from(countries),
      db.select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${universities.published})::int`,
        inactive: sql<number>`count(*) filter (where not ${universities.published})::int`,
      }).from(universities),
      db.select({ id: countries.id, name: countries.name, slug: countries.slug, isActive: countries.isActive, updatedAt: countries.updatedAt })
        .from(countries).orderBy(desc(countries.updatedAt)).limit(5),
      db.select({ id: universities.id, name: universities.name, slug: universities.slug, published: universities.published, countryName: countries.name, countrySlug: countries.slug, createdAt: universities.createdAt, updatedAt: universities.updatedAt })
        .from(universities).innerJoin(countries, eq(universities.countryId, countries.id)).orderBy(desc(universities.createdAt)).limit(5),
      db.execute(sql`select coalesce(sum(jsonb_array_length(case when jsonb_typeof(data -> 'sections') = 'array' then data -> 'sections' else '[]'::jsonb end)), 0)::int as count from cms_content where type = 'countries'`),
    ]);
    const countryStats = countryCounts[0] ?? { total: 0, active: 0, inactive: 0 };
    const universityStats = universityCounts[0] ?? { total: 0, active: 0, inactive: 0 };
    const [latestUpdate] = await db.select({ value: sql<Date | null>`greatest((select max(updated_at) from countries), (select max(updated_at) from universities), (select max(updated_at) from cms_content))` }).from(countries).limit(1);
    return NextResponse.json({
      stats: {
        countriesTotal: countryStats.total, countriesActive: countryStats.active, countriesInactive: countryStats.inactive,
        universitiesTotal: universityStats.total, universitiesActive: universityStats.active, universitiesInactive: universityStats.inactive,
        components: Number(componentCount[0]?.count ?? 0), lastUpdated: latestUpdate?.value ? new Date(latestUpdate.value).toISOString() : null,
      },
      recentCountries: latestCountry,
      recentUniversities: latestUniversity,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("Dashboard database unavailable or not migrated", 503);
  }
}
