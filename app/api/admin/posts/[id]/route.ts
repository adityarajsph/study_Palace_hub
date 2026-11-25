import { and, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { RootSlugConflictError, claimRootSlug, recordRootSlugChange } from "@/lib/cms/root-slugs/registry";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsPageUniversities, cmsPageRedirects, cmsPages, cmsPageVersions, cmsSections, cmsSeo, countries, universities } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { cmsPostSchema, describePostIssues } from "@/lib/cms/validation";
import { getPostForAdmin } from "@/lib/cms/posts";
import { revalidatePath } from "next/cache";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Context = { params: Promise<{ id: string }> };
type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
type Body = ReturnType<typeof cmsPostSchema.parse>;

async function saveChildren(tx: Tx, pageId: string, body: Body, adminId: string) {
  await tx.delete(cmsSections).where(eq(cmsSections.pageId, pageId));
  const sections = [
    { sectionType: "main-content", sectionName: "Main content", content: { body: body.mainContent }, sortOrder: -1, isVisible: true },
    ...(body.contentDocument ? [{ sectionType: "rich-content", sectionName: "Page content", content: { document: body.contentDocument }, sortOrder: 0, isVisible: true }] : []),
    ...body.sections.map((section, index) => ({ sectionType: section.type, sectionName: section.name, content: section.content, sortOrder: index + (body.contentDocument ? 1 : 0), isVisible: section.visible })),
  ];
  await tx.insert(cmsSections).values(sections.map((section) => ({ pageId, ...section })));
  await tx.delete(cmsPageUniversities).where(eq(cmsPageUniversities.pageId, pageId));
  if (body.universityIds.length) await tx.insert(cmsPageUniversities).values(body.universityIds.map((universityId, sortOrder) => ({ pageId, universityId, sortOrder })));
  const seo = { pageId, metaTitle: body.seoTitle || null, metaDescription: body.seoDescription || null, metaKeywords: body.seoKeywords || null, canonicalUrl: body.canonicalUrl || null, ogImage: body.socialImage || null, updatedAt: new Date() };
  await tx.insert(cmsSeo).values(seo).onConflictDoUpdate({ target: cmsSeo.pageId, set: seo });
  const [last] = await tx.select({ value: sql<number>`coalesce(max(${cmsPageVersions.versionNumber}), 0)::int` }).from(cmsPageVersions).where(eq(cmsPageVersions.pageId, pageId));
  await tx.insert(cmsPageVersions).values({ pageId, versionNumber: (last?.value ?? 0) + 1, snapshot: { ...body }, createdBy: adminId });
}

export async function GET(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.posts.read" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("Post not found", 404);
  try {
    const data = await getPostForAdmin(id);
    return data ? NextResponse.json({ data }) : apiError("Post not found", 404);
  } catch { return apiError("Posts database unavailable", 503); }
}

export async function PATCH(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.posts.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("Post not found", 404);
  const input = await request.json().catch(() => null);
  const parsed = cmsPostSchema.safeParse(input);
  if (!parsed.success) return apiError("Please correct the post fields before saving.", 400, { fieldErrors: describePostIssues(parsed.error.issues, input), issues: parsed.error.issues });
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_posts_slug'), 1)`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      if (!(await cmsMediaReferencesExist(tx, parsed.data))) return { invalidMedia: true as const };
      const [current] = await tx.select().from(cmsPages).where(and(eq(cmsPages.id, id), eq(cmsPages.contentType, "post"))).limit(1);
      if (!current) return { missing: true as const };
      // Country posts live at the root URL `/{slug}`: the slug must be free site-wide (an unchanged legacy collision stays editable).
      try { await claimRootSlug(tx, parsed.data.slug, { type: "country-post", id }, { allowExistingCollision: current.slug === parsed.data.slug }); }
      catch (error) { if (error instanceof RootSlugConflictError) return { slugConflict: error.message }; throw error; }
      const [country] = await tx.select({ id: countries.id, isActive: countries.isActive }).from(countries).where(eq(countries.id, parsed.data.countryId)).limit(1);
      if (!country) return { countryMissing: true as const };
      if (parsed.data.status === "published" && !country.isActive) return { countryInactive: true as const };
      if (parsed.data.universityIds.length) {
        const selected = await tx.select({ id: universities.id, published: universities.published }).from(universities)
          .where(and(eq(universities.countryId, parsed.data.countryId), inArray(universities.id, parsed.data.universityIds)));
        if (selected.length !== parsed.data.universityIds.length || (parsed.data.status === "published" && selected.some((row) => !row.published))) return { universitiesInvalid: true as const };
      }
      const publishedAt = parsed.data.status === "published"
        ? (parsed.data.publishedAt ? new Date(parsed.data.publishedAt) : current.publishedAt ?? new Date())
        : null;
      const [page] = await tx.update(cmsPages).set({
        title: parsed.data.title, slug: parsed.data.slug, description: parsed.data.shortDescription || null,
        featuredImage: parsed.data.featuredImage || null, countryId: parsed.data.countryId, status: parsed.data.status,
        publishedAt, updatedBy: admin.id, updatedAt: new Date(),
      }).where(eq(cmsPages.id, id)).returning();
      await saveChildren(tx, id, parsed.data, admin.id);
      if (current.slug !== page.slug) {
        const linkedUniversities = await tx.select({ slug: universities.slug }).from(cmsPageUniversities)
          .innerJoin(universities, eq(universities.id, cmsPageUniversities.universityId)).where(eq(cmsPageUniversities.pageId, id));
        const redirects = [
          { oldPath: `/posts/${current.slug}`, newPath: `/mbbs-abroad/${page.slug}` },
          { oldPath: `/mbbs-abroad/${current.slug}`, newPath: `/mbbs-abroad/${page.slug}` },
          ...linkedUniversities.map((university) => ({ oldPath: `/mbbs-abroad/${current.slug}/${university.slug}`, newPath: `/mbbs-abroad/${page.slug}/${university.slug}` })),
        ];
        await tx.insert(cmsPageRedirects).values(redirects.map((redirect) => ({ ...redirect, pageId: page.id, createdBy: admin.id })))
          .onConflictDoUpdate({ target: cmsPageRedirects.oldPath, set: { newPath: sql`excluded.new_path`, pageId: page.id, createdBy: admin.id } });
        // Root-level address /old → /new (country posts live at `/{slug}`).
        await recordRootSlugChange(tx, current.slug, page.slug, admin.id, page.id);
      }
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "post.updated", entityType: "cms_post", entityId: id, oldValues: { title: current.title, slug: current.slug, status: current.status }, newValues: { title: page.title, slug: page.slug, status: page.status } });
      return { page, previousSlug: current.slug, previousStatus: current.status };
    });
    if ("missing" in result) return apiError("Post not found", 404);
    if ("slugConflict" in result) return apiError(result.slugConflict, 409, { fieldErrors: { slug: result.slugConflict } });
    if ("invalidMedia" in result) return apiError("Select image files that exist in the media library", 400);
    if ("countryMissing" in result) return apiError("Select an existing country", 400);
    if ("countryInactive" in result) return apiError("Activate the selected country before publishing", 400);
    if ("universitiesInvalid" in result) return apiError("Selected universities must belong to this country and be published", 400);
    revalidatePath("/posts");
    if (result.previousStatus === "published") revalidatePath(`/posts/${result.previousSlug}`);
    if (result.page.status === "published") revalidatePath(`/posts/${result.page.slug}`);
    revalidatePath(`/mbbs-abroad/${result.previousSlug}`); revalidatePath(`/mbbs-abroad/${result.page.slug}`);
    revalidatePath(`/${result.previousSlug}`); revalidatePath(`/${result.page.slug}`);
    revalidatePath("/mbbs-abroad/[slug]/[universitySlug]", "page");
    return NextResponse.json({ data: result.page });
  } catch (error) {
    console.error("CMS post update failed", error instanceof Error ? error.message : "Unknown error");
    const message = error instanceof Error ? `${error.message} ${(error as { cause?: { message?: string } }).cause?.message ?? ""}` : "";
    return /unique|duplicate/i.test(message) ? apiError("That post slug already exists", 409) : apiError("Unable to update post", 500);
  }
}

export async function DELETE(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.posts.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("Post not found", 404);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const page = await getDb().transaction(async (tx) => {
      const [current] = await tx.select().from(cmsPages).where(and(eq(cmsPages.id, id), eq(cmsPages.contentType, "post"))).limit(1);
      if (!current) return null;
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "post.deleted", entityType: "cms_post", entityId: id, oldValues: { title: current.title, slug: current.slug, status: current.status } });
      await tx.delete(cmsPages).where(eq(cmsPages.id, id));
      return current;
    });
    if (!page) return apiError("Post not found", 404);
    revalidatePath("/posts");
    revalidatePath(`/posts/${page.slug}`);
    return NextResponse.json({ success: true });
  } catch { return apiError("Unable to delete post", 500); }
}
