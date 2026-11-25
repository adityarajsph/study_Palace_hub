import type { StaticImageData } from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";

/** Original Contact Us hero content; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  /** Stethoscope photo behind the text (shown at 45% opacity). */
  backgroundImage: "/bg-doctor.jpg",
  eyebrow: "Study Palace Hub",
  /** Page heading (the page's only <h1>); also names the banner for screen readers. */
  title: "Contact Us",
  subtitle: "Grow Together in Excellence",
};

type ContactHeroBannerProps = {
  backgroundImage?: string | StaticImageData;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
};

/**
 * Hero banner for the Contact Us page.
 * Matches the Figma design:
 *  - Black background
 *  - Stethoscope background image (semi-transparent overlay)
 *  - "STUDY PALACE HUB" eyebrow in white spaced caps
 *  - "Contact Us" in large serif italic
 *  - "Grow Together in Excellence" subtitle
 */
export default function ContactHeroBanner({
  backgroundImage = DEFAULT_CONTENT.backgroundImage,
  eyebrow = DEFAULT_CONTENT.eyebrow,
  title = DEFAULT_CONTENT.title,
  subtitle = DEFAULT_CONTENT.subtitle,
}: ContactHeroBannerProps = {}) {
  return (
    <section
      className="relative w-full overflow-hidden flex items-center justify-center"
      style={{ height: "clamp(280px, 28vw, 420px)", background: "#000" }}
      aria-label={`${title} banner`}
    >
      {/* Stethoscope background photo */}
      <div
        className="absolute inset-0"
        style={{ opacity: 0.45 }}
        aria-hidden
      >
        <OptionalImage
          src={backgroundImage}
          fallback={DEFAULT_CONTENT.backgroundImage}
          alt=""
          fill
          className="object-cover object-center"
          priority
          sizes="100vw"
        />
      </div>

      {/* Bottom fade so it blends into the mint section below */}
      <div
        className="absolute bottom-0 left-0 right-0 pointer-events-none"
        style={{
          height: "35%",
          background: "linear-gradient(to bottom, transparent, #000)",
        }}
        aria-hidden
      />

      {/* Content */}
      <div
        className="relative z-10 flex flex-col items-center gap-3 text-center px-6"
      >
        {/* Eyebrow */}
        <p
          className="text-white font-semibold uppercase tracking-[0.22em]"
          style={{ fontSize: "clamp(12px, 0.95vw, 15px)", letterSpacing: "3.4px" }}
        >
          {eyebrow}
        </p>

        {/* Main title */}
        <h1
          className="text-white"
          style={{
            fontFamily: "'Playfair Display', 'DM Serif Display', Georgia, serif",
            fontWeight: 400,
            fontStyle: "normal",
            fontSize: "clamp(36px, 5.5vw, 88px)",
            lineHeight: 1.05,
            textShadow: "0 2px 16px rgba(0,0,0,0.5)",
          }}
        >
          {title}
        </h1>

        {/* Subtitle */}
        <p
          className="text-white/75 font-normal"
          style={{ fontSize: "clamp(13px, 1vw, 18px)" }}
        >
          {subtitle}
        </p>
      </div>
    </section>
  );
}
