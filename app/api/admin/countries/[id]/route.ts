import { and, asc, eq, gt, gte, lt, lte, ne, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsContent, countries, universities } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { countryMoveSchema, countryRecordSchema, countryStatusSchema } from "@/lib/cms/validation";
import { revalidateCountryVisibility } from "@/lib/cms/revalidate";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { RootSlugConflictError, claimRootSlug, recordRootSlugChange } from "@/lib/cms/root-slugs/registry";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const auditValues = (row: typeof countries.$inferSelect) => ({ name: row.name, slug: row.slug, isActive: row.isActive, sortOrder: row.sortOrder });

/**
 * `{ isActive }` only: switches the country's public visibility. Nothing else is written (no reordering, content, SEO,
 * universities or posts), so activating again restores exactly what visitors saw before.
 */
async function setCountryStatus(id: string, isActive: boolean) {
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const data = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('countries_order'), 1)`);
      const [current] = await tx.select().from(countries).where(eq(countries.id, id)).limit(1);
      if (!current || current.isActive === isActive) return current ?? null;
      const [updated] = await tx.update(countries).set({ isActive, updatedAt: new Date() }).where(eq(countries.id, id)).returning();
      await tx.insert(cmsAuditLogs).values({
        adminId: admin.id, entityType: "country", entityId: id, action: isActive ? "country.activated" : "country.deactivated",
        oldValues: auditValues(current), newValues: auditValues(updated),
      });
      return updated;
    });
    if (!data) return apiError("Country not found", 404);
    revalidateCountryVisibility();
    return NextResponse.json({ data });
  } catch {
    return apiError("Unable to change the country status", 500);
  }
}

/**
 * `{ move }` only: swaps the country with its neighbour in the order All Countries and the public menu share. Only
 * sort_order is written, and only on rows whose position changes (positions become 1…n, so ties cannot block a move).
 */
async function moveCountry(id: string, move: "up" | "down") {
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const order = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('countries_order'), 1)`);
      const rows = await tx.select().from(countries).orderBy(asc(countries.sortOrder), asc(countries.name), asc(countries.id));
      const from = rows.findIndex((row) => row.id === id);
      if (from < 0) return null;
      const to = move === "up" ? from - 1 : from + 1;
      if (!rows[to]) return rows.map((row) => row.id); // already first or last
      const country = rows[from];
      [rows[from], rows[to]] = [rows[to], country];
      for (const [index, row] of rows.entries()) {
        if (row.sortOrder !== index + 1) await tx.update(countries).set({ sortOrder: index + 1 }).where(eq(countries.id, row.id));
      }
      await tx.insert(cmsAuditLogs).values({
        adminId: admin.id, entityType: "country", entityId: id, action: "country.reordered",
        oldValues: auditValues(country), newValues: { ...auditValues(country), sortOrder: to + 1 },
      });
      return rows.map((row) => row.id);
    });
    if (!order) return apiError("Country not found", 404);
    for (const path of ["/", "/countries", "/universities"]) revalidatePath(path);
    return NextResponse.json({ data: { order } });
  } catch {
    return apiError("Unable to change the country order", 500);
  }
}

export async function PATCH(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.countries.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("Country not found", 404);
  const body: unknown = await request.json().catch(() => null);
  const statusOnly = countryStatusSchema.safeParse(body);
  if (statusOnly.success) return setCountryStatus(id, statusOnly.data.isActive);
  const moveOnly = countryMoveSchema.safeParse(body);
  if (moveOnly.success) return moveCountry(id, moveOnly.data.move);
  const parsed = countryRecordSchema.safeParse(body);
  if (!parsed.success) return apiError("Invalid country", 400, { issues: parsed.error.issues });
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const row = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('countries_order'), 1)`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      if (!(await cmsMediaReferencesExist(tx, parsed.data))) return { invalidMedia: true as const };
      const [current] = await tx.select().from(countries).where(eq(countries.id, id)).limit(1);
      if (!current) return null;
      // Countries live at the root URL `/{slug}`: the slug must be free site-wide (an unchanged legacy collision stays editable).
      try { await claimRootSlug(tx, parsed.data.slug, { type: "country", id }, { allowExistingCollision: current.slug === parsed.data.slug }); }
      catch (error) { if (error instanceof RootSlugConflictError) return { slugConflict: error.message }; throw error; }
      const activating = !current.isActive && parsed.data.isActive;
      const nextOrder = activating ? 1 : parsed.data.sortOrder;
      if (activating) {
        await tx.update(countries).set({ sortOrder: sql`${countries.sortOrder} + 1` }).where(and(
          gt(countries.sortOrder, 0), ne(countries.id, id),
          or(lt(countries.sortOrder, current.sortOrder), sql`${current.sortOrder} <= 0`),
        ));
      }
      if (!activating && nextOrder !== current.sortOrder) {
        if (nextOrder < current.sortOrder) {
          await tx.update(countries).set({ sortOrder: sql`${countries.sortOrder} + 1` }).where(and(
            gte(countries.sortOrder, nextOrder), lt(countries.sortOrder, current.sortOrder),
          ));
        } else {
          await tx.update(countries).set({ sortOrder: sql`${countries.sortOrder} - 1` }).where(and(
            gt(countries.sortOrder, current.sortOrder), lte(countries.sortOrder, nextOrder),
          ));
        }
      }
      const [updated] = await tx.update(countries).set({
        ...parsed.data,
        sortOrder: nextOrder,
        countryCode: parsed.data.countryCode || null,
        flag: parsed.data.flag || null,
        featuredImage: parsed.data.featuredImage || null,
        description: parsed.data.description || null,
        shortDescription: parsed.data.shortDescription || null,
        seoTitle: parsed.data.seoTitle || null,
        seoDescription: parsed.data.seoDescription || null,
        updatedAt: new Date(),
      }).where(eq(countries.id, id)).returning();
      // A changed slug keeps the previous root address working (permanent redirect /old → /new).
      if (current.slug !== updated.slug) await recordRootSlugChange(tx, current.slug, updated.slug, null);
      // Audit row (who changed / activated / deactivated which country), written in the same transaction.
      await tx.insert(cmsAuditLogs).values({
        adminId: admin.id, entityType: "country", entityId: id,
        action: current.isActive === updated.isActive ? "country.updated" : updated.isActive ? "country.activated" : "country.deactivated",
        oldValues: auditValues(current), newValues: auditValues(updated),
      });
      return { ...updated, previousSlug: current.slug };
    });
    if (!row) return apiError("Country not found", 404);
    if ("invalidMedia" in row) return apiError("Select image files that exist in the media library", 400);
    if ("slugConflict" in row) return apiError(row.slugConflict, 409, { issues: [{ path: ["slug"], message: row.slugConflict }] });
    const { previousSlug, ...data } = row;
    revalidatePath("/countries");
    revalidatePath(`/countries/${data.slug}`);
    revalidatePath(`/${data.slug}`);
    if (previousSlug !== data.slug) revalidatePath(`/${previousSlug}`);
    return NextResponse.json({ data });
  } catch (error) {
    const message = error instanceof Error ? `${error.message} ${(error as { cause?: { message?: string } }).cause?.message ?? ""}` : "";
    return /unique|duplicate/i.test(message) ? apiError("That country slug already exists", 409) : apiError("Unable to update country", 500);
  }
}

export async function DELETE(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.countries.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("Country not found", 404);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('countries_order'), 1)`);
      const [country] = await tx.select().from(countries).where(eq(countries.id, id)).limit(1);
      if (!country) return { missing: true as const };
      const [universityCount] = await tx.select({ count: sql<number>`count(*)::int` }).from(universities).where(eq(universities.countryId, id));
      if ((universityCount?.count ?? 0) > 0) return { blocked: true as const, count: universityCount.count };
      const [pageCount] = await tx.select({ count: sql<number>`count(*)::int` }).from(cmsContent)
        .where(and(eq(cmsContent.type, "countries"), eq(cmsContent.slug, country.slug)));
      if ((pageCount?.count ?? 0) > 0) return { hasPage: true as const };
      await tx.delete(countries).where(eq(countries.id, id));
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "country.deleted", entityType: "country", entityId: id, oldValues: auditValues(country) });
      await tx.update(countries).set({ sortOrder: sql`${countries.sortOrder} - 1` }).where(gt(countries.sortOrder, country.sortOrder));
      return { deleted: true as const };
    });
    if ("missing" in result) return apiError("Country not found", 404);
    if ("blocked" in result) return apiError("Reassign or delete this country's universities before deleting it", 409, { universityCount: result.count });
    if ("hasPage" in result) return apiError("Delete or move the composed country page before deleting this country", 409);
    return NextResponse.json({ success: true });
  } catch {
    return apiError("Unable to delete country", 500);
  }
}
