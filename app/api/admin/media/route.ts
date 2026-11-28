import { desc, eq, ilike, inArray, or, and, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/drizzle";
import { cmsMedia } from "@/drizzle/schema";
import { apiError, verifyAdmin, authorizeAdminSession } from "@/lib/cms/auth";
import { MAX_CMS_IMAGE_BYTES } from "@/lib/cms/media";
import { parseCmsImageUsage } from "@/lib/cms/image-optimizer";
import { MEDIA_WRITE_LIMIT, rateLimitResponse } from "@/lib/cms/rate-limit";
import { MediaServiceError, ingestCmsUpload, optimizationSummary } from "@/lib/cms/media-service";
import { assertCmsUploadsConfigured, CmsStorageUnavailable } from "@/lib/cms/storage";

export const runtime = "nodejs";
const MAX_MULTIPART_BYTES = MAX_CMS_IMAGE_BYTES + 256 * 1024;

export async function GET(request: Request) {
  const denied = await authorizeAdminSession(request, { mutating: false, permission: "cms.media.read" });
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") ?? "").trim().slice(0, 120);
  const folder = params.get("folder") ?? "";
  const type = params.get("type") ?? "all";
  const view = params.get("status") ?? "active";
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.get("pageSize") ?? "40", 10) || 40));
  if (!new Set(["all", "images", "documents"]).has(type)) return apiError("Invalid media filter", 400);
  if (!new Set(["active", "trashed"]).has(view)) return apiError("Invalid media status filter", 400);
  // The library shows active files; the Trash shows trashed files and interrupted purges. Nothing else is listed.
  const statusFilter = view === "trashed" ? inArray(cmsMedia.status, ["trashed", "purging"]) : eq(cmsMedia.status, "active");
  try {
    const where = and(
      statusFilter,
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
        status: cmsMedia.status, deletedAt: cmsMedia.deletedAt, purgeError: cmsMedia.purgeError,
        thumbUrl: sql<string | null>`${cmsMedia.optimization}->>'thumbUrl'`,
      }).from(cmsMedia).where(where).orderBy(desc(cmsMedia.createdAt), desc(cmsMedia.id)).limit(pageSize).offset((page - 1) * pageSize),
      getDb().select({ total: sql<number>`count(*)::int` }).from(cmsMedia).where(where),
      getDb().selectDistinct({ folder: cmsMedia.folder }).from(cmsMedia).where(eq(cmsMedia.status, "active")).orderBy(cmsMedia.folder),
    ]);
    return NextResponse.json({ data: rows, folders: folderRows.map((row) => row.folder), pagination: { page, pageSize, total: count[0]?.total ?? 0 } }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("Media library unavailable", 503);
  }
}

/**
 * Proxied upload (local and S3 drivers, and Cloudinary files up to the platform body limit). Direct Cloudinary
 * uploads use /api/admin/media/upload-authorization and /upload-registration instead.
 * Optional fields replaceMediaId + expectedReferenceCount turn the upload into a replacement.
 */
export async function POST(request: Request) {
  const denied = await authorizeAdminSession(request, { mutating: true, permission: "cms.media.write" });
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
  const limited = await rateLimitResponse(`media-write:${admin.id}`, MEDIA_WRITE_LIMIT.limit, MEDIA_WRITE_LIMIT.windowSeconds);
  if (limited) return limited;
  let form: FormData;
  try { form = await request.formData(); }
  catch { return apiError("Upload form is invalid", 400); }
  const file = form.get("file");
  if (!(file instanceof File)) return apiError("Choose an image to upload", 400);
  if (file.size < 1 || file.size > MAX_CMS_IMAGE_BYTES) return apiError("Image must be 10 MB or smaller", 413);
  const replaceMediaId = String(form.get("replaceMediaId") ?? "") || null;
  if (replaceMediaId) {
    if (!/^[0-9a-f-]{36}$/i.test(replaceMediaId)) return apiError("Media item not found", 404);
  }
  const expected = form.get("expectedReferenceCount");
  try {
    const { row, report } = await ingestCmsUpload({
      adminId: admin.id,
      bytes: Buffer.from(await file.arrayBuffer()),
      usage: parseCmsImageUsage(form.get("usage")),
      details: {
        originalName: file.name, altText: String(form.get("altText") ?? ""), caption: String(form.get("caption") ?? ""), folder: String(form.get("folder") ?? "/"),
      },
      replaceMediaId,
      expectedReferenceCount: expected == null || expected === "" ? null : Number(expected),
    });
    return NextResponse.json({
      data: row,
      optimization: optimizationSummary(report),
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof MediaServiceError) return apiError(error.message, error.status, error.extra);
    return apiError("Unable to upload image; check CMS storage configuration", 500);
  }
}
