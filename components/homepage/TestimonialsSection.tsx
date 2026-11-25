"use client";

import CoordinatedVideoFrame from "@/components/ui/CoordinatedVideoFrame";
import ThreeDCarousel from "@/components/ui/threeDCarousel";
import { pauseYouTubeFrame, playbackRuntime, toggleYouTubeFrame } from "@/lib/video-playback";
import { parseYouTube, youTubeEmbedUrl } from "@/lib/cms/youtube";
import { useNearViewport, youTubePoster } from "@/components/homepage/useNearViewport";
import { useEffect, useLayoutEffect, useRef } from "react";

// Chromium discards clicks and taps sent to a cross-origin frame that uses IntersectionObserver v2 (YouTube's
// player does) until the frame has kept its on-screen position for 500 ms. Each slide change moves the incoming
// player, so its first tap was silently lost (work/first-tap-lab/). Browsers without IntersectionObserver v2
// have no such window and never use the tap bridge below.
const MOVED_FRAME_INPUT_WINDOW_MS = 600; // 500 ms plus margin: blocked at <=450 ms, delivered from ~530 ms in tests
function discardsInputToMovedFrames() {
  return typeof IntersectionObserverEntry !== "undefined" && "isVisible" in IntersectionObserverEntry.prototype;
}

function hideTapBridge(button: HTMLButtonElement, target: HTMLElement | null) {
  // tabIndex does not prevent a pointer from focusing a button. Transfer only its own
  // focus, before hiding it, without scrolling or stealing focus from another control.
  if (document.activeElement === button) target?.focus({ preventScroll: true });
  button.hidden = true;
}

export const DEFAULT_CONTENT = {
  title: "What Our Students Say!",
  subtitle:
    "Hear from our happy students! See how we've helped them achieve their goals and create lasting impact.",
  // Each `video` is a YouTube link (these are the original embed URLs); it is played through
  // youtube.com/embed/<id>?rel=0&modestbranding=1&playsinline=1. The player is created when the
  // section approaches the viewport and its src never changes afterwards, so a video keeps its
  // playback position while the visitor browses other slides and playback stays under the
  // visitor's control (YouTube's own Play/Pause controls, sound, seek and fullscreen).
  testimonials: [
    {
      name: "Rimjhim Chandra",
      role: "Student at Samara State Medical University, Russia",
      quote: "Hear directly from Indian students pursuing MBBS in Russia — their experiences, achievements, and the support they received from Study Palace Hub.",
      video: "https://www.youtube.com/embed/GQE1qhbj-ag?rel=0&modestbranding=1",
    },
    {
      name: "Pushpanjali",
      role: "Student at Kabardino-Balkarian State University, Russia",
      quote: "Follow the journeys of aspiring doctors from India as they study MBBS in Russia with trusted support from Study Palace Hub.",
      video: "https://www.youtube.com/embed/pQTAnl8z6KQ?rel=0&modestbranding=1",
    },
    {
      name: "Vanshika",
      role: "Student at Kabardino-Balkarian State University, Russia",
      quote: "Real stories from Indian students studying MBBS in Russia — their journey, challenges, and how Study Palace Hub supported them every step of the way.",
      video: "https://www.youtube.com/embed/BmQz4m1kgEY?rel=0&modestbranding=1",
    },
    {
      name: "S.K Sai Mandal",
      role: "Student at Kabardino-Balkarian State University, Russia",
      quote: "Learn about the challenges, opportunities, and achievements of Indian students pursuing MBBS abroad with the guidance of Study Palace Hub.",
      video: "https://www.youtube.com/embed/9wOFVvTJJ94?rel=0&modestbranding=1",
    },
    {
      name: "Pushpanjali",
      role: "Student at Kabardino-Balkarian State University, Russia",
      quote: "Follow the journeys of aspiring doctors from India as they study MBBS in Russia with trusted support from Study Palace Hub.",
      video: "https://www.youtube.com/embed/pQTAnl8z6KQ?rel=0&modestbranding=1",
    },
    {
      name: "Vanshika",
      role: "Student at Kabardino-Balkarian State University, Russia",
      quote: "Real stories from Indian students studying MBBS in Russia — their journey, challenges, and how Study Palace Hub supported them every step of the way.",
      video: "https://www.youtube.com/embed/BmQz4m1kgEY?rel=0&modestbranding=1",
    },
  ],
};

type Testimonial = (typeof DEFAULT_CONTENT.testimonials)[number];

type TestimonialsSectionProps = {
  title?: string;
  subtitle?: string;
  testimonials?: Testimonial[];
};

function TestimonialCard({
  testimonial,
  isActive,
  near,
}: {
  testimonial: Testimonial;
  isActive: boolean;
  /** The section is (about to be) on screen: create the players. Until then each card shows the video's still image. */
  near: boolean;
}) {
  const { name, role, quote, video } = testimonial;
  // The player of a slide that loses the active state is paused (never destroyed or remounted), so its
  // playback position survives and the single-active-playback coordinator is not left with a stale player.
  const frame = useRef<HTMLIFrameElement>(null);
  const wasActive = useRef(isActive);
  useEffect(() => {
    if (wasActive.current && !isActive) pauseYouTubeFrame(frame.current);
    wasActive.current = isActive;
  }, [isActive]);
  // While the active player is inside that window (it just became active, or the page scrolled/resized), a
  // transparent same-origin button covers it and turns the tap into the player's own play/pause. A same-origin
  // tap is a user activation, which Chromium's autoplay policy delegates to the frame (allow="autoplay"). The
  // button is removed once the player has been still for the window, so YouTube's native controls receive every
  // later input. Shown before paint (layout effect).
  const bridge = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const element = frame.current;
    const button = bridge.current;
    if (!isActive || !element || !button || !discardsInputToMovedFrames()) return;
    let last = element.getBoundingClientRect();
    let lastMove = 0;
    let stillFrames = 0;
    let raf = 0;
    let timer = 0;
    const watch = () => {
      const rect = element.getBoundingClientRect();
      if (rect.x !== last.x || rect.y !== last.y || rect.width !== last.width || rect.height !== last.height) {
        last = rect;
        lastMove = performance.now();
        stillFrames = 0;
      } else stillFrames += 1;
      if (stillFrames < 3) { raf = requestAnimationFrame(watch); return; }
      raf = 0;
      timer = window.setTimeout(() => {
        // Do not interrupt a keyboard user (Space activates on keyup). A focused
        // bridge stays visible until activation, blur, or carousel cleanup.
        if (document.activeElement !== button) hideTapBridge(button, element);
      }, Math.max(0, lastMove + MOVED_FRAME_INPUT_WINDOW_MS - performance.now()));
    };
    const moved = () => {
      lastMove = performance.now();
      stillFrames = 0;
      clearTimeout(timer);
      // Without a ready player there is nothing to forward the tap to; leave the frame its native input.
      if (playbackRuntime().players.has(element)) button.hidden = false;
      else hideTapBridge(button, element);
      if (!raf) raf = requestAnimationFrame(watch);
    };
    moved(); // the slide has just become active (or its player was just created)
    window.addEventListener("scroll", moved, { capture: true, passive: true });
    window.addEventListener("resize", moved, { passive: true });
    return () => {
      window.removeEventListener("scroll", moved, { capture: true });
      window.removeEventListener("resize", moved);
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      // The outgoing frame may be moving out of view. Keep keyboard focus on a
      // stable, visible carousel control instead (unless the user already moved it).
      hideTapBridge(button, button.closest('[aria-roledescription="carousel"]')?.querySelector<HTMLButtonElement>('button[aria-label="Next"]') ?? element);
    };
  }, [isActive, near]);
  // Any supported YouTube link (watch, youtu.be, embed, shorts, nocookie) becomes the original
  // embed URL. playsinline keeps iOS playback inside the card instead of taking over the screen.
  // An empty or unsupported link renders no iframe (never another student's video).
  const videoSrc = youTubeEmbedUrl(video, "rel=0&modestbranding=1&playsinline=1");

  return (
    <>
      {/* Video Area */}
      <div
        className="absolute left-0 right-0"
        style={{ top: 0, height: "55%", padding: 0 }}
      >
        <div
          className="h-full w-full overflow-hidden"
          style={{
            borderRadius: 0,
            boxShadow: "0 8px 24px rgba(0,0,0,0.22)",
          }}
        >
          {videoSrc && !near ? (
            <div data-video-poster aria-hidden className="h-full w-full bg-[#0b1626] bg-cover bg-center" style={{ backgroundImage: `url(${youTubePoster(parseYouTube(video)!.id)})` }} />
          ) : videoSrc ? (
            <CoordinatedVideoFrame
              ref={frame}
              src={videoSrc}
              title={name}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              className="h-full w-full border-0"
              style={{ pointerEvents: isActive ? "auto" : "none" }}
            />
          ) : (
            <div data-video-unavailable className="flex h-full w-full items-center justify-center bg-[#0b1626] text-sm text-white/60">
              Video unavailable
            </div>
          )}
        </div>
        {/* Native button semantics also support keyboard and assistive-technology activation. */}
        <button
          ref={bridge}
          type="button"
          hidden
          aria-label={`Play or pause ${name}'s testimonial video`}
          data-tap-bridge
          className="absolute inset-0 z-10 cursor-pointer border-0 bg-transparent p-0"
          onBlur={(event) => hideTapBridge(event.currentTarget, frame.current)}
          onClick={(event) => {
            toggleYouTubeFrame(frame.current);
            hideTapBridge(event.currentTarget, frame.current);
          }}
        />
      </div>

      {/* Text Area */}
      <div
        className="absolute bottom-0 left-0 right-0 flex flex-col justify-between"
        style={{ height: "43%", padding: "8px 20px 15px" }}
      >
        <div className="flex items-start gap-2">
          <span
            className="shrink-0 leading-none text-white/90"
            style={{
              fontSize: "44px",
              fontFamily: "'Georgia', serif",
              lineHeight: "0.8",
              marginTop: "4px",
            }}
          >
            &quot;
          </span>
          <p
            className="line-clamp-3 text-sm leading-5.5 text-white/90"
            style={{ fontFamily: "'Lexend', sans-serif" }}
          >
            {quote}
          </p>
        </div>

        <div
          className="my-2 h-px w-full"
          style={{ background: "rgba(255,255,255,0.2)" }}
        />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="relative shrink-0">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-full text-lg font-bold text-white"
                style={{
                  background: "rgba(255,255,255,0.2)",
                  border: "2px solid rgba(255,255,255,0.5)",
                }}
              >
                {name[0]}
              </div>
              <div className="absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-green-400" />
            </div>
            <div>
              <p className="text-base leading-5 font-semibold text-white">
                {name}
              </p>
              <p
                className="line-clamp-1 text-xs leading-4 text-white/60"
                style={{ fontFamily: "'Lexend', sans-serif" }}
              >
                {role}
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export default function TestimonialsSection3D({
  title = DEFAULT_CONTENT.title,
  subtitle = DEFAULT_CONTENT.subtitle,
  testimonials = DEFAULT_CONTENT.testimonials,
}: TestimonialsSectionProps = {}) {
  // YouTube players are created only when the section comes within 200px of the viewport (see useNearViewport).
  const [sectionRef, near] = useNearViewport<HTMLElement>();
  return (
    <section
      ref={sectionRef}
      className="relative w-full overflow-hidden py-16"
      style={{ backgroundColor: "#e8f2f4", fontFamily: "'Inter', sans-serif" }}
    >
      {/* ── Heading ── */}
      <div
        className="relative z-10 flex flex-col items-center gap-2 px-4"
        style={{ marginBottom: "48px" }}
      >
        <h2 className="text-center text-4xl leading-tight font-bold bg-linear-to-r from-brand-green to-brand-blue bg-clip-text text-transparent sm:text-5xl">
          {title}
        </h2>
        <p
          className="max-w-xl text-center text-sm leading-5 text-gray-500"
          style={{ fontFamily: "'Lexend', sans-serif" }}
        >
          {subtitle}
        </p>
      </div>

      {/* ── 3D Carousel ── */}
      {/* Card height is reduced here for a more compact testimonial card. */}
      {/* Direction buttons sit below the carousel with breathing room. */}
      <ThreeDCarousel
        items={testimonials}
        getItemKey={(_testimonial, index) => index}
        renderItem={(testimonial, { isActive }) => (
          <TestimonialCard testimonial={testimonial} isActive={isActive} near={near} />
        )}
        cardWidth={400}
        cardHeight={360}
        controlsPosition="bottom"
        controlsClassName="mt-12"
        regionLabel="Student testimonials"
        getSlideLabel={(testimonial, index, total) =>
          `${testimonial.name}, slide ${index + 1} of ${total}`
        }
      />
    </section>
  );
}
