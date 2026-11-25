import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsMedia } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { mediaMetadataSchema } from "@/lib/cms/media";
import { deleteCmsMedia } from "@/lib/cms/storage";
import { findMediaReferences } from "@/lib/cms/media-references";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const idSchema = z.uuid();

export async function PATCH(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.media.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return apiError("Media item not found", 404);
  const parsed = mediaMetadataSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid media details", 400, { issues: parsed.error.issues });
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const updated = await getDb().transaction(async (tx) => {
      const [current] = await tx.select().from(cmsMedia).where(eq(cmsMedia.id, id)).for("update").limit(1);
      if (!current) return null;
      const [row] = await tx.update(cmsMedia).set({ ...parsed.data, caption: parsed.data.caption || null, updatedAt: new Date() }).where(eq(cmsMedia.id, id)).returning();
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "media.updated", entityType: "cms_media", entityId: id, oldValues: { originalName: current.originalName, altText: current.altText, caption: current.caption, folder: current.folder }, newValues: parsed.data });
      return row;
    });
    return updated ? NextResponse.json({ data: updated }) : apiError("Media item not found", 404);
  } catch { return apiError("Unable to update media details", 500); }
}

export async function DELETE(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.media.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return apiError("Media item not found", 404);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      const [current] = await tx.select().from(cmsMedia).where(eq(cmsMedia.id, id)).for("update").limit(1);
      if (!current) return { missing: true as const };
      // The file and its public thumbnail are protected while ANY content column uses either URL — including
      // gallery thumbnails/covers, blog/event/gallery/page version history and nested JSON (lib/cms/media-references.ts).
      // A row without a URL is treated as referenced (never deleted blindly), as before.
      const thumbUrl = typeof current.optimization?.thumbUrl === "string" ? current.optimization.thumbUrl : "";
      if (!current.fileUrl) return { referenced: true as const };
      const references = await findMediaReferences(tx, [current.fileUrl, thumbUrl]);
      if (references.size > 0) return { referenced: true as const };
      const provider = current.storageProvider === "s3" || current.storageProvider === "cloudinary" ? current.storageProvider : "local";
      // Only legacy local rows may lack a storage key; remote objects are deleted solely by their recorded key.
      const key = current.storageKey ?? (provider === "local" ? current.fileUrl.split("/").at(-1) ?? "" : "");
      // The optimiser's thumbnail and kept original live next to the file under the same id.
      const variantKeys = [current.optimization?.thumbKey, current.optimization?.originalKey]
        .filter((value): value is string => typeof value === "string" && value.length > 0);
      try {
        for (const variantKey of variantKeys) await deleteCmsMedia({ provider, key: variantKey });
        await deleteCmsMedia({ provider, key });
      } catch {
        return { cleanupFailed: true as const };
      }
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "media.deleted", entityType: "cms_media", entityId: current.id, oldValues: { fileName: current.fileName, fileUrl: current.fileUrl } });
      await tx.delete(cmsMedia).where(eq(cmsMedia.id, id));
      return { deleted: true as const };
    });
    if ("missing" in result) return apiError("Media item not found", 404);
    if ("referenced" in result) return apiError("This file is in use and cannot be deleted", 409);
    if ("cleanupFailed" in result) return apiError("Stored file could not be deleted; the media record was preserved", 502);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("CMS media delete failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Unable to delete media", 500);
  }
}
