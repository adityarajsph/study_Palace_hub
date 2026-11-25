import { desc, eq, ilike, or, and, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsMedia } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { MAX_CMS_IMAGE_BYTES, mediaMetadataSchema, normalizeOriginalName, sniffCmsDocument, sniffCmsImage } from "@/lib/cms/media";
import { assertCmsUploadsConfigured, CmsStorageUnavailable, deleteCmsMedia, newCmsMediaId, storeCmsMedia, type StoredFile } from "@/lib/cms/storage";
import { CmsImageRejected, optimizeCmsImage, parseCmsImageUsage, type OptimizedCmsImage } from "@/lib/cms/image-optimizer";

export const runtime = "nodejs";
const MAX_MULTIPART_BYTES = MAX_CMS_IMAGE_BYTES + 256 * 1024;

export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.media.read" });
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") ?? "").trim().slice(0, 120);
  const folder = params.get("folder") ?? "";
  const type = params.get("type") ?? "all";
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.get("pageSize") ?? "40", 10) || 40));
  if (!new Set(["all", "images", "documents"]).has(type)) return apiError("Invalid media filter", 400);
  try {
    const where = and(
      folder ? eq(cmsMedia.folder, folder) : undefined,
      type === "images" ? ilike(cmsMedia.mimeType, "image/%") : type === "documents" ? eq(cmsMedia.mimeType, "application/pdf") : undefined,
      query ? or(ilike(cmsMedia.originalName, `%${query}%`), ilike(cmsMedia.fileName, `%${query}%`), ilike(cmsMedia.altText, `%${query}%`), ilike(cmsMedia.caption, `%${query}%`)) : undefined,
    );
    const [rows, count, folderRows] = await Promise.all([
      getDb().select({
        id: cmsMedia.id, fileName: cmsMedia.fileName, originalName: cmsMedia.originalName, fileUrl: cmsMedia.fileUrl,
        mimeType: cmsMedia.mimeType, fileSize: cmsMedia.fileSize, altText: cmsMedia.altText, caption: cmsMedia.caption,
        folder: cmsMedia.folder, createdAt: cmsMedia.createdAt, updatedAt: cmsMedia.updatedAt,
        width: cmsMedia.width, height: cmsMedia.height, originalSize: cmsMedia.originalSize, originalMimeType: cmsMedia.originalMimeType,
        thumbUrl: sql<string | null>`${cmsMedia.optimization}->>'thumbUrl'`,
      }).from(cmsMedia).where(where).orderBy(desc(cmsMedia.createdAt), desc(cmsMedia.id)).limit(pageSize).offset((page - 1) * pageSize),
      getDb().select({ total: sql<number>`count(*)::int` }).from(cmsMedia).where(where),
      getDb().selectDistinct({ folder: cmsMedia.folder }).from(cmsMedia).orderBy(cmsMedia.folder),
    ]);
    return NextResponse.json({ data: rows, folders: folderRows.map((row) => row.folder), pagination: { page, pageSize, total: count[0]?.total ?? 0 } }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("Media library unavailable", 503);
  }
}

export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.media.write" });
  if (denied) return denied;
  try { assertCmsUploadsConfigured(); }
  catch (error) {
    return apiError(error instanceof CmsStorageUnavailable ? error.message : "Media uploads are unavailable; check CMS storage configuration", 503);
  }
  const lengthHeader = request.headers.get("content-length");
  // Without a declared length, formData() would buffer an unbounded body before the size check.
  if (!lengthHeader || !/^\d+$/.test(lengthHeader)) return apiError("Upload size must be declared", 411);
  if (Number(lengthHeader) > MAX_MULTIPART_BYTES) return apiError("Image must be 10 MB or smaller", 413);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  let form: FormData;
  try { form = await request.formData(); }
  catch { return apiError("Upload form is invalid", 400); }
  const file = form.get("file");
  if (!(file instanceof File)) return apiError("Choose an image to upload", 400);
  if (file.size < 1 || file.size > MAX_CMS_IMAGE_BYTES) return apiError("Image must be 10 MB or smaller", 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  // Images (any use) or PDF documents (brochure downloads); the file content decides, never its name.
  const actual = sniffCmsImage(bytes) ?? sniffCmsDocument(bytes);
  if (!actual) return apiError("Upload a valid JPG, PNG, WebP, AVIF, GIF or SVG image, or a PDF document without scripts", 415);
  const metadata = mediaMetadataSchema.safeParse({
    originalName: normalizeOriginalName(file.name, actual.extension),
    altText: String(form.get("altText") ?? ""),
    caption: String(form.get("caption") ?? ""),
    folder: String(form.get("folder") ?? "/"),
  });
  if (!metadata.success) return apiError("Invalid media details", 400, { issues: metadata.error.issues });

  // Every image is optimised here, once, before anything is stored (documents are stored unchanged).
  let optimized: OptimizedCmsImage | null = null;
  if (actual.mimeType.startsWith("image/")) {
    try {
      optimized = await optimizeCmsImage(bytes, actual.mimeType, parseCmsImageUsage(form.get("usage")));
    } catch (error) {
      if (error instanceof CmsImageRejected) return apiError(error.message, error.status);
      console.error("CMS image optimisation failed", error instanceof Error ? error.message : "Unknown error");
      return apiError("The image could not be processed", 422);
    }
  }
  const served = optimized ?? { bytes, mimeType: actual.mimeType, extension: actual.extension };

  const stored: StoredFile[] = [];
  try {
    const id = newCmsMediaId();
    const main = await storeCmsMedia(served.bytes, served.extension, served.mimeType, metadata.data.folder, { id });
    stored.push(main);
    const thumb = optimized ? await storeCmsMedia(optimized.thumbnail, "webp", "image/webp", metadata.data.folder, { id, variant: "thumb" }) : null;
    if (thumb) stored.push(thumb);
    const kept = optimized?.original
      ? await storeCmsMedia(optimized.original.bytes, optimized.original.extension, optimized.original.mimeType, metadata.data.folder, { id, variant: "original" })
      : null;
    if (kept) stored.push(kept);
    const report = optimized?.report;
    const optimization = optimized && report ? {
      action: report.action, usage: report.usage, targetKB: report.targetKB, format: report.format, originalFormat: report.originalFormat,
      originalWidth: report.originalWidth, originalHeight: report.originalHeight, psnr: report.psnr, lossless: report.lossless,
      animated: report.animated, frames: report.frames, durationMs: report.durationMs, savedBytes: report.savedBytes, savedPercent: report.savedPercent,
      thumbKey: thumb?.key, thumbUrl: thumb?.url, originalKey: kept?.key ?? null, // private copy (no public URL): lib/cms/storage.ts notes: report.notes.slice(0, 12),
    } : null;
    const created = await getDb().transaction(async (tx) => {
      const [row] = await tx.insert(cmsMedia).values({
        fileName: main.key.split("/").pop()!, originalName: metadata.data.originalName, fileUrl: main.url,
        mimeType: served.mimeType, fileSize: served.bytes.length, uploadedBy: admin.id, altText: metadata.data.altText,
        caption: metadata.data.caption || null, folder: metadata.data.folder, storageKey: main.key,
        storageProvider: main.provider, updatedAt: new Date(),
        width: optimized?.width ?? null, height: optimized?.height ?? null,
        originalSize: bytes.length, originalMimeType: actual.mimeType, optimization,
      }).returning();
      await tx.insert(cmsAuditLogs).values({
        adminId: admin.id, action: "media.uploaded", entityType: "cms_media", entityId: row.id,
        newValues: {
          mimeType: served.mimeType, fileSize: served.bytes.length, folder: metadata.data.folder,
          originalMimeType: actual.mimeType, originalSize: bytes.length, optimization: report ? { action: report.action, savedPercent: report.savedPercent } : null,
        },
      });
      return row;
    });
    return NextResponse.json({
      data: created,
      optimization: report ? {
        action: report.action, originalSize: report.originalSize, optimizedSize: report.optimizedSize, savedBytes: report.savedBytes,
        savedPercent: report.savedPercent, format: report.format, originalFormat: report.originalFormat, width: report.width, height: report.height,
        psnr: report.psnr, durationMs: report.durationMs,
      } : null,
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    // Nothing half-stored survives a failed upload: every file written above is removed again.
    for (const item of stored.reverse()) {
      try { await deleteCmsMedia(item); } catch { console.error("CMS media cleanup failed", item.provider); }
    }
    console.error("CMS media upload failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Unable to upload image; check CMS storage configuration", 500);
  }
}
