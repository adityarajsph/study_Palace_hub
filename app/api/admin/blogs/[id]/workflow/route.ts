import { NextResponse } from "next/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { adminUsers, cmsAuditLogs, cmsBlogPosts, cmsBlogVersions } from "@/drizzle/schema";
import { apiError, authorizeAdmin, hasAdminPermission, requireAdmin } from "@/lib/cms/auth";
import { articleSchema } from "@/lib/cms/blogs/validation";
import { isUuid, slugProblem, storedDraftSlugCheck } from "@/lib/cms/blogs/api";
import { TRANSITIONS, recordEvent, syncArticleRelations, versionSnapshot, type WorkflowStatus } from "@/lib/cms/blogs/workflow";
import type { BlogArticle } from "@/lib/cms/blogs/public";
import { SCHEDULING_DISABLED_MESSAGE, scheduledPublishingEnabled } from "@/lib/cms/scheduling";

export const runtime = "nodejs";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["submit_review", "request_changes", "approve"]), note: z.string().max(2000).default(""), expectedVersion: z.number().int() }).strict(),
  // Scheduled time must be an ISO timestamp with an explicit offset (the editor converts the chosen timezone).
  z.object({ action: z.literal("schedule"), scheduledFor: z.iso.datetime({ offset: true }), expectedVersion: z.number().int(), timezone: z.string().max(80).default("") }).strict(),
  z.object({ action: z.literal("cancel_schedule") }).strict(),
  z.object({ action: z.literal("assign"), writerId: z.union([z.uuid(), z.null()]).optional(), editorId: z.union([z.uuid(), z.null()]).optional(), reviewerId: z.union([z.uuid(), z.null()]).optional() }).strict(),
  z.object({ action: z.literal("restore") }).strict(),
  z.object({ action: z.literal("restore_revision"), version: z.number().int().min(1), expectedVersion: z.number().int() }).strict(),
]);

/**
 * Review workflow, scheduling, assignments, archive restore and revision restore. Permissions and allowed
 * transitions are enforced here (server side), not only by the editor's buttons.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.write" }); if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Blog not found", 404);
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid workflow request", 400, { issues: parsed.error.issues });
  const admin = await requireAdmin(); if (!admin) return apiError("Unauthorized", 401);
  const input = parsed.data;
  const canPublish = await hasAdminPermission(admin.id, "cms.blog.publish");
  const needsPublish = input.action === "schedule" || input.action === "cancel_schedule" || input.action === "assign" || input.action === "restore"
    || (input.action in TRANSITIONS && TRANSITIONS[input.action as keyof typeof TRANSITIONS].permission === "cms.blog.publish");
  if (needsPublish && !canPublish) return apiError("You do not have permission to perform this Blog action", 403);

  // The Website-Pages listing check for scheduling runs before the transaction (see storedDraftSlugCheck).
  const pending = input.action === "schedule" ? await storedDraftSlugCheck(id) : null;
  const result = await getDb().transaction(async (tx) => {
    const [row] = await tx.select().from(cmsBlogPosts).where(eq(cmsBlogPosts.id, id)).for("update");
    if (!row) return { status: 404, message: "Blog not found" };
    if ("expectedVersion" in input && row.draftVersion !== input.expectedVersion) return { status: 409, message: "This article changed in another session. Reload first." };
    const audit = (action: string, values: Record<string, unknown>) => tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: `blog.${action}`, entityType: "blog", entityId: id, newValues: values });

    if (input.action === "submit_review" || input.action === "request_changes" || input.action === "approve") {
      const rule = TRANSITIONS[input.action];
      if (!rule.from.includes(row.workflowStatus as WorkflowStatus)) return { status: 409, message: `Cannot ${input.action.replace("_", " ")} from “${row.workflowStatus.replace("_", " ")}”` };
      if (input.action === "request_changes" && !input.note.trim()) return { status: 400, message: "Describe the requested changes", issues: [{ path: ["note"], message: "Required" }] };
      await tx.update(cmsBlogPosts).set({ workflowStatus: rule.to, reviewNotes: input.note || row.reviewNotes, updatedAt: sql`now()` }).where(eq(cmsBlogPosts.id, id));
      await recordEvent(tx, id, admin.id, input.action, row.workflowStatus, rule.to, row.draftVersion, input.note);
      await audit(input.action, { from: row.workflowStatus, to: rule.to, version: row.draftVersion });
    } else if (input.action === "schedule") {
      if (!scheduledPublishingEnabled()) return { status: 409, message: SCHEDULING_DISABLED_MESSAGE };
      const when = new Date(input.scheduledFor);
      if (when.getTime() <= Date.now() + 30_000) return { status: 400, message: "Choose a publication time in the future", issues: [{ path: ["scheduledFor"], message: "Must be in the future" }] };
      // The exact current draft revision is scheduled; later edits stay drafts until scheduled again.
      const article = articleSchema.safeParse(row.draft);
      if (!article.success) return { status: 400, message: "Correct the article before scheduling", issues: article.error.issues.map((issue) => ({ path: issue.path.map(String), message: issue.message })) };
      const data = article.data as unknown as BlogArticle;
      const missing = [!data.category.trim() && { path: ["category"], message: "Choose a category before scheduling" }, !data.author.trim() && { path: ["author"], message: "Choose an author before scheduling" }].filter(Boolean) as Array<{ path: string[]; message: string }>;
      if (data.slug !== pending?.slug) return { status: 409, message: "This article changed in another session. Reload first." };
      const problem = await slugProblem(tx, data.slug, { id: row.id, legacyKey: row.legacyKey }, pending?.listingProblem ?? null);
      if (problem) missing.push({ path: ["slug"], message: problem });
      if (missing.length) return { status: 400, message: "Complete the required fields before scheduling", issues: missing };
      await tx.update(cmsBlogPosts).set({ scheduledFor: when, scheduledVersion: row.draftVersion, scheduledBy: admin.id, scheduleError: null, updatedAt: sql`now()` }).where(eq(cmsBlogPosts.id, id));
      await recordEvent(tx, id, admin.id, "scheduled", row.workflowStatus, row.workflowStatus, row.draftVersion, `${when.toISOString()}${input.timezone ? ` (${input.timezone})` : ""}`);
      await audit("scheduled", { scheduledFor: when.toISOString(), version: row.draftVersion, timezone: input.timezone });
    } else if (input.action === "cancel_schedule") {
      if (!row.scheduledFor) return { status: 409, message: "This article is not scheduled" };
      await tx.update(cmsBlogPosts).set({ scheduledFor: null, scheduledVersion: null, scheduledBy: null, scheduleError: null, updatedAt: sql`now()` }).where(eq(cmsBlogPosts.id, id));
      await recordEvent(tx, id, admin.id, "schedule_cancelled", row.workflowStatus, row.workflowStatus, row.scheduledVersion);
      await audit("schedule_cancelled", { scheduledVersion: row.scheduledVersion });
    } else if (input.action === "assign") {
      const ids = [input.writerId, input.editorId, input.reviewerId].filter((value): value is string => typeof value === "string");
      if (ids.length) {
        const found = await tx.select({ id: adminUsers.id }).from(adminUsers).where(and(inArray(adminUsers.id, ids), eq(adminUsers.isActive, true)));
        if (found.length !== new Set(ids).size) return { status: 400, message: "Assign active admin accounts only" };
      }
      const change = { ...(input.writerId !== undefined ? { writerId: input.writerId } : {}), ...(input.editorId !== undefined ? { editorId: input.editorId } : {}), ...(input.reviewerId !== undefined ? { reviewerId: input.reviewerId } : {}) };
      await tx.update(cmsBlogPosts).set({ ...change, updatedAt: sql`now()` }).where(eq(cmsBlogPosts.id, id));
      await recordEvent(tx, id, admin.id, "assigned", row.workflowStatus, row.workflowStatus, row.draftVersion, Object.keys(change).join(", "));
      await audit("assigned", change);
    } else if (input.action === "restore") {
      if (row.status !== "archived") return { status: 409, message: "Only archived articles can be restored" };
      await tx.update(cmsBlogPosts).set({ status: "draft", workflowStatus: "draft", updatedBy: admin.id, updatedAt: sql`now()` }).where(eq(cmsBlogPosts.id, id));
      await recordEvent(tx, id, admin.id, "restored", "archived", "draft", row.draftVersion);
      await audit("restored", { slug: row.slug });
    } else if (input.action === "restore_revision") {
      // Restoring creates a NEW draft revision; published history is never rewritten.
      const snapshot = await versionSnapshot(tx, id, input.version);
      if (!snapshot) return { status: 404, message: "Revision not found" };
      const article = articleSchema.safeParse(snapshot);
      if (!article.success) return { status: 400, message: "That revision no longer passes validation" };
      const data = { ...(article.data as unknown as BlogArticle), legacySource: String((row.draft as Record<string, unknown>).legacySource ?? "") };
      const relations = await syncArticleRelations(tx, id, data);
      const restored = relations.ok ? relations.article : { ...data, authorId: "", categoryId: "", tagIds: [] };
      const next = row.draftVersion + 1;
      await tx.update(cmsBlogPosts).set({ draft: restored as unknown as Record<string, unknown>, draftVersion: next, title: restored.title, workflowStatus: "draft", updatedBy: admin.id, updatedAt: sql`now()` }).where(eq(cmsBlogPosts.id, id));
      await tx.insert(cmsBlogVersions).values({ postId: id, version: next, snapshot: restored as unknown as Record<string, unknown>, createdBy: admin.id });
      await recordEvent(tx, id, admin.id, "revision_restored", row.workflowStatus, "draft", next, `From version ${input.version}`);
      await audit("revision_restored", { fromVersion: input.version, newVersion: next });
    }
    const [updated] = await tx.select().from(cmsBlogPosts).where(eq(cmsBlogPosts.id, id));
    return { status: 200, row: updated };
  });
  if (result.status !== 200 || !("row" in result)) return apiError(result.message ?? "Request failed", result.status, "issues" in result && result.issues ? { issues: result.issues } : undefined);
  return NextResponse.json({ data: result.row }, { headers: { "Cache-Control": "no-store" } });
}
