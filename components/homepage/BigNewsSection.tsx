"use client";

import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";
import Image, { type StaticImageData } from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";
import { Pause, Play } from "lucide-react";

/** A run of slide text; `bold` runs render as white <strong>. */
export type BigNewsTextSegment = { text: string; bold: boolean };

export type BigNewsSlide = {
  image: string | StaticImageData;
  imageAlt: string;
  title: string;
  body: BigNewsTextSegment[];
  footer: BigNewsTextSegment[];
  /** Text in the floating white card, after `cardLabel`. */
  card: string;
};

// ── Slide data (extendable for carousel) ─────────────────────────────────────
const slides: BigNewsSlide[] = [
  {
    image: "/home/northcaucasiancontract.webp",
    // Originally every slide used this alt text.
    imageAlt: "North Caucasian State Medical Academy",
    title: "A Proud Milestone at North Caucasian State Academy",
    body: [
      { text: "A proud and significant moment at ", bold: false },
      { text: "North Caucasian State Medical Academy", bold: true },
      { text: ", marked by an official meeting between the ", bold: false },
      { text: "Director of the Academy", bold: true },
      { text: " and ", bold: false },
      { text: "Dr. Shubham Kumar Saurabh", bold: true },
      { text: ", ", bold: false },
      { text: "Managing Director of Study Palace Hub", bold: true },
      { text: ", held in the esteemed presence of ", bold: false },
      { text: "Mr. Arnav Pratap Singh, 3rd Secretary, Indian Embassy in Moscow.", bold: true },
    ],
    footer: [
      { text: "Rooted in strong and long-standing ", bold: false },
      { text: "India–Russia relations", bold: true },
      { text: ", this collaboration reflects a shared vision for global education, academic excellence, and student-focused support.", bold: false },
    ],
    card: "Study Palace Hub and North Caucasian State Academy officially signed an exclusive agreement to create transparent and trusted academic pathways for Indian students pursuing medical education in Russia.",
  },
  {
    image: "/home/amurcontract.webp",
    // Originally every slide used this alt text.
    imageAlt: "North Caucasian State Medical Academy",
    title: "Study Palace Hub Becomes Official Contractor of Amur State Medical Academy",
    body: [
      { text: "A significant achievement for ", bold: false },
      { text: "Study Palace Hub", bold: true },
      { text: " as it officially becomes the ", bold: false },
      { text: "Official Contractor of Amur State Medical Academy", bold: true },
      { text: ", strengthening its commitment to providing ", bold: false },
      { text: "Indian students", bold: true },
      { text: " with reliable pathways to pursue ", bold: false },
      { text: "MBBS in Russia.", bold: true },
    ],
    footer: [
      { text: "This collaboration offers students ", bold: false },
      { text: "direct admission support", bold: true },
      { text: ", authentic university guidance, and personalized assistance throughout the admission process — ", bold: false },
      { text: "shaping future medical careers", bold: true },
      { text: " with quality education and global opportunities.", bold: false },
    ],
    card: "Study Palace Hub and Amur State Medical Academy are dedicated to helping aspiring doctors access quality medical education, global opportunities, and a strong foundation for future success.",
  },
  {
    image: "/home/uralcontract.webp",
    // Originally every slide used this alt text.
    imageAlt: "North Caucasian State Medical Academy",
    title: "Study Palace Hub – Official Contractor of Ural State Medical University",
    body: [
      { text: "A proud milestone for ", bold: false },
      { text: "Study Palace Hub", bold: true },
      { text: " as it officially becomes the ", bold: false },
      { text: "Official Contractor of Ural State Medical University", bold: true },
      { text: ", one of ", bold: false },
      { text: "Russia's leading medical institutions", bold: true },
      { text: ". This partnership strengthens opportunities for Indian students by providing ", bold: false },
      { text: "trusted guidance, direct admission support,", bold: true },
      { text: " and a transparent pathway to pursue MBBS in Russia.", bold: false },
    ],
    footer: [
      { text: "Rooted in strong ", bold: false },
      { text: "India–Russia educational ties", bold: true },
      { text: ", this partnership reflects a shared commitment to ", bold: false },
      { text: "academic excellence, student success,", bold: true },
      { text: " and global medical education.", bold: false },
    ],
    card: "Through this collaboration, students benefit from authentic university information, dedicated admission assistance, and end-to-end support throughout their medical education journey.",
  },
];

/** Original "Big News" content; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  heading: "Big News",
  /** Bold serif label at the start of the floating card. */
  cardLabel: "Exclusive Bilateral Partnership:",
  slides,
};

type BigNewsSectionProps = {
  heading?: string;
  cardLabel?: string;
  slides?: BigNewsSlide[];
};

/** Gap above the first Big News section when it directly follows the MBBS section; applied by the homepage layout. */
export const BIG_NEWS_TOP_GAP_CLASS = "mt-10 md:mt-16 lg:mt-20";

/** Each slide stays on screen for this long before the next one slides in. */
const AUTO_PLAY_INTERVAL = 5000;
/** Horizontal slide duration; it completes well inside the interval above. */
const SLIDE_TRANSITION_MS = 700;
const SLIDE_EASING = "cubic-bezier(0.22,1,0.36,1)";

export default function BigNewsSection({
  heading = DEFAULT_CONTENT.heading,
  cardLabel = DEFAULT_CONTENT.cardLabel,
  slides = DEFAULT_CONTENT.slides,
}: BigNewsSectionProps = {}) {
  const len = slides.length;

  // `index` is the slide on screen. `leaving` is the slide sliding out, and the direction it leaves in.
  // Both live in one state object so every update reads the latest index (no stale closures).
  const [position, setPosition] = useState<{ index: number; leaving: { index: number; dir: 1 | -1 } | null }>({ index: 0, leaving: null });
  const index = len > 0 ? position.index % len : 0;
  const leaving = position.leaving && len > 0 && position.leaving.index % len !== index
    ? { index: position.leaving.index % len, dir: position.leaving.dir }
    : null;

  const [visible, setVisible] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const sectionRef = useRef<HTMLElement | null>(null);
  const touchStart = useRef({ x: 0, y: 0 });

  // Browser-only state is read after mount, never during render, so server and client markup match.
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMedia = () => setReducedMotion(motion.matches);
    const sizeObserver = new ResizeObserver(([entry]) => setIsMobile(entry.contentRect.width < 1024));
    if (sectionRef.current) sizeObserver.observe(sectionRef.current);
    const syncVisibility = () => setPageVisible(!document.hidden);
    syncMedia();
    syncVisibility();
    motion.addEventListener("change", syncMedia);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      motion.removeEventListener("change", syncMedia);
      sizeObserver.disconnect();
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } },
      { threshold: 0, rootMargin: "0px 0px -50px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const step = useCallback((dir: 1 | -1) => {
    if (len <= 1) return;
    setPosition((p) => {
      const current = p.index % len;
      return { index: (current + dir + len) % len, leaving: { index: current, dir } };
    });
  }, [len]);

  // Once the slide has left, drop the leaving marker so that slide rests off-screen.
  useEffect(() => {
    if (!position.leaving) return;
    const timer = window.setTimeout(() => setPosition((p) => ({ ...p, leaving: null })), SLIDE_TRANSITION_MS + 50);
    return () => window.clearTimeout(timer);
  }, [position]);

  // One interval at a time. It restarts whenever the shown slide changes, so every slide gets the full interval.
  // Hover and focus do not pause playback; only an explicit pause (button or tap), a hidden tab or reduced motion do.
  const running = visible && pageVisible && !reducedMotion && !userPaused && len > 1;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => step(1), AUTO_PLAY_INTERVAL);
    return () => window.clearInterval(id);
  }, [running, index, step]);

  const handleTouchStart = (event: TouchEvent<HTMLElement>) => {
    touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  };
  const handleTouchEnd = (event: TouchEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    const dx = touchStart.current.x - event.changedTouches[0].clientX;
    const dy = touchStart.current.y - event.changedTouches[0].clientY;
    // A tap (no movement) toggles the slideshow: a touch-screen pause that needs no visible control.
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) { setUserPaused((paused) => !paused); return; }
    // Horizontal swipe only on the stacked layout; vertical page scrolling is preserved.
    if (isMobile && Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40 && !position.leaving) step(dx > 0 ? 1 : -1);
  };

  if (len === 0) return null;

  // Every slide is a full-width panel stacked in one grid cell. The active panel rests at 0%; the slide that
  // just left slides out to the side it left by; the rest wait off-screen on the side the next slide enters from.
  const slideTransform = (i: number) => {
    if (i === index) return "translate3d(0,0,0)";
    if (leaving && i === leaving.index) return `translate3d(${-leaving.dir * 100}%,0,0)`;
    return "translate3d(100%,0,0)";
  };
  // Only the entering and leaving slides animate; resting slides jump silently out of view.
  const slideTransition = (i: number) => {
    const moving = i === index || (leaving !== null && i === leaving.index);
    return reducedMotion || !moving ? "none" : `transform ${SLIDE_TRANSITION_MS}ms ${SLIDE_EASING}`;
  };

  return (
    <>
      <style>{`
        @keyframes bnSlideInLeft {
          0%   { opacity: 0; transform: translateX(-48px); }
          100% { opacity: 1; transform: translateX(0); }
        }
        @keyframes bnSlideInRight {
          0%   { opacity: 0; transform: translateX(48px); }
          100% { opacity: 1; transform: translateX(0); }
        }
        @keyframes bnCardFloat {
          0%, 100% { transform: translateY(0); }
          50%       { transform: translateY(-6px); }
        }

        .bn-left.visible {
          animation: bnSlideInLeft 0.9s cubic-bezier(0.22,1,0.36,1) forwards;
        }
        .bn-right.visible {
          animation: bnSlideInRight 0.9s 0.15s cubic-bezier(0.22,1,0.36,1) forwards;
        }
        .bn-left, .bn-right { opacity: 0; }

        .bn-card-float { animation: bnCardFloat 5s ease-in-out infinite; }

        .bn-photo-backdrop { filter: blur(24px) saturate(1.1); transform: scale(1.12); opacity: 0.85; }

        /* Keyboard pause control: hidden until it receives keyboard focus, so no visible control is shown. */
        .bn-pause-focus {
          position: absolute !important;
          bottom: clamp(12px, 2vw, 16px) !important;
          left: 50% !important;
          transform: translateX(-50%) !important;
          opacity: 0 !important;
          pointer-events: none !important;
          transition: opacity 0.2s ease !important;
          width: clamp(40px, 5vw, 48px) !important;
          height: clamp(40px, 5vw, 48px) !important;
          border-radius: 50% !important;
          background: rgba(255,255,255,0.2) !important;
          border: 1px solid rgba(255,255,255,0.45) !important;
          color: #fff !important;
          padding: 0 !important;
          font-size: 14px !important;
          line-height: 1 !important;
          z-index: 30 !important;
        }
        .bn-pause-focus:focus-visible {
          opacity: 1 !important;
          pointer-events: auto !important;
          outline: 2px solid #fff !important;
          outline-offset: 2px !important;
        }
        /* Figma desktop layout (two columns, floating card over the photo edge) from 1024px of section width. */
        @container (min-width: 1024px) {
          .bn-card-float { width: 39.4cqw; max-width: none; margin-left: -9.9cqw; }
        }
        .bn-card-float { max-width: 760px; }
        .bn-nav {
          position: absolute;
          right: clamp(18px, 2.7vw, 40px);
          bottom: clamp(12px, 1.5vw, 24px);
          z-index: 30;
          display: flex;
          gap: clamp(12px, 1.6vw, 24px);
        }
        .bn-nav-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 4px;
          background: transparent;
          border: 0;
          color: #fff;
          font-family: 'Lexend', sans-serif;
          font-size: 12px;
          font-weight: 500;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          opacity: 0.85;
          cursor: pointer;
        }
        .bn-nav-btn:hover { opacity: 1; }
        .bn-nav-btn:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
        .bn-nav-btn:disabled { opacity: 0.4; cursor: default; }
        /* Desktop: the quote marks are decorative only and not in the Figma card, so they stay hidden. */
        @container (min-width: 1024px) {
          .bn-quote { display: none; }
        }
        /* Stacked (mobile/tablet) order from the Figma mobile reference: label, photo, title, description, card,
           supporting text, Previous/Next. The wrappers become flow-less so each part can be ordered on its own. */
        @container (max-width: 1023px) {
          .bn-panel {
            flex-direction: column;
            gap: clamp(20px, 4vw, 28px);
            padding: clamp(18px, 2.1vw, 28px) clamp(16px, 4.2vw, 24px) 64px;
            text-align: left;
          }
          .bn-right, .bn-content, .bn-content > div { display: contents; }
          .bn-content > div > h2 { order: 0; }
          .bn-left { order: 1; width: 100% !important; height: auto; aspect-ratio: 16 / 10; border-radius: 16px; }
          .bn-content > div > div { order: 2; }
          .bn-card-float { order: 3; }
          .bn-footer { order: 4; }
          .bn-heading {
            font-family: 'Lexend', sans-serif !important;
            font-size: 13px !important;
            line-height: 18px !important;
            font-weight: 600 !important;
            letter-spacing: 0.14em;
            text-transform: uppercase;
          }
          .bn-content h3, .bn-content p, .bn-footer { max-width: none !important; }
          .bn-card-text { padding: 44px 20px 40px !important; }
          .bn-card-text p { text-align: left !important; }
          /* Stacked card: normal flow, centred to the content width (max 760px). */
          .bn-card-float { margin-inline: auto; }
          .bn-quote { opacity: 1 !important; }
          .bn-quote-open { top: 12px !important; left: 14px !important; width: 40px !important; height: 28px !important; }
          .bn-quote-close { right: 14px !important; bottom: 12px !important; width: 40px !important; height: 28px !important; }
          .bn-nav { left: clamp(16px, 4.2vw, 24px); right: clamp(16px, 4.2vw, 24px); bottom: 14px; justify-content: space-between; }
        }
        @media (prefers-reduced-motion: reduce) {
          .bn-left.visible, .bn-right.visible, .bn-card-float { animation: none; opacity: 1; }
        }
      `}</style>

      <section
        ref={sectionRef}
        aria-roledescription="carousel"
        aria-label={heading}
        className="bn-section relative w-full overflow-hidden grid"
        style={{
          // Figma: 940px tall at 1920w = 48.96vw
          containerType: "inline-size",
          minHeight: "clamp(480px, 48.96vw, 940px)",
          gridTemplateColumns: "minmax(0, 1fr)",
          background: "linear-gradient(125deg, #00923F 12.7%, #3163FF 87.2%)",
          fontFamily: "'Inter', sans-serif",
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {slides.map((slide, i) => {
          const active = i === index;
          return (
            <div
              key={i}
              className="bn-panel flex"
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${len}`}
              aria-hidden={!active}
              inert={!active}
              style={{
                gridArea: "1 / 1",
                position: "relative",
                minWidth: 0,
                transform: slideTransform(i),
                transition: slideTransition(i),
                willChange: "transform",
              }}
            >
              {/* ── LEFT: Photo column (948/1920 = 49.375%) ── */}
              <div
                className={`bn-left${visible ? " visible" : ""} relative shrink-0 overflow-hidden`}
                style={{ width: "49.375%" }}
              >
                <div className="bn-photo absolute inset-0">
                  {/* Backdrop: the same photo, blurred and cover-fitted, fills whatever the contained photo leaves
                      empty when the column's aspect differs from the photo's (any laptop width, any CMS image),
                      so no gradient/white band appears and the photo itself is never cropped. Same URL and sizes
                      as the photo below, so the browser fetches it once. */}
                  <OptionalImage
                    src={slide.image}
                    alt=""
                    aria-hidden
                    fill
                    className="bn-photo-backdrop object-cover object-center"
                    sizes="(max-width: 1279px) 100vw, 50vw"
                  />
                  {/* No fallback: a blank photo shows the gradient rather than another event's photo */}
                  <OptionalImage
                    src={slide.image}
                    alt={slide.imageAlt}
                    fill
                    className="object-contain object-center"
                    sizes="(max-width: 1279px) 100vw, 50vw"
                    preload
                  />
                </div>
                {/* Subtle right-edge blend into gradient */}
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ background: "linear-gradient(to right, transparent 70%, rgba(0,80,40,0.18) 100%)" }}
                />
              </div>

              {/* ── RIGHT: Content column (972/1920 = 50.625%) ── */}
              <div
                className={`bn-right${visible ? " visible" : ""} relative flex min-w-0 flex-1 flex-col gap-[clamp(24px,2.5vw,48px)] px-[clamp(18px,1.67vw,32px)] pt-[clamp(16px,2.55vw,24px)] pb-16 [overflow-wrap:anywhere]`}
              >
                {/* ── Top content block: Big News + title + body ── */}
                <div className="bn-content">
                  <div>
                    {/* "Big News" DM Serif heading */}
                    <h2
                      className="bn-heading"
                      style={{
                        fontFamily: "'DM Serif Display', serif",
                        fontWeight: 400,
                        fontSize: "clamp(32px, 3.33vw, 64px)",
                        lineHeight: "clamp(48px, 5vw, 96px)",
                        color: "white",
                        margin: 0,
                      }}
                    >
                      {heading}
                    </h2>

                    {/* Article title + body — gap: 12px */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "clamp(8px, 0.63vw, 12px)" }}>
                      <h3
                        style={{
                          fontFamily: "'Inter', sans-serif",
                          fontWeight: 800,
                          fontSize: "clamp(16px, 1.67vw, 32px)",
                          lineHeight: "clamp(24px, 2.5vw, 48px)",
                          color: "white",
                          margin: 0,
                          maxWidth: "clamp(300px, 39.01vw, 749px)",
                        }}
                      >
                        {slide.title}
                      </h3>

                      <p
                        style={{
                          fontFamily: "'Lexend', sans-serif",
                          fontWeight: 300,
                          fontSize: "clamp(1rem, 0.94vw, 18px)",
                          lineHeight: "27px",
                          color: "#bacbff",
                          margin: 0,
                          maxWidth: "clamp(300px, 39.01vw, 749px)",
                        }}
                      >
                        {(slide.body ?? []).map((seg, segIndex) =>
                          seg.bold
                            ? <strong key={segIndex} style={{ fontFamily: "'Lexend', sans-serif", fontWeight: 600, color: "white" }}>{seg.text}</strong>
                            : <span key={segIndex}>{seg.text}</span>
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Content-sized card never covers the story or photo. */}
                <div
                  className="bn-card-float relative w-full shrink-0 bg-white overflow-hidden"
                  style={{
                    minHeight: "clamp(120px, 16.09vw, 309px)",
                    borderRadius: "clamp(12px, 1.25vw, 24px)",
                    boxShadow: "0 8px 40px rgba(0,0,0,0.12), 0 32px 80px rgba(29,78,216,0.12)",
                    opacity: visible ? 1 : 0,
                    transform: visible ? "translateY(0) scale(1)" : "translateY(32px) scale(0.97)",
                    transition: "opacity 0.9s ease 0.5s, transform 0.9s cubic-bezier(0.34,1.56,0.64,1) 0.5s",
                    zIndex: 20,
                  }}
                >
                  {/* Opening quote mark — top-left, partially outside card (Figma: top=-89px) */}
                  <div
                    className="absolute pointer-events-none bn-quote bn-quote-open"
                    style={{
                      left: "clamp(6px, 0.54vw, 10px)",
                      top: "clamp(-36px, -4.65vw, -89px)",
                      width: "clamp(46px, 5.86vw, 112px)",
                      height: "clamp(32px, 4.01vw, 77px)",
                      opacity: 0.18,
                    }}
                    aria-hidden
                  >
                    <Image
                      src="/home/bignews-quote-open.svg"
                      alt=""
                      fill
                      className="object-contain"
                      sizes="112px"
                    />
                  </div>

                  {/* Closing quote mark — bottom-right, partially outside (Figma: rotate-180) */}
                  <div
                    className="absolute pointer-events-none bn-quote bn-quote-close"
                    style={{
                      right: "clamp(-14px, -0.73vw, -14px)",
                      bottom: "clamp(-24px, -1.25vw, -24px)",
                      width: "clamp(46px, 5.86vw, 112px)",
                      height: "clamp(32px, 4.01vw, 77px)",
                      transform: "rotate(180deg)",
                      opacity: 0.18,
                    }}
                    aria-hidden
                  >
                    <Image
                      src="/home/bignews-quote-close.svg"
                      alt=""
                      fill
                      className="object-contain"
                      sizes="112px"
                    />
                  </div>

                  {/* Card text — centred vertically */}
                  <div
                    className="bn-card-text relative flex min-h-[inherit] items-center justify-center"
                    style={{ padding: "clamp(16px,2.08vw,40px) clamp(20px,5.9vw,72px)" }}
                  >
                    <p
                      style={{
                        fontFamily: "'Lexend', sans-serif",
                        fontSize: "clamp(1rem, 0.94vw, 18px)",
                        lineHeight: "1.5",
                        color: "#79859b",
                        textAlign: "left",
                        margin: 0,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: "'DM Serif Display', serif",
                          fontWeight: 400,
                          fontSize: "clamp(13px, 1.25vw, 24px)",
                          lineHeight: "clamp(22px, 1.88vw, 36px)",
                          color: "#0028a5",
                        }}
                      >
                        {cardLabel}
                      </span>{" "}
                      {slide.card}
                    </p>
                  </div>
                </div>

                {/* Closing paragraph follows the card, including long CMS copy. */}
                <div
                  className="bn-footer"
                  style={{
                    maxWidth: "clamp(300px, 39.01vw, 749px)",
                    opacity: visible ? 1 : 0,
                    transform: visible ? "translateY(0)" : "translateY(16px)",
                    transition: "opacity 0.7s ease 0.6s, transform 0.7s ease 0.6s",
                  }}
                >
                  <p
                    style={{
                      fontFamily: "'Lexend', sans-serif",
                      fontWeight: 300,
                      fontSize: "clamp(1rem, 0.94vw, 18px)",
                      lineHeight: "27px",
                      color: "#bacbff",
                      margin: 0,
                    }}
                  >
                    {(slide.footer ?? []).map((seg, segIndex) =>
                      seg.bold
                        ? <strong key={segIndex} style={{ fontFamily: "'Lexend', sans-serif", fontWeight: 600, color: "white" }}>{seg.text}</strong>
                        : <span key={segIndex}>{seg.text}</span>
                    )}
                  </p>
                </div>
              </div>
            </div>
          );
        })}

        {/* Previous / Next: the same step the auto-advance and swipe use. Nothing is changed in the slide content. */}
        <div className="bn-nav">
          <button type="button" className="bn-nav-btn" onClick={() => step(-1)} disabled={len <= 1} aria-label="Previous slide">
            <span aria-hidden="true">‹</span> Previous
          </button>
          <button type="button" className="bn-nav-btn" onClick={() => step(1)} disabled={len <= 1} aria-label="Next slide">
            Next <span aria-hidden="true">›</span>
          </button>
        </div>

        {/* Keyboard pause control: appears only when it receives keyboard focus. */}
        <button
          type="button"
          className="bn-pause-focus"
          onClick={() => setUserPaused((paused) => !paused)}
          aria-label={userPaused ? "Resume slideshow" : "Pause slideshow"}
          title={userPaused ? "Resume slideshow" : "Pause slideshow"}
        >
          {userPaused ? (
            <Play size={14} stroke="white" strokeWidth={2.5} />
          ) : (
            <Pause size={14} stroke="white" strokeWidth={2.5} />
          )}
        </button>
      </section>
    </>
  );
}
