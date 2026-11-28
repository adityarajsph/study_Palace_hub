import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsMediaUploadIntents } from "@/drizzle/schema";
import { apiError, verifyAdmin, authorizeAdminSession } from "@/lib/cms/auth";
import { MAX_CMS_IMAGE_BYTES } from "@/lib/cms/media";
import { parseCmsImageUsage } from "@/lib/cms/image-optimizer";
import { downloadStagedAsset, readStagedAsset } from "@/lib/cms/cloudinary-direct";
import { MEDIA_WRITE_LIMIT, rateLimitResponse } from "@/lib/cms/rate-limit";
import { MediaServiceError, ingestCmsUpload, optimizationSummary, removeStagingFor } from "@/lib/cms/media-service";

export const runtime = "nodejs";

const bodySchema = z.object({
  intentId: z.uuid(),
  originalName: z.string().max(255),
  altText: z.string().max(500),
  caption: z.string().max(1000),
  expectedReferenceCount: z.number().int().min(0).nullable().optional(),
}).strict();

/**
 * Step 2 of a direct upload. The intent is claimed atomically (single use, owned by this admin, unexpired), then the
 * staged file is read back from Cloudinary and verified on the server: identity, size and the sniffed content type
 * must match what was authorised. Only then is it stored through the same path as a proxied upload. The staging
 * asset is removed in every outcome. The browser's upload result is never trusted by itself.
 */
export async function POST(request: Request) {
  const denied = await authorizeAdminSession(request, { mutating: true, permission: "cms.media.write" });
  if (denied) return denied;
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const limited = await rateLimitResponse(`media-write:${admin.id}`, MEDIA_WRITE_LIMIT.limit, MEDIA_WRITE_LIMIT.windowSeconds);
  if (limited) return limited;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid upload registration", 400, { issues: parsed.error.issues });
  const body = parsed.data;

  const [pending] = await getDb().select().from(cmsMediaUploadIntents)
    .where(and(eq(cmsMediaUploadIntents.id, body.intentId), eq(cmsMediaUploadIntents.adminId, admin.id))).limit(1);
  // The same answer for an unknown, foreign, used or expired intent: nothing is revealed about other uploads.
  if (!pending) return apiError("This upload was not found or has expired; upload the file again", 409);
 

  // Single use: the claim succeeds for exactly one registration, however many requests race.
  const [intent] = await getDb().update(cmsMediaUploadIntents).set({ claimedAt: new Date() })
    .where(and(
      eq(cmsMediaUploadIntents.id, body.intentId), eq(cmsMediaUploadIntents.adminId, admin.id),
      isNull(cmsMediaUploadIntents.claimedAt),
      gt(cmsMediaUploadIntents.expiresAt, new Date()),
    )).returning();
  if (!intent) return apiError("This upload was already registered or has expired; upload the file again", 409);

  const staging = { id: intent.id, publicId: intent.publicId, resourceType: intent.resourceType };
  const resourceType = intent.resourceType === "raw" ? "raw" : "image";
  try {
    const info = await readStagedAsset(intent.publicId, resourceType);
    if (info.bytes !== intent.byteSize) throw new MediaServiceError("The uploaded file does not match the upload authorisation", 422);
    if (info.bytes > MAX_CMS_IMAGE_BYTES) throw new MediaServiceError("Image must be 10 MB or smaller", 413);
    const bytes = await downloadStagedAsset(info);
    const { row, report } = await ingestCmsUpload({
      adminId: admin.id,
      bytes,
      usage: parseCmsImageUsage(intent.usage),
      details: { originalName: body.originalName, altText: body.altText, caption: body.caption, folder: intent.folder },
      declaredMimeType: intent.mimeType,
      replaceMediaId: intent.replaceMediaId,
      expectedReferenceCount: body.expectedReferenceCount ?? null,
    });
    await removeStagingFor(staging);
    return NextResponse.json({ data: row, optimization: optimizationSummary(report) }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    await removeStagingFor(staging);
    if (error instanceof MediaServiceError) return apiError(error.message, error.status, error.extra);
    console.error("CMS direct upload registration failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("The uploaded file could not be verified; upload it again", 422);
  }
}
