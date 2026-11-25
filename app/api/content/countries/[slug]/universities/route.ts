import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/drizzle";
import { countries, universities } from "@/drizzle/schema";
import { countrySlugAlias } from "@/lib/cms/records";

export const runtime = "nodejs";
type Context = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, context: Context) {
  const { slug } = await context.params;
  const canonical = countrySlugAlias(slug);
  try {
    const rows = await getDb().select({ id: universities.id, name: universities.name, slug: universities.slug })
      .from(universities).innerJoin(countries, eq(universities.countryId, countries.id))
      .where(and(eq(countries.slug, canonical), eq(countries.isActive, true), eq(universities.published, true)))
      .orderBy(asc(universities.sortOrder), asc(universities.name));
    return NextResponse.json({ data: rows }, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
  } catch {
    return NextResponse.json({ error: { message: "Country universities unavailable" } }, { status: 503 });
  }
}
