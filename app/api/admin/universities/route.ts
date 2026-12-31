import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/drizzle";
import { cmsPageVersions, cmsPages, cmsSections, countries, universities } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { universityRecordSchema } from "@/lib/cms/validation";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { revalidatePublicPage } from "@/lib/cms/revalidate";
import { MASTER_TEMPLATE_SOURCE, createMasterTemplateSections } from "@/lib/cms/university-master-template";
import { RootSlugConflictError, claimRootSlug } from "@/lib/cms/root-slugs/registry";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false });
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, 120);
  const status = params.get("status") ?? "all";
  const countryId = params.get("countryId") ?? "";
  const type = (params.get("type") ?? "").trim().slice(0, 100);
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.get("pageSize") ?? "25", 10) || 25));
  const sort = params.get("sort") ?? "order";
  if (!["all", "active", "inactive"].includes(status)) return apiError("Invalid university status", 400);
  if (!["order", "name", "newest", "updated"].includes(sort)) return apiError("Invalid sort order", 400);
  try {
    const db = getDb();
    const where = and(
      status === "all" ? undefined : eq(universities.published, status === "active"),
      countryId ? eq(universities.countryId, countryId) : undefined,
      type ? eq(universities.universityType, type) : undefined,
      q ? or(ilike(universities.name, `%${q}%`), ilike(universities.slug, `%${q}%`), ilike(universities.city, `%${q}%`)) : undefined,
    );
    const orderBy = sort === "name" ? [asc(universities.name), asc(universities.id)]
      : sort === "newest" ? [desc(universities.createdAt), asc(universities.id)]
      : sort === "updated" ? [desc(universities.updatedAt), asc(universities.id)]
      : [asc(universities.sortOrder), asc(universities.name), asc(universities.id)];
    const [rows, totalRows, stats, countriesList] = await Promise.all([
      db.select({
        id: universities.id, name: universities.name, slug: universities.slug, country: universities.country,
        countryId: universities.countryId, description: universities.description, featuredImage: universities.featuredImage,
        logo: universities.logo, establishedYear: universities.establishedYear,
        universityType: universities.universityType, city: universities.city, website: universities.website,
        tuitionFee: universities.tuitionFee, published: universities.published, sortOrder: universities.sortOrder,
        seoTitle: universities.seoTitle, seoDescription: universities.seoDescription,
        createdAt: universities.createdAt, updatedAt: universities.updatedAt,
        countryName: countries.name, countrySlug: countries.slug, countryCode: countries.countryCode, countryFlag: countries.flag,
        pageId: cmsPages.id,
        pageStatus: sql<string>`case when ${cmsPages.status} = 'published' and ${universities.published} then 'published' else 'draft' end`,
      }).from(universities).innerJoin(countries, eq(universities.countryId, countries.id))
        .leftJoin(cmsPages, eq(cmsPages.universityId, universities.id)).where(where)
        .orderBy(...orderBy).limit(pageSize).offset((page - 1) * pageSize),
      db.select({ count: sql<number>`count(*)::int` }).from(universities).innerJoin(countries, eq(universities.countryId, countries.id)).where(where),
      db.select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${universities.published})::int`,
        inactive: sql<number>`count(*) filter (where not ${universities.published})::int`,
      }).from(universities),
      db.select({ id: countries.id, name: countries.name, slug: countries.slug, isActive: countries.isActive })
        .from(countries).orderBy(asc(countries.sortOrder), asc(countries.name)),
    ]);
    return NextResponse.json({
      data: rows,
      countries: countriesList,
      pagination: { page, pageSize, total: totalRows[0]?.count ?? 0 },
      stats: stats[0] ?? { total: 0, active: 0, inactive: 0 },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("University database unavailable or not migrated", 503);
  }
}

export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.universities.write" });
  if (denied) return denied;
  const parsed = universityRecordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid university", 400, { issues: parsed.error.issues });
  if (!parsed.data.featuredImage?.trim()) return apiError("Choose a featured image for the university", 400);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const university = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('universities_order'), 1)`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      if (!(await cmsMediaReferencesExist(tx, parsed.data))) return { invalidMedia: true as const };
      const [country] = await tx.select({ id: countries.id, name: countries.name }).from(countries).where(eq(countries.id, parsed.data.countryId)).limit(1);
      if (!country) return null;
      // Universities live at the root URL `/{slug}`: the slug must be free site-wide (also reserves it while unpublished).
      try { await claimRootSlug(tx, parsed.data.slug, { type: "university", id: null }); }
      catch (error) { if (error instanceof RootSlugConflictError) return { slugConflict: error.message }; throw error; }
      const [max] = await tx.select({ max: sql<number>`coalesce(max(${universities.sortOrder}), 0)::int` })
        .from(universities).where(eq(universities.countryId, country.id));
      const [row] = await tx.insert(universities).values({
        ...parsed.data,
        country: country.name,
        countryId: country.id,
        published: false,
        description: parsed.data.description || null,
        featuredImage: parsed.data.featuredImage || null,
        logo: parsed.data.logo || null,
        establishedYear: parsed.data.establishedYear || null,
        universityType: parsed.data.universityType || null,
        city: parsed.data.city || null,
        website: parsed.data.website || null,
        seoTitle: parsed.data.seoTitle || null,
        seoDescription: parsed.data.seoDescription || null,
        sortOrder: parsed.data.sortOrder || (max?.max ?? 0) + 1,
      }).returning();
      const [page] = await tx.insert(cmsPages).values({
        title: row.name,
        slug: `university-${row.id}`,
        description: row.description,
        status: "draft",
        createdBy: admin.id,
        updatedBy: admin.id,
        countryId: country.id,
        featuredImage: row.featuredImage,
        contentType: "page",
        universityId: row.id,
      }).returning({ id: cmsPages.id });
      // This university's own copy of the master template: saved as its sections and as private draft version 1, so
      // the content is kept even when nothing is edited. The marker makes the builder list unedited template facts.
      const templateSections = createMasterTemplateSections({ name: row.name, country: country.name });
      await tx.insert(cmsSections).values(templateSections.map((section, index) => ({
        id: section.id,
        pageId: page.id,
        sectionType: section.type,
        sectionName: section.label,
        content: section.data,
        sortOrder: index,
        isVisible: true,
      })));
      // No university/SEO copy here: until the first save the builder reads them from the record, so later record edits show.
      await tx.insert(cmsPageVersions).values({
        pageId: page.id,
        versionNumber: 1,
        snapshot: { status: "draft", sections: templateSections, contentSource: MASTER_TEMPLATE_SOURCE },
        createdBy: admin.id,
      });
      return row;
    });
    if (!university) return apiError("Choose a country that exists in the database", 400);
    if ("invalidMedia" in university) return apiError("Select an image that exists in the media library", 400);
    if ("slugConflict" in university) return apiError(university.slugConflict, 409, { issues: [{ path: ["slug"], message: university.slugConflict }] });
    if (university.published) revalidatePublicPage("universities", university.slug);
    return NextResponse.json({ data: university }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? `${error.message} ${(error as { cause?: { message?: string } }).cause?.message ?? ""}` : "";
    return /unique|duplicate/i.test(message) ? apiError("That university slug already exists", 409) : apiError("Unable to create university", 500);
  }
}
