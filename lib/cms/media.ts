import { z } from "zod";
import { CLOUDINARY_DELIVERY_ORIGIN, cloudinaryCloudName } from "@/lib/cms/cloudinary-url";

export const MAX_CMS_IMAGE_BYTES = 10 * 1024 * 1024;

export const mediaFolderSchema = z.string().trim().min(1).max(255)
  .regex(/^\/(?:[\p{L}\p{N} _-]{1,48}\/)*$/u, "Folders must be slash-separated names without dot segments");

export const mediaMetadataSchema = z.object({
  originalName: z.string().trim().min(1).max(255).refine((value) => !/[\\/\u0000-\u001f\u007f]/.test(value), "Enter a plain file name"),
  altText: z.string().trim().max(500),
  caption: z.string().trim().max(1_000),
  folder: mediaFolderSchema,
}).strict();

export function sniffCmsImage(bytes: Buffer): { mimeType: string; extension: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mimeType: "image/jpeg", extension: "jpg" };
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mimeType: "image/png", extension: "png" };
  if (bytes.length >= 6 && /^GIF8[79]a$/.test(bytes.toString("ascii", 0, 6))) return { mimeType: "image/gif", extension: "gif" };
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return { mimeType: "image/webp", extension: "webp" };
  if (bytes.length >= 16 && bytes.toString("ascii", 4, 8) === "ftyp") {
    const brands = [bytes.toString("ascii", 8, 12)];
    for (let offset = 16; offset + 4 <= Math.min(bytes.length, 256); offset += 4) brands.push(bytes.toString("ascii", offset, offset + 4));
    if (brands.some((brand) => brand === "avif" || brand === "avis")) return { mimeType: "image/avif", extension: "avif" };
  }
  return sniffSvg(bytes);
}

/**
 * Text SVG with an <svg> root (after an optional XML declaration, comments and whitespace). This only identifies
 * the type; lib/cms/image-optimizer.ts then parses the markup and rejects scripts, handlers and external references.
 */
export function sniffSvg(bytes: Buffer): { mimeType: string; extension: string } | null {
  if (bytes.length < 20 || bytes.includes(0)) return null;
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, 4096)); } catch { return null; }
  // TextDecoder already drops a leading byte-order mark.
  const head = text.replace(/^\s*(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*(?:<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?\s*>\s*)?(?:<!--[\s\S]*?-->\s*)*/i, "");
  return /^<svg[\s>]/i.test(head) ? { mimeType: "image/svg+xml", extension: "svg" } : null;
}

/**
 * PDF documents (brochures). Accepted only with a real PDF header and trailer, and refused when the
 * file declares active content (JavaScript, launch actions, embedded files, rich media, XFA forms).
 * The raw-byte check is a defence-in-depth filter; PDFs are served as static files with nosniff.
 */
const PDF_ACTIVE_CONTENT = /\/(?:JavaScript|JS|Launch|EmbeddedFile|EmbeddedFiles|RichMedia|XFA|SubmitForm|ImportData)\b/;
export function sniffCmsDocument(bytes: Buffer): { mimeType: string; extension: string } | null {
  if (bytes.length < 64 || bytes.toString("latin1", 0, 5) !== "%PDF-") return null;
  if (!bytes.toString("latin1", Math.max(0, bytes.length - 2048)).includes("%%EOF")) return null;
  if (PDF_ACTIVE_CONTENT.test(bytes.toString("latin1"))) return null;
  return { mimeType: "application/pdf", extension: "pdf" };
}

export function normalizeOriginalName(value: string, extension: string): string {
  const name = value.replace(/\\/g, "/").split("/").pop()?.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 255);
  return name || `image.${extension}`;
}

export function isCmsMediaUrl(value: string): boolean {
  const scope = "(?:universities/[a-z0-9-]+/[a-z0-9-]+/)?[0-9a-f-]{36}";
  const filePath = `${scope}\\.(?:jpg|png|webp|avif|gif|svg|pdf)`;
  if (new RegExp(`^/uploads/cms/${filePath}$`, "i").test(value)) return true;
  const base = process.env.CMS_S3_PUBLIC_BASE_URL?.replace(/\/+$/, "");
  if (base && new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/cms/${filePath}$`, "i").test(value)) return true;
  // Cloudinary (lib/cms/storage-cloudinary.ts): images are "image" resources, PDFs "raw"; the version segment is optional.
  const cloud = cloudinaryCloudName();
  if (!cloud) return false;
  const prefix = `^${CLOUDINARY_DELIVERY_ORIGIN.replace(/\./g, "\\.")}/${cloud}`;
  return new RegExp(`${prefix}/image/upload/(?:v\\d+/)?cms/${scope}\\.(?:jpg|png|webp|avif|gif|svg)$`, "i").test(value)
    || new RegExp(`${prefix}/raw/upload/(?:v\\d+/)?cms/${scope}\\.pdf$`, "i").test(value);
}

export function collectCmsMediaUrls(value: unknown, urls = new Set<string>()): Set<string> {
  if (typeof value === "string") { if (isCmsMediaUrl(value)) urls.add(value); return urls; }
  if (Array.isArray(value)) { for (const child of value) collectCmsMediaUrls(child, urls); return urls; }
  if (value && typeof value === "object") for (const child of Object.values(value)) collectCmsMediaUrls(child, urls);
  return urls;
}
