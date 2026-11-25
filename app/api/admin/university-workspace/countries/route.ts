import { asc, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/drizzle";
import { countries, cmsPages, universities } from "@/drizzle/schema";
import { apiError, authorizeAdmin } from "@/lib/cms/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false });
  if (denied) return denied;
  try {
    const q = new URL(request.url).searchParams.get("q")?.trim().slice(0, 120) ?? "";
    const rows = await getDb().select({
      id: countries.id,
      name: countries.name,
      slug: countries.slug,
      flag: countries.flag,
      isActive: countries.isActive,
      universityCount: sql<number>`count(distinct ${universities.id})::int`,
      publishedPageCount: sql<number>`count(distinct ${universities.id}) filter (where ${universities.published} and ${cmsPages.status} = 'published')::int`,
      draftPageCount: sql<number>`count(distinct ${universities.id}) filter (where ${universities.id} is not null and (${cmsPages.id} is null or not (${universities.published} and ${cmsPages.status} = 'published')))::int`,
    }).from(countries)
      .leftJoin(universities, sql`${universities.countryId} = ${countries.id}`)
      .leftJoin(cmsPages, sql`${cmsPages.universityId} = ${universities.id}`)
      .where(q ? sql`${countries.name} ilike ${`%${q}%`} or ${countries.slug} ilike ${`%${q}%`}` : undefined)
      .groupBy(countries.id)
      .orderBy(asc(countries.sortOrder), asc(countries.name), asc(countries.id));
    return NextResponse.json({ data: rows }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("University workspace is unavailable", 503);
  }
}
