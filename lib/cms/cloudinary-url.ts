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
