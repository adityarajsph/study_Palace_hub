/**
 * Recommended upload size for a CMS image field, shown to editors next to the image picker (informational only:
 * nothing is cropped, resized or rejected because of it).
 *
 * How the numbers are set: the largest box the public component renders the image in (CSS px, across breakpoints;
 * full-width images measured on a 1920 px wide screen) × 2 for high-resolution screens, scaled down — keeping the
 * shape — to the upload optimiser's longest-edge limit for the field's usage (lib/cms/image-optimizer.ts), because
 * anything larger is reduced on upload anyway. The derivation of every field is listed in
 * docs/cms-image-dimensions.md.
 *
 * `height` is omitted when the site shows the image at its own shape (no fixed height): only the width matters.
 */
export type ImageSizeGuide = {
  width: number;
  height?: number;
  /**
   * Longest edge the upload optimiser actually stores for this field (its usage profile). Set only when the
   * recommendation is larger than that cap: the editor is told the recommendation, and the hint says what is kept.
   */
  storedMax?: number;
};

/** Must equal the `video-thumbnail` profile maxEdge in lib/cms/image-optimizer.ts (checked by test:video-thumbnail). */
export const VIDEO_THUMBNAIL_MAX_EDGE = 1280;

/** Shorthand used by the field definitions: size(1920, 700) or size(1200) for natural-height images. */
export const size = (width: number, height?: number, storedMax?: number): ImageSizeGuide =>
  ({ width, ...(height ? { height } : {}), ...(storedMax ? { storedMax } : {}) });

/**
 * The largest size the field stores: the recommendation scaled down, keeping its shape, so its longest edge is
 * `storedMax` (the optimiser never enlarges). Without a cap it is the recommendation itself.
 */
export function storedGuide(recommended: ImageSizeGuide): ImageSizeGuide {
  const { storedMax } = recommended;
  const longest = Math.max(recommended.width, recommended.height ?? 0);
  if (!storedMax || longest <= storedMax) return recommended;
  const scale = storedMax / longest;
  return { width: Math.round(recommended.width * scale), ...(recommended.height ? { height: Math.round(recommended.height * scale) } : {}) };
}

export type ImageSizeCheck = "match" | "larger" | "smaller" | "shape";

/** How an image's real pixel size compares with the recommendation (1 px and 2% shape tolerance for rounding). */
export function compareImageSize(actual: { width: number; height: number }, recommended: ImageSizeGuide): ImageSizeCheck {
  const widthOnly = !recommended.height;
  if (!widthOnly) {
    const ratio = (actual.width / actual.height) / (recommended.width / recommended.height!);
    if (Math.abs(ratio - 1) > 0.02) return "shape";
  }
  if (Math.abs(actual.width - recommended.width) <= 1 && (widthOnly || Math.abs(actual.height - recommended.height!) <= 1)) return "match";
  return actual.width > recommended.width ? "larger" : "smaller";
}

/** "2.74:1" (or "1:1"); shown next to the pixel size, never instead of it. */
export function aspectLabel(width: number, height: number): string {
  const ratio = width / height;
  return ratio >= 1 ? `${Number(ratio.toFixed(2))}:1` : `1:${Number((1 / ratio).toFixed(2))}`;
}
