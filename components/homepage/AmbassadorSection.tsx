"use client";

import CoordinatedVideoFrame from "@/components/ui/CoordinatedVideoFrame";
import { useEffect, useRef, useState } from "react";
import { parseYouTube, youTubeEmbedUrl } from "@/lib/cms/youtube";
import { youTubePoster } from "@/components/homepage/useNearViewport";

export const DEFAULT_CONTENT = {
  // Heading is four inline spans; the accent colours stay in the component.
  titlePrefix: "Big Moment ",
  titleAccent: "Indian Ambassador",
  titleConnector: " at ",
  titleSuffix: "SamSMU",
  // First paragraph: large drop-cap letter, highlighted university name, then the rest.
  introDropCap: "S",
  introHighlight: "amara State Medical University",
  introText:
    " witnessed a proud and memorable moment with the gracious presence of the Indian Ambassador, marking a significant milestone in strengthening India-Russia educational and cultural relations.",
  body: "students had the opportunity to engage directly in an open, insightful, and motivating discussion. The session focused on student welfare, academic excellence, cultural integration, and future medical opportunities for Indian students studying in Russia.",
  // YouTube link (watch, youtu.be, embed, shorts, nocookie); played through
  // youtube.com/embed/<id>?rel=0&modestbranding=1 with "&autoplay=1&mute=1" once the section scrolls into view.
  videoUrl: "https://www.youtube.com/embed/65sJUo-Blqg?rel=0&modestbranding=1",
  videoTitle: "Big Moment: Indian Ambassador at SamSMU",
};

type AmbassadorSectionProps = Partial<typeof DEFAULT_CONTENT>;

export default function AmbassadorSection({
  titlePrefix = DEFAULT_CONTENT.titlePrefix,
  titleAccent = DEFAULT_CONTENT.titleAccent,
  titleConnector = DEFAULT_CONTENT.titleConnector,
  titleSuffix = DEFAULT_CONTENT.titleSuffix,
  introDropCap = DEFAULT_CONTENT.introDropCap,
  introHighlight = DEFAULT_CONTENT.introHighlight,
  introText = DEFAULT_CONTENT.introText,
  body = DEFAULT_CONTENT.body,
  videoUrl = DEFAULT_CONTENT.videoUrl,
  videoTitle = DEFAULT_CONTENT.videoTitle,
}: AmbassadorSectionProps = {}) {
  const [autoplay, setAutoplay] = useState(false);
  const sectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setAutoplay(true); observer.disconnect(); } },
      { threshold: 0.3 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Any supported YouTube link becomes the original embed URL (identical for the original video).
  // playsinline keeps iOS playback inside the player instead of taking over the screen.
  // An empty or unsupported link renders no iframe instead of a broken player.
  const baseSrc = youTubeEmbedUrl(videoUrl, "rel=0&modestbranding=1&playsinline=1");
  const src = baseSrc && autoplay ? `${baseSrc}&autoplay=1&mute=1` : baseSrc;
  // The player is created when the section is 30% visible (the moment it starts playing), not at page load:
  // until then the video's YouTube still image fills the same frame. It previously loaded twice (once at
  // load, again when autoplay switched on) and its script blocked the page while it loaded.
  const posterId = parseYouTube(videoUrl)?.id;

  return (
    <section ref={sectionRef} className="w-full bg-[#e8f2f4] px-4 py-10 sm:px-8 lg:px-[3.33vw] lg:py-[3.33vw] flex justify-center">
      <div className="flex flex-col lg:inline-flex lg:flex-row justify-start items-center gap-8 lg:gap-[2.5vw] max-w-2xl lg:max-w-[83.33vw] w-full">

        {/* ── LEFT: Text block ── */}
        <div className="w-full lg:w-[38.54vw] shrink-0 flex flex-col justify-start items-start gap-4 lg:gap-[1.25vw]">
          <h2 className="self-stretch leading-[1.4]">
            <span className="text-[#0d1b2e] text-2xl sm:text-3xl lg:text-[2.5vw] font-bold font-['Poppins']">{titlePrefix}</span>
            <span className="text-[#1a56db] text-2xl sm:text-3xl lg:text-[2.5vw] font-bold font-['Poppins']">{titleAccent}</span>
            <span className="text-[#0d1b2e] text-2xl sm:text-3xl lg:text-[2.5vw] font-bold font-['Poppins']">{titleConnector}</span>
            <span className="text-[#15803d] text-2xl sm:text-3xl lg:text-[2.5vw] font-bold font-['Poppins']">{titleSuffix}</span>
          </h2>

          <div className="w-full lg:w-[31.88vw] flex flex-col justify-start items-start gap-2 lg:gap-[0.63vw]">
            <p className="self-stretch leading-6 text-sm lg:leading-[1.46vw] lg:text-[0.94vw] font-light font-['Lexend']">
              <span className="text-[#1a56db] text-2xl lg:text-[1.56vw] font-light font-['Inter']">{introDropCap}</span>
              <span className="text-[#1a56db] font-['Lexend']">{introHighlight}</span>
              <span className="text-gray-500 font-['Lexend']">{introText}</span>
            </p>
            <p className="self-stretch text-gray-500 text-sm leading-6 lg:text-[0.94vw] font-light font-['Lexend'] lg:leading-[1.46vw]">
              {body}
            </p>
          </div>
        </div>

        {/* ── RIGHT: YouTube iframe ── */}
        <div
          className="self-start lg:self-auto w-[calc(100%-21px)] aspect-video mb-[21px] lg:mb-0 lg:aspect-auto lg:w-[42.24vw] lg:h-[23.96vw] shrink-0 relative rounded-2xl lg:rounded-[1.67vw] overflow-hidden [&>iframe]:absolute [&>iframe]:inset-0 [&>iframe]:size-full [&>iframe]:border-0"
          style={{ boxShadow: "21px 21px 0px 0px rgba(2,135,59,1)" }}
        >
          {src && !autoplay ? (
            <div data-video-poster="ambassador" aria-hidden className="absolute inset-0 bg-[#0b1626] bg-cover bg-center" style={posterId ? { backgroundImage: `url(${youTubePoster(posterId)})` } : undefined} />
          ) : src ? (
            <CoordinatedVideoFrame
              src={src}
              title={videoTitle}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              loading="lazy"
              // Admin pages send "Referrer-Policy: same-origin"; YouTube refuses to play embeds
              // without a referrer, so the player sets the browser default policy explicitly.
              referrerPolicy="strict-origin-when-cross-origin"
              className="absolute inset-0 w-full h-full border-0"
            />
          ) : (
            <div data-video-unavailable className="absolute inset-0 flex items-center justify-center bg-[#0b1626] text-sm text-white/60">
              Video unavailable
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
