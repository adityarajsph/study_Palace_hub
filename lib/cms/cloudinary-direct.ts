import { v2 as cloudinary } from "cloudinary";
import { randomUUID } from "node:crypto";
import { cloudinaryApiOrigin, cloudinaryCloudName } from "@/lib/cms/cloudinary-url";
import { credentials } from "@/lib/cms/storage-cloudinary";

/**
 * Direct (browser → Cloudinary) signed uploads, so a file never passes through the serverless request body (Vercel
 * rejects bodies over 4.5 MB). Flow, enforced by app/api/admin/media/upload-*:
 *  1. the server issues a single-use intent and signs the upload parameters (the API secret never leaves the server);
 *  2. the browser uploads the bytes to a STAGING asset (cms-staging/<uuid>, authenticated type: no public URL);
 *  3. the server reads the staged asset back from Cloudinary, checks size, format and the sniffed content, and only
 *     then stores the media through lib/cms/storage.ts; the staging asset is always removed afterwards.
 * The browser's claims (type, size, name) are never trusted; they only shape the signature.
 */
export const STAGING_FOLDER = "cms-staging";
/** Upper bound for a staged file (the same limit as the proxied upload). Enforced server-side after upload. */
export const MAX_STAGED_BYTES = 10 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 20_000;
const SIGNATURE_TTL_SECONDS = 10 * 60;

export type StagingResource = "image" | "raw";

/** A new, unguessable staging id. Images carry no extension in public_id; PDFs (raw) keep it, as in storage-cloudinary.ts. */
export function newStagingPublicId(resourceType: StagingResource): string {
  return `${STAGING_FOLDER}/${randomUUID()}${resourceType === "raw" ? ".pdf" : ""}`;
}

/** Upload endpoint of this account (cloud name is not secret; it is part of every delivery URL). */
export function directUploadUrl(resourceType: StagingResource): string {
  const cloud = cloudinaryCloudName();
  if (!cloud) throw new Error("CLOUDINARY_CLOUD_NAME is invalid");
  return `${cloudinaryApiOrigin()}/v1_1/${cloud}/${resourceType}/upload`;
}

/**
 * The form fields the browser must send with the file, signed with the account secret. Every signed field is sent
 * unchanged; the secret, the file and resource_type (in the URL) are not part of the signed set.
 */
export function signedStagingUploadFields(publicId: string, timestamp = Math.floor(Date.now() / 1000)): Record<string, string> {
  const { api_key, api_secret } = credentials();
  const signed: Record<string, string> = {
    public_id: publicId,
    type: "authenticated",
    timestamp: String(timestamp),
    overwrite: "false",
    unique_filename: "false",
  };
  const signature = cloudinary.utils.api_sign_request(signed, api_secret);
  return { ...signed, api_key, signature };
}

export type StagedAssetInfo = { publicId: string; resourceType: StagingResource; format: string; bytes: number };

/**
 * Reads the staged asset's metadata from the Admin API. Throws a safe error (no request details) when it does not
 * exist, is not the expected authenticated asset, or does not have the expected identity.
 */
export async function readStagedAsset(publicId: string, resourceType: StagingResource): Promise<StagedAssetInfo> {
  const config = credentials();
  let resource: { public_id?: unknown; resource_type?: unknown; type?: unknown; format?: unknown; bytes?: unknown };
  try {
    resource = await cloudinary.api.resource(publicId, { ...config, resource_type: resourceType, type: "authenticated", upload_prefix: cloudinaryApiOrigin() });
  } catch {
    throw new Error("The uploaded file was not found in storage");
  }
  const bytes = Number(resource.bytes);
  const format = typeof resource.format === "string" ? resource.format.toLowerCase() : "";
  if (resource.public_id !== publicId || resource.resource_type !== resourceType || resource.type !== "authenticated" || !Number.isSafeInteger(bytes) || bytes < 1) {
    throw new Error("The uploaded file does not match the upload authorisation");
  }
  return { publicId, resourceType, format, bytes };
}

/**
 * Downloads a staged asset through a short-lived signed URL built on the server, reading at most `limit` bytes. The
 * body is never trusted for its size: the stream is cut off at the limit.
 */
export async function downloadStagedAsset(info: StagedAssetInfo, limit = MAX_STAGED_BYTES): Promise<Buffer> {
  const config = credentials();
  // The SDK typings omit upload_prefix (it is read at runtime), hence a variable rather than an inline literal.
  const options = {
    ...config,
    resource_type: info.resourceType,
    type: "authenticated",
    expires_at: Math.floor(Date.now() / 1000) + SIGNATURE_TTL_SECONDS,
    upload_prefix: cloudinaryApiOrigin(),
  };
  const url = cloudinary.utils.private_download_url(info.publicId, info.resourceType === "image" ? info.format : undefined, options);
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!response.ok || !response.body) throw new Error(`Cloudinary download failed (HTTP ${response.status})`);
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) {
    await response.body.cancel();
    throw new Error("The uploaded file is larger than 10 MB");
  }
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw new Error("The uploaded file is larger than 10 MB");
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}
