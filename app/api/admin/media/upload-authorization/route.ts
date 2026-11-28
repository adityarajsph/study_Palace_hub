import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsMedia, cmsMediaUploadIntents } from "@/drizzle/schema";
import { apiError, verifyAdmin, authorizeAdminSession } from "@/lib/cms/auth";
import { MAX_CMS_IMAGE_BYTES, mediaFolderSchema } from "@/lib/cms/media";
import { parseCmsImageUsage } from "@/lib/cms/image-optimizer";
import { directUploadUrl, newStagingPublicId, signedStagingUploadFields } from "@/lib/cms/cloudinary-direct";
import { MEDIA_WRITE_LIMIT, rateLimitResponse } from "@/lib/cms/rate-limit";
import { countMediaReferences } from "@/lib/cms/media-references";
import { referenceUrlsOf, reapStagingIntents } from "@/lib/cms/media-service";
import { CmsStorageUnavailable, uploadProvider } from "@/lib/cms/storage";

export const runtime = "nodejs";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif", "image/svg+xml", "application/pdf"] as const;
/** Validity of one authorisation: the browser must upload and register within this window. */
const INTENT_TTL_MS = 10 * 60 * 1000;

const bodySchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(ACCEPTED_TYPES),
  size: z.number().int().min(1).max(MAX_CMS_IMAGE_BYTES),
  folder: mediaFolderSchema,
  usage: z.string().max(40).optional(),
  replaceMediaId: z.uuid().optional(),
}).strict();

/**
 * Step 1 of an upload. Returns either:
 *  - mode "direct" (Cloudinary driver): a single-use intent plus fields signed with the account secret, so the browser
 *    can send the file straight to Cloudinary's staging area; or
 *  - mode "proxy" (local/S3 driver): the browser posts the file to /api/admin/media as before.
 * Both report referenceCount for a replacement, which the administrator confirms before the file is sent.
 * Permissions, origin and rate limits are checked here, before any signature is produced.
 */
export async function POST(request: Request) {
  const denied = await authorizeAdminSession(request, { mutating: true, permission: "cms.media.write" });
  if (denied) return denied;
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const limited = await rateLimitResponse(`media-write:${admin.id}`, MEDIA_WRITE_LIMIT.limit, MEDIA_WRITE_LIMIT.windowSeconds);
  if (limited) return limited;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid upload request", 400, { issues: parsed.error.issues });
  const body = parsed.data;
  const isPdf = body.mimeType === "application/pdf";
 
  try {
    let referenceCount = 0;
    if (body.replaceMediaId) {
      const [target] = await getDb().select().from(cmsMedia).where(eq(cmsMedia.id, body.replaceMediaId)).limit(1);
      if (!target) return apiError("Media item not found", 404);
      if (target.status !== "active") return apiError("Only a file in the library can be replaced", 409);
      if ((target.mimeType === "application/pdf") !== isPdf) return apiError("A replacement must be the same kind of file (picture or PDF)", 409);
      referenceCount = await getDb().transaction((tx) => countMediaReferences(tx, referenceUrlsOf(target)));
    }
    const provider = uploadProvider();
    if (provider !== "cloudinary") return NextResponse.json({ mode: "proxy", referenceCount }, { headers: { "Cache-Control": "no-store" } });

    // Abandoned staging files from earlier authorisations are removed first (bounded work per request).
    await reapStagingIntents(5);
    const resourceType = isPdf ? "raw" : "image";
    const publicId = newStagingPublicId(resourceType);
    const [intent] = await getDb().insert(cmsMediaUploadIntents).values({
      adminId: admin.id, publicId, resourceType, mimeType: body.mimeType, byteSize: body.size, folder: body.folder,
      usage: parseCmsImageUsage(body.usage), replaceMediaId: body.replaceMediaId ?? null, expiresAt: new Date(Date.now() + INTENT_TTL_MS),
    }).returning({ id: cmsMediaUploadIntents.id });
    return NextResponse.json({
      mode: "direct",
      intentId: intent.id,
      uploadUrl: directUploadUrl(resourceType),
      fields: signedStagingUploadFields(publicId),
      referenceCount,
      expiresInSeconds: Math.floor(INTENT_TTL_MS / 1000),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof CmsStorageUnavailable) return apiError(error.message, 503);
    console.error("CMS upload authorisation failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Unable to start the upload; check CMS storage configuration", 503);
  }
}
