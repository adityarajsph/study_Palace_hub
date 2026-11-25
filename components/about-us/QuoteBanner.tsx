/**
 * QuoteBanner — Figma node 7:439
 *
 * Layout:
 *  - open.svg  → absolute, top-left corner, partially overflows
 *  - closed.svg → absolute, bottom-right corner, partially overflows
 *  - Quote text → centered over the whole block, with padding so it
 *    doesn't clash with the quote marks
 */

import type { StaticImageData } from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";

/** Original quote banner content; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  quote: "The biggest adventure you can take is to live the life of your dreams.",
  /** Decorative opening quote marks (top-left). */
  openQuoteImage: "/home/open.svg",
  /** Decorative closing quote marks (bottom-right). */
  closeQuoteImage: "/home/closed.svg",
};

type QuoteBannerProps = {
  quote?: string;
  openQuoteImage?: string | StaticImageData;
  closeQuoteImage?: string | StaticImageData;
};

export default function QuoteBanner({
  quote = DEFAULT_CONTENT.quote,
  openQuoteImage = DEFAULT_CONTENT.openQuoteImage,
  closeQuoteImage = DEFAULT_CONTENT.closeQuoteImage,
}: QuoteBannerProps = {}) {
  return (
    <section className="w-full px-6 sm:px-10 lg:px-16 xl:px-24 py-10 lg:py-14">
      {/* Outer wrapper — relative so absolute children anchor to it */}
      <div className="relative w-full max-w-361 mx-auto">

        {/* ── Opening quotes — top-left, partially sticking out ── */}
        {/* Marks scale down below ~1000px (14vw, min 56px) so they no longer cover the quote on phones/tablets. */}
        <div className="absolute top-0 left-0 z-10 w-[clamp(56px,14vw,140px)]">
          <OptionalImage
            src={openQuoteImage}
            fallback={DEFAULT_CONTENT.openQuoteImage}
            alt=""
            width={140}
            height={125}
            className="h-auto w-full"
            aria-hidden
            unoptimized
          />
        </div>

        {/* ── Closing quotes — bottom-right, partially sticking out ── */}
        <div className="absolute bottom-0 right-0 z-10 w-[clamp(55px,13.8vw,138px)]">
          <OptionalImage
            src={closeQuoteImage}
            fallback={DEFAULT_CONTENT.closeQuoteImage}
            alt=""
            width={138}
            height={126}
            className="h-auto w-full"
            aria-hidden
            unoptimized
          />
        </div>

        {/* ── Quote text — centred, padded away from corners ── */}
        <p
          className="relative z-20 text-center w-full
                     px-[clamp(16px,12vw,200px)]
                     py-[clamp(60px,9vw,96px)]"
          style={{
            fontFamily: "'DM Serif Display', Georgia, serif",
            fontWeight: 400,
            fontStyle: "normal",
            fontSize: "clamp(22px, 3.33vw, 64px)",
            lineHeight: 1.5,
            color: "#00142d",
          }}
        >
          {quote}
        </p>

      </div>
    </section>
  );
}
