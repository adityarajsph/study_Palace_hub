import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsMedia } from "@/drizzle/schema";
import { apiError, verifyAdmin, authorizeAdminSession } from "@/lib/cms/auth";
import { mediaMetadataSchema } from "@/lib/cms/media";
import { trashMedia } from "@/lib/cms/media-service";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const idSchema = z.uuid();

/** Edits name, alt text, caption and folder of an active file. Trashed files are restored before they can be edited. */
export async function PATCH(request: Request, context: Context) {
  const denied = await authorizeAdminSession(request, { mutating: true, permission: "cms.media.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return apiError("Media item not found", 404);
  const parsed = mediaMetadataSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid media details", 400, { issues: parsed.error.issues });
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const result = await getDb().transaction(async (tx) => {
      const [current] = await tx.select().from(cmsMedia).where(eq(cmsMedia.id, id)).for("update").limit(1);
      if (!current) return { missing: true as const };
      if (current.status !== "active") return { notActive: true as const };
      const [row] = await tx.update(cmsMedia).set({ ...parsed.data, caption: parsed.data.caption || null, updatedAt: new Date() }).where(eq(cmsMedia.id, id)).returning();
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "media.updated", entityType: "cms_media", entityId: id, oldValues: { originalName: current.originalName, altText: current.altText, caption: current.caption, folder: current.folder }, newValues: parsed.data });
      return { row };
    });
    if ("missing" in result) return apiError("Media item not found", 404);
    if ("notActive" in result) return apiError("Restore this file from the Trash before editing it", 409);
    return NextResponse.json({ data: result.row });
  } catch { return apiError("Unable to update media details", 500); }
}

/**
 * Moves an unused file to the Trash. Nothing is deleted from storage here: the file stays recoverable (restore) until
 * it is purged (POST …/purge). A file that any page uses is refused.
 */
export async function DELETE(request: Request, context: Context) {
  const denied = await authorizeAdminSession(request, { mutating: true, permission: "cms.media.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return apiError("Media item not found", 404);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const outcome = await trashMedia(id, admin.id);
    if (outcome === "missing") return apiError("Media item not found", 404);
    if (outcome === "not_active") return apiError("This file is already in the Trash", 409);
    if (outcome === "referenced") return apiError("This file is in use and cannot be deleted", 409);
    return NextResponse.json({ success: true, status: "trashed" });
  } catch (error) {
    console.error("CMS media trash failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Unable to move media to the Trash", 500);
  }
}
