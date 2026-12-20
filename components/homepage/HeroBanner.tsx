"use client";

import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { imageSource, type ImageSourceValue } from "@/lib/image-source";

/** Original homepage hero content; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  /** CSS background of the whole section. */
  backgroundImage: "/home/hero-bg.jpg",
  /** Line 1: "<headingStart> <headingAccent> <headingEnd>" (accent is italic cyan). */
  headingStart: "Study In",
  headingAccent: "Abroad",
  headingEnd: "From",
  /** Line 2: "<headingLine2Accent> <headingLine2End>" (accent is italic cyan). */
  headingLine2Accent: "12+",
  headingLine2End: "Countries",
  subtitle:
    "Lorem ipsum dolor sit amet consectetur adipiscing eli mattis sit phasellus mollis sit aliquam sit nullam neque ultrices.",
  /** Gradient button. Empty href = original non-navigating button. */
  primaryCtaLabel: "Register Now",
  // "Register Now" had no destination; registration happens through the enquiry form.
  primaryCtaHref: "/contact-us",
  /** Outlined button. Empty href = original non-navigating button. */
  secondaryCtaLabel: "Explore Courses",
  secondaryCtaHref: "",
};

type HeroBannerProps = {
  backgroundImage?: string | StaticImageData;
  headingStart?: string;
  headingAccent?: string;
  headingEnd?: string;
  headingLine2Accent?: string;
  headingLine2End?: string;
  subtitle?: string;
  primaryCtaLabel?: string;
  primaryCtaHref?: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  /** The hero search bar, laid out below the hero content (not a CMS field). */
  children?: ReactNode;
};

/** The background source; falls back to the original image for empty/invalid sources. */
function backgroundSource(value: unknown): ImageSourceValue {
  return imageSource(value) ?? DEFAULT_CONTENT.backgroundImage;
}

export default function HeroBanner({
  backgroundImage = DEFAULT_CONTENT.backgroundImage,
  headingStart = DEFAULT_CONTENT.headingStart,
  headingAccent = DEFAULT_CONTENT.headingAccent,
  headingEnd = DEFAULT_CONTENT.headingEnd,
  headingLine2Accent = DEFAULT_CONTENT.headingLine2Accent,
  headingLine2End = DEFAULT_CONTENT.headingLine2End,
  subtitle = DEFAULT_CONTENT.subtitle,
  primaryCtaLabel = DEFAULT_CONTENT.primaryCtaLabel,
  primaryCtaHref = DEFAULT_CONTENT.primaryCtaHref,
  secondaryCtaLabel = DEFAULT_CONTENT.secondaryCtaLabel,
  secondaryCtaHref = DEFAULT_CONTENT.secondaryCtaHref,
  children,
}: HeroBannerProps = {}) {
  // With a search bar, the content sits just above it and the bar follows in normal flow, so neither can cover
  // the other and the hero grows on short screens (it was an overlay at a fixed 492px/630px offset, which covered
  // the CTAs on tall screens and fell below the hero on short ones). The top padding clears the fixed navbar.
  const hasSlot = children != null && children !== false;

  const primaryClassName = "px-4 pt-2.5 pb-1.5 rounded-md text-white! text-sm font-semibold flex items-center gap-2 transition-all shadow-lg hover:shadow-cyan-500/30 hover:scale-105 h-auto";
  const primaryStyle = {
    background:
      "linear-gradient(90deg, #00923F 0%, #00b4d8 50%, #3163FF 100%)",
  };
  const secondaryClassName = `px-4 pt-2.5 pb-1.5 rounded-md border-2 border-transparent bg-[#061833]/50 text-white text-sm
            font-semibold hover:bg-cyan-500/20 transition-all h-auto shadow-none`;
  const secondaryStyle = {
    background:
      "linear-gradient(#061833, #061833) padding-box, linear-gradient(90deg, #00923F 0%, #00b4d8 50%, #3163FF 100%) border-box",
  };

  return (
    <section className="relative w-full" style={{ minHeight: "100vh" }} >
      {/* Background: served through next/image (resized per viewport, WebP/AVIF) instead of a CSS url() of the
          original file. object-left-top matches the former CSS background's default 0 0 position (same crop). */}
      <Image
        src={backgroundSource(backgroundImage)}
        alt=""
        fill
        sizes="100vw"
        loading="eager"
        fetchPriority="high"
        className="object-cover object-left-top"
      />
      {/* Overlay: covers the whole hero (section), behind the content layers below (z-10 / z-20). */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 bg-[#020916]/30" />
      <div className={`relative w-full min-h-[92vh] text-white flex flex-col justify-between select-none ${hasSlot ? "overflow-x-clip pt-20 lg:pt-28" : "overflow-hidden"}`}>

      {/* ========================================== */}
      {/* HERO MAIN CONTENT */}
      {/* ========================================== */}

      {/* Ultrawide (>1920px): offset by half the extra width so the copy keeps its 1920px position inside a
          centred 1920px frame (in line with the centred search bar) instead of hugging the far-left edge. */}
      <div className={`relative z-10 max-w-300 mx-0 min-[1921px]:ml-[calc((100%_-_1920px)/2)] px-16 pt-5 pb-12 flex flex-col items-start text-center ${hasSlot ? "mt-auto" : "my-auto"}`}>
        {/* Main Headline */}
        <h1
          className="text-3xl md:text-5xl lg:text-6xl md:mt-10 font-normal tracking-wide text-white max-w-262.5"
          style={{ fontFamily: "'Playfair Display', 'Frank Ruhl Libre', serif" }}
        >
          <span className="font-extrabold font-sans">{`${headingStart} `}</span>
          <span className="italic font-serif font-light text-cyan-100">{headingAccent}</span>{" "}
          <span className="font-extrabold font-sans">{`${headingEnd} `}</span>
          <br className="hidden sm:inline" />

        </h1>
         {/* Second line of the headline (continues the h1 above, so it is not a separate heading) */}
        <p
          className="text-3xl md:text-5xl lg:text-6xl font-normal tracking-wide text-white max-w-262.5"
          style={{ fontFamily: "'Playfair Display', 'Frank Ruhl Libre', serif" }}
        >
          <span className="italic font-serif font-light text-cyan-200">{headingLine2Accent}</span>{" "}
          <span className="font-extrabold font-sans">{headingLine2End}</span>
        </p>

        {/* Subtitle */}
        <p className="mt-4 text-white/70 text-sm max-w-270 font-light leading-relaxed">
          {subtitle}
        </p>

        {/* CTAs — empty href keeps the original non-navigating <Button> */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
          {primaryCtaHref ? (
            <ButtonLink
              href={primaryCtaHref}
              variant="brandWide"
              className={primaryClassName}
              style={primaryStyle}
            >
              {primaryCtaLabel}
              <ArrowRight className="w-4 h-4" />
            </ButtonLink>
          ) : (
            <Button
            variant="brandWide"
              rightIcon={<ArrowRight className="w-4 h-4" />}
              className={primaryClassName}
              style={primaryStyle}
            >
              {primaryCtaLabel}
            </Button>
          )}
          {secondaryCtaHref ? (
            <ButtonLink
              href={secondaryCtaHref}
              variant="brandBorder"
              className={secondaryClassName}
              style={secondaryStyle}
            >
              {secondaryCtaLabel}
            </ButtonLink>
          ) : (
            <Button
            variant="brandBorder"
              className={secondaryClassName}
              style={secondaryStyle}
            >
              {secondaryCtaLabel}
            </Button>
          )}
        </div>
      </div>

      {hasSlot && <div className="relative z-20 pb-8 md:pb-14 text-left select-text">{children}</div>}

      </div>

    </section>
  );
}
