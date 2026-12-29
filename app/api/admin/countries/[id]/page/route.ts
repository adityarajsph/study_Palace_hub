import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsPageOverrides, cmsPageVersions, cmsPages, cmsSections, cmsSeo, countries } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { readJsonBody } from "@/lib/cms/request";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { COUNTRY_PAGE_SECTIONS, countryPageSaveSchema, countryPublishIssues, findOtherCountryMentions, type CountryPageContent, type CountryPageSeo } from "@/lib/cms/country-page-schema";
import { findSamples, sampleIssues } from "@/lib/cms/country-templates";
import { countryPageSlug } from "@/lib/cms/country-pages";
import { findRootSlugOwners } from "@/lib/cms/root-slugs/registry";
import { legacyCountryPath, rootPath } from "@/lib/cms/root-slugs/rules";
import { basicSeo, isMbbsCountryPageSlug } from "@/lib/cms/country-page-seo";

/**
 * Country landing page editor API (one CMS page per country; see lib/cms/country-pages.ts).
 * GET  -> country, page status, latest saved draft/published content, built-in overrides, country names.
 * PUT  -> { action: draft | publish | unpublish | archive | restore, expectedVersion, content?, seo?, reviewConfirmed?, checkedSamples? }
 * Never touches the country record, its universities, country posts or other countries' pages.
 */
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Snapshot = { status: "draft" | "published" | "archived"; content: CountryPageContent; seo: CountryPageSeo; checkedSamples?: string[]; review?: { confirmedBy: string; confirmedAt: string } };
const isSnapshot = (value: unknown): value is Snapshot => Boolean(value) && typeof value === "object" && "content" in (value as object) && "status" in (value as object);
/** Alias URLs served by the same country (see the public route's contentSlugFor). */
const publicPaths = (slug: string) => [rootPath(slug), `/countries/${slug}`, ...(slug === "mbbs-in-russia" ? ["/countries/russia"] : slug === "mbbs-in-kyrgyzstan" ? ["/countries/kyrgyzstan"] : [])];

async function findPage(db: Pick<Tx, "select">, countryId: string) {
  const [page] = await db.select().from(cmsPages)
    .where(and(eq(cmsPages.slug, countryPageSlug(countryId)), eq(cmsPages.countryId, countryId), isNull(cmsPages.universityId), eq(cmsPages.contentType, "page")))
    .limit(1);
  return page ?? null;
}
async function latestVersion(db: Pick<Tx, "select">, pageId: string) {
  const [row] = await db.select({ versionNumber: cmsPageVersions.versionNumber, snapshot: cmsPageVersions.snapshot }).from(cmsPageVersions)
    .where(eq(cmsPageVersions.pageId, pageId)).orderBy(desc(cmsPageVersions.versionNumber)).limit(1);
  return row ?? null;
}

export async function GET(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.countries.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("Country not found", 404);
  try {
    const db = getDb();
    const [country] = await db.select({ id: countries.id, name: countries.name, slug: countries.slug, isActive: countries.isActive, shortDescription: countries.shortDescription, description: countries.description })
      .from(countries).where(eq(countries.id, id)).limit(1);
    if (!country) return apiError("Country not found", 404);
    const page = await findPage(db, id);
    const latest = page ? await latestVersion(db, page.id) : null;
    const contentSlug = country.slug === "mbbs-in-russia" ? "russia" : country.slug === "mbbs-in-kyrgyzstan" ? "kyrgyzstan" : country.slug;
    const [overrides] = await db.select({ data: cmsPageOverrides.data }).from(cmsPageOverrides).where(and(eq(cmsPageOverrides.type, "countries"), eq(cmsPageOverrides.slug, contentSlug))).limit(1);
    const names = await db.select({ name: countries.name }).from(countries).orderBy(asc(countries.name));
    const snapshot = latest && isSnapshot(latest.snapshot) ? latest.snapshot : null;
    return NextResponse.json({ data: {
      country,
      page: page ? { id: page.id, status: page.status, publishedAt: page.publishedAt, updatedAt: page.updatedAt } : null,
      version: latest?.versionNumber ?? 0,
      saved: snapshot ? { status: snapshot.status, content: snapshot.content, seo: snapshot.seo, checkedSamples: snapshot.checkedSamples ?? [] } : null,
      /** True when the latest saved version differs from what visitors see (a draft saved after publishing). */
      hasUnpublishedChanges: page?.status === "published" && snapshot?.status === "draft",
      overrides: overrides?.data ?? {},
      countryNames: names.map((row) => row.name),
      // The root URL `/{slug}`, unless another record shares the slug (then the page is still served at /countries/…).
      publicPath: (await findRootSlugOwners(country.slug)).length === 1 ? rootPath(country.slug) : legacyCountryPath(country.slug),
    } }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("Country page is unavailable", 503);
  }
}

function describeIssues(issues: Array<{ path: PropertyKey[]; message: string }>) {
  return [...new Set(issues.map((issue) => {
    const [root, section, ...rest] = issue.path.map(String);
    const name = root === "content" ? COUNTRY_PAGE_SECTIONS.find((item) => item.key === section)?.name ?? section : root === "seo" ? "Search preview" : root;
    const field = rest.map((part) => /^\d+$/.test(part) ? `item ${Number(part) + 1}` : part).join(" › ");
    return `${[name, field].filter(Boolean).join(" › ")}: ${issue.message}`;
  }))].slice(0, 20);
}

export async function PUT(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.countries.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("Country not found", 404);
  const body = await readJsonBody(request, 1_000_000);
  if (body.ok === false) return body.status === 413 ? apiError("Country page is too large", 413) : apiError("Invalid country page", 400);
  const parsed = countryPageSaveSchema.safeParse(body.value);
  if (!parsed.success) {
    const fieldErrors = describeIssues(parsed.error.issues);
    return apiError(`Please fix ${fieldErrors.length === 1 ? "this field" : `these ${fieldErrors.length} fields`} before saving.`, 400, { fieldErrors });
  }
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const input = parsed.data;
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_country_page'), hashtext(${id}))`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      const [country] = await tx.select({ id: countries.id, name: countries.name, slug: countries.slug, isActive: countries.isActive }).from(countries).where(eq(countries.id, id)).for("key share").limit(1);
      if (!country) return { error: "missing" as const };
      const current = await findPage(tx, id);
      const latest = current ? await latestVersion(tx, current.id) : null;
      const versionNumber = latest?.versionNumber ?? 0;
      if (input.expectedVersion !== versionNumber) return { error: "conflict" as const };
      const now = new Date();
      const latestSnapshot = latest && isSnapshot(latest.snapshot) ? latest.snapshot : null;

      if (input.action === "draft" || input.action === "publish") {
        const content = input.content!;
        // Blog-parity SEO extras are kept only for the 13 MBBS country pages; any other page stores title/description/keywords.
        const mbbsSeo = isMbbsCountryPageSlug(country.slug);
        const seo: CountryPageSeo = mbbsSeo ? input.seo! : basicSeo(input.seo!);
        if (!content.hero.title.trim()) return { error: "title" as const };
        if (!(await cmsMediaReferencesExist(tx, { content, seo }))) return { error: "media" as const };
        // Marks are kept only while their sample text is still on the page.
        const checkedSamples = findSamples(content, country.name).map((sample) => sample.id).filter((sampleId) => input.checkedSamples?.includes(sampleId));
        const checks = checkedSamples.length ? { checkedSamples } : {};
        if (input.action === "publish") {
          // Checked before anything is written: returning an error does not roll the transaction back.
          if (!country.isActive) return { error: "inactive" as const };
          const issues = [...sampleIssues(content, country.name, checkedSamples), ...countryPublishIssues(content, seo, current?.status === "published")];
          if (issues.length) return { error: "incomplete" as const, issues };
        }
        let page = current;
        if (!page) {
          [page] = await tx.insert(cmsPages).values({
            title: `${country.name} country page`, slug: countryPageSlug(id), status: "draft", contentType: "page",
            countryId: id, featuredImage: content.hero.imageUrl || null, createdBy: admin.id, updatedBy: admin.id, createdAt: now, updatedAt: now,
          }).returning();
        }
        if (input.action === "draft") {
          // Saving never changes what visitors see; an archived page becomes an editable draft again.
          await tx.update(cmsPages).set({ updatedBy: admin.id, updatedAt: now, ...(page.status === "archived" ? { status: "draft" } : {}) }).where(eq(cmsPages.id, page.id));
          await tx.insert(cmsPageVersions).values({ pageId: page.id, versionNumber: versionNumber + 1, snapshot: { status: "draft", content, seo, ...checks } satisfies Snapshot, createdBy: admin.id });
          await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "country_page.draft_saved", entityType: "cms_country_page", entityId: page.id, newValues: { countryId: id, version: versionNumber + 1 } });
          return { ok: true as const, status: page.status === "archived" ? "draft" : page.status, version: versionNumber + 1, country };
        }
        const allNames = (await tx.select({ name: countries.name }).from(countries)).map((row) => row.name);
        const flags = findOtherCountryMentions(content, country.name, allNames, seo);
        if (flags.length && input.reviewConfirmed !== true) return { error: "review" as const, flags };
        await tx.delete(cmsSections).where(eq(cmsSections.pageId, page.id));
        await tx.insert(cmsSections).values(COUNTRY_PAGE_SECTIONS.map(({ key, name }, index) => ({
          pageId: page.id, sectionType: key, sectionName: name, content: content[key] as Record<string, unknown>, sortOrder: index + 1, isVisible: content[key].visible, updatedAt: now,
        })));
        const seoValues = { metaTitle: seo.title || null, metaDescription: seo.description || null, metaKeywords: seo.keywords || null, ogImage: (mbbsSeo && seo.ogImage) || content.hero.imageUrl || null, canonicalUrl: (mbbsSeo && seo.canonical) || null, updatedAt: now };
        await tx.insert(cmsSeo).values({ pageId: page.id, ...seoValues }).onConflictDoUpdate({ target: cmsSeo.pageId, set: seoValues });
        await tx.update(cmsPages).set({ status: "published", publishedAt: page.publishedAt ?? now, featuredImage: content.hero.imageUrl || null, updatedBy: admin.id, updatedAt: now }).where(eq(cmsPages.id, page.id));
        await tx.insert(cmsPageVersions).values({ pageId: page.id, versionNumber: versionNumber + 1, createdBy: admin.id,
          snapshot: { status: "published", content, seo, ...checks, ...(flags.length ? { review: { confirmedBy: admin.id, confirmedAt: now.toISOString() } } : {}) } satisfies Snapshot });
        await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "country_page.published", entityType: "cms_country_page", entityId: page.id, newValues: { countryId: id, version: versionNumber + 1, reviewedMentions: flags.length, ...checks } });
        return { ok: true as const, status: "published", version: versionNumber + 1, country };
      }

      // unpublish / archive / restore: status changes only; the content and version history are kept.
      if (!current || !latestSnapshot) return { error: "nopage" as const };
      const next = input.action === "archive" ? "archived" as const : "draft" as const;
      if (input.action === "unpublish" && current.status !== "published") return { error: "state" as const };
      if (input.action === "restore" && current.status !== "archived") return { error: "state" as const };
      if (input.action === "archive" && current.status === "archived") return { error: "state" as const };
      await tx.update(cmsPages).set({ status: next, publishedAt: null, updatedBy: admin.id, updatedAt: now }).where(eq(cmsPages.id, current.id));
      await tx.insert(cmsPageVersions).values({ pageId: current.id, versionNumber: versionNumber + 1, snapshot: { status: next, content: latestSnapshot.content, seo: latestSnapshot.seo, ...(latestSnapshot.checkedSamples ? { checkedSamples: latestSnapshot.checkedSamples } : {}) } satisfies Snapshot, createdBy: admin.id });
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: `country_page.${input.action}`, entityType: "cms_country_page", entityId: current.id, oldValues: { status: current.status }, newValues: { status: next, countryId: id } });
      return { ok: true as const, status: next, version: versionNumber + 1, country };
    });
    if ("error" in result) {
      switch (result.error) {
        case "missing": return apiError("Country not found", 404);
        case "conflict": return apiError("This page changed after you opened it. Reload before saving to avoid replacing newer work.", 409);
        case "title": return apiError("Add a hero title before saving", 400, { fieldErrors: ["Hero banner › title is required"] });
        case "media": return apiError("Choose images from the Media Library", 400);
        case "inactive": return apiError("Activate this country before publishing its page", 400);
        case "incomplete": return apiError("Complete these items before publishing. Your draft can still be saved.", 400, { fieldErrors: result.issues });
        case "review": return apiError("Review required: some text mentions another country. Confirm it is correct for this country before publishing.", 409, { reviewRequired: true, flags: result.flags });
        case "nopage": return apiError("This country has no saved CMS page yet", 404);
        case "state": return apiError("That action is not available for the page's current status", 409);
      }
    }
    for (const path of publicPaths(result.country.slug)) revalidatePath(path);
    revalidatePath("/countries");
    return NextResponse.json({ data: { status: result.status, version: result.version } });
  } catch (error) {
    console.error("Country page save failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Unable to save country page", 500);
  }
}
