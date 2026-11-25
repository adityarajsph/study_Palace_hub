import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsEventRegistrations } from "@/drizzle/schema";
import { revalidatePath } from "next/cache";
import { apiError, authorizeAdmin, hasAdminPermission, requireAdmin } from "@/lib/cms/auth";
import { isUuid, revalidateEventPaths, workflowResponse } from "@/lib/cms/events/api";
import { eventLifecycle } from "@/lib/cms/events/dates";
import { normalizeEvent } from "@/lib/cms/events/public";
import { everPublishedEventIds, getEventRow, isNeverPublished } from "@/lib/cms/events/store";
import { deleteEvent, saveEventDraft } from "@/lib/cms/events/workflow";

export const runtime = "nodejs";

/** One event for the editor: the draft (what the editor edits) and the published revision, if any. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.events.write" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Event not found", 404);
  const row = await getEventRow(id);
  if (!row) return apiError("Event not found", 404);
  const [{ total }] = await getDb().select({ total: sql<number>`count(*)::int` }).from(cmsEventRegistrations).where(eq(cmsEventRegistrations.eventId, id));
  const draft = normalizeEvent(row.draft);
  const published = row.published ? normalizeEvent(row.published) : null;
  return NextResponse.json({
    data: {
      id: row.id, status: row.status, draftVersion: row.draftVersion, publishedVersion: row.publishedVersion, slug: row.slug,
      scheduledFor: row.scheduledFor, updatedAt: row.updatedAt, publishedAt: row.publishedAt,
      draft, published, lifecycle: eventLifecycle(draft), registrations: total,
      neverPublished: isNeverPublished(row, (await everPublishedEventIds([id])).has(id)),
    },
  });
}

/** Saves the draft. Body: { event: <record>, expectedVersion }. The public page is not changed by a save. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.events.write" });
  if (denied) return denied;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!isUuid(id)) return apiError("Event not found", 404);
  if (!Number.isInteger(body?.expectedVersion)) return apiError("Expected version is required", 400);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  return workflowResponse(await saveEventDraft(id, body.event, body.expectedVersion, admin.id));
}

/**
 * Permanently deletes an event in any state, together with its registrations (owner-approved policy). Permission:
 * a never-published draft needs cms.events.write; any other event needs cms.events.write and cms.events.publish.
 * Everything happens in one transaction (see deleteEvent). A foreign-key or lock conflict is reported as a conflict;
 * anything else is a generic failure with nothing removed. Responses never include registration personal data.
 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.events.write" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("This event no longer exists.", 404);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  // Editors may delete never-published drafts; publishers may delete any event. deleteEvent applies the rule to the
  // locked row, so the state and the permission are judged together.
  const permissions = { canWrite: await hasAdminPermission(admin.id, "cms.events.write"), canPublish: await hasAdminPermission(admin.id, "cms.events.publish") };
  let result;
  try {
    result = await deleteEvent(id, admin.id, permissions);
  } catch (error) {
    if (isForeignKeyViolation(error)) return apiError("This event has registrations and cannot be deleted.", 409);
    console.error("deleteEvent failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Unable to delete this event. No changes were made.", 500);
  }
  if (result.ok === false) return apiError(result.message, result.status);
  revalidateEventPaths([result.row.slug]);
  for (const slug of result.unlinkedGallerySlugs ?? []) { revalidatePath(`/${slug}`); revalidatePath(`/gallery/images/${slug}`); }
  if (result.unlinkedGallerySlugs?.length) revalidatePath("/gallery/images");
  revalidatePath("/");
  return NextResponse.json({ data: { id, deleted: true, registrationsDeleted: result.registrationsDeleted ?? 0, galleryLinksCleared: result.unlinkedGallerySlugs?.length ?? 0 } });
}

/** Postgres error 23503 (foreign key violation); Drizzle may wrap the driver error in `cause`. */
function isForeignKeyViolation(error: unknown): boolean {
  const code = (error as { code?: unknown })?.code ?? (error as { cause?: { code?: unknown } })?.cause?.code;
  return code === "23503";
}

