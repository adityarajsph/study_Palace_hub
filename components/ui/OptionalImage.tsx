import Image, { type ImageProps, type StaticImageData } from "next/image";
import { imageSource } from "@/lib/image-source";

type OptionalImageProps = Omit<ImageProps, "src"> & {
  /** Any CMS value: missing, null, empty, whitespace-only or malformed sources render nothing. */
  src?: unknown;
  /** The component's own design image, used only when `src` is not usable. */
  fallback?: string | StaticImageData;
};

/**
 * `next/image` that never receives an empty or invalid `src` (which throws "Image is missing
 * required src" or makes the browser re-request the page). Renders the fallback, or nothing.
 */
export default function OptionalImage({ src, fallback, alt, ...props }: OptionalImageProps) {
  const usable = imageSource(src) ?? imageSource(fallback);
  if (!usable) return null;
  return <Image src={usable} alt={alt} {...props} />;
}
