import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { adminUsers, cmsAuditLogs, cmsBlogPosts, cmsBlogReviewEvents, cmsBlogVersions } from "@/drizzle/schema";
import { apiError, authorizeAdmin, hasAdminPermission, requireAdmin } from "@/lib/cms/auth";
import { articleSchema } from "@/lib/cms/blogs/validation";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { inlineRichTextImages } from "@/lib/cms/blogs/rich-text";
import { isBlogSlugConflict, isUuid, logBlogWriteFailure, publishedListingSlugProblem, slugProblem } from "@/lib/cms/blogs/api";
import { recordEvent, syncArticleRelations } from "@/lib/cms/blogs/workflow";
import type { BlogArticle } from "@/lib/cms/blogs/public";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.blog.write" }); if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Blog not found", 404);
  const [row] = await getDb().select().from(cmsBlogPosts).where(eq(cmsBlogPosts.id, id)).limit(1);
  if (!row) return apiError("Blog not found", 404);
  const [versions, events] = await Promise.all([
    getDb().select({ id: cmsBlogVersions.id, version: cmsBlogVersions.version, createdAt: cmsBlogVersions.createdAt, snapshot: cmsBlogVersions.snapshot, createdBy: cmsBlogVersions.createdBy, createdByEmail: adminUsers.email })
      .from(cmsBlogVersions).leftJoin(adminUsers, eq(adminUsers.id, cmsBlogVersions.createdBy)).where(eq(cmsBlogVersions.postId, id)).orderBy(desc(cmsBlogVersions.version)).limit(100),
    getDb().select({ id: cmsBlogReviewEvents.id, action: cmsBlogReviewEvents.action, fromStatus: cmsBlogReviewEvents.fromStatus, toStatus: cmsBlogReviewEvents.toStatus, version: cmsBlogReviewEvents.version, note: cmsBlogReviewEvents.note, createdAt: cmsBlogReviewEvents.createdAt, adminEmail: adminUsers.email })
      .from(cmsBlogReviewEvents).leftJoin(adminUsers, eq(adminUsers.id, cmsBlogReviewEvents.adminId)).where(eq(cmsBlogReviewEvents.postId, id)).orderBy(desc(cmsBlogReviewEvents.createdAt)).limit(100),
  ]);
  return NextResponse.json({ data: { ...row, versions, events } }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request, { params }: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.write" }); if (denied) return denied;
  const { id } = await params; const body = await request.json().catch(() => null);
  if (!isUuid(id)) return apiError("Blog not found", 404);
  const parsed = articleSchema.safeParse(body?.article);
  if (!parsed.success || !Number.isInteger(body?.expectedVersion)) return apiError("Please correct the highlighted Blog article fields", 400, { issues: parsed.success ? [] : parsed.error.issues });
  const admin = await requireAdmin(); if (!admin) return apiError("Unauthorized", 401);
  const listingProblem = await publishedListingSlugProblem(parsed.data.slug);
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      const [row] = await tx.select().from(cmsBlogPosts).where(eq(cmsBlogPosts.id, id)).for("update");
      if (!row) return { kind: "missing" as const };
      if (row.draftVersion !== body.expectedVersion) return { kind: "stale" as const };
      // The importer's legacy link is server-owned: a client cannot add or move it.
      const input = { ...parsed.data, legacySource: String((row.draft as Record<string, unknown>).legacySource ?? "") } as unknown as BlogArticle;
      const problem = await slugProblem(tx, input.slug, { id: row.id, legacyKey: row.legacyKey }, listingProblem);
      if (problem) return { kind: "invalid" as const, message: problem, issues: [{ path: ["slug"], message: problem }] };
      if (!(await cmsMediaReferencesExist(tx, [input, inlineRichTextImages(input)]))) return { kind: "media" as const };
      const relations = await syncArticleRelations(tx, id, input);
      if ("issues" in relations) return { kind: "invalid" as const, message: "Please correct the highlighted Blog article fields", issues: relations.issues };
      const article = relations.article;
      const version = row.draftVersion + 1;
      // Editing an approved article invalidates the approval; a pending review stays pending.
      const workflowStatus = row.workflowStatus === "approved" ? "draft" : row.workflowStatus;
      const [saved] = await tx.update(cmsBlogPosts).set({ title: article.title, slug: row.status === "published" ? row.slug : article.slug, subtitle: article.subtitle, category: article.category, author: article.author, featuredImage: article.featuredImage, seo: article.seo, draft: article as unknown as Record<string, unknown>, draftVersion: version, workflowStatus, updatedBy: admin.id, updatedAt: sql`now()` }).where(and(eq(cmsBlogPosts.id, id), eq(cmsBlogPosts.draftVersion, body.expectedVersion))).returning();
      if (!saved) return { kind: "stale" as const };
      await tx.insert(cmsBlogVersions).values({ postId: id, version, snapshot: article as unknown as Record<string, unknown>, createdBy: admin.id });
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "blog.draft_saved", entityType: "blog", entityId: id, newValues: { slug: article.slug, draftVersion: version } });
      if (workflowStatus !== row.workflowStatus) await recordEvent(tx, id, admin.id, "approval_reset_by_edit", row.workflowStatus, workflowStatus, version);
      return { kind: "saved" as const, row: saved };
    });
    if (result.kind === "missing") return apiError("Blog not found", 404);
    if (result.kind === "stale") return apiError("This article changed in another session. Reload before saving.", 409);
    if (result.kind === "media") return apiError("One or more selected images are not in the Media Library", 400);
    if (result.kind === "invalid") return apiError(result.message, result.issues[0]?.path[0] === "slug" ? 409 : 400, { issues: result.issues });
    return NextResponse.json({ data: result.row });
  } catch (error) {
    if (isBlogSlugConflict(error)) return apiError("This URL slug is already in use. Choose another slug.", 409, { issues: [{ path: ["slug"], message: "This URL slug is already in use." }] });
    logBlogWriteFailure("Blog save failed", error);
    return apiError("Unable to save changes. Please try again.", 500);
  }
}

/** Permanently deletes an article that was never published (published/archived articles are archived instead). */
export async function DELETE(request: Request, { params }: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.write" }); if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Blog not found", 404);
  const admin = await requireAdmin(); if (!admin) return apiError("Unauthorized", 401);
  const canPublish = await hasAdminPermission(admin.id, "cms.blog.publish");
  const result = await getDb().transaction(async (tx) => {
    const [row] = await tx.select().from(cmsBlogPosts).where(eq(cmsBlogPosts.id, id)).for("update");
    if (!row) return "missing" as const;
    if (row.status === "published" || row.published || row.publishedVersion !== null) return "published" as const;
    if (row.legacyKey) return "legacy" as const;
    if (!canPublish && row.writerId !== admin.id) return "forbidden" as const;
    await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "blog.deleted", entityType: "blog", entityId: id, oldValues: { slug: row.slug, title: row.title } });
    await tx.delete(cmsBlogPosts).where(eq(cmsBlogPosts.id, id));
    return "deleted" as const;
  });
  if (result === "deleted") return NextResponse.json({ data: { deleted: true } });
  if (result === "forbidden") return apiError("Only the article's writer or a publisher can delete this draft", 403);
  return apiError(result === "missing" ? "Blog not found" : result === "legacy" ? "Imported articles are archived, not deleted" : "Unpublish this article before deleting it", result === "missing" ? 404 : 409);
}
