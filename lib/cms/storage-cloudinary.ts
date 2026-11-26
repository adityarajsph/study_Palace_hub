import { v2 as cloudinary, type UploadApiOptions, type UploadApiResponse } from "cloudinary";
import { CLOUDINARY_DELIVERY_ORIGIN, cloudinaryCloudName } from "@/lib/cms/cloudinary-url";

/**
 * Cloudinary storage driver for CMS media (CMS_STORAGE_DRIVER=cloudinary); called only from lib/cms/storage.ts.
 *
 * Files are stored exactly as the upload route prepared them (already optimised by lib/cms/image-optimizer.ts): no
 * incoming/eager transformation and no format conversion; the stored file URL carries no transformation, so the site
 * serves the stored bytes. New uploads store ONE asset each; the CMS thumbnail is a delivery transformation of it
 * (lib/cms/cloudinary-url.ts cloudinaryThumbnailUrl). "-thumb"/"-original" keys below exist only on older uploads.
 *
 * Storage key (persisted in cms_media.storage_key / optimization.thumbKey / optimization.originalKey) =
 *   "<resource_type>/<delivery_type>/<path>.<ext>", e.g. "image/upload/cms/<uuid>.webp".
 * It records everything a later delete needs, so deletion targets are never derived from a stored or submitted URL.
 *  - images → resource_type "image", public_id = path without extension (Cloudinary keeps the format separately);
 *  - PDFs   → resource_type "raw", public_id = path with extension (bytes stored unchanged, no rasterising);
 *  - kept originals → delivery type "authenticated" under cms-private/: no public URL exists, every delivery of the
 *    original or of any derived version needs a signed URL (Cloudinary "authenticated" type), and none is stored.
 *
 * Credentials are passed per call (no SDK-global configuration is mutated) and never logged or put in errors.
 */
const FILE = "(?:universities/[a-z0-9-]+/[a-z0-9-]+/)?[0-9a-f-]{36}(?:-thumb|-original)?\\.(jpg|png|webp|avif|gif|svg|pdf)";
const CLOUDINARY_KEY = new RegExp(`^(image|raw)/(upload|authenticated)/((?:cms|cms-private)/${FILE})$`, "i");

type Target = { resourceType: "image" | "raw"; deliveryType: "upload" | "authenticated"; publicId: string; extension: string };

/** Parses and validates a stored key; anything not produced by cloudinaryKey() is refused. */
export function parseCloudinaryKey(key: string): Target {
  const match = CLOUDINARY_KEY.exec(key);
  if (!match) throw new Error("Invalid Cloudinary media key");
  const [, resourceType, deliveryType, path, extension] = match as unknown as [string, Target["resourceType"], Target["deliveryType"], string, string];
  const isPdf = extension.toLowerCase() === "pdf";
  const isPrivate = path.startsWith("cms-private/");
  // PDFs are raw files and public; images are image resources; only originals (cms-private/) are authenticated.
  if ((resourceType === "raw") !== isPdf || (deliveryType === "authenticated") !== isPrivate) throw new Error("Invalid Cloudinary media key");
  return { resourceType, deliveryType, publicId: isPdf ? path : path.slice(0, -(extension.length + 1)), extension: extension.toLowerCase() };
}

/** Storage key for a file path such as "cms/<uuid>.webp" or "cms-private/<uuid>-original.jpg". */
export function cloudinaryKey(path: string, mimeType: string): string {
  const resourceType = mimeType === "application/pdf" ? "raw" : "image";
  const deliveryType = path.startsWith("cms-private/") ? "authenticated" : "upload";
  const key = `${resourceType}/${deliveryType}/${path}`;
  parseCloudinaryKey(key);
  return key;
}

export function credentials() {
  const cloud_name = cloudinaryCloudName();
  const api_key = process.env.CLOUDINARY_API_KEY?.trim();
  const api_secret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!process.env.CLOUDINARY_CLOUD_NAME?.trim() || !api_key || !api_secret) throw new Error("Cloudinary media storage is not fully configured");
  if (!cloud_name) throw new Error("CLOUDINARY_CLOUD_NAME is invalid");
  return { cloud_name, api_key, api_secret, secure: true };
}

/** Throws early (no network) when the driver cannot work; used by the storage driver selection. */
export function assertCloudinaryConfigured(): void { credentials(); }

/** A safe error: HTTP status only (Cloudinary messages may echo request details). */
function storageError(action: "upload" | "delete", cause: unknown): Error {
  const status = typeof cause === "object" && cause && "http_code" in cause ? Number((cause as { http_code: unknown }).http_code) : NaN;
  return new Error(`Cloudinary ${action} failed${Number.isFinite(status) ? ` (HTTP ${status})` : ""}`);
}

async function destroy(target: Target, config: ReturnType<typeof credentials>): Promise<void> {
  // The SDK types omit the per-call credentials the API accepts, hence a variable rather than an inline literal.
  const options = {
    ...config, resource_type: target.resourceType, type: target.deliveryType,
    // Public files may sit in the CDN cache; private ones are never cached publicly.
    invalidate: target.deliveryType === "upload",
  };
  let result: { result?: string };
  try {
    result = await cloudinary.uploader.destroy(target.publicId, options);
  } catch (error) {
    throw storageError("delete", error);
  }
  // "not found" = already gone (same as a local rm with force); anything else is a failure.
  if (result?.result !== "ok" && result?.result !== "not found") throw new Error("Cloudinary delete failed");
}

/**
 * Uploads the bytes under the key's fixed public_id. Returns the public HTTPS delivery URL, or "" for a private
 * original. A failed or unexpected upload removes whatever this call may have created before rethrowing.
 */
export async function uploadToCloudinary(bytes: Buffer, key: string): Promise<string> {
  const target = parseCloudinaryKey(key);
  const config = credentials();
  const options: UploadApiOptions = {
    ...config,
    public_id: target.publicId,
    resource_type: target.resourceType,
    type: target.deliveryType,
    // Never replace an existing asset (ids are fresh UUIDs; an existing one means something is wrong).
    overwrite: false, unique_filename: false, use_filename: false,
  };
  let result: UploadApiResponse;
  try {
    result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(options, (error, response) => (error || !response ? reject(error ?? new Error("empty response")) : resolve(response)));
      stream.end(bytes);
    });
  } catch (error) {
    // The request may have reached Cloudinary before failing (e.g. a lost response): the public_id is this
    // upload's own fresh UUID, so removing it can only remove this upload's file.
    await destroy(target, config).catch(() => undefined);
    throw storageError("upload", error);
  }
  if (result.existing) throw new Error("Cloudinary upload refused: the media id already exists");
  const expectedPath = `/${config.cloud_name}/${target.resourceType}/${target.deliveryType}/`;
  const expectedFile = target.resourceType === "raw" ? `/${target.publicId}` : `/${target.publicId}.${target.extension}`;
  const valid = result.public_id === target.publicId && result.resource_type === target.resourceType && result.type === target.deliveryType &&
    (target.deliveryType === "authenticated" || (typeof result.secure_url === "string" && result.secure_url.startsWith(`${CLOUDINARY_DELIVERY_ORIGIN}${expectedPath}`) && result.secure_url.endsWith(expectedFile)));
  if (!valid) {
    // E.g. Cloudinary detected a different format than the optimiser produced: do not keep a mislabelled file.
    await destroy(target, config).catch(() => undefined);
    throw new Error("Cloudinary upload returned an unexpected asset");
  }
  return target.deliveryType === "authenticated" ? "" : result.secure_url;
}

export async function deleteFromCloudinary(key: string): Promise<void> {
  await destroy(parseCloudinaryKey(key), credentials());
}

/**
 * Removes a direct-upload staging asset (cms-staging/<uuid>[.pdf], authenticated type, never public). The public_id
 * must be the server-generated staging id: nothing else in the account can be addressed through this function.
 * "not found" counts as removed, so retries are safe.
 */
export async function deleteStagedCloudinaryAsset(publicId: string, resourceType: "image" | "raw"): Promise<void> {
  const match = /^cms-staging\/[0-9a-f-]{36}(\.pdf)?$/i.exec(publicId);
  if (!match || (resourceType === "raw") !== Boolean(match[1])) throw new Error("Invalid staging media id");
  const extension = match[1] ? "pdf" : "";
  await destroy({ resourceType, deliveryType: "authenticated", publicId, extension }, credentials());
}
