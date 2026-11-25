import type { StaticImageData } from "next/image";

/** What `next/image` can render: a statically imported image or a usable URL string. */
export type ImageSourceValue = string | StaticImageData;

const isStaticImage = (value: unknown): value is StaticImageData =>
  typeof value === "object" && value !== null && typeof (value as { src?: unknown }).src === "string" && (value as { src: string }).src.trim() !== "";

/**
 * Returns a source `next/image` can render, or `undefined` for missing, `null`, empty,
 * whitespace-only or malformed values (e.g. a half-typed URL in the CMS editor).
 * Accepted: static imports, site-relative paths ("/uploads/…", not protocol-relative "//…")
 * and absolute HTTPS URLs. Remote hosts are still limited by `images.remotePatterns` and the
 * CMS validation (approved hosts only).
 */
export function imageSource(value: unknown): ImageSourceValue | undefined {
  if (isStaticImage(value)) return value;
  if (typeof value !== "string") return undefined;
  const src = value.trim();
  if (!src) return undefined;
  if (src.startsWith("/")) return src.startsWith("//") ? undefined : src;
  try {
    return new URL(src).protocol === "https:" ? src : undefined;
  } catch {
    return undefined;
  }
}
