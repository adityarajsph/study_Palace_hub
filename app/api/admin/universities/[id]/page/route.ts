import { and, asc, eq, ne, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsPageRedirects, cmsPageVersions, cmsPages, cmsSections, cmsSeo, countries, universities } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { describeUniversityPageIssues, universityPageSaveSchema } from "@/lib/cms/validation";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { applyVerification, universityContentFlags } from "@/lib/cms/university-verification";
import { MASTER_TEMPLATE_SOURCE } from "@/lib/cms/university-master-template";
import { readJsonBody } from "@/lib/cms/request";
import { revalidatePublicPage } from "@/lib/cms/revalidate";
import { RootSlugConflictError, claimRootSlug, recordRootSlugChange } from "@/lib/cms/root-slugs/registry";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Tx = Parameters<Parameters<ReturnType<typeof import("@/drizzle").getDb>["transaction"]>[0]>[0];

/** How a page's content started, as recorded in a version snapshot (null = authored). */
function contentSourceOf(snapshot: { contentSource?: unknown } | null | undefined) {
  const source = snapshot?.contentSource;
  return source === "inherited-legacy" || source === MASTER_TEMPLATE_SOURCE ? source : null;
}

async function readPage(universityId: string) {
  const db = getDb();
  const [university] = await db.select({
    id: universities.id,
    name: universities.name,
    slug: universities.slug,
    countryId: universities.countryId,
    countryName: countries.name,
    countrySlug: countries.slug,
    description: universities.description,
    featuredImage: universities.featuredImage,
    logo: universities.logo,
    city: universities.city,
    establishedYear: universities.establishedYear,
    website: universities.website,
    published: universities.published,
    seoTitle: universities.seoTitle,
    seoDescription: universities.seoDescription,
  }).from(universities).innerJoin(countries, eq(universities.countryId, countries.id))
    .where(eq(universities.id, universityId)).limit(1);
  if (!university) return null;
  const [page] = await db.select().from(cmsPages)
    .where(and(eq(cmsPages.universityId, universityId), eq(cmsPages.contentType, "page"))).limit(1);
  if (!page) return { university, publicSlug: university.slug, page: null, sections: [], seo: null, hasDraft: false, version: 0 };
  const [rows, seoRows] = await Promise.all([
    db.select().from(cmsSections).where(eq(cmsSections.pageId, page.id)).orderBy(asc(cmsSections.sortOrder), asc(cmsSections.id)),
    db.select().from(cmsSeo).where(eq(cmsSeo.pageId, page.id)).limit(1),
  ]);
  const [latestVersion] = await db.select().from(cmsPageVersions)
    .where(eq(cmsPageVersions.pageId, page.id))
    .orderBy(sql`${cmsPageVersions.versionNumber} desc`).limit(1);
  const savedDraft = latestVersion?.snapshot && typeof latestVersion.snapshot === "object" && !Array.isArray(latestVersion.snapshot)
    ? latestVersion.snapshot as { status?: unknown; university?: Partial<typeof university>; sections?: unknown; seo?: unknown; contentSource?: unknown }
    : null;
  if (savedDraft?.status === "draft") {
    return {
      university: { ...university, ...(savedDraft.university ?? {}) },
      publicSlug: university.slug,
      page,
      sections: Array.isArray(savedDraft.sections) ? savedDraft.sections : rows.map((section) => ({
        id: section.id, type: section.sectionType, label: section.sectionName || section.sectionType,
        visible: section.isVisible, data: section.content,
      })),
      seo: savedDraft.seo ?? (seoRows[0] ? {
        title: seoRows[0].metaTitle || "", description: seoRows[0].metaDescription || "", keywords: seoRows[0].metaKeywords || "",
      } : { title: university.seoTitle || "", description: university.seoDescription || "", keywords: "" }),
      hasDraft: true,
      contentSource: contentSourceOf(savedDraft),
      version: latestVersion?.versionNumber ?? 0,
    };
  }
  const sections = rows.map((section) => ({
    id: section.id,
    type: section.sectionType,
    label: section.sectionName || section.sectionType,
    visible: section.isVisible,
    data: section.content,
  }));
  const seo = seoRows[0] ? {
    title: seoRows[0].metaTitle || "",
    description: seoRows[0].metaDescription || "",
    keywords: seoRows[0].metaKeywords || "",
  } : {
    title: university.seoTitle || "",
    description: university.seoDescription || "",
    keywords: "",
  };
  const currentUniversity = savedDraft?.status === "published" ? { ...university, ...(savedDraft.university ?? {}) } : university;
  // Published inherited and template pages stay attributed, so the editor keeps rendering and saving them the same way.
  const publishedSource = contentSourceOf(savedDraft);
  return { university: currentUniversity, publicSlug: university.slug, page, sections, seo, hasDraft: false, contentSource: publishedSource, version: latestVersion?.versionNumber ?? 0 };
}

/** Names of every other catalog university, for "mentions another university" warnings. */
async function otherUniversityNames(db: Pick<ReturnType<typeof getDb>, "select">, universityId: string) {
  const rows = await db.select({ name: universities.name }).from(universities).where(ne(universities.id, universityId));
  return rows.map((row) => row.name);
}

export async function GET(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: false });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("University not found", 404);
  try {
    const data = await readPage(id);
    if (!data) return apiError("University not found", 404);
    return NextResponse.json({ data: { ...data, otherUniversityNames: await otherUniversityNames(getDb(), id) } }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("University page is unavailable", 503);
  }
}

/** Audit entry for granted or revoked "reviewed and verified" marks, written in the same transaction as the save. */
function auditVerificationChange(tx: Tx, adminId: string, pageId: string, changes: { granted: string[]; revoked: string[] }) {
  return tx.insert(cmsAuditLogs).values({
    adminId, action: "university_page.verification_changed", entityType: "cms_university_page", entityId: pageId,
    oldValues: null, newValues: changes,
  });
}

/** Audit entry for a university page save, written in the same transaction as the change. */
function auditUniversityPage(tx: Tx, adminId: string, action: "draft_saved" | "unpublished" | "published", pageId: string, values: Record<string, unknown>, oldStatus?: string) {
  return tx.insert(cmsAuditLogs).values({
    adminId, action: `university_page.${action}`, entityType: "cms_university_page", entityId: pageId,
    oldValues: oldStatus ? { status: oldStatus } : null, newValues: values,
  });
}

async function saveUniversityPage(tx: Tx, universityId: string, adminId: string, input: ReturnType<typeof universityPageSaveSchema.parse>) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_university_page'), hashtext(${universityId}))`);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
  const [current] = await tx.select({
    id: universities.id,
    slug: universities.slug,
    name: universities.name,
    countryId: universities.countryId,
    countrySlug: countries.slug,
    featuredImage: universities.featuredImage,
    published: universities.published,
  }).from(universities).innerJoin(countries, eq(universities.countryId, countries.id))
    .where(eq(universities.id, universityId)).for("update").limit(1);
  if (!current) return { missing: true as const };
  if (input.status === "published" && !input.sections.some((section) => section.visible)) return { noSections: true as const };
  if (input.status === "published" && !input.university.featuredImage?.trim()) return { missingImage: true as const };
  if (!(await cmsMediaReferencesExist(tx, { university: input.university, sections: input.sections }))) return { invalidMedia: true as const };

  const [pageCurrent] = await tx.select().from(cmsPages).where(eq(cmsPages.universityId, universityId)).for("update").limit(1);
  const [currentVersion] = pageCurrent ? await tx.select({ value: cmsPageVersions.versionNumber, snapshot: cmsPageVersions.snapshot }).from(cmsPageVersions)
    .where(eq(cmsPageVersions.pageId, pageCurrent.id)).orderBy(sql`${cmsPageVersions.versionNumber} desc`).limit(1) : [];
  const versionNumber = currentVersion?.value ?? 0;
  if (input.expectedVersion !== versionNumber) return { conflict: true as const };
  // Attribution is server-owned: once recorded it cannot be dropped or changed by a client payload, and only the
  // create route records the master template.
  const previousSnapshot = currentVersion?.snapshot && typeof currentVersion.snapshot === "object" && !Array.isArray(currentVersion.snapshot)
    ? currentVersion.snapshot as Record<string, unknown> : null;
  const contentSource = contentSourceOf(previousSnapshot) ?? (input.contentSource === "inherited-legacy" ? "inherited-legacy" as const : null);
  // Verification marks are server-owned: client marks are dropped, saved marks carry over to unchanged items, and only
  // explicit grant/revoke requests change them (validated here, audited below).
  const previousSections = Array.isArray(previousSnapshot?.sections)
    ? previousSnapshot.sections as Array<{ id: string; data: Record<string, unknown> }>
    : pageCurrent ? await tx.select({ id: cmsSections.id, data: cmsSections.content }).from(cmsSections).where(eq(cmsSections.pageId, pageCurrent.id)) : [];
  const verification = applyVerification({
    previousSections,
    sections: input.sections,
    universityId,
    universityName: input.university.name,
    inherited: contentSource === "inherited-legacy",
    grants: input.verification?.grant?.map((grant) => ({ sectionId: grant.sectionId, itemIndex: grant.itemIndex, item: grant.item })),
    revokes: input.verification?.revoke,
  });
  if (verification.errors.length) return { verificationErrors: verification.errors };
  const sections = verification.sections as typeof input.sections;
  const verificationChanges = verification.granted.length || verification.revoked.length ? { granted: verification.granted, revoked: verification.revoked } : null;
  if (input.status === "published") {
    // Inherited or flagged content is published only after explicit administrator review.
    const flags = universityContentFlags({
      universityName: input.university.name,
      otherUniversityNames: await otherUniversityNames(tx, universityId),
      includeSampleFacts: contentSource === "inherited-legacy",
      fromMasterTemplate: contentSource === MASTER_TEMPLATE_SOURCE,
      sections,
      description: input.university.description,
      universityId,
    });
    if ((contentSource || flags.length) && input.inheritedReviewConfirmed !== true) return { reviewRequired: true as const, flags, contentSource };
  }
  // Universities live at the root URL `/{slug}`: a changed slug must be free site-wide. Checked on Save Draft too, so a
  // taken slug is reported immediately; the live slug itself still changes only on Publish (an unchanged slug — even a
  // pre-existing collision — is always accepted).
  try { await claimRootSlug(tx, input.university.slug, { type: "university", id: universityId }, { allowExistingCollision: current.slug === input.university.slug }); }
  catch (error) { if (error instanceof RootSlugConflictError) return { slugConflict: error.message }; throw error; }
  if (input.status === "draft") {
    const now = new Date();
    const draftPage = pageCurrent ?? (await tx.insert(cmsPages).values({
      title: current.name,
      slug: `university-${universityId}`,
      description: null,
      status: "draft",
      updatedBy: adminId,
      updatedAt: now,
      countryId: current.countryId,
      featuredImage: current.featuredImage,
      contentType: "page",
      universityId,
      createdBy: adminId,
      createdAt: now,
    }).returning())[0];
    await tx.insert(cmsPageVersions).values({
      pageId: draftPage.id,
      versionNumber: versionNumber + 1,
      snapshot: { university: input.university, status: "draft", sections, seo: input.seo, contentSource },
      createdBy: adminId,
    });
    await auditUniversityPage(tx, adminId, "draft_saved", draftPage.id, { universityId, version: versionNumber + 1 }, pageCurrent?.status);
    if (verificationChanges) await auditVerificationChange(tx, adminId, draftPage.id, verificationChanges);
    return { university: input.university, page: draftPage, sections, countrySlug: current.countrySlug, oldSlug: current.slug, wasPublished: current.published, draftOnly: true as const, version: versionNumber + 1 };
  }
  if (input.status === "unpublished") {
    if (!pageCurrent) return { missing: true as const };
    // Only the CMS page becomes private. The canonical university record keeps its
    // own visibility, so it stays in listings and its legacy /universities route.
    await tx.update(cmsPages).set({ status: "draft", publishedAt: null, updatedBy: adminId, updatedAt: new Date() }).where(eq(cmsPages.id, pageCurrent.id));
    let privateSnapshot: Record<string, unknown>;
    const previous = currentVersion?.snapshot && typeof currentVersion.snapshot === "object" && !Array.isArray(currentVersion.snapshot)
      ? currentVersion.snapshot as Record<string, unknown>
      : null;
    if (previous?.status === "draft" || previous?.status === "published") {
      privateSnapshot = { ...previous, status: "draft" };
    } else {
      const [savedUniversity] = await tx.select({
        name: universities.name, slug: universities.slug, description: universities.description,
        featuredImage: universities.featuredImage, logo: universities.logo, city: universities.city,
        establishedYear: universities.establishedYear, website: universities.website,
      }).from(universities).where(eq(universities.id, universityId)).limit(1);
      const [savedSeo] = await tx.select().from(cmsSeo).where(eq(cmsSeo.pageId, pageCurrent.id)).limit(1);
      const savedSections = await tx.select({ id: cmsSections.id, type: cmsSections.sectionType, label: cmsSections.sectionName, visible: cmsSections.isVisible, data: cmsSections.content })
        .from(cmsSections).where(eq(cmsSections.pageId, pageCurrent.id)).orderBy(asc(cmsSections.sortOrder), asc(cmsSections.id));
      privateSnapshot = {
        status: "draft", university: savedUniversity,
        sections: savedSections.map((section) => ({ ...section, label: section.label || section.type })),
        seo: { title: savedSeo?.metaTitle || "", description: savedSeo?.metaDescription || "", keywords: savedSeo?.metaKeywords || "" },
      };
    }
    await tx.insert(cmsPageVersions).values({ pageId: pageCurrent.id, versionNumber: versionNumber + 1, snapshot: privateSnapshot, createdBy: adminId });
    await auditUniversityPage(tx, adminId, "unpublished", pageCurrent.id, { universityId, version: versionNumber + 1 }, pageCurrent.status);
    return { university: input.university, page: pageCurrent, countrySlug: current.countrySlug, oldSlug: current.slug, wasPublished: current.published, draftOnly: false as const, version: versionNumber + 1 };
  }
  const [university] = await tx.update(universities).set({
    name: input.university.name,
    slug: input.university.slug,
    description: input.university.description || null,
    featuredImage: input.university.featuredImage || null,
    logo: input.university.logo || null,
    city: input.university.city || null,
    establishedYear: input.university.establishedYear || null,
    website: input.university.website || null,
    published: input.status === "published",
    seoTitle: input.seo.title || null,
    seoDescription: input.seo.description || null,
    updatedAt: new Date(),
  }).where(eq(universities.id, universityId)).returning();

  const now = new Date();
  const pageValues = {
    title: university.name,
    description: university.description,
    status: input.status,
    updatedBy: adminId,
    updatedAt: now,
    countryId: current.countryId,
    featuredImage: university.featuredImage,
    contentType: "page" as const,
    publishedAt: input.status === "published" ? pageCurrent?.publishedAt ?? now : null,
    universityId,
  };
  const page = pageCurrent
    ? (await tx.update(cmsPages).set(pageValues).where(eq(cmsPages.id, pageCurrent.id)).returning())[0]
    : (await tx.insert(cmsPages).values({
        ...pageValues,
        slug: `university-${universityId}`,
        createdBy: adminId,
        createdAt: now,
      }).returning())[0];

  await tx.delete(cmsSections).where(eq(cmsSections.pageId, page.id));
  if (sections.length) {
    await tx.insert(cmsSections).values(sections.map((section, index) => ({
      id: section.id,
      pageId: page.id,
      sectionType: section.type,
      sectionName: section.label,
      content: section.data,
      sortOrder: index + 1,
      isVisible: section.visible,
      updatedAt: now,
    })));
  }
  await tx.insert(cmsSeo).values({
    pageId: page.id,
    metaTitle: input.seo.title || null,
    metaDescription: input.seo.description || null,
    metaKeywords: input.seo.keywords || null,
    ogImage: university.featuredImage,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: cmsSeo.pageId,
    set: {
      metaTitle: input.seo.title || null,
      metaDescription: input.seo.description || null,
      metaKeywords: input.seo.keywords || null,
      ogImage: university.featuredImage,
      updatedAt: now,
    },
  });

  await tx.insert(cmsPageVersions).values({
    pageId: page.id,
    versionNumber: versionNumber + 1,
    snapshot: {
      university: input.university, status: input.status, sections, seo: input.seo, contentSource,
      // Audit trail of the explicit review that allowed publishing inherited/flagged content.
      ...(input.inheritedReviewConfirmed ? { review: { confirmedBy: adminId, confirmedAt: new Date().toISOString() } } : {}),
    },
    createdBy: adminId,
  });

  await auditUniversityPage(tx, adminId, "published", page.id, {
    universityId, version: versionNumber + 1, slug: university.slug,
    ...(current.slug !== university.slug ? { previousSlug: current.slug } : {}),
    ...(input.inheritedReviewConfirmed ? { reviewConfirmed: true } : {}),
  }, pageCurrent?.status);
  if (verificationChanges) await auditVerificationChange(tx, adminId, page.id, verificationChanges);

  if (current.slug !== university.slug) {
    const oldPath = `/mbbs-abroad/${current.countrySlug}/${current.slug}`;
    const newPath = `/mbbs-abroad/${current.countrySlug}/${university.slug}`;
    await tx.insert(cmsPageRedirects).values({ oldPath, newPath, pageId: page.id, createdBy: adminId })
      .onConflictDoUpdate({ target: cmsPageRedirects.oldPath, set: { newPath, pageId: page.id, createdBy: adminId } });
    await recordRootSlugChange(tx, current.slug, university.slug, adminId);
  }
  return { university, page, sections, countrySlug: current.countrySlug, oldSlug: current.slug, wasPublished: current.published, draftOnly: false as const, version: versionNumber + 1 };
}

export async function PUT(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.universities.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("University not found", 404);
  const body = await readJsonBody(request, 1_000_000);
  if (body.ok === false) return body.status === 413 ? apiError("University page is too large", 413) : apiError("Invalid university page", 400);
  const parsed = universityPageSaveSchema.safeParse(body.value);
  if (!parsed.success) {
    // Strict validation stays; the editor gets readable, field-level messages.
    const fieldErrors = describeUniversityPageIssues(parsed.error.issues, body.value);
    return apiError(`Please fix ${fieldErrors.length === 1 ? "this field" : `these ${fieldErrors.length} fields`} before saving.`, 400, { fieldErrors, issues: parsed.error.issues });
  }
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const result = await getDb().transaction((tx) => saveUniversityPage(tx, id, admin.id, parsed.data));
    if ("missing" in result) return apiError("University not found", 404);
    if ("slugConflict" in result) return apiError(result.slugConflict, 409, { fieldErrors: [result.slugConflict] });
    if ("conflict" in result) return apiError("This page changed after you opened it. Reload before saving to avoid replacing newer work.", 409);
    if ("verificationErrors" in result) return apiError(result.verificationErrors[0], 400, { fieldErrors: result.verificationErrors });
    if ("noSections" in result) return apiError("Add at least one visible component before publishing", 400);
    if ("missingImage" in result) return apiError("Choose a featured image before publishing", 400);
    if ("invalidMedia" in result) return apiError("Choose images from the Media Library", 400);
    if ("reviewRequired" in result) return apiError("Review required: confirm that the inherited or flagged content is accurate for this university before publishing.", 409, { reviewRequired: true, contentSource: result.contentSource, flags: result.flags });
    if (result.wasPublished && !result.draftOnly) revalidatePublicPage("universities", result.oldSlug);
    if (parsed.data.status === "published") revalidatePublicPage("universities", result.university.slug);
    revalidatePath(`/mbbs-abroad/${result.countrySlug}`);
    revalidatePath(`/mbbs-abroad/${result.countrySlug}/${result.university.slug}`);
    revalidatePath("/mbbs-abroad/[slug]/[universitySlug]", "page");
    revalidatePath(`/${result.university.slug}`); if (result.oldSlug !== result.university.slug) revalidatePath(`/${result.oldSlug}`);
    return NextResponse.json({ data: result });
  } catch (error) {
    const message = error instanceof Error ? `${error.message} ${(error as { cause?: { message?: string } }).cause?.message ?? ""}` : "";
    if (/unique|duplicate/i.test(message)) return apiError("That university slug is already in use", 409);
    console.error("University page save failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Unable to save university page", 500);
  }
}
