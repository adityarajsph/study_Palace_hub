"use client";

import OptionalImage from "@/components/ui/OptionalImage";

/**
 * Original defaults (CMS-editable; every key is also a prop). Every current page passes its own
 * title, subtitle and backgroundImage. NOTE: the default "/bd-doctor.jpg" does not exist in public/
 * (only "/bg-doctor.jpg" does); it is kept so existing output is unchanged, and an empty/invalid
 * backgroundImage falls back to the existing "/bg-doctor.jpg" instead.
 */
export const DEFAULT_CONTENT = {
  title: "",
  subtitle: "",
  backgroundImage: "/bg-doctor.jpg",
  overlayOpacity: 0.5,
};

/** Shown when `backgroundImage` is empty/invalid (an image that exists in public/). */
const FALLBACK_BACKGROUND = "/bg-doctor.jpg";

export interface PageBannerProps {
  title?: string;
  subtitle?: string;
  backgroundImage?: string;
  /** Photo opacity, 0 to 1 (out-of-range values are clamped). */
  overlayOpacity?: number;
}

export default function PageBanner({
  title = DEFAULT_CONTENT.title,
  subtitle = DEFAULT_CONTENT.subtitle,
  backgroundImage = DEFAULT_CONTENT.backgroundImage,
  overlayOpacity = DEFAULT_CONTENT.overlayOpacity,
}: PageBannerProps) {
  const opacity = typeof overlayOpacity === "number" && Number.isFinite(overlayOpacity)
    ? Math.min(1, Math.max(0, overlayOpacity))
    : DEFAULT_CONTENT.overlayOpacity;

  return (
    // min-height (not a fixed 90vh) + symmetric 96px vertical padding: long titles on phones and short
    // landscape screens used to be centred up under the floating navbar and cut off; now the banner grows.
    // The padding is symmetric, so content that fits is centred exactly where it was before.
    <section
      className="relative flex w-full flex-col font-serif min-h-[90vh] overflow-hidden"
      aria-label={`${title} banner`}
    >
      <div className="absolute inset-0 bg-black" />

      <div
        className="absolute inset-0 overflow-hidden"
        style={{ opacity }}
      >
        <OptionalImage
          src={backgroundImage}
          fallback={FALLBACK_BACKGROUND}
          alt=""
          fill
          className="object-cover object-center"
          priority
          sizes="100vw"
        />
      </div>

      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,1) 100%)",
        }}
        aria-hidden
      />

      <div
        className="relative w-full z-10 font-serif flex flex-1 flex-col items-center
        justify-center px-4 py-24 text-center gap-2"

      >
        <h1
          className="text-white w-full sm:w-3/4 font-bold leading-tight"
          style={{
            fontSize: "clamp(30px, 3.9vw, 54px)",
            textShadow: "0 2px 12px rgba(0,0,0,0.6)",
          }}
        >
          {title}
        </h1>

        {subtitle && (
          <p
            className="mt-2 w-full min-w-0 max-w-full text-white/80 font-sans tracking-wider font-medium"
            style={{
              fontSize: "clamp(13px, 1.1vw, 18px)",
              textShadow: "0 1px 6px rgba(0,0,0,0.5)",
              width: "100%",
              maxWidth: "min(100%, 680px)",
              minWidth: 0,
              boxSizing: "border-box",
              overflowWrap: "anywhere",
            }}
          >
            {subtitle}
          </p>
        )}
      </div>
    </section>
  );
}
