import { and, asc, desc, eq, gte, ilike, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/drizzle";
import { countries } from "@/drizzle/schema";
import { apiError, authorizeAdmin } from "@/lib/cms/auth";
import { countryRecordSchema } from "@/lib/cms/validation";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { RootSlugConflictError, claimRootSlug } from "@/lib/cms/root-slugs/registry";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false });
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, 120);
  const status = params.get("status") ?? "all";
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.get("pageSize") ?? "25", 10) || 25));
  const sort = params.get("sort") ?? "order";
  if (!["all", "active", "inactive"].includes(status)) return apiError("Invalid country status", 400);
  if (!["order", "name", "newest", "updated", "universities"].includes(sort)) return apiError("Invalid sort order", 400);
  try {
    const db = getDb();
    const where = and(
      status === "all" ? undefined : eq(countries.isActive, status === "active"),
      q ? or(ilike(countries.name, `%${q}%`), ilike(countries.slug, `%${q}%`), ilike(countries.countryCode, `%${q}%`)) : undefined,
    );
    const orderBy = sort === "name" ? [asc(countries.name), asc(countries.id)]
      : sort === "newest" ? [desc(countries.createdAt), asc(countries.id)]
      : sort === "updated" ? [desc(countries.updatedAt), asc(countries.id)]
      : sort === "universities" ? [desc(sql`(select count(*) from universities u where u.country_id = ${countries.id})`), asc(countries.name)]
      : [asc(countries.sortOrder), asc(countries.name), asc(countries.id)];
    const [rows, counts] = await Promise.all([
      db.select({
        id: countries.id, name: countries.name, slug: countries.slug, countryCode: countries.countryCode,
        flag: countries.flag, description: countries.description, shortDescription: countries.shortDescription,
        featuredImage: countries.featuredImage, isActive: countries.isActive, sortOrder: countries.sortOrder,
        seoTitle: countries.seoTitle, seoDescription: countries.seoDescription,
        createdAt: countries.createdAt, updatedAt: countries.updatedAt,
        universityCount: sql<number>`(select count(*)::int from universities u where u.country_id = ${countries.id})`,
      }).from(countries).where(where).orderBy(...orderBy).limit(pageSize).offset((page - 1) * pageSize),
      db.select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${countries.isActive})::int`,
        inactive: sql<number>`count(*) filter (where not ${countries.isActive})::int`,
      }).from(countries).where(q ? or(ilike(countries.name, `%${q}%`), ilike(countries.slug, `%${q}%`), ilike(countries.countryCode, `%${q}%`)) : undefined),
    ]);
    const total = counts[0]?.total ?? 0;
    return NextResponse.json({ data: rows, pagination: { page, pageSize, total }, stats: counts[0] }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("Country database unavailable or not migrated", 503);
  }
}

export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.countries.write" });
  if (denied) return denied;
  const parsed = countryRecordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid country", 400, { issues: parsed.error.issues });
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('countries_order'), 1)`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      if (!(await cmsMediaReferencesExist(tx, parsed.data))) return { invalidMedia: true as const };
      // Countries live at the root URL `/{slug}`: the slug must be free site-wide.
      try { await claimRootSlug(tx, parsed.data.slug, { type: "country", id: null }); }
      catch (error) { if (error instanceof RootSlugConflictError) return { slugConflict: error.message }; throw error; }
      const desired = parsed.data.isActive ? 1 : Math.max(1, parsed.data.sortOrder || 1);
      if (parsed.data.isActive) {
        await tx.update(countries).set({ sortOrder: sql`${countries.sortOrder} + 1` }).where(gte(countries.sortOrder, 1));
      } else {
        await tx.update(countries).set({ sortOrder: sql`${countries.sortOrder} + 1` }).where(gte(countries.sortOrder, desired));
      }
      const [row] = await tx.insert(countries).values({
        ...parsed.data,
        countryCode: parsed.data.countryCode || null,
        flag: parsed.data.flag || null,
        featuredImage: parsed.data.featuredImage || null,
        description: parsed.data.description || null,
        shortDescription: parsed.data.shortDescription || null,
        seoTitle: parsed.data.seoTitle || null,
        seoDescription: parsed.data.seoDescription || null,
        sortOrder: desired,
      }).returning();
      return row;
    });
    if ("invalidMedia" in result) return apiError("Select image files that exist in the media library", 400);
    if ("slugConflict" in result) return apiError(result.slugConflict, 409, { issues: [{ path: ["slug"], message: result.slugConflict }] });
    return NextResponse.json({ data: result }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? `${error.message} ${(error as { cause?: { message?: string } }).cause?.message ?? ""}` : "";
    return /unique|duplicate/i.test(message) ? apiError("That country slug already exists", 409) : apiError("Unable to create country", 500);
  }
}
