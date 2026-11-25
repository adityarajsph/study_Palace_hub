"use client";

import { useEffect, useState } from "react";
import OptionalImage from "@/components/ui/OptionalImage";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  DEFAULT_WEB_STORY_ROWS,
  visibleStories,
  type WebStoryRow,
} from "@/components/web-stories/WebStoriesCarousel";

/** Original content; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  /** The stories (also fed to the carousel below it on /web-stories). */
  stories: DEFAULT_WEB_STORY_ROWS,
  regionLabel: "Web stories viewer",
  prevLabel: "Previous story",
  nextLabel: "Next story",
  /** Screen-reader prefix of each list button ("Show story: <title>"). */
  showStoryLabel: "Show story:",
  /** Small logo on every list item (decorative). */
  logoImage: "/study_ph_logo.png",
};

export type WebStoriesViewerProps = {
  stories?: WebStoryRow[];
  regionLabel?: string;
  prevLabel?: string;
  nextLabel?: string;
  showStoryLabel?: string;
  logoImage?: string;
};

// ── Autoplay timing ──────────────────────────────────────────────────────────
const DURATION_MS = 7000; // one story is shown for 7 s
const TICK_MS = 100;
const PROGRESS_STEP = (TICK_MS / DURATION_MS) * 100;

/**
 * Story tray + viewer (above the carousel on /web-stories):
 * left column — scrollable list of stories, the selected one highlighted with
 * the brand gradient; right column — the selected story as a full-bleed image
 * with segmented progress bars on top and prev/next arrows at the bottom.
 */
export default function WebStoriesViewer({
  stories = DEFAULT_CONTENT.stories,
  regionLabel = DEFAULT_CONTENT.regionLabel,
  prevLabel = DEFAULT_CONTENT.prevLabel,
  nextLabel = DEFAULT_CONTENT.nextLabel,
  showStoryLabel = DEFAULT_CONTENT.showStoryLabel,
  logoImage = DEFAULT_CONTENT.logoImage,
}: WebStoriesViewerProps = {}) {
  const shown = visibleStories(stories);
  const [selected, setActive] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);

  const total = shown.length;
  // Stay on a real story when the list is shorter than the remembered position.
  const active = total ? Math.min(selected, total - 1) : 0;

  // Restart the progress whenever the story changes
  useEffect(() => {
    const frame = requestAnimationFrame(() => setProgress(0));
    return () => cancelAnimationFrame(frame);
  }, [active]);

  // Advance the progress bar only while not paused / not mid-transition
  useEffect(() => {
    if (paused) return;
    const interval = setInterval(
      () => setProgress(p => Math.min(100, p + PROGRESS_STEP)),
      TICK_MS,
    );
    return () => clearInterval(interval);
  }, [paused, active]);

  // Story done → auto-advance to the next one (wraps around)
  useEffect(() => {
    if (progress < 100 || total === 0) return;
    const frame = requestAnimationFrame(() => setActive(a => (Math.min(a, total - 1) + 1) % total));
    return () => cancelAnimationFrame(frame);
  }, [progress, total]);

  const step = (dir: 1 | -1) =>
    setActive(a => (((Math.min(a, total - 1) + dir) % total) + total) % total);

  if (total === 0) return null;

  const { story, key: storyKey, fallbackImage } = shown[active];
const buttonStyles=`flex size-10 items-center justify-center 
                rounded-full border border-white/15 bg-[#0a1c44]/5
                text-white backdrop-blur-sm transition-all duration-200
                  hover:bg-[#0a1c44] hover:scale-105 active:scale-95 cursor-pointer`;
  return (
    <section
      className=" p-3 sm:p-9 lg:p-12"
      style={{ background: "linear-gradient(160deg, #021028 0%, #0a2250 100%)" }}
      aria-label={regionLabel}
    >
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 lg:gap-6">
        {/* ── Story viewer (first on mobile; moved to the right on desktop) ── */}
        <div
          className="order-1 lg:order-2 lg:col-span-3 relative rounded-2xl overflow-hidden bg-[#021028]"
          style={{ height: "clamp(380px, 52vw, 520px)" }}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          {/* Segmented progress bars — one per story */}
          <div className="absolute inset-x-0 top-0 z-20 flex gap-1.5 p-3" aria-hidden>
            {shown.map(({ key }, i) => (
              <div key={key} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full bg-white"
                  style={{ width: i < active ? "100%" : i === active ? `${progress}%` : "0%" }}
                />
              </div>
            ))}
          </div>

          <OptionalImage
            key={storyKey}
            src={story.image}
            fallback={fallbackImage}
            alt={story.title}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 58vw"
            className="object-cover object-center"
          />

          {/* Prev / Next */}
          <div className="absolute bottom-4 right-4 z-20 flex gap-3">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label={prevLabel}
                className={buttonStyles}
            >
              <ChevronLeft size={18} strokeWidth={2.4} />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label={nextLabel}
              className={buttonStyles}
            >
              <ChevronRight size={18} strokeWidth={2.4} />
            </button>
          </div>
        </div>

        {/* ── Story tray (list) ── */}
        <div className="order-2 lg:order-1 lg:col-span-2 rounded-2xl bg-white p-2.5 sm:p-3">
          <ul className="wsv-list flex max-h-[clamp(340px,46vw,480px)] flex-col gap-2.5 overflow-y-auto pr-1" role="list">
            {shown.map(({ story: s, key }, i) => {
              const isActive = i === active;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => setActive(i)}
                    aria-current={isActive}
                    aria-label={`${showStoryLabel} ${s.title}`}
                    className={cn(
                      "w-full rounded-xl p-3 text-left transition-all duration-300 cursor-pointer",
                      isActive
                        ? "text-white shadow-md"
                        : "border border-gray-200 bg-white hover:border-[#b8e6cb] hover:bg-[#f4fbf7]",
                    )}
                    style={isActive ? { backgroundImage: "linear-gradient(135deg, #00923F 0%, #3163FF 100%)" } : undefined}
                  >
                    <span className="mb-1.5 flex items-center justify-between gap-2">
                      <OptionalImage
                        src={logoImage}
                        fallback={DEFAULT_CONTENT.logoImage}
                        alt=""
                        width={26}
                        height={26}
                        className="rounded-full bg-white object-contain"
                      />
                      <span
                        className="text-[11.5px] font-medium"
                        style={{ fontFamily: "'Inter', sans-serif", color: isActive ? "rgba(255,255,255,0.85)" : "#8a9aa5" }}
                      >
                        {s.date}
                      </span>
                    </span>

                    <span
                      className="block font-semibold"
                      style={{
                        fontFamily: "'Poppins', sans-serif",
                        fontSize: "clamp(13.5px, 1.15vw, 15.5px)",
                        lineHeight: 1.4,
                        color: isActive ? "#fff" : "#2056d2",
                      }}
                    >
                      {s.title}
                    </span>

                    <span
                      className="mt-1.5 block text-[12.5px] leading-[1.55]"
                      style={{ fontFamily: "'Inter', sans-serif", color: isActive ? "rgba(255,255,255,0.88)" : "#5b6e77" }}
                    >
                      {s.description}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Scrollbar for the tray: thin bar on desktop, hidden on mobile (same treatment as the page) */}
      <style>{`
        .wsv-list {
          scrollbar-width: thin;
          scrollbar-color: rgba(49,99,255,0.22) transparent;
        }
        .wsv-list::-webkit-scrollbar       { width:3px; }
        .wsv-list::-webkit-scrollbar-track { background:transparent; }
        .wsv-list::-webkit-scrollbar-thumb { background:rgba(49,99,255,0.22); border-radius:99px; }
        @media (max-width: 767px) {
          .wsv-list { scrollbar-width: none; -ms-overflow-style: none; }
          .wsv-list::-webkit-scrollbar { width:0; height:0; display:none; }
        }
      `}</style>
    </section>
  );
}
