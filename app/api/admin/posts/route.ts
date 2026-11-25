import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { RootSlugConflictError, claimRootSlug } from "@/lib/cms/root-slugs/registry";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsPageUniversities, cmsPages, cmsPageVersions, cmsSections, cmsSeo, countries, universities } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { cmsPostSchema, describePostIssues } from "@/lib/cms/validation";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { revalidatePath } from "next/cache";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
type PostBody = ReturnType<typeof cmsPostSchema.parse>;
const snapshotFor = (body: PostBody) => ({ ...body });

async function validateRelations(tx: Tx, countryId: string, universityIds: string[], status: string) {
  const [country] = await tx.select({ id: countries.id, isActive: countries.isActive }).from(countries).where(eq(countries.id, countryId)).limit(1);
  if (!country) return { country: null, universitiesValid: false };
  if (status === "published" && !country.isActive) return { country, universitiesValid: false };
  if (!universityIds.length) return { country, universitiesValid: true };
  const linked = await tx.select({ id: universities.id, published: universities.published }).from(universities)
    .where(and(eq(universities.countryId, countryId), inArray(universities.id, universityIds)));
  return { country, universitiesValid: linked.length === universityIds.length && (status !== "published" || linked.every((row) => row.published)) };
}

async function saveChildren(tx: Tx, pageId: string, body: PostBody, adminId: string) {
  await tx.delete(cmsSections).where(eq(cmsSections.pageId, pageId));
  const sections = [
    { sectionType: "main-content", sectionName: "Main content", content: { body: body.mainContent }, sortOrder: -1, isVisible: true },
    ...(body.contentDocument ? [{ sectionType: "rich-content", sectionName: "Page content", content: { document: body.contentDocument }, sortOrder: 0, isVisible: true }] : []),
    ...body.sections.map((section, index) => ({ sectionType: section.type, sectionName: section.name, content: section.content, sortOrder: index + (body.contentDocument ? 1 : 0), isVisible: section.visible })),
  ];
  if (sections.length) await tx.insert(cmsSections).values(sections.map((section) => ({ pageId, ...section })));
  await tx.delete(cmsPageUniversities).where(eq(cmsPageUniversities.pageId, pageId));
  if (body.universityIds.length) await tx.insert(cmsPageUniversities).values(body.universityIds.map((universityId, sortOrder) => ({ pageId, universityId, sortOrder })));
  const seo = { pageId, metaTitle: body.seoTitle || null, metaDescription: body.seoDescription || null, metaKeywords: body.seoKeywords || null, canonicalUrl: body.canonicalUrl || null, ogImage: body.socialImage || null, updatedAt: new Date() };
  await tx.insert(cmsSeo).values(seo).onConflictDoUpdate({ target: cmsSeo.pageId, set: seo });
  const [last] = await tx.select({ value: sql<number>`coalesce(max(${cmsPageVersions.versionNumber}), 0)::int` }).from(cmsPageVersions).where(eq(cmsPageVersions.pageId, pageId));
  await tx.insert(cmsPageVersions).values({ pageId, versionNumber: (last?.value ?? 0) + 1, snapshot: snapshotFor(body), createdBy: adminId });
}

export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.posts.read" });
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, 120);
  const status = params.get("status") ?? "all";
  const countryId = params.get("countryId") ?? "";
  const sort = params.get("sort") ?? "updated";
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.get("pageSize") ?? "25", 10) || 25));
  if (!['all', 'draft', 'published', 'archived'].includes(status)) return apiError("Invalid post status", 400);
  if (!['updated', 'title', 'newest', 'oldest'].includes(sort)) return apiError("Invalid sort order", 400);
  if (countryId && !UUID.test(countryId)) return apiError("Invalid country filter", 400);
  try {
    const db = getDb();
    const filters = and(eq(cmsPages.contentType, "post"), status === "all" ? undefined : eq(cmsPages.status, status), countryId ? eq(cmsPages.countryId, countryId) : undefined,
      q ? or(ilike(cmsPages.title, `%${q}%`), ilike(cmsPages.slug, `%${q}%`), ilike(countries.name, `%${q}%`)) : undefined);
    const orderBy = sort === "title" ? [asc(cmsPages.title), asc(cmsPages.id)] : sort === "newest" ? [desc(cmsPages.createdAt), asc(cmsPages.id)] : sort === "oldest" ? [asc(cmsPages.createdAt), asc(cmsPages.id)] : [desc(cmsPages.updatedAt), asc(cmsPages.id)];
    const [rows, totalRows, counts, countryOptions] = await Promise.all([
      db.select({ id: cmsPages.id, title: cmsPages.title, slug: cmsPages.slug, shortDescription: cmsPages.description, featuredImage: cmsPages.featuredImage, status: cmsPages.status, publishedAt: cmsPages.publishedAt, updatedAt: cmsPages.updatedAt, countryId: countries.id, countryName: countries.name, countrySlug: countries.slug, universityCount: sql<number>`count(distinct ${cmsPageUniversities.universityId})::int` })
        .from(cmsPages).leftJoin(countries, eq(cmsPages.countryId, countries.id)).leftJoin(cmsPageUniversities, eq(cmsPageUniversities.pageId, cmsPages.id))
        .where(filters).groupBy(cmsPages.id, countries.id).orderBy(...orderBy).limit(pageSize).offset((page - 1) * pageSize),
      db.select({ count: sql<number>`count(*)::int` }).from(cmsPages).leftJoin(countries, eq(cmsPages.countryId, countries.id)).where(filters),
      db.select({ total: sql<number>`count(*)::int`, drafts: sql<number>`count(*) filter(where ${cmsPages.status}='draft')::int`, published: sql<number>`count(*) filter(where ${cmsPages.status}='published')::int`, archived: sql<number>`count(*) filter(where ${cmsPages.status}='archived')::int` }).from(cmsPages).where(eq(cmsPages.contentType, "post")),
      db.select({ id: countries.id, name: countries.name, slug: countries.slug, isActive: countries.isActive }).from(countries).orderBy(asc(countries.sortOrder), asc(countries.name)),
    ]);
    return NextResponse.json({ data: rows, countries: countryOptions, stats: counts[0], pagination: { page, pageSize, total: totalRows[0]?.count ?? 0 } }, { headers: { "Cache-Control": "no-store" } });
  } catch { return apiError("Posts database unavailable", 503); }
}

export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.posts.write" });
  if (denied) return denied;
  const input = await request.json().catch(() => null);
  const parsed = cmsPostSchema.safeParse(input);
  if (!parsed.success) return apiError("Please correct the post fields before saving.", 400, { fieldErrors: describePostIssues(parsed.error.issues, input), issues: parsed.error.issues });
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_posts_slug'), 1)`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      if (!(await cmsMediaReferencesExist(tx, parsed.data))) return { error: "media" as const };
      const relations = await validateRelations(tx, parsed.data.countryId, parsed.data.universityIds, parsed.data.status);
      if (!relations.country) return { error: "country" as const };
      if (!relations.universitiesValid) return { error: "universities" as const };
      // Country posts live at the root URL `/{slug}`: the slug must be free site-wide (drafts reserve it too).
      try { await claimRootSlug(tx, parsed.data.slug, { type: "country-post", id: null }); }
      catch (error) { if (error instanceof RootSlugConflictError) return { error: "slug" as const, message: error.message }; throw error; }
      const [page] = await tx.insert(cmsPages).values({
        title: parsed.data.title, slug: parsed.data.slug, description: parsed.data.shortDescription || null,
        featuredImage: parsed.data.featuredImage || null, status: parsed.data.status, countryId: parsed.data.countryId,
        contentType: "post", createdBy: admin.id, updatedBy: admin.id,
        publishedAt: parsed.data.status === "published" ? (parsed.data.publishedAt ? new Date(parsed.data.publishedAt) : new Date()) : null,
      }).returning();
      await saveChildren(tx, page.id, parsed.data, admin.id);
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "post.created", entityType: "cms_post", entityId: page.id, newValues: { title: page.title, slug: page.slug, status: page.status } });
      return { page };
    });
    if ("error" in result && result.error === "slug") return apiError(result.message, 409, { fieldErrors: { slug: result.message } });
    if ("error" in result) return apiError(result.error === "country" ? "Select an existing country" : result.error === "media" ? "Select image files that exist in the media library" : "Selected universities must belong to this country; publishing also requires them to be active", 400);
    revalidatePath("/posts");
    if (result.page.status === "published") { revalidatePath(`/posts/${result.page.slug}`); revalidatePath(`/${result.page.slug}`); }
    return NextResponse.json({ data: result.page }, { status: 201 });
  } catch (error) {
    console.error("CMS post create failed", error instanceof Error ? error.message : "Unknown error");
    const message = error instanceof Error ? `${error.message} ${(error as { cause?: { message?: string } }).cause?.message ?? ""}` : "";
    return /unique|duplicate/i.test(message) ? apiError("That post slug already exists", 409) : apiError("Unable to create post", 500);
  }
}
