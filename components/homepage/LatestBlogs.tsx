"use client";

import { useState, useRef, useEffect } from "react";
import Image from "next/image";
import { Button, ButtonLink } from "@/components/ui/Button";
import OptionalImage from "@/components/ui/OptionalImage";
import type { LatestBlogCard } from "@/lib/cms/blogs/latest";

// Editable content (CMS). The slides are the newest published Blogs, read from the Blog CMS on the server
// (lib/cms/blogs/latest.ts); nothing here is demo content. `count` is how many are shown (1–12).
export const DEFAULT_CONTENT = {
  eyebrow: "Insights & Updates",
  title: "Our Latest Blogs",
  subtitle: "Building trust through experience, expertise, and results",
  readMoreLabel: "Read Full Story",
  count: 6,
};

type LatestBlogsProps = {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  readMoreLabel?: string;
  count?: number;
  /** Published Blogs from the server. `undefined` = editor preview (placeholder); `[]` = no published Blogs (hidden). */
  posts?: LatestBlogCard[];
};

const READ_MORE_CLASS = "inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium text-sm text-white transition-all duration-300 shadow-md hover:shadow-lg hover:shadow-emerald-600/20 hover:-translate-y-0.5 cursor-pointer";
const READ_MORE_STYLE = {
  background: "linear-gradient(90deg, #00923F 0%, #1e50d8 100%)",
  fontFamily: "'Inter', sans-serif",
};

function ReadMoreArrow() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M12 5l7 7-7 7" />
    </svg>
  );
}

export default function LatestBlogs({
  eyebrow = DEFAULT_CONTENT.eyebrow,
  title = DEFAULT_CONTENT.title,
  subtitle = DEFAULT_CONTENT.subtitle,
  readMoreLabel = DEFAULT_CONTENT.readMoreLabel,
  count = DEFAULT_CONTENT.count,
  posts,
}: LatestBlogsProps = {}) {
  const [current, setCurrent] = useState(0);
  const [animating, setAnimating] = useState(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);
  const slides = posts?.slice(0, Math.min(12, Math.max(1, Math.round(count)))) ?? [];
  const len = slides.length;

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } },
      { threshold: 0, rootMargin: "0px 0px -60px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const goTo = (target: (c: number) => number) => {
    if (animating || len === 0) return;
    setAnimating(true);
    setTimeout(() => {
      setCurrent((c) => ((target(c) % len) + len) % len);
      setAnimating(false);
    }, 560);
  };
  const navigate = (direction: "next" | "prev") => goTo((c) => (direction === "next" ? c + 1 : c - 1));

  // Touch swipe: a mostly-horizontal touch/pen drag of ≥40px changes slide. `touch-action: pan-y` on the
  // viewport leaves vertical page scrolling to the browser; the click that follows a swipe is swallowed so a
  // swipe that starts on a card link does not open it. Mouse input keeps the arrows/dots (no drag-to-select change).
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiped = useRef(false);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") return;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    swiped.current = false;
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      swiped.current = true;
      navigate(dx < 0 ? "next" : "prev");
    }
  };
  const onClickCapture = (e: React.MouseEvent) => {
    if (!swiped.current) return;
    swiped.current = false;
    e.preventDefault();
    e.stopPropagation();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); navigate("prev"); }
    else if (e.key === "ArrowRight") { e.preventDefault(); navigate("next"); }
  };

  // Editor preview: no live data is read in the editor, so a placeholder states what the section will show.
  if (posts === undefined) {
    return <section aria-label="Latest Blogs (editor preview)" className="bg-[#f4faf6] px-6 py-16 text-center">
      <p className="text-sm font-semibold uppercase tracking-wider text-emerald-800">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-bold text-[#0d1b2e]">{title}</h2>
      <p className="mx-auto mt-4 max-w-xl text-sm leading-6 text-slate-600">The newest {Math.min(12, Math.max(1, Math.round(count)))} published Blogs appear here automatically on the public homepage. Articles are managed in the Blog CMS, not in this section.</p>
    </section>;
  }
  // No published Blogs: the section is hidden rather than showing empty or demo slides.
  if (slides.length === 0) return null;

  return (
    <>
      <style>{`
        @keyframes lbFadeUp {
          0%   { opacity: 0; transform: translateY(20px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .lb-heading { opacity: 0; }
        .lb-heading.in { animation: lbFadeUp 0.8s 0.05s forwards cubic-bezier(0.22,1,0.36,1); }
        .lb-sub     { opacity: 0; }
        .lb-sub.in     { animation: lbFadeUp 0.7s 0.18s forwards cubic-bezier(0.22,1,0.36,1); }

        .lb-track {
          display: flex;
          will-change: transform;
          transition: transform 0.55s cubic-bezier(0.25, 0.46, 0.45, 0.94);
        }

        .lb-nav-btn {
          transition: transform 0.2s ease, box-shadow 0.2s ease;
        }
        .lb-nav-btn:hover {
          transform: scale(1.1) translateY(-50%);
          box-shadow: 0 0 25px rgba(0,240,255,0.6);
        }
        .lb-nav-btn:active { transform: scale(0.95) translateY(-50%); }

        @container (max-width: 767px) {
          .lb-image {
            min-height: clamp(150px, 40vh, 240px) !important;
          }
          .lb-content {
            padding: clamp(12px, 3vw, 16px) !important;
            gap: clamp(8px, 2vw, 10px) !important;
          }
        }
      `}</style>

      <section
        ref={sectionRef}
        className="relative bg-[#f4faf6] text-[#0d1b2e] py-16 md:py-24 overflow-hidden"
      >
        {/* Soft background ambient glow */}
        <div className="absolute inset-0 pointer-events-none opacity-40">
          <div
            className="absolute top-0 right-0 w-137.5 h-137.5 rounded-full blur-3xl"
            style={{
              background: "radial-gradient(circle, rgba(167, 243, 208, 0.5) 0%, rgba(255, 255, 255, 0) 70%)",
            }}
          />
          <div
            className="absolute bottom-0 left-0 w-112.5 h-112.5 rounded-full blur-3xl"
            style={{
              background: "radial-gradient(circle, rgba(191, 219, 254, 0.45) 0%, rgba(255, 255, 255, 0) 70%)",
            }}
          />
        </div>

        {/* ── Header — centred ── */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "clamp(6px,0.63vw,12px)",
            marginBottom: "clamp(24px,2.5vw,48px)",
            padding: "0 clamp(20px,4.17vw,80px)",
          }}
        >
          <p
            className="text-brand-green font-semibold tracking-[0.85px] uppercase"
            style={{
              fontFamily: "'Lexend', sans-serif",
              fontSize: "clamp(12px, 0.83vw, 14px)",
              margin: 0,
            }}
          >
            {eyebrow}
          </p>

          <h2
            className={`lb-heading${visible ? " in" : ""} font-bold text-center bg-linear-to-r from-brand-green via-[#028a3e] to-[#1e50d8] bg-clip-text text-transparent`}
            style={{
              fontFamily: "'Poppins', sans-serif",
              fontSize: "clamp(28px,3.33vw,52px)",
              lineHeight: "clamp(34px,3.6vw,60px)",
              margin: 0,
            }}
          >
            {title}
          </h2>

          <p
            className={`lb-sub${visible ? " in" : ""} text-center font-normal text-[#5b6e77]`}
            style={{
              fontFamily: "'Lexend', sans-serif",
              fontSize: "clamp(13px,0.94vw,17px)",
              lineHeight: "26px",
              margin: 0,
            }}
          >
            {subtitle}
          </p>
        </div>

        {/* ── Carousel area ── */}
        <div
          className="relative w-full max-w-350 mx-auto px-4 sm:px-6 lg:px-8"
          role="region"
          aria-roledescription="carousel"
          aria-label={title}
          onKeyDown={onKeyDown}
        >
          {/* Main Card Viewport */}
          <div
            className="relative overflow-hidden rounded-2xl md:rounded-3xl shadow-xl border border-[#e2ece6] bg-white touch-pan-y"
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => { swipe.current = null; }}
            onClickCapture={onClickCapture}
          >
            <div
              className="flex transition-transform duration-700 ease-[cubic-bezier(0.25,1,0.5,1)] motion-reduce:transition-none"
              style={{ transform: `translateX(-${current * 100}%)` }}
            >
              {slides.map((blog, i) => {
                const isActive = i === current;
                return (
                  <div
                    key={i}
                    className="w-full shrink-0 flex flex-col md:flex-row items-stretch"
                    role="group"
                    aria-roledescription="slide"
                    aria-label={`${i + 1} of ${len}`}
                    aria-hidden={!isActive}
                    inert={!isActive}
                  >
                    {/* Left: image */}
                    <div className="lb-image w-full md:w-[48%] relative min-h-[clamp(150px,40vh,240px)] md:min-h-110 overflow-hidden bg-slate-100">
                      <OptionalImage
                        src={blog.image}
                        alt={blog.title ?? ""}
                        fill
                        className="object-cover object-center transition-transform duration-700 hover:scale-105"
                        sizes="(max-width: 768px) 100vw, 50vw"
                        priority={isActive}
                      />
                      <div className="absolute inset-0 bg-linear-to-t md:bg-linear-to-r from-black/20 via-transparent to-transparent" />
                    </div>

                    {/* Right: content */}
                    <div className="lb-content flex-1 flex flex-col justify-center p-6 sm:p-10 lg:p-14 gap-4 md:gap-6 bg-white">
                      {/* Category badge */}
                      <div className="inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full bg-[#e8f7ee] border border-[#b8e6cb]">
                        <div className="w-4 h-4 relative shrink-0">
                          <Image src="/home/blog-book-icon.svg" alt="" fill className="object-contain" />
                        </div>
                        <span
                          className="uppercase font-semibold tracking-wider text-brand-green"
                          style={{
                            fontFamily: "'Lexend', sans-serif",
                            fontSize: "12px",
                            lineHeight: 1.4,
                          }}
                        >
                          {blog.category}
                        </span>
                      </div>

                      {/* Title */}
                      <h3
                        className="text-[#0e1f33] font-bold hover:text-brand-green transition-colors cursor-pointer"
                        style={{
                          fontFamily: "'Poppins', sans-serif",
                          fontSize: "clamp(20px, 2.2vw, 36px)",
                          lineHeight: "1.25",
                          margin: 0,
                        }}
                      >
                        {blog.title}
                      </h3>

                      {/* Description */}
                      <p
                        className="text-[#55697a] font-normal"
                        style={{
                          fontFamily: "'Inter', sans-serif",
                          fontSize: "clamp(13px, 1vw, 16px)",
                          lineHeight: "1.65",
                          margin: 0,
                        }}
                      >
                        {blog.description}
                      </p>

                      {/* Read More button */}
                      <div className="pt-2">
                        {blog.href ? (
                          <ButtonLink
                            href={blog.href}
                            variant="brand"
                            className={READ_MORE_CLASS}
                            style={READ_MORE_STYLE}
                          >
                            <span>{readMoreLabel}</span>
                            <ReadMoreArrow />
                          </ButtonLink>
                        ) : (
                          <Button
                            variant="brand"
                            className={READ_MORE_CLASS}
                            style={READ_MORE_STYLE}
                          >
                            <span>{readMoreLabel}</span>
                            <ReadMoreArrow />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Carousel navigation arrows inside container */}
            <Button variant="unstyled"
              size="icon"
              onClick={() => navigate("prev")}
              aria-label="Previous blog"
              className="absolute left-3 md:left-5 top-1/2 -translate-y-1/2 size-10 md:size-12 rounded-full bg-white/95 hover:bg-white text-slate-700 hover:text-brand-green border border-[#d6e4dc] flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 cursor-pointer z-20"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </Button>

            <Button variant="brand"
              size="icon"
              onClick={() => navigate("next")}
              aria-label="Next blog"
              className="absolute right-3 md:right-5 top-1/2 -translate-y-1/2 size-10 md:size-12 rounded-full bg-linear-to-r from-brand-green to-[#1e50d8] hover:opacity-95 text-white flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 cursor-pointer z-20"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </Button>
          </div>

          {/* ── Dot indicators ── */}
          <div className="flex justify-center items-center mt-6">
            {slides.map((_, i) => (
              <Button variant="unstyled"
                size="icon"
                key={i}
                onClick={() => { if (i !== current) goTo(() => i); }}
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === current ? "true" : undefined}
                className="flex h-6 w-auto items-center justify-center cursor-pointer border-0 px-[5px] py-0 shadow-none min-w-0 bg-transparent"
              >
                {/* The visible dot keeps its size and 10px spacing; the button around it is a larger touch target. */}
                <span
                  aria-hidden
                  className="block h-2.5 rounded-full transition-all duration-300"
                  style={{
                    width: i === current ? 32 : 10,
                    backgroundColor: i === current ? "#00923F" : "#cbd5e1",
                  }}
                />
              </Button>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
