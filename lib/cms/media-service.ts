import { and, desc, eq, lt, isNull, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsMedia, cmsMediaUploadIntents } from "@/drizzle/schema";
import { MAX_CMS_IMAGE_BYTES, mediaMetadataSchema, normalizeOriginalName, sniffCmsDocument, sniffCmsImage } from "@/lib/cms/media";
import { CmsImageRejected, optimizeCmsImage, type CmsImageUsage, type OptimizedCmsImage } from "@/lib/cms/image-optimizer";
import { countMediaReferences, findMediaReferences, rewriteMediaReferences } from "@/lib/cms/media-references";
import { deleteCmsMedia, newCmsMediaId, storeCmsMedia, type StoredFile } from "@/lib/cms/storage";
import { deleteStagedCloudinaryAsset } from "@/lib/cms/storage-cloudinary";
import { cloudinaryThumbnailUrl } from "@/lib/cms/cloudinary-url";

/**
 * Media lifecycle shared by the proxied upload (POST /api/admin/media) and the direct registration
 * (POST /api/admin/media/upload-registration). Storage calls never run inside a row-locked transaction: the database
 * transaction decides, storage happens around it, and a failed storage step leaves a retryable state.
 *
 *   active ──trash──▶ trashed ──restore──▶ active
 *                        │
 *                        └──purge──▶ purging ──(storage removed)──▶ row deleted
 *                                       └──(storage failed)──▶ trashed (purge_error set; retry allowed)
 *   active ──replace──▶ new row active; old row trashed with replaced_by = new (revertible while the old file exists)
 *
 * Single-asset policy (new uploads and replacements): exactly ONE permanent file is stored per upload, the optimised
 * image (or the validated PDF). No private original and no thumbnail file are stored; on Cloudinary the thumbnail is
 * a delivery transformation of that file (optimization.thumbUrl). Older rows may still carry thumbKey/originalKey
 * from the previous policy: they keep working and are removed together with their row on purge.
 */
type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
type MediaRow = typeof cmsMedia.$inferSelect;

/** A refusal with an HTTP status and a message safe to show the administrator. */
export class MediaServiceError extends Error {
  constructor(message: string, readonly status: number, readonly extra?: Record<string, unknown>) { super(message); }
}

const REFERENCE_CHANGED = "The file's usage changed since it was checked. Review the replacement and confirm again.";

/** Every URL a media row can be referenced by: the public file and its thumbnail (stored legacy file or derived URL). */
export function referenceUrlsOf(row: Pick<MediaRow, "fileUrl" | "optimization">): string[] {
  const thumb = typeof row.optimization?.thumbUrl === "string" ? row.optimization.thumbUrl : "";
  return [row.fileUrl, thumb].filter((url) => url.length > 0);
}

/** Image and PDF replacements must keep the same kind of file, so a page never receives a document where it expects a picture. */
function sameKind(a: string | null, b: string | null): boolean {
  const isPdf = (value: string | null) => value === "application/pdf";
  return isPdf(a) === isPdf(b);
}

async function lockReferences(tx: Tx) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
}

function audit(tx: Tx, values: { adminId: string; action: string; entityId: string; oldValues?: Record<string, unknown>; newValues?: Record<string, unknown> }) {
  return tx.insert(cmsAuditLogs).values({ adminId: values.adminId, action: values.action, entityType: "cms_media", entityId: values.entityId, oldValues: values.oldValues, newValues: values.newValues });
}

async function removeStored(stored: StoredFile[]) {
  for (const item of [...stored].reverse()) {
    try { await deleteCmsMedia(item); } catch { console.error("CMS media cleanup failed", item.provider); }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Ingest: validate, optimise, store and register one new file (optionally replacing an existing one).
// ---------------------------------------------------------------------------------------------------------------

export type IngestInput = {
  adminId: string;
  bytes: Buffer;
  usage: CmsImageUsage;
  details: { originalName: string; altText: string; caption: string; folder: string };
  /** Direct uploads: the MIME type the server issued the authorisation for; the sniffed content must match it. */
  declaredMimeType?: string | null;
  replaceMediaId?: string | null;
  /** Required with replaceMediaId: the number of references the administrator confirmed. */
  expectedReferenceCount?: number | null;
};

export type IngestResult = { row: MediaRow; report: OptimizedCmsImage["report"] | null };

export async function ingestCmsUpload(input: IngestInput): Promise<IngestResult> {
  const { bytes } = input;
  if (bytes.length < 1 || bytes.length > MAX_CMS_IMAGE_BYTES) throw new MediaServiceError("Image must be 10 MB or smaller", 413);
  const actual = sniffCmsImage(bytes) ?? sniffCmsDocument(bytes);
  if (!actual) throw new MediaServiceError("Upload a valid JPG, PNG, WebP, AVIF, GIF or SVG image, or a PDF document without scripts", 415);
  if (input.declaredMimeType && input.declaredMimeType !== actual.mimeType) {
    throw new MediaServiceError("The file content does not match the file type it was uploaded as", 415);
  }
  const metadata = mediaMetadataSchema.safeParse({
    originalName: normalizeOriginalName(input.details.originalName, actual.extension),
    altText: input.details.altText, caption: input.details.caption, folder: input.details.folder,
  });
  if (!metadata.success) throw new MediaServiceError("Invalid media details", 400, { issues: metadata.error.issues });

  // Replacement is pre-checked here (cheap, no locks) and re-checked under the advisory lock before anything commits.
  const replaceId = input.replaceMediaId ?? null;
  if (replaceId) {
    const [target] = await getDb().select().from(cmsMedia).where(eq(cmsMedia.id, replaceId)).limit(1);
    if (!target) throw new MediaServiceError("Media item not found", 404);
    if (target.status !== "active") throw new MediaServiceError("Only a file in the library can be replaced", 409);
    if (!sameKind(target.mimeType, actual.mimeType)) throw new MediaServiceError("A replacement must be the same kind of file (picture or PDF)", 409);
    const count = await getDb().transaction((tx) => countMediaReferences(tx, referenceUrlsOf(target)));
    if (input.expectedReferenceCount == null || count !== input.expectedReferenceCount) {
      throw new MediaServiceError(REFERENCE_CHANGED, 409, { referenceCount: count });
    }
  }

  let optimized: OptimizedCmsImage | null = null;
  if (actual.mimeType.startsWith("image/")) {
    try {
      optimized = await optimizeCmsImage(bytes, actual.mimeType, input.usage);
    } catch (error) {
      if (error instanceof CmsImageRejected) throw new MediaServiceError(error.message, error.status);
      console.error("CMS image optimisation failed", error instanceof Error ? error.message : "Unknown error");
      throw new MediaServiceError("The image could not be processed", 422);
    }
  }
  const served = optimized ?? { bytes, mimeType: actual.mimeType, extension: actual.extension };
  const folder = metadata.data.folder;
  const stored: StoredFile[] = [];
  try {
    const id = newCmsMediaId();
    // The only permanent file of this upload.
    const main = await storeCmsMedia(served.bytes, served.extension, served.mimeType, folder, { id });
    stored.push(main);
    // Cloudinary: thumbnail = delivery transformation of the stored image. Local/S3: no thumbnail; the file is shown.
    const thumbUrl = optimized && main.provider === "cloudinary" ? cloudinaryThumbnailUrl(main.url) : null;
    const report = optimized?.report ?? null;
    const optimization = optimized && report ? {
      action: report.action, usage: report.usage, targetKB: report.targetKB, format: report.format, originalFormat: report.originalFormat,
      originalWidth: report.originalWidth, originalHeight: report.originalHeight, psnr: report.psnr, lossless: report.lossless,
      animated: report.animated, frames: report.frames, durationMs: report.durationMs, savedBytes: report.savedBytes, savedPercent: report.savedPercent,
      ...(thumbUrl ? { thumbUrl } : {}), originalStored: false, notes: report.notes.slice(0, 12),
    } : null;

    const row = await getDb().transaction(async (tx) => {
      await lockReferences(tx);
      let oldRow: MediaRow | null = null;
      if (replaceId) {
        const [current] = await tx.select().from(cmsMedia).where(eq(cmsMedia.id, replaceId)).for("update").limit(1);
        if (!current) throw new MediaServiceError("Media item not found", 404);
        if (current.status !== "active") throw new MediaServiceError("Only a file in the library can be replaced", 409);
        if (!sameKind(current.mimeType, served.mimeType)) throw new MediaServiceError("A replacement must be the same kind of file (picture or PDF)", 409);
        const count = await countMediaReferences(tx, referenceUrlsOf(current));
        if (count !== input.expectedReferenceCount) throw new MediaServiceError(REFERENCE_CHANGED, 409, { referenceCount: count });
        oldRow = current;
      }
      const [created] = await tx.insert(cmsMedia).values({
        fileName: main.key.split("/").pop()!, originalName: metadata.data.originalName, fileUrl: main.url,
        mimeType: served.mimeType, fileSize: served.bytes.length, uploadedBy: input.adminId, altText: metadata.data.altText,
        caption: metadata.data.caption || null, folder, storageKey: main.key, storageProvider: main.provider, updatedAt: new Date(),
        width: optimized?.width ?? null, height: optimized?.height ?? null,
        originalSize: bytes.length, originalMimeType: actual.mimeType, optimization,
      }).returning();
      if (oldRow) {
        const oldThumb = typeof oldRow.optimization?.thumbUrl === "string" ? oldRow.optimization.thumbUrl : "";
        let rewritten = await rewriteMediaReferences(tx, oldRow.fileUrl, created.fileUrl);
        // Places that used the old thumbnail follow the new file: its derived thumbnail, or the file itself.
        if (oldThumb) rewritten += await rewriteMediaReferences(tx, oldThumb, thumbUrl ?? created.fileUrl);
        // The old file is kept in the Trash (recoverable until purged); its URL can no longer be referenced.
        await tx.update(cmsMedia).set({ status: "trashed", deletedAt: new Date(), deletedBy: input.adminId, replacedBy: created.id, updatedAt: new Date() })
          .where(eq(cmsMedia.id, oldRow.id));
        await audit(tx, { adminId: input.adminId, action: "media.replaced", entityId: oldRow.id, oldValues: { fileUrl: oldRow.fileUrl }, newValues: { replacedBy: created.id, referencesUpdated: rewritten } });
      }
      await audit(tx, {
        adminId: input.adminId, action: "media.uploaded", entityId: created.id,
        newValues: { mimeType: served.mimeType, fileSize: served.bytes.length, folder, originalMimeType: actual.mimeType, originalSize: bytes.length, replaces: replaceId, optimization: report ? { action: report.action, savedPercent: report.savedPercent } : null },
      });
      return created;
    });
    return { row, report };
  } catch (error) {
    await removeStored(stored);
    if (error instanceof MediaServiceError) throw error;
    console.error("CMS media upload failed", error instanceof Error ? error.message : "Unknown error");
    throw new MediaServiceError("Unable to upload image; check CMS storage configuration", 500);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Trash, restore, purge, revert.
// ---------------------------------------------------------------------------------------------------------------

export type LifecycleOutcome = "ok" | "missing" | "not_active" | "not_trashed" | "referenced" | "storage_failed" | "no_replacement";

export async function trashMedia(id: string, adminId: string): Promise<LifecycleOutcome> {
  return getDb().transaction(async (tx) => {
    await lockReferences(tx);
    const [current] = await tx.select().from(cmsMedia).where(eq(cmsMedia.id, id)).for("update").limit(1);
    if (!current) return "missing";
    if (current.status !== "active") return "not_active";
    // A file no page uses is the only kind that can be trashed; the stored bytes stay until purged.
    if (!current.fileUrl || (await findMediaReferences(tx, referenceUrlsOf(current))).size > 0) return "referenced";
    await tx.update(cmsMedia).set({ status: "trashed", deletedAt: new Date(), deletedBy: adminId, purgeError: null, updatedAt: new Date() }).where(eq(cmsMedia.id, id));
    await audit(tx, { adminId, action: "media.trashed", entityId: id, oldValues: { fileName: current.fileName, fileUrl: current.fileUrl } });
    return "ok";
  });
}

export async function restoreMedia(id: string, adminId: string): Promise<LifecycleOutcome> {
  return getDb().transaction(async (tx) => {
    await lockReferences(tx);
    const [current] = await tx.select().from(cmsMedia).where(eq(cmsMedia.id, id)).for("update").limit(1);
    if (!current) return "missing";
    if (current.status !== "trashed") return "not_trashed";
    await tx.update(cmsMedia).set({ status: "active", deletedAt: null, deletedBy: null, purgeError: null, updatedAt: new Date() }).where(eq(cmsMedia.id, id));
    await audit(tx, { adminId, action: "media.restored", entityId: id, newValues: { fileName: current.fileName } });
    return "ok";
  });
}

/**
 * Permanent deletion in three steps so that no network call runs while a row is locked: (1) mark 'purging' if no
 * page uses the file, (2) remove the stored files, (3) delete the row. A storage failure returns the row to 'trashed'
 * with purge_error set; calling purge again retries (Cloudinary "not found" counts as removed).
 */
export async function purgeMedia(id: string, adminId: string): Promise<LifecycleOutcome> {
  const claimed = await getDb().transaction(async (tx) => {
    await lockReferences(tx);
    const [current] = await tx.select().from(cmsMedia).where(eq(cmsMedia.id, id)).for("update").limit(1);
    if (!current) return { outcome: "missing" as const };
    if (current.status === "active") return { outcome: "not_trashed" as const };
    if (current.status === "trashed" && (current.fileUrl ? (await findMediaReferences(tx, referenceUrlsOf(current))).size > 0 : true)) {
      return { outcome: "referenced" as const };
    }
    await tx.update(cmsMedia).set({ status: "purging", purgeError: null, updatedAt: new Date() }).where(eq(cmsMedia.id, id));
    await audit(tx, { adminId, action: "media.purge_started", entityId: id, oldValues: { fileName: current.fileName } });
    return { outcome: "claimed" as const, row: current };
  });
  if (claimed.outcome !== "claimed") return claimed.outcome;
  const row = claimed.row;

  const provider = row.storageProvider === "s3" || row.storageProvider === "cloudinary" ? row.storageProvider : "local";
  const key = row.storageKey ?? (provider === "local" ? row.fileUrl.split("/").at(-1) ?? "" : "");
  const variantKeys = [row.optimization?.thumbKey, row.optimization?.originalKey]
    .filter((value): value is string => typeof value === "string" && value.length > 0);
  try {
    for (const variantKey of variantKeys) await deleteCmsMedia({ provider, key: variantKey });
    await deleteCmsMedia({ provider, key });
  } catch {
    await getDb().transaction(async (tx) => {
      await tx.update(cmsMedia).set({ status: "trashed", purgeError: "storage", updatedAt: new Date() }).where(eq(cmsMedia.id, id));
      await audit(tx, { adminId, action: "media.purge_failed", entityId: id });
    });
    return "storage_failed";
  }
  await getDb().transaction(async (tx) => {
    await tx.delete(cmsMedia).where(eq(cmsMedia.id, id));
    await audit(tx, { adminId, action: "media.purged", entityId: id, oldValues: { fileName: row.fileName, fileUrl: row.fileUrl } });
  });
  return "ok";
}

/**
 * Rollback of a replacement while the old file is still in the Trash: the old URL is written back into every
 * reference, the old row becomes active again and the new file moves to the Trash (recoverable like any other).
 */
export async function revertReplacement(newId: string, adminId: string): Promise<LifecycleOutcome> {
  return getDb().transaction(async (tx) => {
    await lockReferences(tx);
    const [replacement] = await tx.select().from(cmsMedia).where(eq(cmsMedia.id, newId)).for("update").limit(1);
    if (!replacement) return "missing";
    if (replacement.status !== "active") return "not_active";
    const [previous] = await tx.select().from(cmsMedia)
      .where(and(eq(cmsMedia.replacedBy, newId), eq(cmsMedia.status, "trashed"))).for("update").limit(1);
    if (!previous) return "no_replacement";
    const newThumb = typeof replacement.optimization?.thumbUrl === "string" ? replacement.optimization.thumbUrl : "";
    const oldThumb = typeof previous.optimization?.thumbUrl === "string" ? previous.optimization.thumbUrl : "";
    await rewriteMediaReferences(tx, replacement.fileUrl, previous.fileUrl);
    if (newThumb) await rewriteMediaReferences(tx, newThumb, oldThumb || previous.fileUrl);
    await tx.update(cmsMedia).set({ status: "active", deletedAt: null, deletedBy: null, replacedBy: null, updatedAt: new Date() }).where(eq(cmsMedia.id, previous.id));
    await tx.update(cmsMedia).set({ status: "trashed", deletedAt: new Date(), deletedBy: adminId, updatedAt: new Date() }).where(eq(cmsMedia.id, newId));
    await audit(tx, { adminId, action: "media.replacement_reverted", entityId: newId, newValues: { restored: previous.id } });
    return "ok";
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Direct-upload intents: staging cleanup for abandoned or finished uploads.
// ---------------------------------------------------------------------------------------------------------------

/**
 * Removes the staging asset of an intent once it is finished or expired. Failures are logged and retried on the next
 * call (staging_removed_at stays null), so an orphaned private staging file cannot be forgotten.
 */
export async function reapStagingIntents(limit = 5): Promise<number> {
  const due = await getDb().select().from(cmsMediaUploadIntents)
    .where(and(isNull(cmsMediaUploadIntents.stagingRemovedAt), lt(cmsMediaUploadIntents.expiresAt, new Date())))
    .orderBy(desc(cmsMediaUploadIntents.createdAt)).limit(limit);
  let removed = 0;
  for (const intent of due) {
    try {
      await deleteStagedCloudinaryAsset(intent.publicId, intent.resourceType === "raw" ? "raw" : "image");
      await getDb().update(cmsMediaUploadIntents).set({ stagingRemovedAt: new Date() }).where(eq(cmsMediaUploadIntents.id, intent.id));
      removed += 1;
    } catch {
      console.error("CMS staging cleanup failed; retried on the next upload");
    }
  }
  return removed;
}

/** Marks a finished intent's staging asset as removed (or leaves it for the reaper when removal failed). */
export async function removeStagingFor(intent: { id: string; publicId: string; resourceType: string }): Promise<boolean> {
  try {
    await deleteStagedCloudinaryAsset(intent.publicId, intent.resourceType === "raw" ? "raw" : "image");
    await getDb().update(cmsMediaUploadIntents).set({ stagingRemovedAt: new Date() }).where(eq(cmsMediaUploadIntents.id, intent.id));
    return true;
  } catch {
    console.error("CMS staging cleanup failed; retried on the next upload");
    return false;
  }
}

/** The optimisation summary returned to the browser (same shape for proxied and direct uploads). */
export function optimizationSummary(report: IngestResult["report"]) {
  if (!report) return null;
  return {
    action: report.action, originalSize: report.originalSize, optimizedSize: report.optimizedSize, savedBytes: report.savedBytes,
    savedPercent: report.savedPercent, format: report.format, originalFormat: report.originalFormat, width: report.width, height: report.height,
    psnr: report.psnr, durationMs: report.durationMs,
  };
}
