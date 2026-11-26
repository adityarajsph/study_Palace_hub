/**
 * Cloudinary delivery URLs of THIS site's account, without the SDK (safe to import from validators).
 * Cloudinary serves every customer from one host (res.cloudinary.com), so a host allow-list alone would accept any
 * account's files: URLs are accepted only under /<CLOUDINARY_CLOUD_NAME>/ and only for public ("upload") delivery.
 * The cloud name is not a secret (it is part of every delivery URL); the API key and secret are never read here.
 */
export const CLOUDINARY_DELIVERY_ORIGIN = "https://res.cloudinary.com";

/** The configured cloud name, or undefined when it is missing or malformed. */
export function cloudinaryCloudName(): string | undefined {
  const value = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  return value && /^[a-z0-9_-]{1,64}$/i.test(value) ? value : undefined;
}

/** True for an https://res.cloudinary.com/<cloud>/<resource>/upload/… URL of the configured account. */
export function isOwnCloudinaryUrl(url: URL, resourceTypes: ReadonlyArray<"image" | "raw"> = ["image"]): boolean {
  const cloud = cloudinaryCloudName();
  if (!cloud || url.origin !== CLOUDINARY_DELIVERY_ORIGIN || url.username || url.password || url.search || url.hash) return false;
  return resourceTypes.some((type) => url.pathname.startsWith(`/${cloud}/${type}/upload/`));
}

/**
 * Thumbnail transformation (Media Library grid, pickers, gallery thumbnails): fit inside 320×320, never upscaled
 * (c_limit), format/quality chosen per browser. Derived on demand from the one stored asset; nothing extra is stored.
 */
export const CLOUDINARY_THUMB_TRANSFORMATION = "c_limit,f_auto,h_320,q_auto,w_320";

/**
 * The thumbnail delivery URL of an untransformed public image of this account, or null when the URL is not one
 * (PDF/raw, other accounts, local/S3 files, or a URL that already carries a transformation).
 */
export function cloudinaryThumbnailUrl(fileUrl: string): string | null {
  let url: URL;
  try { url = new URL(fileUrl); } catch { return null; }
  if (!isOwnCloudinaryUrl(url, ["image"])) return null;
  const prefix = `/${cloudinaryCloudName()}/image/upload/`;
  const rest = url.pathname.slice(prefix.length);
  // Only the shape storeCmsMedia produces: [v<version>/]cms/<path>.
  if (!/^(?:v\d+\/)?cms\/[^/]/.test(rest)) return null;
  return `${CLOUDINARY_DELIVERY_ORIGIN}${prefix}${CLOUDINARY_THUMB_TRANSFORMATION}/${rest}`;
}

/** The Cloudinary API origin: https://api.cloudinary.com, or CLOUDINARY_URL's upload_prefix (tests point it at a local mock). */
export const CLOUDINARY_API_ORIGIN = "https://api.cloudinary.com";
export function cloudinaryApiOrigin(): string {
  const raw = process.env.CLOUDINARY_URL?.trim();
  if (!raw) return CLOUDINARY_API_ORIGIN;
  try {
    const prefix = new URL(raw).searchParams.get("upload_prefix");
    if (!prefix) return CLOUDINARY_API_ORIGIN;
    const url = new URL(prefix);
    const local = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/" || !(url.protocol === "https:" || (url.protocol === "http:" && local))) return CLOUDINARY_API_ORIGIN;
    return url.origin;
  } catch {
    return CLOUDINARY_API_ORIGIN;
  }
}
