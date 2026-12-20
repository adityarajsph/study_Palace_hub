"use client";

import type { StaticImageData } from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";
import { useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";

// Editable content (CMS). `ctaHref` is "" by default: the original "Register Now" button has no
// navigation, so it keeps rendering as a plain <Button> until a destination is set.
export const DEFAULT_CONTENT = {
  title: "MBBS From 12+ Countries",
  description: "We offer comprehensive guidance and support for students who want to pursue MBBS in 12+ Country",
  ctaLabel: "Register Now",
  ctaHref: "/contact-us", // "Register Now" had no destination; the enquiry form handles registration
  mapImage: "/home/globe-image.png",
  mapImageAlt: "World map",
};

export type MBBSCountriesProps = {
  title?: string;
  description?: string;
  ctaLabel?: string;
  ctaHref?: string;
  mapImage?: string | StaticImageData;
  mapImageAlt?: string;
};

// Shared look of the "Register Now" CTA (identical for the <Button> and <ButtonLink> forms).
const CTA_CLASS = "mc-reg-btn flex items-center justify-center text-white uppercase shadow-none";
const CTA_STYLE = {
  height: "clamp(40px, 2.92vw, 56px)",
  padding: "0 clamp(18px, 1.67vw, 32px)",
  backgroundImage: "linear-gradient(147deg, #00923F 12.7%, #3163FF 87.2%)",
  border: "none",
  cursor: "pointer",
  fontFamily: "'Inter', sans-serif",
  fontWeight: 400,
  fontSize: "clamp(12px, 1.11vw, 21.333px)",
  letterSpacing: "-0.02em",
  gap: "clamp(6px, 0.63vw, 12px)",
  display: "flex",
  alignItems: "center",
} as const;

export default function MBBSCountries({
  title = DEFAULT_CONTENT.title,
  description = DEFAULT_CONTENT.description,
  ctaLabel = DEFAULT_CONTENT.ctaLabel,
  ctaHref = DEFAULT_CONTENT.ctaHref,
  mapImage = DEFAULT_CONTENT.mapImage,
  mapImageAlt = DEFAULT_CONTENT.mapImageAlt,
}: MBBSCountriesProps = {}) {
  const sectionRef = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } },
      { threshold: 0, rootMargin: "0px 0px -40px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <style>{`
        @keyframes mcFadeUp {
          0%   { opacity: 0; transform: translateY(28px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes mcPinDrop {
          0%   { opacity: 0; transform: translateY(-20px) scale(0.7); }
          100% { opacity: 1; transform: translateY(0)    scale(1); }
        }

        .mc-title { opacity: 0; }
        .mc-title.in { animation: mcFadeUp 0.9s 0.05s forwards cubic-bezier(0.22,1,0.36,1); }
        .mc-sub   { opacity: 0; }
        .mc-sub.in   { animation: mcFadeUp 0.8s 0.2s  forwards cubic-bezier(0.22,1,0.36,1); }
        .mc-btn   { opacity: 0; }
        .mc-btn.in   { animation: mcFadeUp 0.7s 0.35s forwards cubic-bezier(0.22,1,0.36,1); }
        .mc-map   { opacity: 0; }
        .mc-map.in   { animation: mcFadeUp 1.0s 0.15s forwards cubic-bezier(0.22,1,0.36,1); }

        .mc-pin { opacity: 0; }
        .mc-pin.in { animation: mcPinDrop 0.6s forwards cubic-bezier(0.34,1.56,0.64,1); }

        .mc-reg-btn {
          transition: opacity 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
        }
        .mc-reg-btn:hover {
          opacity: 0.9;
          transform: translateY(-2px);
          box-shadow: 0 8px 28px rgba(49,99,255,0.35);
        }
        .mc-reg-btn:active { transform: scale(0.97); }
        .mc-reg-btn:hover .mc-reg-arrow {
          transform: scaleY(-1) translateX(5px);
        }
        .mc-reg-arrow {
          transform: scaleY(-1);
          transition: transform 0.3s cubic-bezier(0.34,1.56,0.64,1);
          display: inline-flex;
          align-items: center;
          flex-shrink: 0;
        }
      `}</style>

      <section
        ref={sectionRef}
        style={{
          // Figma bg: light blue gradient
          background: "#e6f0fb",
          width: "100%",
          overflow: "hidden",
          position: "relative",
          // Section total height ~674px at 1109w = 60.78%
          // At 1920w scale up proportionally
          paddingBottom: "20px",
        }}
      >
        {/* ── Text block + CTA — centered, top of section ── */}
        {/* Figma: left=139px (12.54%), w=827px (74.57%), gap=48px */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "clamp(20px, 2.5vw, 48px)",
            padding: "clamp(32px, 3.33vw, 64px) clamp(20px, 4.17vw, 80px) 0",
            position: "relative",
            zIndex: 5,
          }}
        >
          {/* Heading — Figma: Playfair Display Regular 64px #022e78 */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "clamp(10px, 1.25vw, 24px)", textAlign: "center" }}>
            <h2
              className={`mc-title${visible ? " in" : ""}`}
              style={{
                fontFamily: "'Playfair Display', serif",
                fontWeight: 400,
                fontSize: "clamp(28px, 3.33vw, 64px)",
                lineHeight: "clamp(32px, 2.5vw, 48px)",
                color: "#022e78",
                margin: 0,
                textTransform: "capitalize",
              }}
            >
              {title}
            </h2>

            {/* Subtitle — Figma: Helvetica 16px rgba(2,46,120,0.61) */}
            <p
              className={`mc-sub${visible ? " in" : ""}`}
              style={{
                fontFamily: "Helvetica, Arial, sans-serif",
                fontWeight: 400,
                fontSize: "clamp(12px, 0.83vw, 16px)",
                lineHeight: "22px",
                color: "rgba(2,46,120,0.61)",
                margin: 0,
                maxWidth: "clamp(260px, 24.91vw, 478px)",
                textAlign: "center",
              }}
            >
              {description}
            </p>
          </div>

          {/* Register Now button — Figma: h=56px gradient 147deg, Inter Regular 21.333px */}
          <div className={`mc-btn${visible ? " in" : ""}`}>
            {ctaHref ? (
              <ButtonLink href={ctaHref} variant="brand" className={CTA_CLASS} style={CTA_STYLE}>
                <span>{ctaLabel}</span>
                <span className="mc-reg-arrow" aria-hidden>
                  <svg viewBox="0 0 24 25" fill="none"
                    style={{ width: "clamp(14px,1.25vw,24px)", height: "clamp(15px,1.3vw,25px)" }}>
                    <path d="M21.2578 12.9688L14.2969 19.9062L12.8672 18.5L17.4141 13.9531H4.00781V11.9609H17.4141L12.8672 7.41406L14.2969 6.00781L21.2578 12.9688Z" fill="white"/>
                  </svg>
                </span>
              </ButtonLink>
            ) : (
            <Button
            variant="brand"
              className={CTA_CLASS}
              style={CTA_STYLE}
            >
              <span>{ctaLabel}</span>
              <span className="mc-reg-arrow" aria-hidden>
                <svg viewBox="0 0 24 25" fill="none"
                  style={{ width: "clamp(14px,1.25vw,24px)", height: "clamp(15px,1.3vw,25px)" }}>
                  <path d="M21.2578 12.9688L14.2969 19.9062L12.8672 18.5L17.4141 13.9531H4.00781V11.9609H17.4141L12.8672 7.41406L14.2969 6.00781L21.2578 12.9688Z" fill="white"/>
                </svg>
              </span>
            </Button>
            )}
          </div>
        </div>

        {/* ── World map + pins ── */}
        {/* Figma map container: 1109×449px at 46% opacity positioned at top=222px */}
        {/* We make the map responsive using padding-bottom aspect-ratio trick */}
        <div
          style={{
            position: "relative",
            width: "100%",
            // Map appears below the CTA — some overlap via negative margin like Figma
            marginTop: "clamp(-20px, -1.04vw, -20px)",
            // Height: 449/1109 = 40.49% of its own width
            paddingBottom: "40.49%",
          }}
        >
          {/* World map silhouette — opacity 30% + light blue overlay */}
          <div
            className={`mc-map${visible ? " in" : ""} absolute inset-0`}
           
          >
            {/* Light blue rect overlay (mix-blend-lighten effect) */}
            <div
              className="absolute inset-0"
              style={{ mixBlendMode: "lighten", zIndex: 1 }}
            />
            {/* World map image */}
            <div className="absolute insert-0" style={{ zIndex: 10 }}>
             
            </div>
          </div>

          {/* Country pins — absolutely positioned over map */}
         <OptionalImage
                src={mapImage}
                fallback={DEFAULT_CONTENT.mapImage}
                alt={mapImageAlt}
                fill
                className="object-contain object-bottom h-[50vh]"
                sizes="100vw"
                priority={false}
              />
        </div>
      </section>
    </>
  );
}
