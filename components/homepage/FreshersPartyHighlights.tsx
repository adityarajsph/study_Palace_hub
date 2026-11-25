"use client";

import CoordinatedVideoFrame from "@/components/ui/CoordinatedVideoFrame";
import Image, { type StaticImageData } from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";
import { useEffect, useRef, useState, CSSProperties } from "react";
import { Button } from "@/components/ui/Button";
import { youTubeEmbedUrl } from "@/lib/cms/youtube";

// Editable content (CMS). Marquee rows hold image objects; each video `id` is a YouTube link
// (watch, youtu.be, embed, shorts or nocookie; a bare video ID is also accepted) plus thumbnail
// and captions. The originals were the IDs f7kfU3T5yA0 and dp7__dZmSU8, shown here as their
// embed URLs; the player URL is unchanged (youtube.com/embed/<id>?autoplay=1&rel=0&modestbranding=1
// after the visitor clicks Play).
export const DEFAULT_CONTENT = {
  eyebrow: "NCSA & SAMSu",
  title: "Fresher's Party Highlights",
  row1Images: [
    { image: "/home/partyone.webp" },
    { image: "/home/partytwo.webp" },
    { image: "/home/partyThree.webp" },
    { image: "/home/partyFour.webp" },
    { image: "/home/partyFive.webp" },
    { image: "/home/partySix.webp" },
    { image: "/home/partySeven.webp" },
    { image: "/home/partyEight.webp" },
  ],
  row2Images: [
    { image: "/home/partyNine.webp" },
    { image: "/home/partyTen.webp" },
    { image: "/home/partyEleven.webp" },
    { image: "/home/partyTwelve.webp" },
    { image: "/home/partyThirteen.webp" },
    { image: "/home/partyFourteen.webp" },
    { image: "/home/partyFifteen.webp" },
    { image: "/home/partySixteen.webp" },
  ],
  videos: [
    {
      id: "https://www.youtube.com/embed/f7kfU3T5yA0",
      thumb: "/home/party-video1.jpg",
      title: "Impulse NCSA",
      channel: "Study Palace Hub",
    },
    {
      id: "https://www.youtube.com/embed/dp7__dZmSU8",
      thumb: "/home/party-video2.jpg",
      title: "Fresher's Party Highlights",
      channel: "Rhythm 3.0 Samara",
    },
  ],
  channelImage: "/home/party-channel-thumb.jpg",
  channelImageAlt: "Study Palace Hub",
  watchOnLabel: "Watch on",
};

export interface PartyVideo {
  id: string;
  thumb: string | StaticImageData;
  title: string;
  channel: string;
}

export type PartyImage = { image: string | StaticImageData };

export type FreshersPartyHighlightsProps = {
  eyebrow?: string;
  title?: string;
  row1Images?: PartyImage[];
  row2Images?: PartyImage[];
  videos?: PartyVideo[];
  channelImage?: string | StaticImageData;
  channelImageAlt?: string;
  watchOnLabel?: string;
};

export interface MarqueeRowProps {
  images: (string | StaticImageData)[];
  /** Original design images, paired by index, used when an entry is empty/invalid. */
  fallbacks?: (string | StaticImageData)[];
  direction?: "left" | "right";
  speed?: number;
}

function MarqueeRow({ images, fallbacks = [], direction = "left", speed = 38 }: MarqueeRowProps) {
  const doubled = [...images, ...images, ...images];
  const customStyle = {
    display: "flex",
    gap: "clamp(10px, 1.15vw, 22px)",
    width: "max-content",
    "--speed": `${speed}s`,
  } as CSSProperties;

  return (
    <div className="relative w-full overflow-hidden" style={{ height: "clamp(120px, 14.58vw, 280px)" }}>
      <div
        className={direction === "left" ? "fph-row-left" : "fph-row-right"}
        style={customStyle}
      >
        {doubled.map((src, i) => (
          <div
            key={`${typeof src === "string" ? src : ""}-${i}`}
            className="relative shrink-0 overflow-hidden"
            style={{
              width: "clamp(150px, 17.71vw, 340px)",
              height: "clamp(120px, 14.58vw, 280px)",
              borderRadius: "clamp(10px, 1.25vw, 24px)",
              backgroundColor: "#f1f3f7",
            }}
          >
            <OptionalImage
              src={src}
              fallback={fallbacks[i % images.length]}
              alt={`Party highlight ${(i % images.length) + 1}`}
              fill
              className="object-cover"
              sizes="340px"
              draggable={false}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export interface VideoCardProps {
  video: PartyVideo;
  visible: boolean;
  index: number;
  /** Original thumbnail used when `video.thumb` is empty/invalid. */
  fallbackThumb?: string | StaticImageData;
  channelImage: string | StaticImageData;
  channelImageAlt: string;
  watchOnLabel: string;
}

function VideoCard({ video, visible, index, fallbackThumb, channelImage, channelImageAlt, watchOnLabel }: VideoCardProps) {
  const [playing, setPlaying] = useState<boolean>(false);
  // null for an empty or unsupported link: no Play button and no broken iframe.
  // The tap starts the player muted (the only start mobile browsers reliably allow after a gesture;
  // YouTube's own unmute button restores sound) and playsinline keeps iOS inside the card.
  const embedSrc = youTubeEmbedUrl(video.id, "autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1");

  return (
    <div
      className="relative shrink-0 overflow-hidden"
      style={{
        width: "clamp(280px, 42.08vw, 808px)",
        height: "clamp(161px, 24.22vw, 465px)",
        borderRadius: "clamp(14px, 1.67vw, 32px)",
        backgroundColor: "#000",
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0) scale(1)" : "translateY(32px) scale(0.97)",
        transition: `opacity 0.7s ease ${0.1 + index * 0.15}s, transform 0.7s cubic-bezier(0.22,1,0.36,1) ${0.1 + index * 0.15}s`,
      }}
    >
      {playing && embedSrc ? (
        <CoordinatedVideoFrame
          src={embedSrc}
          title={video.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: "none" }}
        />
      ) : (
        <>
          <OptionalImage
            src={video.thumb}
            fallback={fallbackThumb}
            alt={video.title}
            fill
            className="object-cover"
            style={{ opacity: 0.5 }}
            sizes="(max-width:768px) 90vw, 808px"
            priority={index === 0}
          />

          <div className="absolute inset-0" style={{ backgroundColor: "rgba(0,0,0,0.15)" }} />

          {!embedSrc ? (
            <span data-video-unavailable className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md bg-black/60 px-3 py-1.5 text-sm text-white/80" style={{ zIndex: 3 }}>
              Video unavailable
            </span>
          ) : (
          <Button variant="unstyled"
            size="icon"
            onClick={() => setPlaying(true)}
            className="absolute shadow-none bg-transparent hover:bg-transparent border-0"
            style={{
              left: "50%", top: "50%",
              transform: "translate(-50%, -50%)",
              width: "clamp(50px, 4.74vw, 91px)",
              height: "clamp(35px, 3.33vw, 64px)",
              padding: 0,
              zIndex: 3,
            }}
            aria-label="Play video"
          >
            <svg viewBox="0 0 68 48" width="100%" height="100%">
              <path d="M66.52,7.74c-0.78-2.93-2.49-5.41-5.42-6.19C55.79,.13,34,0,34,0S12.21,.13,6.9,1.55 C3.97,2.33,2.27,4.81,1.48,7.74C0.06,13.05,0,24,0,24s0.06,10.95,1.48,16.26c0.78,2.93,2.49,5.41,5.42,6.19 C12.21,47.87,34,48,34,48s21.79-0.13,27.1-1.55c2.93-0.78,4.64-3.26,5.42-6.19C67.94,34.95,68,24,68,24S67.94,13.05,66.52,7.74z" fill="#f00" />
              <path d="M 45,24 27,14 27,34" fill="#fff" />
            </svg>
          </Button>
          )}

          <div
            className="absolute flex items-center gap-2.5"
            style={{
              top: "clamp(8px,0.94vw,18px)",
              left: "clamp(12px,1.2vw,23px)",
              zIndex: 4,
            }}
          >
            <div
              className="relative shrink-0 overflow-hidden"
              style={{ width: "clamp(28px,1.875vw,36px)", height: "clamp(28px,1.875vw,36px)", borderRadius: "50%" }}
            >
              <OptionalImage
                src={channelImage}
                fallback={DEFAULT_CONTENT.channelImage}
                alt={channelImageAlt}
                fill
                className="object-cover"
                sizes="36px"
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
              <p style={{
                fontFamily: "'Roboto', sans-serif",
                fontWeight: 700,
                fontSize: "clamp(11px,1.04vw,20px)",
                color: "white",
                margin: 0,
                lineHeight: "28px",
                whiteSpace: "nowrap",
              }}>
                {video.title}
              </p>
              <p style={{
                fontFamily: "'Roboto', sans-serif",
                fontWeight: 400,
                fontSize: "clamp(9px,0.63vw,12px)",
                color: "white",
                margin: 0,
                lineHeight: "13.2px",
                opacity: 0.85,
              }}>
                {video.channel}
              </p>
            </div>
          </div>

          <div
            className="absolute flex items-center gap-2.5"
            style={{
              bottom: "clamp(12px,1.25vw,24px)",
              right: "clamp(12px,1.27vw,24.3px)",
              backgroundColor: "rgba(0,0,0,0.3)",
              borderRadius: "clamp(14px,1.25vw,24px)",
              padding: "0 clamp(10px,1.25vw,24px)",
              height: "clamp(30px,2.5vw,48px)",
              zIndex: 4,
            }}
          >
            <span style={{
              fontFamily: "'Roboto', sans-serif",
              fontWeight: 300,
              fontSize: "clamp(10px,0.94vw,18px)",
              color: "white",
              whiteSpace: "nowrap",
            }}>
              {watchOnLabel}
            </span>
            <div style={{ position: "relative", width: "clamp(50px,4.69vw,90px)", height: "clamp(11px,1.04vw,20px)" }}>
              <Image
                src="/home/party-yt-wordmark.svg"
                alt="YouTube"
                fill
                className="object-contain"
                sizes="90px"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function FreshersPartyHighlights({
  eyebrow = DEFAULT_CONTENT.eyebrow,
  title = DEFAULT_CONTENT.title,
  row1Images = DEFAULT_CONTENT.row1Images,
  row2Images = DEFAULT_CONTENT.row2Images,
  videos = DEFAULT_CONTENT.videos,
  channelImage = DEFAULT_CONTENT.channelImage,
  channelImageAlt = DEFAULT_CONTENT.channelImageAlt,
  watchOnLabel = DEFAULT_CONTENT.watchOnLabel,
}: FreshersPartyHighlightsProps = {}) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState<boolean>(false);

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

  return (
    <>
      <style>{`
        @keyframes fphLeft {
          0%   { transform: translateX(0); }
          100% { transform: translateX(-33.333%); }
        }
        @keyframes fphRight {
          0%   { transform: translateX(-33.333%); }
          100% { transform: translateX(0); }
        }

        .fph-row-left {
          animation: fphLeft var(--speed, 38s) linear infinite;
        }
        .fph-row-left:hover { animation-play-state: paused; }

        .fph-row-right {
          animation: fphRight var(--speed, 42s) linear infinite;
        }
        .fph-row-right:hover { animation-play-state: paused; }

        @keyframes fphFadeUp {
          0%   { opacity: 0; transform: translateY(24px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .fph-heading { opacity: 0; }
        .fph-heading.in { animation: fphFadeUp 0.8s 0.05s forwards cubic-bezier(0.22,1,0.36,1); }
        .fph-sub     { opacity: 0; }
        .fph-sub.in     { animation: fphFadeUp 0.7s 0.18s forwards cubic-bezier(0.22,1,0.36,1); }
        .fph-marquee { opacity: 0; }
        .fph-marquee.in { animation: fphFadeUp 0.8s 0.28s forwards cubic-bezier(0.22,1,0.36,1); }
      `}</style>

      <section
        ref={sectionRef}
        style={{
          backgroundColor: "#e8f2f4",
          padding: "clamp(32px,3.33vw,64px) 0",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "clamp(24px,2.5vw,48px)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "clamp(4px,0.42vw,8px)",
            padding: "0 clamp(20px,4.17vw,80px)",
          }}
        >
          <p
            className={`fph-sub${visible ? " in" : ""} text-center font-normal`}
            style={{
              fontFamily: "'Inter', sans-serif",
              fontSize: "clamp(12px,0.83vw,16px)",
              lineHeight: "24px",
              color: "#6366F1",
              margin: 0,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            {eyebrow}
          </p>

          <h2
            className={`fph-heading${visible ? " in" : ""} font-bold text-center`}
            style={{
              fontFamily: "'Poppins', sans-serif",
              fontSize: "clamp(28px,3.33vw,64px)",
              lineHeight: 1.15,
              backgroundImage: "linear-gradient(135deg, #00923F 0%, #3163FF 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              margin: 0,
            }}
          >
            {title}
          </h2>
        </div>

        <div
          className={`fph-marquee${visible ? " in" : ""} w-full`}
          style={{ display: "flex", flexDirection: "column", gap: "clamp(10px,1.15vw,22px)" }}
        >
          <MarqueeRow
            images={row1Images.map((item) => item?.image)}
            fallbacks={DEFAULT_CONTENT.row1Images.map((item) => item.image)}
            direction="left"
            speed={38}
          />
          <MarqueeRow
            images={row2Images.map((item) => item?.image)}
            fallbacks={DEFAULT_CONTENT.row2Images.map((item) => item.image)}
            direction="right"
            speed={42}
          />
        </div>

        <div
          style={{
            display: "flex",
            gap: "clamp(16px,2.5vw,48px)",
            padding: "0 clamp(20px,4.17vw,80px)",
            justifyContent: "center",
            flexWrap: "wrap",
            width: "100%",
            boxSizing: "border-box",
          }}
        >
          {videos.map((video, i) => (
            <VideoCard
              key={`${i}-${video.id}`}
              video={video}
              visible={visible}
              index={i}
              fallbackThumb={DEFAULT_CONTENT.videos[i]?.thumb}
              channelImage={channelImage}
              channelImageAlt={channelImageAlt}
              watchOnLabel={watchOnLabel}
            />
          ))}
        </div>
      </section>
    </>
  );
}
