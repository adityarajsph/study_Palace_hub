/**
 * AboutImageSection — Third section of the About Us / Overview page.
 * Figma node 7:413
 *
 * Layout:
 *  - Full-width container with padding
 *  - Asymmetric-radius photo block:
 *      top-left:  32px  (square-ish)
 *      top-right: 500px (full pill)
 *      bottom-right: 32px
 *      bottom-left:  500px (full pill)
 *  - Top-left floating info card  (light glass)
 *  - Bottom-right floating info card  (dark/gradient glass)
 */

import { imageSource } from "@/lib/image-source";
import ImageComboBanner from "./ImageComboBanner";

/**
 * Original content (the values ImageComboBanner uses by default); every key is also an optional
 * prop (CMS-editable). Both badges show the same title/subtitle.
 */
export const DEFAULT_CONTENT = {
  /** Library photo behind the curved frame (with the green/blue side washes). */
  backgroundImage: "/about-us/bg-midsection.jpg",
  /** Photo inside the curved white frame. */
  frontImage: "/about-us/front-image.jpg",
  badgeTitle: "Elite Colleges",
  badgeSubtitle: "Top Ranked Universities",
};

type AboutImageSectionProps = {
  backgroundImage?: string;
  frontImage?: string;
  badgeTitle?: string;
  badgeSubtitle?: string;
};

/** ImageComboBanner takes string paths; empty/invalid values fall back to the original image. */
function imagePath(value: unknown, fallback: string): string {
  const usable = imageSource(value) ?? fallback;
  return typeof usable === "string" ? usable : usable.src;
}

// ── Main Section ──────────────────────────────────────────────────────────────
export default function AboutImageSection({
  backgroundImage = DEFAULT_CONTENT.backgroundImage,
  frontImage = DEFAULT_CONTENT.frontImage,
  badgeTitle = DEFAULT_CONTENT.badgeTitle,
  badgeSubtitle = DEFAULT_CONTENT.badgeSubtitle,
}: AboutImageSectionProps = {}) {
  return (
    <section className="w-full py-6 lg:py-10">
      <div className="max-w-full ">

        {/*
          Photo wrapper
          border-radius: top-left=32px, top-right=500px, bottom-right=32px, bottom-left=500px
          This matches the Figma "rounded-tl-4xl  rounded-tr-125 rounded-br-4xl  rounded-bl-125"
        */}

            <ImageComboBanner
              bgImage={imagePath(backgroundImage, DEFAULT_CONTENT.backgroundImage)}
              frontImage={imagePath(frontImage, DEFAULT_CONTENT.frontImage)}
              badgeTitle={badgeTitle}
              badgeSubtitle={badgeSubtitle}
            />
      </div>
    </section>
  );
}
