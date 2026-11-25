"use client";

/**
 * Gallery photograph delivery. Uses the Next.js image optimiser that the site already has: it produces a responsive
 * srcset from the stored, already-optimised file (the original upload is never served) and serves it lazily with the
 * `sizes` the layout really uses. Two modes: `fill` for fixed-aspect frames (parent must be position:relative and sized),
 * and natural proportions for masonry tiles (width/height from the stored metadata, height follows the photograph).
 */
import Image from "next/image";

export default function GalleryImage({ url, alt, width, height, sizes, fill = true, priority = false, className = "" }: {
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
  sizes: string;
  fill?: boolean;
  priority?: boolean;
  className?: string;
}) {
  if (!url) return null;
  if (fill) {
    return <Image src={url} alt={alt} fill sizes={sizes} priority={priority} loading={priority ? "eager" : "lazy"} className={className} />;
  }
  return <Image src={url} alt={alt} width={width ?? 1200} height={height ?? 900} sizes={sizes} loading={priority ? "eager" : "lazy"} className={`h-auto w-full ${className}`} />;
}

/** `sizes` for a grid with `columns` photographs per row (mobile two per row, as the grid itself lays out). */
export function gridSizes(columns: number): string {
  const cols = Math.max(1, columns);
  return `(min-width: 1152px) ${Math.round(1152 / cols)}px, (min-width: 768px) ${Math.round(768 / cols)}px, 50vw`;
}
