/**
 * JoinTeamSection — Figma node 261:2050
 * Career page — 3rd component
 *
 * Desktop:
 *   - Gradient heading (Poppins Bold) + subtitle
 *   - Large office photo (left ~67%), white card overlapping right side
 *
 * Mobile:
 *   - Heading + subtitle stacked
 *   - Photo full-width, card below
 */

import OptionalImage from "@/components/ui/OptionalImage";
import { Button, ButtonLink } from "@/components/ui/Button";

/** Original career "Join the team" content; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  heading: "Join the Study Palace Hub Team",
  description:
    "We're looking for passionate individuals who are dedicated to making a difference in education.",
  /** Office photo (desktop and mobile). */
  image: "/home/about-graduation.jpg",
  imageAlt: "Study Palace Hub team collaborating in the office",
  aboutTitle: "About Study Palace Hub",
  aboutText:
    "Briefly describe Study Palace Hub's mission, values, and impact on student learning in Delhi. Highlight what makes your company unique and the kind of work environment you foster.",
  brochuresLabel: "Brochures",
  /** "Brochures" had no destination; "" keeps the original non-navigating button. */
  brochuresHref: "",
};

type JoinTeamSectionProps = {
  heading?: string;
  description?: string;
  image?: string;
  imageAlt?: string;
  aboutTitle?: string;
  aboutText?: string;
  brochuresLabel?: string;
  brochuresHref?: string;
};

// ── Arrow icon ────────────────────────────────────────────────────────────────
function ArrowRight() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
    >
      <path
        d="M3 8H13M13 8L9 4M13 8L9 12"
        stroke="#0028a5"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function JoinTeamSection({
  heading = DEFAULT_CONTENT.heading,
  description = DEFAULT_CONTENT.description,
  image = DEFAULT_CONTENT.image,
  imageAlt = DEFAULT_CONTENT.imageAlt,
  aboutTitle = DEFAULT_CONTENT.aboutTitle,
  aboutText = DEFAULT_CONTENT.aboutText,
  brochuresLabel = DEFAULT_CONTENT.brochuresLabel,
  brochuresHref = DEFAULT_CONTENT.brochuresHref,
}: JoinTeamSectionProps = {}) {
  const brochuresClassName =
    "group w-fit border-brand-navy px-6.5 py-2.5 text-lg font-semibold leading-tight text-brand-navy shadow-[0px_1.31px_5.25px_rgba(25,33,61,0.08)] hover:bg-brand-navy";
  const brochuresIcon = (
    <span className="group-hover:[&_path]:stroke-white transition-colors">
      <ArrowRight />
    </span>
  );

  return (
    <section className="w-full px-4 sm:px-8 lg:px-16 xl:px-20 py-14 lg:py-20">
      <div className="max-w-380.25 mx-auto flex flex-col gap-12 lg:gap-16">

        {/* ── Header ── */}
        <div className="flex flex-col gap-3">
          <h2
            className="font-bold bg-clip-text text-transparent leading-tight"
            style={{
              fontFamily: "'Poppins', sans-serif",
              fontSize: "clamp(32px, 4.17vw, 64px)",
              lineHeight: 1.2,
              backgroundImage:
                "linear-gradient(167.98deg, #00923F 12.704%, #3163FF 87.17%)",
            }}
          >
            {heading}
          </h2>
          <p
            className="text-[#606c83] font-normal leading-relaxed"
            style={{
              fontFamily: "Inter, sans-serif",
              fontSize: "clamp(14px, 1.11vw, 21px)",
              letterSpacing: "-0.4267px",
            }}
          >
            {description}
          </p>
        </div>

        {/* ── Photo + Card block ── */}

        {/* ── DESKTOP (lg+): overlapping layout ── */}
        <div className="hidden lg:block relative w-full" style={{ height: 600 }}>

          {/* Office photo — left ~67% */}
          <div
            className="absolute left-0 top-0 h-full rounded-xl overflow-hidden"
            style={{ width: "66.75%" }}
          >
            <OptionalImage
              src={image}
              fallback={DEFAULT_CONTENT.image}
              alt={imageAlt}
              fill
              className="object-cover object-center"
              sizes="67vw"
            />
          </div>

          {/* White card — overlaps from ~47% to right edge */}
          <div
            className="absolute right-0 bg-white rounded-xl border border-brand-sky flex flex-col gap-5 p-12"
            style={{
              top:       "19.2%",
              width:     "clamp(460px, 51.5%, 650px)",
              boxShadow: "0px 3px 34.25px rgba(25,33,61,0.08)",
            }}
          >
            {/* About text */}
            <div className="flex flex-col gap-3">
              <h3
                className="font-extrabold text-[#00142d] leading-tight"
                style={{
                  fontFamily: "Inter, sans-serif",
                  fontSize: "clamp(20px, 1.67vw, 32px)",
                  lineHeight: "18px",
                }}
              >
                {aboutTitle}
              </h3>
              <p
                className="font-light text-[#6d758f] leading-relaxed"
                style={{
                  fontFamily: "'Lexend', sans-serif",
                  fontSize: "clamp(14px, 0.94vw, 18px)",
                  lineHeight: "25px",
                }}
              >
                {aboutText}
              </p>
            </div>

            {/* Brochures button */}
            {/* A brochure is a document: it opens in a new tab (no client-side routing). */}
            {brochuresHref && brochuresHref !== "#" ? (
              <ButtonLink href={brochuresHref} target="_blank" rel="noopener noreferrer" prefetch={false}
                variant="brandOutline" size="bare" className={brochuresClassName}>
                {brochuresLabel}
                {brochuresIcon}
              </ButtonLink>
            ) : (
              <Button variant="brandOutline" size="bare" className={brochuresClassName}>
                {brochuresLabel}
                {brochuresIcon}
              </Button>
            )}
          </div>
        </div>

        {/* ── MOBILE (< lg): stacked layout ── */}
        <div className="flex lg:hidden flex-col gap-6">

          {/* Photo full width */}
          <div className="relative w-full rounded-xl overflow-hidden" style={{ height: 260 }}>
            <OptionalImage
              src={image}
              fallback={DEFAULT_CONTENT.image}
              alt={imageAlt}
              fill
              className="object-cover object-center"
              sizes="100vw"
            />
          </div>

          {/* Card below */}
         
        </div>

      </div>
    </section>
  );
}
