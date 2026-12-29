import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/drizzle";
import { countries, universities } from "@/drizzle/schema";
import { contentTypeSchema } from "@/lib/cms/validation";

export const runtime = "nodejs";
type Context = { params: Promise<{ type: string }> };

/**
 * Public summaries include only active countries and active university names. Never cached (like /api/search): a CDN or
 * browser copy would keep showing a country for minutes after it is deactivated.
 */
export async function GET(request: Request, context: Context) {
  const { type } = await context.params;
  const parsed = contentTypeSchema.safeParse(type);
  if (!parsed.success) return NextResponse.json({ error: { message: "Not found" } }, { status: 404 });
  const params = new URL(request.url).searchParams;
  try {
    const db = getDb();
    if (parsed.data === "countries") {
      const rows = await db.select({
        id: countries.id, name: countries.name, slug: countries.slug, countryCode: countries.countryCode,
        flag: countries.flag, description: countries.description, shortDescription: countries.shortDescription,
        featuredImage: countries.featuredImage, sortOrder: countries.sortOrder,
        universityId: universities.id, universityName: universities.name, universitySlug: universities.slug,
      }).from(countries).leftJoin(universities, and(
        eq(universities.countryId, countries.id), eq(universities.published, true),
      )).where(eq(countries.isActive, true))
        .orderBy(asc(countries.sortOrder), asc(countries.name), asc(universities.sortOrder), asc(universities.name));
      const grouped = new Map<string, {
        id: string; slug: string; title: string; countryCode: string | null; flag: string | null;
        description: string; shortDescription: string; image: string | null; universities: Array<{ name: string; slug: string }>;
      }>();
      for (const row of rows) {
        const value = grouped.get(row.id) ?? {
          id: row.id, slug: row.slug, title: `MBBS in ${row.name}`, countryCode: row.countryCode,
          flag: row.flag, description: row.description ?? "", shortDescription: row.shortDescription ?? "",
          image: row.featuredImage, universities: [],
        };
        if (row.universityId && row.universityName && row.universitySlug) value.universities.push({ name: row.universityName, slug: row.universitySlug });
        grouped.set(row.id, value);
      }
      return NextResponse.json({ data: [...grouped.values()] }, {
        headers: { "Cache-Control": "no-store" },
      });
    }
    const countrySlug = params.get("country");
    const conditions = [eq(universities.published, true), eq(countries.isActive, true)];
    if (countrySlug) conditions.push(eq(countries.slug, countrySlug));
    const data = await db.select({
      id: universities.id, name: universities.name, slug: universities.slug, description: universities.description,
      featuredImage: universities.featuredImage, universityType: universities.universityType, city: universities.city,
      country: countries.name, countrySlug: countries.slug, countryCode: countries.countryCode, countryFlag: countries.flag,
      sortOrder: universities.sortOrder,
    }).from(universities).innerJoin(countries, eq(universities.countryId, countries.id))
      .where(and(...conditions)).orderBy(asc(universities.sortOrder), asc(universities.name));
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: { message: "Public catalog unavailable" } }, { status: 503 });
  }
}
