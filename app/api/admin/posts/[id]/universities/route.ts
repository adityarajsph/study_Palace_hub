import { and, asc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsPageUniversities, cmsPages, countries, universities } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { isSafeCountryImage, slugSchema } from "@/lib/cms/validation";
import { revalidatePath } from "next/cache";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const uuid = z.uuid();
const inputSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("existing"), universityId: uuid }).strict(),
  z.object({ mode: z.literal("create"), university: z.object({
    name: z.string().trim().min(1).max(200), slug: slugSchema, description: z.string().trim().max(20_000).optional(),
    featuredImage: z.string().trim().max(1_000).refine(isSafeCountryImage).optional(), universityType: z.string().trim().max(100).optional(),
    city: z.string().trim().max(160).optional(), website: z.string().trim().max(1_000).refine((value) => !value || /^https:\/\//i.test(value)).optional(),
    tuitionFee: z.number().int().nonnegative().nullable().optional(), published: z.boolean().default(false),
  }).strict() }).strict(),
]);
const orderSchema = z.object({ universityIds: z.array(uuid).max(100) }).strict().superRefine((value, context) => {
  if (new Set(value.universityIds).size !== value.universityIds.length) context.addIssue({ code: "custom", path: ["universityIds"], message: "University IDs must be unique" });
});

async function readPageAndLock(tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0], id: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_post_universities'), hashtext(${id}))`);
  const [page] = await tx.select({ id: cmsPages.id, title: cmsPages.title, slug: cmsPages.slug, countryId: cmsPages.countryId, status: cmsPages.status })
    .from(cmsPages).where(and(eq(cmsPages.id, id), eq(cmsPages.contentType, "post"))).for("update").limit(1);
  return page ?? null;
}

export async function GET(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.posts.read" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!uuid.safeParse(id).success) return apiError("Post not found", 404);
  try {
    const db = getDb();
    const [page] = await db.select({ id: cmsPages.id }).from(cmsPages).where(and(eq(cmsPages.id, id), eq(cmsPages.contentType, "post"))).limit(1);
    if (!page) return apiError("Post not found", 404);
    const rows = await db.select({ id: universities.id, name: universities.name, slug: universities.slug, countryId: universities.countryId, countryName: countries.name, city: universities.city, published: universities.published, description: universities.description, featuredImage: universities.featuredImage, sortOrder: cmsPageUniversities.sortOrder })
      .from(cmsPageUniversities).innerJoin(universities, eq(cmsPageUniversities.universityId, universities.id)).innerJoin(countries, eq(universities.countryId, countries.id))
      .where(eq(cmsPageUniversities.pageId, id)).orderBy(asc(cmsPageUniversities.sortOrder), asc(universities.name));
    return NextResponse.json({ data: rows }, { headers: { "Cache-Control": "no-store" } });
  } catch { return apiError("Unable to load post universities", 503); }
}

export async function POST(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.posts.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!uuid.safeParse(id).success) return apiError("Post not found", 404);
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid university selection", 400, { issues: parsed.error.issues });
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      const page = await readPageAndLock(tx, id);
      if (!page?.countryId) return { missing: true as const };
      if (parsed.data.mode === "create" && !(await cmsMediaReferencesExist(tx, parsed.data.university))) return { invalidMedia: true as const };
      let universityId: string;
      if (parsed.data.mode === "existing") {
        const [record] = await tx.select({ id: universities.id, countryId: universities.countryId }).from(universities).where(eq(universities.id, parsed.data.universityId)).limit(1);
        if (!record) return { universityMissing: true as const };
        if (record.countryId !== page.countryId) return { wrongCountry: true as const };
        universityId = record.id;
      } else {
        const [country] = await tx.select({ name: countries.name }).from(countries).where(eq(countries.id, page.countryId)).limit(1);
        if (!country) return { missing: true as const };
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext('university_slug'), hashtext(${parsed.data.university.slug}))`);
        const [created] = await tx.insert(universities).values({
          name: parsed.data.university.name, slug: parsed.data.university.slug, country: country.name, countryId: page.countryId,
          description: parsed.data.university.description || null, featuredImage: parsed.data.university.featuredImage || null,
          universityType: parsed.data.university.universityType || null, city: parsed.data.university.city || null,
          website: parsed.data.university.website || null, tuitionFee: parsed.data.university.tuitionFee ?? null,
          published: parsed.data.university.published,
        }).returning({ id: universities.id });
        universityId = created.id;
      }
      const [existing] = await tx.select({ universityId: cmsPageUniversities.universityId }).from(cmsPageUniversities).where(and(eq(cmsPageUniversities.pageId, id), eq(cmsPageUniversities.universityId, universityId))).limit(1);
      if (existing) return { duplicate: true as const };
      const [position] = await tx.select({ value: sql<number>`coalesce(max(${cmsPageUniversities.sortOrder}), -1)::int + 1` }).from(cmsPageUniversities).where(eq(cmsPageUniversities.pageId, id));
      await tx.insert(cmsPageUniversities).values({ pageId: id, universityId, sortOrder: position?.value ?? 0 });
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "post.university.added", entityType: "cms_post", entityId: id, newValues: { universityId, mode: parsed.data.mode } });
      const [university] = await tx.select({ id: universities.id, name: universities.name, slug: universities.slug, city: universities.city, published: universities.published, sortOrder: cmsPageUniversities.sortOrder })
        .from(cmsPageUniversities).innerJoin(universities, eq(cmsPageUniversities.universityId, universities.id)).where(and(eq(cmsPageUniversities.pageId, id), eq(cmsPageUniversities.universityId, universityId))).limit(1);
      return { university, post: page };
    });
    if ("missing" in result) return apiError("Post not found", 404);
    if ("universityMissing" in result) return apiError("University not found", 404);
    if ("wrongCountry" in result) return apiError("Choose a university from this post's country", 400);
    if ("duplicate" in result) return apiError("This university is already linked to the post", 409);
    if ("invalidMedia" in result) return apiError("Select an image that exists in the media library", 400);
    revalidatePath("/posts"); revalidatePath(`/posts/${result.post.slug}`); revalidatePath(`/mbbs-abroad/${result.post.slug}`);
    return NextResponse.json({ data: result.university }, { status: 201 });
  } catch (error) {
    const detail = error instanceof Error ? `${error.message} ${(error as { cause?: { message?: string } }).cause?.message ?? ""}` : "";
    if (/unique|duplicate/i.test(detail)) return apiError("That university slug already exists", 409);
    return apiError("Unable to add university", 500);
  }
}

export async function PATCH(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.posts.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!uuid.safeParse(id).success) return apiError("Post not found", 404);
  const parsed = orderSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid university order", 400);
  try {
    const result = await getDb().transaction(async (tx) => {
      const page = await readPageAndLock(tx, id);
      if (!page) return { missing: true as const };
      const linked = await tx.select({ universityId: cmsPageUniversities.universityId }).from(cmsPageUniversities).where(eq(cmsPageUniversities.pageId, id));
      if (linked.length !== parsed.data.universityIds.length || linked.some((item) => !parsed.data.universityIds.includes(item.universityId))) return { changed: true as const };
      for (const [sortOrder, universityId] of parsed.data.universityIds.entries()) await tx.update(cmsPageUniversities).set({ sortOrder }).where(and(eq(cmsPageUniversities.pageId, id), eq(cmsPageUniversities.universityId, universityId)));
      return { ok: true as const, post: page };
    });
    if ("missing" in result) return apiError("Post not found", 404);
    if ("changed" in result) return apiError("University links changed. Reload and try again.", 409);
    revalidatePath(`/mbbs-abroad/${result.post.slug}`);
    return NextResponse.json({ success: true });
  } catch { return apiError("Unable to reorder universities", 500); }
}
