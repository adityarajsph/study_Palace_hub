import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/drizzle";
import { cmsPages, countries, universities } from "@/drizzle/schema";
import { apiError, authorizeAdmin } from "@/lib/cms/auth";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Context = { params: Promise<{ countryId: string }> };

export async function GET(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: false });
  if (denied) return denied;
  const { countryId } = await context.params;
  if (!UUID.test(countryId)) return apiError("Country not found", 404);
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, 120);
  const status = params.get("status") ?? "all";
  if (!["all", "published", "draft"].includes(status)) return apiError("Invalid page status", 400);
  try {
    const db = getDb();
    const [country] = await db.select({ id: countries.id, name: countries.name, slug: countries.slug, flag: countries.flag, isActive: countries.isActive })
      .from(countries).where(eq(countries.id, countryId)).limit(1);
    if (!country) return apiError("Country not found", 404);
    const rows = await db.select({
      id: universities.id,
      name: universities.name,
      slug: universities.slug,
      description: universities.description,
      featuredImage: universities.featuredImage,
      logo: universities.logo,
      city: universities.city,
      establishedYear: universities.establishedYear,
      website: universities.website,
      published: universities.published,
      sortOrder: universities.sortOrder,
      updatedAt: universities.updatedAt,
      pageId: cmsPages.id,
      pageStatus: sql<"draft" | "published">`case when ${universities.published} and ${cmsPages.status} = 'published' then 'published' else 'draft' end`,
    }).from(universities)
      .leftJoin(cmsPages, eq(cmsPages.universityId, universities.id))
      .where(and(
        eq(universities.countryId, countryId),
        q ? or(ilike(universities.name, `%${q}%`), ilike(universities.slug, `%${q}%`), ilike(universities.city, `%${q}%`)) : undefined,
        status === "all" ? undefined : status === "published"
          ? and(eq(universities.published, true), eq(cmsPages.status, "published"))
          : sql`(${cmsPages.id} is null or ${cmsPages.status} <> 'published' or not ${universities.published})`,
      ))
      .orderBy(asc(universities.sortOrder), asc(universities.name), asc(universities.id));
    return NextResponse.json({ country, data: rows }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("University records are unavailable", 503);
  }
}
