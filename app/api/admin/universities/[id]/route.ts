import { and, eq, gt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsPageRedirects, cmsPageUniversities, cmsPages, countries, universities } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { universityRecordSchema } from "@/lib/cms/validation";
import { revalidatePublicPage } from "@/lib/cms/revalidate";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { RootSlugConflictError, claimRootSlug, recordRootSlugChange } from "@/lib/cms/root-slugs/registry";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

async function saveUniversityRedirects(tx: Tx, universityId: string, oldSlug: string, newSlug: string, adminId: string) {
  if (oldSlug === newSlug) return;
  const linkedPosts = await tx.select({ pageId: cmsPages.id, slug: cmsPages.slug }).from(cmsPageUniversities)
    .innerJoin(cmsPages, eq(cmsPages.id, cmsPageUniversities.pageId)).where(eq(cmsPageUniversities.universityId, universityId));
  const redirects = [
    { oldPath: `/universities/${oldSlug}`, newPath: `/universities/${newSlug}`, pageId: null as string | null },
    ...linkedPosts.map((post) => ({ oldPath: `/mbbs-abroad/${post.slug}/${oldSlug}`, newPath: `/mbbs-abroad/${post.slug}/${newSlug}`, pageId: post.pageId })),
  ];
  await tx.insert(cmsPageRedirects).values(redirects.map((redirect) => ({ ...redirect, createdBy: adminId })))
    .onConflictDoUpdate({ target: cmsPageRedirects.oldPath, set: { newPath: sql`excluded.new_path`, pageId: sql`excluded.page_id`, createdBy: adminId } });
  // Root-level address /old → /new (universities live at `/{slug}`); also reached in one hop from the legacy routes.
  await recordRootSlugChange(tx, oldSlug, newSlug, adminId);
}

export async function GET(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: false });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("University not found", 404);
  try {
    const [row] = await getDb().select().from(universities).where(eq(universities.id, id)).limit(1);
    return row ? NextResponse.json({ data: row }) : apiError("University not found", 404);
  } catch {
    return apiError("University database unavailable or not migrated", 503);
  }
}

export async function PATCH(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.universities.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("University not found", 404);
  const parsed = universityRecordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid university", 400, { issues: parsed.error.issues });
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const row = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('universities_order'), 1)`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      if (!(await cmsMediaReferencesExist(tx, parsed.data))) return { invalidMedia: true as const };
      const [country] = await tx.select({ id: countries.id, name: countries.name }).from(countries)
        .where(eq(countries.id, parsed.data.countryId)).limit(1);
      if (!country) return { missingCountry: true as const };
      const [current] = await tx.select().from(universities).where(eq(universities.id, id)).limit(1);
      if (!current) return { missing: true as const };
      // Universities live at the root URL `/{slug}`: the slug must be free site-wide (an unchanged legacy collision stays editable).
      try { await claimRootSlug(tx, parsed.data.slug, { type: "university", id }, { allowExistingCollision: current.slug === parsed.data.slug }); }
      catch (error) { if (error instanceof RootSlugConflictError) return { slugConflict: error.message }; throw error; }
      if (current.countryId !== country.id) {
        const linkedElsewhere = await tx.select({ pageId: cmsPages.id }).from(cmsPageUniversities)
          .innerJoin(cmsPages, eq(cmsPages.id, cmsPageUniversities.pageId)).where(and(eq(cmsPageUniversities.universityId, id), sql`${cmsPages.countryId} <> ${country.id}`)).limit(1);
        if (linkedElsewhere.length) return { linkedToOtherCountry: true as const };
      }
      if (current.countryId !== country.id) {
        const [max] = await tx.select({ max: sql<number>`coalesce(max(${universities.sortOrder}), 0)::int` })
          .from(universities).where(eq(universities.countryId, country.id));
        await tx.update(universities).set({ sortOrder: sql`${universities.sortOrder} - 1` })
          .where(and(eq(universities.countryId, current.countryId), gt(universities.sortOrder, current.sortOrder)));
        const [updated] = await tx.update(universities).set({
          ...parsed.data, countryId: country.id, country: country.name,
          description: parsed.data.description || null, featuredImage: parsed.data.featuredImage || null,
          logo: parsed.data.logo === undefined ? current.logo : parsed.data.logo || null,
          establishedYear: parsed.data.establishedYear === undefined ? current.establishedYear : parsed.data.establishedYear || null,
          universityType: parsed.data.universityType || null, city: parsed.data.city || null,
          website: parsed.data.website || null, seoTitle: parsed.data.seoTitle || null,
          seoDescription: parsed.data.seoDescription || null, sortOrder: (max?.max ?? 0) + 1, updatedAt: new Date(),
        }).where(eq(universities.id, id)).returning();
        const pageUpdate = { title: updated.name, description: updated.description, countryId: country.id, featuredImage: updated.featuredImage, updatedBy: admin.id, updatedAt: new Date(), ...(!updated.published ? { status: "draft", publishedAt: null } : {}) };
        await tx.update(cmsPages).set(pageUpdate).where(eq(cmsPages.universityId, id));
        await saveUniversityRedirects(tx, id, current.slug, updated.slug, admin.id);
        return { row: updated, oldSlug: current.slug, wasPublished: current.published };
      }
      const [updated] = await tx.update(universities).set({
        ...parsed.data, countryId: country.id, country: country.name,
        description: parsed.data.description || null, featuredImage: parsed.data.featuredImage || null,
        logo: parsed.data.logo === undefined ? current.logo : parsed.data.logo || null,
        establishedYear: parsed.data.establishedYear === undefined ? current.establishedYear : parsed.data.establishedYear || null,
        universityType: parsed.data.universityType || null, city: parsed.data.city || null,
        website: parsed.data.website || null, seoTitle: parsed.data.seoTitle || null,
        seoDescription: parsed.data.seoDescription || null, updatedAt: new Date(),
      }).where(eq(universities.id, id)).returning();
      const pageUpdate = { title: updated.name, description: updated.description, countryId: country.id, featuredImage: updated.featuredImage, updatedBy: admin.id, updatedAt: new Date(), ...(!updated.published ? { status: "draft", publishedAt: null } : {}) };
      await tx.update(cmsPages).set(pageUpdate).where(eq(cmsPages.universityId, id));
      await saveUniversityRedirects(tx, id, current.slug, updated.slug, admin.id);
      return { row: updated, oldSlug: current.slug, wasPublished: current.published };
    });
    if ("missing" in row) return apiError("University not found", 404);
    if ("slugConflict" in row) return apiError(row.slugConflict, 409, { issues: [{ path: ["slug"], message: row.slugConflict }] });
    if ("missingCountry" in row) return apiError("Choose a country that exists in the database", 400);
    if ("linkedToOtherCountry" in row) return apiError("Remove this university from posts before changing its country", 409);
    if ("invalidMedia" in row) return apiError("Select an image that exists in the media library", 400);
    if (row.wasPublished) { revalidatePublicPage("universities", row.oldSlug); revalidatePath(`/${row.oldSlug}`); }
    if (row.row.published) revalidatePath(`/${row.row.slug}`);
    if (row.row.published) revalidatePublicPage("universities", row.row.slug);
    revalidatePath("/mbbs-abroad/[slug]/[universitySlug]", "page");
    revalidatePath("/countries");
    return NextResponse.json({ data: row.row });
  } catch (error) {
    const message = error instanceof Error ? `${error.message} ${(error as { cause?: { message?: string } }).cause?.message ?? ""}` : "";
    return /unique|duplicate/i.test(message) ? apiError("That university slug already exists", 409) : apiError("Unable to update university", 500);
  }
}

export async function DELETE(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.universities.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("University not found", 404);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const row = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('universities_order'), 1)`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      const [current] = await tx.select().from(universities).where(eq(universities.id, id)).limit(1);
      if (!current) return null;
      // Remove this university's cross-page associations before deletion so the
      // ON DELETE RESTRICT foreign key on cms_page_universities.university_id
      // does not block the delete. The university's own composed page is removed
      // by the cms_pages.university_id CASCADE foreign key.
      await tx.delete(cmsPageUniversities).where(eq(cmsPageUniversities.universityId, id));
      await tx.delete(universities).where(eq(universities.id, id));
      await tx.insert(cmsAuditLogs).values({
        adminId: admin.id,
        action: "university.deleted",
        entityType: "university",
        entityId: id,
        oldValues: { id: current.id, name: current.name, slug: current.slug, countryId: current.countryId, published: current.published },
      });
      await tx.update(universities).set({ sortOrder: sql`${universities.sortOrder} - 1` })
        .where(and(eq(universities.countryId, current.countryId), gt(universities.sortOrder, current.sortOrder)));
      return current;
    });
    if (!row) return apiError("University not found", 404);
    if (row.published) revalidatePublicPage("universities", row.slug);
    revalidatePath("/countries");
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const pgCode = (error as { code?: string })?.code;
    const isForeignKeyViolation = pgCode === "23503" || /violates?\s+foreign\s+key|foreign_key_violation|23503/i.test(message);
    if (isForeignKeyViolation) {
      console.error("University delete blocked by foreign key constraint:", { universityId: id, error: message });
      return apiError("This university is linked to existing pages and cannot be deleted until those links are removed.", 409);
    }
    console.error("University delete failed:", { universityId: id, error: message });
    return apiError("An unexpected error occurred while deleting the university.", 500);
  }
}
