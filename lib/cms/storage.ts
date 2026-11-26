import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { assertCloudinaryConfigured, cloudinaryKey, deleteFromCloudinary, uploadToCloudinary } from "@/lib/cms/storage-cloudinary";

/** cms_media.storage_provider; a record is always deleted through the provider that stored it, whatever the current driver. */
export type StorageProvider = "local" | "s3" | "cloudinary";
export type StoredFile = { provider: StorageProvider; key: string; url: string };
/**
 * Extra copies stored under the same id as an optimised image by uploads made BEFORE the single-asset policy (new
 * uploads store only the optimised file; lib/cms/media-service.ts): the Media Library thumbnail (public, next to the
 * file) and the untouched upload ("original"). Still parsed so those older files can be deleted with their row. Originals are PRIVATE: they may carry camera,
 * location or author metadata, so they are stored outside the public folder (local: storage/cms-private/, never
 * served), under a separate S3 prefix (cms-private/, which the bucket policy must not expose) or as Cloudinary
 * "authenticated" assets under cms-private/ (signed delivery only; lib/cms/storage-cloudinary.ts), with no URL.
 */
export type MediaVariant = "thumb" | "original";
// <uuid>[-thumb|-original].<ext>, optionally inside a university folder.
const FILE_KEY = "(?:universities/[a-z0-9-]+/[a-z0-9-]+/)?[0-9a-f-]{36}(?:-thumb|-original)?\\.(?:jpg|png|webp|avif|gif|svg|pdf)";
const LOCAL_KEY = new RegExp(`^(?:private/)?${FILE_KEY}$`, "i");
const S3_KEY = new RegExp(`^cms(?:-private)?/${FILE_KEY}$`, "i");
const PRIVATE_LOCAL_PREFIX = "private/";

export const newCmsMediaId = () => randomUUID();

/** Delivery of existing URLs does not require an enabled upload provider. */
export class CmsStorageUnavailable extends Error {}

export function assertCmsUploadsConfigured(): void {
  try {
    if (provider() === "s3") s3Config();
  } catch (error) {
    if (error instanceof CmsStorageUnavailable) throw error;
    throw new CmsStorageUnavailable("New media uploads are unavailable. Configure persistent S3 storage or Cloudinary uploads; existing media can still be selected.");
  }
}

/** The provider new uploads use (throws CmsStorageUnavailable when none is configured). */
export function uploadProvider(): StorageProvider {
  return provider();
}

function provider(): StorageProvider {
  const configured = process.env.CMS_STORAGE_DRIVER;
  if (configured === "disabled") throw new CmsStorageUnavailable("New media uploads are disabled. Select existing media, or ask an administrator to configure persistent S3 storage or Cloudinary uploads.");
  const value = configured || (process.env.NODE_ENV === "production" ? "s3" : "local");
  if (value !== "local" && value !== "s3" && value !== "cloudinary") throw new Error("CMS_STORAGE_DRIVER must be local, s3 or cloudinary");
  // Serverless/production file systems are not persistent: production needs S3-compatible storage or Cloudinary.
  if (process.env.NODE_ENV === "production" && value === "local") {
    throw new CmsStorageUnavailable("Production CMS media must use persistent storage (s3 or cloudinary). Select existing media or configure a persistent upload provider.");
  }
  if (value === "cloudinary") assertCloudinaryConfigured();
  return value;
}

function s3Config() {
  const bucket = process.env.CMS_S3_BUCKET;
  const region = process.env.CMS_S3_REGION;
  const accessKeyId = process.env.CMS_S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CMS_S3_SECRET_ACCESS_KEY;
  const publicBase = process.env.CMS_S3_PUBLIC_BASE_URL;
  if (!bucket || !region || !accessKeyId || !secretAccessKey || !publicBase) {
    throw new Error("S3 media storage is not fully configured");
  }
  const publicUrl = new URL(publicBase);
  if (publicUrl.protocol !== "https:" || publicUrl.username || publicUrl.password) throw new Error("CMS_S3_PUBLIC_BASE_URL must be a public HTTPS URL");
  return {
    bucket, publicBase: publicUrl.href.replace(/\/+$/, ""),
    client: new S3Client({
      region,
      endpoint: process.env.CMS_S3_ENDPOINT || undefined,
      forcePathStyle: Boolean(process.env.CMS_S3_ENDPOINT),
      credentials: { accessKeyId, secretAccessKey },
    }),
  };
}

function localTarget(key: string) {
  if (!LOCAL_KEY.test(key)) throw new Error("Invalid local media key");
  const isPrivate = key.startsWith(PRIVATE_LOCAL_PREFIX);
  const root = isPrivate ? path.resolve(process.cwd(), "storage", "cms-private") : path.resolve(process.cwd(), "public", "uploads", "cms");
  const target = path.resolve(root, isPrivate ? key.slice(PRIVATE_LOCAL_PREFIX.length) : key);
  if (!target.startsWith(`${root}${path.sep}`)) throw new Error("Invalid local media path");
  return { root, target };
}

export async function storeCmsMedia(bytes: Buffer, extension: string, mimeType: string, folder = "/", options: { id?: string; variant?: MediaVariant } = {}): Promise<StoredFile> {
  const id = options.id ?? randomUUID();
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid media id");
  const scope = /^\/universities\/[a-z0-9-]+\/[a-z0-9-]+\/$/i.test(folder) ? folder.slice(1, -1) : "";
  const fileName = `${id}${options.variant ? `-${options.variant}` : ""}.${extension}`;
  const scopedKey = scope ? `${scope}/${fileName}` : fileName;
  const isPrivate = options.variant === "original";
  const selectedProvider = provider();
  if (selectedProvider === "local") {
    const key = isPrivate ? `${PRIVATE_LOCAL_PREFIX}${scopedKey}` : scopedKey;
    const { target } = localTarget(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: "wx", mode: isPrivate ? 0o600 : 0o644 });
    return { provider: "local", key, url: isPrivate ? "" : `/uploads/cms/${key}` };
  }
  if (selectedProvider === "cloudinary") {
    const key = cloudinaryKey(`${isPrivate ? "cms-private" : "cms"}/${scopedKey}`, mimeType);
    return { provider: "cloudinary", key, url: await uploadToCloudinary(bytes, key) };
  }

  const config = s3Config();
  const key = `${isPrivate ? "cms-private" : "cms"}/${scope ? `${scope}/` : ""}${fileName}`;
  await config.client.send(new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    Body: bytes,
    ContentType: mimeType,
    CacheControl: isPrivate ? "private, no-store" : "public, max-age=31536000, immutable",
  }));
  if (isPrivate) return { provider: "s3", key, url: "" };
  const urlKey = key.split("/").map(encodeURIComponent).join("/");
  return { provider: "s3", key, url: `${config.publicBase}/${urlKey}` };
}

export async function deleteCmsMedia(stored: Pick<StoredFile, "provider" | "key">): Promise<void> {
  if (stored.provider === "local") {
    const { target } = localTarget(stored.key);
    await rm(target, { force: true });
    return;
  }
  if (stored.provider === "cloudinary") return deleteFromCloudinary(stored.key);
  const config = s3Config();
  if (!S3_KEY.test(stored.key)) throw new Error("Invalid object storage key");
  await config.client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: stored.key }));
}
