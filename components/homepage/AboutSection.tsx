"use client";

import Image, { type StaticImageData } from "next/image";
import { useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import OptionalImage from "@/components/ui/OptionalImage";

export const DEFAULT_CONTENT = {
  badge: "Study MBBS Abroad",
  title: "About Study Palace Hub",
  description:
    "For over a decade, we have been a trusted name in MBBS abroad guidance, helping thousands of aspiring students turn their dream of becoming doctors into reality. With expert counselling, transparent guidance, and strong partnerships with leading medical universities, we ensure every student receives the right support at every step. Our commitment is to make your MBBS abroad journey smooth, reliable, and successful from admission to arrival.",
  // Feature cards; the icon + icon background come from FEATURE_STYLES, paired by index.
  features: [
    { title: "Top ranked partner Universities", description: "Lorem Ipsum Dolor Sit Amet Consectetur." },
    { title: "Top ranked partner Universities", description: "Lorem Ipsum Dolor Sit Amet Consectetur." },
    { title: "Top ranked partner Universities", description: "Lorem Ipsum Dolor Sit Amet Consectetur." },
  ],
  // "" keeps the original no-op <Button>; a non-empty href renders the same button as a link.
  readMoreLabel: "Read more",
  readMoreHref: "/about-us", // "Read more" on the About teaser had no destination
  image: "/home/about-graduation.jpg" as string | StaticImageData,
  imageAlt: "Graduates celebrating their medical degrees abroad",
  // Floating cards over the image (top-right and bottom-left).
  topCardTitle: "Elite Colleges",
  topCardText: "Lorem Ipsum D...",
  bottomCardTitle: "Elite Colleges",
  bottomCardText: "Lorem Ipsum D...",
};

type AboutFeature = (typeof DEFAULT_CONTENT.features)[number];

type AboutSectionProps = {
  badge?: string;
  title?: string;
  description?: string;
  features?: AboutFeature[];
  readMoreLabel?: string;
  readMoreHref?: string;
  image?: string | StaticImageData;
  imageAlt?: string;
  topCardTitle?: string;
  topCardText?: string;
  bottomCardTitle?: string;
  bottomCardText?: string;
};

// Icon + icon background per feature card, paired with `features` by index
// (cycles if the CMS supplies more cards than the original three).
const FEATURE_STYLES = [
  { iconSrc: "/home/about-check-blue.svg", iconBg: "#e4e8f3" },
  { iconSrc: "/home/about-check-green.svg", iconBg: "#dff2e3" },
  { iconSrc: "/home/about-check-orange.svg", iconBg: "#f2e9e0" },
] as const;

// Exact original className string of the "Read more" button (newline included).
const READ_MORE_CLASS = "about-read-btn h-[clamp(40px,2.92vw,56px)] gap-[0.63vw] px-[clamp(18px,1.67vw,32px)] \n  text-[clamp(13px,1.11vw,21px)] font-normal tracking-[-0.02em]";

interface FeatureCardProps {
  title: string;
  description: string;
  iconSrc: string;
  iconBg: string;
  visible: boolean;
  delay: string;
}

// ── Feature card row ─────────────────────────────────────────────────────────
function FeatureCard({ title, description, iconSrc, iconBg, visible, delay }: FeatureCardProps) {
  return (
    <div
      className="flex items-center gap-3 overflow-hidden px-3 py-2 rounded-3 border border-[#e1e4ed] w-full max-w-none"
      style={{
        minHeight: 72,
        backgroundColor: "rgba(186,203,255,0.2)",
        opacity: visible ? 1 : 0,
        transform: visible ? "translateX(0)" : "translateX(-20px)",
        transition: `opacity 0.6s ease ${delay}, transform 0.6s cubic-bezier(0.22,1,0.36,1) ${delay}`,
      }}
    >
      {/* Icon box */}
      <div
        className="relative shrink-0 rounded-2 flex items-center justify-center"
        style={{ width: 44, height: 44, backgroundColor: iconBg }}
      >
        <div style={{ width: 22, height: 22 }}>
          <Image src={iconSrc} alt="" width={23} height={23} className="w-full h-full" />
        </div>
      </div>
      {/* Text */}
      <div className="flex flex-col gap-1 min-w-0">
        <p
          className="font-semibold text-[#303e56] leading-none truncate feature-card-title"
          style={{ fontFamily: "'Inter', sans-serif", fontSize: 13 }}
        >
          {title}
        </p>
        <p
          className="text-[#939fb3] capitalize feature-card-desc"
          style={{ fontFamily: "'Inter', sans-serif", fontSize: 12, fontWeight: 500, lineHeight: 1.4 }}
        >
          {description}
        </p>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function AboutSection({
  badge = DEFAULT_CONTENT.badge,
  title = DEFAULT_CONTENT.title,
  description = DEFAULT_CONTENT.description,
  features = DEFAULT_CONTENT.features,
  readMoreLabel = DEFAULT_CONTENT.readMoreLabel,
  readMoreHref = DEFAULT_CONTENT.readMoreHref,
  image = DEFAULT_CONTENT.image,
  imageAlt = DEFAULT_CONTENT.imageAlt,
  topCardTitle = DEFAULT_CONTENT.topCardTitle,
  topCardText = DEFAULT_CONTENT.topCardText,
  bottomCardTitle = DEFAULT_CONTENT.bottomCardTitle,
  bottomCardText = DEFAULT_CONTENT.bottomCardText,
}: AboutSectionProps = {}) {
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -60px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const readMoreContent = (
    <>
      {readMoreLabel}
      <span className="about-btn-arrow" aria-hidden>
        <svg
          width="clamp(16px, 1.25vw, 24px)"
          height="clamp(17px, 1.3vw, 25px)"
          viewBox="0 0 24 25"
          fill="none"
          style={{ width: "clamp(16px, 1.25vw, 24px)", height: "clamp(17px, 1.3vw, 25px)" }}
        >
          <path
            d="M20.625 12.5117L13.6641 19.4492L12.2344 18.043L16.7812 13.4961H3.375V11.5039H16.7812L12.2344 6.95703L13.6641 5.55078L20.625 12.5117Z"
            fill="white"
          />
        </svg>
      </span>
    </>
  );

  return (
    <>
      <style>{`
        @keyframes aboutFadeUp {
          0%   { opacity: 0; transform: translateY(28px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes aboutSlideRight {
          0%   { opacity: 0; transform: translateX(48px); }
          100% { opacity: 1; transform: translateX(0); }
        }

        .about-badge {
          opacity: 0;
        }
        .about-badge.visible {
          animation: aboutFadeUp 0.7s 0.05s forwards cubic-bezier(0.22,1,0.36,1);
        }
        .about-title {
          opacity: 0;
        }
        .about-title.visible {
          animation: aboutFadeUp 0.8s 0.18s forwards cubic-bezier(0.22,1,0.36,1);
        }
        .about-body {
          opacity: 0;
        }
        .about-body.visible {
          animation: aboutFadeUp 0.8s 0.3s forwards cubic-bezier(0.22,1,0.36,1);
        }
        .about-btn {
          opacity: 0;
        }
        .about-btn.visible {
          animation: aboutFadeUp 0.7s 0.72s forwards cubic-bezier(0.22,1,0.36,1);
        }
        .about-image {
          opacity: 0;
        }
        .about-image.visible {
          animation: aboutSlideRight 1.0s 0.2s forwards cubic-bezier(0.22,1,0.36,1);
        }

        .about-read-btn {
          transition: opacity 0.25s ease, transform 0.2s ease, box-shadow 0.25s ease;
        }
        .about-read-btn:hover {
          opacity: 0.88;
          transform: translateY(-2px);
          box-shadow: 0 8px 28px rgba(0,146,63,0.35), 0 4px 12px rgba(49,99,255,0.25);
        }
        .about-read-btn:active {
          transform: scale(0.97);
        }
        .about-read-btn:hover .about-btn-arrow {
          transform: scaleY(-1) translateX(5px);
        }
        .about-btn-arrow {
          transform: scaleY(-1) translateX(0);
          transition: transform 0.3s cubic-bezier(0.34,1.56,0.64,1);
          display: inline-flex;
          align-items: center;
        }
      `}</style>

      <style>{`
        @media (max-width: 767px) {
          .about-title h2 {
            font-size: clamp(24px, 10vw, 40px) !important;
            line-height: 1.15 !important;
          }
          /* The column itself carries the side padding on mobile; the paragraph spans the full text width. */
          .about-body p {
            font-size: clamp(14px, 4vw, 16px) !important;
            line-height: 1.65 !important;
          }
          /* Wrap rather than cut off long feature titles on narrow phones. */
          .feature-card-title {
            font-size: 12px !important;
            white-space: normal !important;
            overflow: visible !important;
            text-overflow: clip !important;
            line-height: 1.3 !important;
          }
          .feature-card-desc {
            font-size: 11px !important;
          }
          .about-read-btn {
            width: clamp(200px, 85vw, 280px) !important;
            padding: clamp(10px, 2.5vw, 16px) clamp(16px, 4vw, 32px) !important;
            font-size: clamp(13px, 3vw, 16px) !important;
          }
          .about-read-btn .about-btn-arrow svg {
            width: clamp(14px, 3vw, 18px) !important;
            height: clamp(15px, 3vw, 20px) !important;
          }
        }
        @media (min-width: 768px) and (max-width: 1023px) {
          .about-body p {
            font-size: 14px !important;
            line-height: 1.7 !important;
          }
        }
      `}</style>

      {/* Outer section with the light bg matching project */}
      <section
        className="w-full px-[1.25vw] py-[1.25vw] max-md:px-4 max-md:py-3"
        style={{ backgroundColor: "#e8f2f4" }}
        ref={sectionRef}
      >
        {/* White card with drop shadow — exact Figma spec. Below 768px it stacks and spans the section (no 88.54vw cap). */}
        <div
          className="w-full bg-white rounded-4xl flex items-stretch justify-between overflow-hidden max-md:flex-col max-md:max-w-none!"
          style={{
            maxWidth: "88.54vw",
            margin: "0 auto",
            boxShadow: "0px 16px 40px -8px rgba(88,92,95,0.16)",
            minHeight: "clamp(500px, 42.66vw, 819px)",
          }}
        >
          {/* ── LEFT: Content column ──
              Desktop keeps the Figma width. Stacked (<768px) it takes the full card width — the fixed 300px minimum
              used to leave the card's right side empty (and overflow a 320px screen); on tablets it takes half the card. */}
          <div
            className="flex flex-col justify-between gap-[3.33vw] p-[2.08vw] lg:p-[1.67vw] max-md:w-full! max-md:gap-5 max-md:px-[clamp(16px,5vw,24px)] max-md:py-5 md:max-lg:w-1/2!"
            style={{ width: "clamp(300px, 34.27vw, 658px)", flexShrink: 0 }}
          >
            {/* Top block: badge + title + body + cards */}
            <div className="flex flex-col gap-[1.25vw] max-md:gap-3">

              {/* Badge */}
              <div
                className={`about-badge${visible ? " visible" : ""} inline-flex items-center gap-[0.56vw] px-[0.83vw] py-[0.31vw] rounded-full w-fit max-md:gap-2 max-md:px-3`}
                style={{ backgroundColor: "rgba(49,99,255,0.1)", height: 38 }}
              >
                <div style={{ width: 16, height: 16, flexShrink: 0 }}>
                  <Image
                    src="/home/about-book-icon.svg"
                    alt=""
                    width={16}
                    height={16}
                    className="w-full h-full"
                  />
                </div>
                <span
                  className="uppercase tracking-wider font-normal text-[12px] lg:text-[clamp(9px,0.63vw,12px)]"
                  style={{
                    fontFamily: "'Lexend', sans-serif",
                    color: "#7697ff",
                    letterSpacing: "0.08em",
                    whiteSpace: "nowrap",
                  }}
                >
                  {badge}
                </span>
              </div>

              {/* Title */}
              <div className={`about-title${visible ? " visible" : ""}`}>
                <h2
                  className="font-bold leading-none bg-clip-text text-transparent"
                  style={{
                    fontFamily: "'Poppins', sans-serif",
                    fontSize: "clamp(28px, 3.33vw, 64px)",
                    lineHeight: 1.0,
                    backgroundImage: "linear-gradient(149deg, #00923F 12.7%, #3163FF 87.2%)",
                  }}
                >
                  {title}
                </h2>
              </div>

              {/* Body text + feature cards */}
              <div className="flex flex-col gap-[2.5vw] max-md:gap-5">

                {/* Description */}
                <div className={`about-body${visible ? " visible" : ""}`}>
                  <p
                    className="font-light"
                    style={{
                      fontFamily: "'Lexend', sans-serif",
                      fontSize: "clamp(13px, 0.94vw, 18px)",
                      lineHeight: "27px",
                      color: "#828294",
                    }}
                  >
                    {description}
                  </p>
                </div>

                {/* Feature cards */}
                <div className="flex flex-col gap-[0.83vw] max-md:gap-2 md:max-lg:gap-2">
                  {features.map((f, i) => (
                    <FeatureCard
                      key={i}
                      title={f.title}
                      description={f.description}
                      {...FEATURE_STYLES[i % FEATURE_STYLES.length]}
                      visible={visible}
                      delay={`${0.38 + i * 0.1}s`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Read More button */}
            <div className={`about-btn${visible ? " visible" : ""}`}>
              {readMoreHref ? (
                <ButtonLink href={readMoreHref} variant="brand" size="bare" shape="pill" className={READ_MORE_CLASS}>
                  {readMoreContent}
                </ButtonLink>
              ) : (
                <Button variant="brand" size="bare" shape="pill" className={READ_MORE_CLASS}>
                  {readMoreContent}
                </Button>
              )}
            </div>
          </div>

          {/* ── RIGHT: Image column ── */}
          <div
            className={`about-image${visible ? " visible" : ""} relative flex-1 overflow-hidden max-md:min-h-[clamp(280px,80vw,400px)]!`}
            style={{
              borderRadius: "0 24px 24px 0",
              minHeight: "clamp(400px, 42.66vw, 819px)",
            }}
          >
            <OptionalImage
              src={image}
              fallback={DEFAULT_CONTENT.image}
              alt={imageAlt}
              fill
              className="object-cover object-center"
              sizes="(max-width: 767px) 100vw, (max-width: 1024px) 50vw, 55vw"
              priority={false}
            />

            {/* Top-right floating card — "Elite Colleges" */}
            <div
              className="absolute"
              style={{ top: 20, right: 20 }}
            >
              <div
                className="bg-white flex items-center gap-2.5 overflow-hidden 
                px-2.5 py-3 rounded-3"
                style={{
                  width: 188,
                  height: 64,
                  boxShadow: "0px 8px 24px rgba(88,92,95,0.14)",
                  opacity: visible ? 1 : 0,
                  transform: visible ? "translateY(0) scale(1)" : "translateY(-16px) scale(0.95)",
                  transition: "opacity 0.7s ease 0.65s, transform 0.7s cubic-bezier(0.34,1.56,0.64,1) 0.65s",
                }}
              >
                <div
                  className="relative shrink-0 rounded-lg flex items-center justify-center"
                  style={{ width: 48, height: 48, backgroundColor: "#e4e8f3" }}
                >
                  <Image
                    src="/home/about-check-blue.svg"
                    alt=""
                    width={25}
                    height={25}
                    style={{ width: 24.5, height: 24.5 }}
                  />
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <p
                    className="font-semibold text-[#303e56] leading-none"
                    style={{ fontFamily: "'Inter', sans-serif", fontSize: 14 }}
                  >
                    {topCardTitle}
                  </p>
                  <p
                    className="text-[#939fb3] truncate"
                    style={{ fontFamily: "'Inter', sans-serif", fontSize: 12, fontWeight: 500, maxWidth: 114 }}
                  >
                    {topCardText}
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom-left floating card — "Elite Colleges" */}
            <div
              className="absolute"
              style={{ bottom: 20, left: 20 }}
            >
              <div
                className="bg-white flex items-center gap-2.5 overflow-hidden 
                px-2.5 py-3 rounded-3"
                style={{
                  width: 188,
                  height: 64,
                  boxShadow: "0px 8px 24px rgba(88,92,95,0.14)",
                  opacity: visible ? 1 : 0,
                  transform: visible ? "translateY(0) scale(1)" : "translateY(16px) scale(0.95)",
                  transition: "opacity 0.7s ease 0.8s, transform 0.7s cubic-bezier(0.34,1.56,0.64,1) 0.8s",
                }}
              >
                <div
                  className="relative shrink-0 rounded-lg flex items-center justify-center"
                  style={{ width: 48, height: 48, backgroundColor: "#e4e8f3" }}
                >
                  <Image
                    src="/home/about-check-blue.svg"
                    alt=""
                    width={25}
                    height={25}
                    style={{ width: 24.5, height: 24.5 }}
                  />
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <p
                    className="font-semibold text-[#303e56] leading-none"
                    style={{ fontFamily: "'Inter', sans-serif", fontSize: 14 }}
                  >
                    {bottomCardTitle}
                  </p>
                  <p
                    className="text-[#939fb3] truncate"
                    style={{ fontFamily: "'Inter', sans-serif", fontSize: 12, fontWeight: 500, maxWidth: 114 }}
                  >
                    {bottomCardText}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
