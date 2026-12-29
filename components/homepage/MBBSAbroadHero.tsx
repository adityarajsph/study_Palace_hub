"use client";

import { useState, useEffect, useRef } from "react";
import type { StaticImageData } from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";
import { Button, ButtonLink } from "@/components/ui/Button";
import Link from "next/link";
import { useHiddenCatalogue } from "@/components/ui/HiddenCatalogueProvider";
import { isHiddenItem, visibleCountryNames } from "@/lib/cms/hidden-catalogue";

/** One destination card. `href` empty = the original `/universities/<slugified name>` link. */
export type MBBSAbroadCountry = { name: string; image: string | StaticImageData; href: string };

/** Card link used before `href` was editable: `/universities/<name lower-cased, spaces → dashes>`. */
const cardHref = (country: MBBSAbroadCountry) =>
  country.href || `/universities/${country.name.toLowerCase().replace(/\s+/g, "-")}`;

/** Original content (shared by the homepage, blog, gallery, web-stories and country pages). */
export const DEFAULT_CONTENT = {
  countries: [
    { name: "Samara State University", image: "/home/mbbs-russia.webp", href: "/samara-state-medical-university" } /* was /universities/samara-state-university (404) */,
    // No catalogue record exists for these two names (was /universities/novi-sad-university and
    // /universities/tashkent-university, both 404), so they open the university directory instead of a
    // guessed university. An admin can set the exact destination in Main Page.
    { name: "Novi Sad University", image: "/home/mbbs-georgia.webp", href: "/universities" },
    { name: "Tashkent University", image: "/home/mbbs-uzbekistan.webp", href: "/universities" },
    { name: "Ural Medical University", image: "/home/mbbs-kazakhstan.webp", href: "/ural-state-medical-university" } /* was /universities/ural-medical-university (404) */,
    { name: "Tver State Medical University", image: "/home/mbbs-nepal.webp", href: "/tver-state-medical-university" },
  ] as MBBSAbroadCountry[],
  backgroundImage: "/home/mbbs-bg-pattern.jpg",
  backgroundImageAlt: "",
  subtitle: "Study MBBS Abroad",
  titlePrefix: "Top Countries for",
  titleAccent: "Study in Abroad",
  description: "Study MBBS overseas at MCI-approved universities, which offer low tuition, high-quality education, global recognition, and easy admission.",
  descriptionEmphasis: "These universities are in Top-ranked countries",
  countriesDescription: "Russia, Georgia, Uzbekistan, Kazakhstan, Nepal",
  descriptionSuffix: ", and more. Free counseling available!",
  ctaLabel: "Register Now",
  ctaAriaLabel: "Register Now",
  /** Empty = the original non-navigating button. */
  // "Register Now" had no destination; registration happens through the enquiry form.
  ctaHref: "/contact-us",
};

type MBBSAbroadHeroProps = {
  countries?: MBBSAbroadCountry[];
  backgroundImage?: string | StaticImageData;
  backgroundImageAlt?: string;
  subtitle?: string;
  titlePrefix?: string;
  titleAccent?: string;
  description?: string;
  descriptionEmphasis?: string;
  countriesDescription?: string;
  descriptionSuffix?: string;
  ctaLabel?: string;
  ctaAriaLabel?: string;
  ctaHref?: string;
};

// Figma specs (px at 1920w)
// Card: w=338 h=364  image-area: h=277  label bottom=45.47px from card bottom
// Gap between cards: 24px
// Cards row top: 440px from section top
// Section total height: ~820px (618 blue band + cards overflow)
// Card label divider: gradient line on hover

export default function MBBSAbroadHero({
  countries = DEFAULT_CONTENT.countries,
  backgroundImage = DEFAULT_CONTENT.backgroundImage,
  backgroundImageAlt = DEFAULT_CONTENT.backgroundImageAlt,
  subtitle = DEFAULT_CONTENT.subtitle,
  titlePrefix = DEFAULT_CONTENT.titlePrefix,
  titleAccent = DEFAULT_CONTENT.titleAccent,
  description = DEFAULT_CONTENT.description,
  descriptionEmphasis = DEFAULT_CONTENT.descriptionEmphasis,
  countriesDescription = DEFAULT_CONTENT.countriesDescription,
  descriptionSuffix = DEFAULT_CONTENT.descriptionSuffix,
  ctaLabel = DEFAULT_CONTENT.ctaLabel,
  ctaAriaLabel = DEFAULT_CONTENT.ctaAriaLabel,
  ctaHref = DEFAULT_CONTENT.ctaHref,
}: MBBSAbroadHeroProps = {}) {

  // Cards of inactive countries (and their universities) are not shown; saved cards are not changed.
  const hidden = useHiddenCatalogue();
  const sectionRef  = useRef<HTMLDivElement | null>(null);
  const ctaClassName = `mbbs-register-btn flex items-center justify-center gap-[0.63cqw]
              bg-white shadow-none`;
  const ctaStyle = {
    height: "clamp(44px, 3.33cqw, 64px)",
    padding: "0 clamp(20px, 1.67cqw, 32px)",
  };
  const [mounted, setMounted]       = useState(false);
  const [hoveredCard, setHoveredCard] = useState<number | null>(null);

  // Trigger entrance animations when section scrolls into view
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setMounted(true); observer.disconnect(); } },
      { threshold: 0, rootMargin: "0px 0px -60px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <style>{`
        @keyframes mbbsFadeUp {
          0%   { opacity: 0; transform: translateY(28px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes mbbsCardUp {
          0%   { opacity: 0; transform: translateY(52px) scale(0.97); }
          100% { opacity: 1; transform: translateY(0)   scale(1); }
        }

        .mbbs-subtitle { opacity: 0; }
        .mbbs-subtitle.in { animation: mbbsFadeUp 0.7s 0.05s forwards cubic-bezier(0.22,1,0.36,1); }

        .mbbs-title { opacity: 0; }
        .mbbs-title.in { animation: mbbsFadeUp 0.8s 0.18s forwards cubic-bezier(0.22,1,0.36,1); }

        .mbbs-desc { opacity: 0; }
        .mbbs-desc.in { animation: mbbsFadeUp 0.8s 0.3s forwards cubic-bezier(0.22,1,0.36,1); }

        .mbbs-btn { opacity: 0; }
        .mbbs-btn.in { animation: mbbsFadeUp 0.7s 0.44s forwards cubic-bezier(0.22,1,0.36,1); }

        .mbbs-register-btn {
          transition: box-shadow 0.3s ease, transform 0.2s ease;
        }
        .mbbs-register-btn:hover {
          box-shadow: 0 0 0 3px rgba(255,255,255,0.3);
          transform: translateY(-2px);
        }
        .mbbs-register-btn:active { transform: scale(0.97); }
        .mbbs-register-btn:hover .mbbs-btn-arrow {
          transform: scaleY(-1) translateX(5px);
        }
        .mbbs-btn-arrow {
          transform: scaleY(-1);
          transition: transform 0.3s cubic-bezier(0.34,1.56,0.64,1);
          display: inline-flex;
          align-items: center;
        }

        .mbbs-card-divider {
          position: absolute;
          top: 0; left: 15%; right: 15%;
          height: 2px;
          background: linear-gradient(to right, #00923F, #3163FF);
          border-radius: 999px;
          opacity: 0;
          transform: scaleX(0);
          transition: opacity 0.3s ease, transform 0.35s ease;
          transform-origin: center;
        }
        .mbbs-card:hover .mbbs-card-divider {
          opacity: 1;
          transform: scaleX(1);
        }
        .mbbs-card-label {
          transition: color 0.3s ease;
          color: #000;
        }
        .mbbs-card:hover .mbbs-card-label {
          color: #0c2461;
        }

        /* Below 1280px the band is pinned at its 340px minimum while the wrapped text grows taller, so the
           description ended up inside the white fade (unreadable light-blue on white). There the band reaches
           down behind the top of the card row (as it does on desktop) and the fade is a short fixed band below
           the text. Media query for pages without a container, container query for the homepage/editor canvas. */
        @media (max-width: 1279px) {
          .mbbs-band { height: max(340px, calc(100% - clamp(24px, 2.5cqw, 48px) - 0.65 * clamp(155px, 18.96cqw, 364px))) !important; }
          .mbbs-band-fade { background: linear-gradient(to top, #ffffff 0, rgba(0,46,125,0) calc(32px + 0.35 * clamp(155px, 18.96cqw, 364px))) !important; }
        }
        @container (max-width: 1279px) {
          .mbbs-band { height: max(340px, calc(100% - clamp(24px, 2.5cqw, 48px) - 0.65 * clamp(155px, 18.96cqw, 364px))) !important; }
          .mbbs-band-fade { background: linear-gradient(to top, #ffffff 0, rgba(0,46,125,0) calc(32px + 0.35 * clamp(155px, 18.96cqw, 364px))) !important; }
        }
      `}</style>

      {/* ── Outer section wrapper ─────────────────────────────────────────────── */}
      <section
        ref={sectionRef}
        className="relative w-full overflow-hidden"
        style={{
          // Blue band height: 618px at 1920 = 32.19cqw
          // Cards overflow below, total visible ~42.71cqw
          // Reduced paddingBottom to remove excessive blank space between
          // university cards and the next section (Big News).
          // The card row now carries the bottom spacing (see its paddingBottom).
          paddingBottom: 0,
          // White behind the content, easing into the pale blue of the next section over the last 140px
          // (was a flat white strip between the cards and the next band, which read as a hard cut).
          background: "linear-gradient(to bottom, #ffffff 0, #ffffff calc(100% - 140px), #e8f0f9 100%)",
        }}
      >

        {/* ── Blue background band ─────────────────────────────────────────────── */}
        <div
          className="mbbs-band absolute top-0 left-0 w-full overflow-hidden"
          style={{ height: "clamp(340px, 32.19cqw, 618px)" }}
          aria-hidden
        >
          {/* Base navy */}
          <div className="absolute inset-0" style={{ backgroundColor: "#022e78" }} />

          {/* City skyline texture at 10% opacity */}
          <div className="absolute inset-0 overflow-hidden" style={{ opacity: 0.1 }}>
            <OptionalImage
              src={backgroundImage}
              fallback={DEFAULT_CONTENT.backgroundImage}
              alt={backgroundImageAlt}
              fill
              sizes="100vw"
              className="object-cover"
              style={{ objectPosition: "center top" }}
              priority={false}
            />
          </div>

          {/* White gradient fade at the bottom — blends into white page bg */}
          <div
            className="mbbs-band-fade absolute inset-0"
            style={{
              background: "linear-gradient(to top, #ffffff 0%, rgba(0,46,125,0) 55%)",
            }}
          />
        </div>

        {/* ── Top content: subtitle, title, description, button ────────────────── */}
        <div
          className="relative z-10 flex flex-col items-center gap-[clamp(20px,2.5cqw,48px)] px-[clamp(24px,2.5cqw,48px)]"
          style={{ paddingTop: "clamp(32px, 2.5cqw, 48px)" }}
        >
          {/* Subtitle */}
          <p
            className={`mbbs-subtitle${mounted ? " in" : ""} uppercase font-normal text-[#96c5ff] text-center`}
            style={{
              fontFamily: "'Lexend', sans-serif",
              fontSize: "clamp(13px, 1.25cqw, 24px)",
              letterSpacing: "0.05em",
            }}
          >
            {subtitle}
          </p>

          {/* Main title */}
          <div className={`mbbs-title${mounted ? " in" : ""} text-center`}>
            <h2
              className="font-bold text-white"
              style={{
                fontFamily: "'Poppins', sans-serif",
                fontSize: "clamp(28px, 3.33cqw, 64px)",
                lineHeight: 1.15,
              }}
            >
              {titlePrefix}{" "}
              <span style={{ color: "#00923f" }}>{titleAccent}</span>
            </h2>
          </div>

          {/* Description */}
          <p
            className={`mbbs-desc${mounted ? " in" : ""} text-center font-normal`}
            style={{
              fontFamily: "'Lexend', sans-serif",
              fontSize: "clamp(12px, 0.83cqw, 16px)",
              lineHeight: "26px",
              color: "#96c5ff",
              maxWidth: "clamp(300px, 66.36cqw, 1274px)",
            }}
          >
            {description}{" "}
            <strong
              style={{ fontFamily: "'Lexend', sans-serif", fontWeight: 700, color: "#96c5ff" }}
            >
              {descriptionEmphasis}{" "}
            </strong>
            like{" "}
            <strong style={{ fontFamily: "'Lexend', sans-serif", fontWeight: 700, color: "#96c5ff" }}>
              {visibleCountryNames(hidden, countriesDescription)}
            </strong>
            {descriptionSuffix}
          </p>

          {/* Register Now button */}
          <div className={`mbbs-btn${mounted ? " in" : ""}`}>
            {ctaHref ? (
              <ButtonLink
                href={ctaHref}
                variant="unstyled"
                className={ctaClassName}
                style={ctaStyle}
                aria-label={ctaAriaLabel}
              >
              <span
                className="uppercase font-normal"
                style={{
                  fontFamily: "'Inter', sans-serif",
                  fontSize: "clamp(13px, 1.11cqw, 21px)",
                  color: "#022e78",
                  letterSpacing: "-0.02em",
                  whiteSpace: "nowrap",
                }}
              >
                {ctaLabel}
              </span>
              {/* Arrow — scaleY(-1) per Figma */}
              <span className="mbbs-btn-arrow" aria-hidden>
                <svg
                  viewBox="0 0 24 25"
                  fill="none"
                  style={{ width: "clamp(16px, 1.25cqw, 24px)", height: "clamp(17px, 1.3cqw, 25px)" }}
                >
                  <path
                    d="M21.2578 12.9688L14.2969 19.9062L12.8672 18.5L17.4141 13.9531H4.00781V11.9609H17.4141L12.8672 7.41406L14.2969 6.00781L21.2578 12.9688Z"
                    fill="#022E78"
                  />
                </svg>
              </span>
              </ButtonLink>
            ) : (
            <Button
              variant="unstyled"
              className={ctaClassName}
              style={ctaStyle}
              aria-label={ctaAriaLabel}
            >
              <span
                className="uppercase font-normal"
                style={{
                  fontFamily: "'Inter', sans-serif",
                  fontSize: "clamp(13px, 1.11cqw, 21px)",
                  color: "#022e78",
                  letterSpacing: "-0.02em",
                  whiteSpace: "nowrap",
                }}
              >
                {ctaLabel}
              </span>
              {/* Arrow — scaleY(-1) per Figma */}
              <span className="mbbs-btn-arrow" aria-hidden>
                <svg
                  viewBox="0 0 24 25"
                  fill="none"
                  style={{ width: "clamp(16px, 1.25cqw, 24px)", height: "clamp(17px, 1.3cqw, 25px)" }}
                >
                  <path
                    d="M21.2578 12.9688L14.2969 19.9062L12.8672 18.5L17.4141 13.9531H4.00781V11.9609H17.4141L12.8672 7.41406L14.2969 6.00781L21.2578 12.9688Z"
                    fill="#022E78"
                  />
                </svg>
              </span>
            </Button>
            )}
          </div>
        </div>

        {/* ── Country cards row ─────────────────────────────────────────────────── */}
        {/* 
            Figma: cards start at top=440px (22.92cqw), centered horizontally.
            Cards: w=338px (17.6cqw), h=364px (18.96cqw), image-area=277px (14.43cqw)
            gap=24px (1.25cqw), rounded-3xl 
            shadow: 0px 56px 120px 0px rgba(0,0,0,0.15)
        */}
        <div
          className="relative z-10 flex items-end justify-start w-full overflow-x-auto @min-[1024px]:justify-center"
          style={{
            marginTop: "clamp(32px, 2.29cqw, 44px)",
            gap: "clamp(10px, 1.25cqw, 24px)",
            paddingLeft:  "clamp(12px, 2.5cqw, 48px)",
            paddingRight: "clamp(12px, 2.5cqw, 48px)",
            // overflow-x:auto also clips overflow-y, so the cards' bottom shadows were cut off at the card
            // bottoms (a hard edge). This padding gives the shadows room to fade out inside the row.
            paddingBottom: "clamp(56px, 5cqw, 96px)",
          }}
        >
          {countries.map((country, idx) => isHiddenItem(hidden, country) ? null : (
            <div key={country.name}>
             <Link href={cardHref(country)}
              >

                <div
                  key={country.name}
                  className="mbbs-card shrink-0 relative overflow-hidden"
                  onMouseEnter={() => setHoveredCard(idx)}
                  onMouseLeave={() => setHoveredCard(null)}
                  
                  style={{
                    width:  "clamp(140px, 17.6cqw, 338px)",
                    height: "clamp(155px, 18.96cqw, 364px)",
                    backgroundColor: "#f5f5f5",
                    borderRadius: "clamp(12px, 1.25cqw, 24px)",
                    boxShadow:
                      hoveredCard === idx
                        ? "0px 32px 80px rgba(49,99,255,0.22), 0px 56px 120px rgba(0,0,0,0.15)"
                        : "0px 56px 120px rgba(0,0,0,0.15)",
                    transform: hoveredCard === idx
                      ? "translateY(-10px) scale(1.025)"
                      : "translateY(0) scale(1)",
                    transition:
                      "transform 0.4s cubic-bezier(0.34,1.56,0.64,1), box-shadow 0.4s ease",
                    // Entrance animation
                    opacity: mounted ? 1 : 0,
                    transitionDelay: `${0.55 + idx * 0.08}s`,
                    animationFillMode: "forwards",
                  }}
                >
                  {/* Country photo — top 277/364 = 76.1% of card height */}
                  <div
                    className="absolute top-0 left-0 w-full overflow-hidden"
                    style={{ height: "76.1%" }}
                  >
            {/* Blank image falls back to the original photo at the same position (if any) */}
            <OptionalImage
                      src={country.image}
                      fallback={DEFAULT_CONTENT.countries[idx]?.image}
                      alt={country.name}
                      fill
                      className="object-cover object-center"
                      style={{
                        transform: hoveredCard === idx ? "scale(1.06)" : "scale(1)",
                        transition: "transform 0.5s ease",
                      }}
                      sizes="(max-width:768px) 50vw, 18vw"
                    />
                    {/* Subtle blue tint on hover */}
                    <div
                      className="absolute inset-0"
                      style={{
                        background: "linear-gradient(to bottom, transparent 60%, rgba(49,99,255,0.12) 100%)",
                        opacity: hoveredCard === idx ? 1 : 0,
                        transition: "opacity 0.4s ease",
                      }}
                    />
                  </div>

                  {/* Label area — bottom 23.9% of card */}
                  <div
                    className="absolute bottom-0 left-0 right-0 flex flex-col items-center justify-center"
                    // paddingBottom gives the label breathing room above the card's bottom edge (it was
                    // centred in the band with only ~13px below the text on mobile).
                    style={{
                      height: "23.9%",
                      backgroundColor: "#f5f5f5",
                      paddingBottom: "clamp(8px, 1.25cqw, 16px)",
                      boxSizing: "border-box",
                    }}
                  >
                    {/* Gradient divider line — appears on hover */}
                    <div className="mbbs-card-divider" />

                    <span
                      className="mbbs-card-label font-medium text-center"
                      style={{
                        fontFamily: "'Poppins', sans-serif",
                        fontSize: "clamp(12px, 1.25cqw, 24px)",
                        lineHeight: 1,
                      }}
                    >
                      {country.name}
                    </span>
                  </div>
                </div>
            </Link>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
