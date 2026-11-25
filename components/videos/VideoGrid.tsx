"use client";

/**
 * VideoGrid — Gallery/Videos page second section
 *
 * Layout:
 *  1. Featured video — full-width tall card, plays via YouTube iframe
 *  2. 3-column grid of smaller video cards, each plays via YouTube iframe
 *
 * To add/change videos (CMS or props):
 *  - featured* keys for the hero card
 *  - `videos` rows for the grid cards
 *  - Paste any supported YouTube URL format (see lib/cms/youtube.ts) or just the video ID
 */

import CoordinatedVideoFrame from "@/components/ui/CoordinatedVideoFrame";
import { useState, useCallback, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { imageSource } from "@/lib/image-source";
import { parseYouTube, youTubeEmbedUrl, youTubeWatchUrl } from "@/lib/cms/youtube";

// ─────────────────────────────────────────────────────────────────────────────
// VIDEO DATA (CMS-editable; every key is also an optional prop)
// Accepted formats:
//   "https://www.youtube.com/watch?v=VIDEO_ID"
//   "https://youtu.be/VIDEO_ID"
//   "https://www.youtube.com/embed/VIDEO_ID", ".../shorts/VIDEO_ID", youtube-nocookie.com/embed/...
//   "VIDEO_ID"  (just the 11-char ID)
// NOTE: every original link was the same placeholder video (dQw4w9WgXcQ, an unrelated public video),
// so visitors saw it as "Fresher's Party Highlights". The links are now empty, which shows the existing
// "Video unavailable" state, until real links are entered in Website pages › Gallery — Videos.
// `thumbnail` "" = the video's own YouTube thumbnail (maxresdefault for the featured video,
// hqdefault in the grid). An empty/unsupported link shows "Video unavailable" (no player).
// ─────────────────────────────────────────────────────────────────────────────

/** One grid video. */
export type GalleryVideo = {
  title: string;
  channel: string;
  youtubeUrl: string;
  /** Custom thumbnail; empty = YouTube's thumbnail of `youtubeUrl`. */
  thumbnail: string;
  /** Archived videos are not shown. */
  archived: boolean;
};

const placeholderVideo = (): GalleryVideo => ({
  title: "Fresher's Party Highlights",
  channel: "Study Palace Hub",
  youtubeUrl: "", // ← paste YouTube link
  thumbnail: "",
  archived: false,
});

export const DEFAULT_CONTENT = {
  featuredTitle: "Big Moment: Indian Ambassador at Samara State Medical University Dr Shubham Interaction & Highlight",
  featuredChannel: "Study Palace Hub",
  featuredYoutubeUrl: "", // ← paste your YouTube link here
  featuredThumbnail: "",
  /** Hides the featured (large) video. */
  featuredArchived: false,
  watchOnLabel: "Watch on",
  // The original 13 grid videos (all identical placeholders).
  videos: Array.from({ length: 13 }, placeholderVideo) as GalleryVideo[],
};

interface VideoItem {
  title: string;
  channel: string;
  youtubeUrl: string;
  thumbnail?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Player URL, watch page and thumbnail of a video (null for an empty/unsupported link).
// For the original links these equal the former output:
//   embed  https://www.youtube.com/embed/<id>?autoplay=1&rel=0
//   watch  https://www.youtube.com/watch?v=<id>
//   thumb  https://img.youtube.com/vi/<id>/<maxresdefault|hqdefault>.jpg
// ─────────────────────────────────────────────────────────────────────────────
function videoSources(video: VideoItem, thumbnailSize: "maxresdefault" | "hqdefault") {
  const parsed = parseYouTube(video.youtubeUrl);
  const custom = imageSource(video.thumbnail);
  const customUrl = typeof custom === "string" ? custom : custom?.src;
  return {
    // The visitor taps Play, so playback starts immediately: muted autoplay (like the blog embed)
    // is the only start mobile browsers reliably allow after a gesture, and YouTube's own unmute
    // button then restores sound. playsinline keeps iOS inside the card.
    embedUrl: youTubeEmbedUrl(video.youtubeUrl, "autoplay=1&mute=1&playsinline=1&rel=0"),
    watchUrl: youTubeWatchUrl(video.youtubeUrl),
    thumbUrl: customUrl ?? (parsed ? `https://img.youtube.com/vi/${parsed.id}/${thumbnailSize}.jpg` : null),
  };
}

// YouTube SVG logo (red + white)
function YoutubeLogo({ className = "" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 90 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="YouTube"
    >
      <text
        x="0"
        y="16"
        fontFamily="Arial, sans-serif"
        fontWeight="bold"
        fontSize="18"
        fill="white"
        letterSpacing="-0.5"
      >
        YouTube
      </text>
    </svg>
  );
}

// YouTube play button (the classic red+white icon)
function YoutubePlayIcon({ size = 52 }) {
  return (
    <svg
      width={size}
      height={size * (52 / 74)}
      viewBox="0 0 74 52"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Play on YouTube"
    >
      <rect width="74" height="52" rx="14" fill="#FF0000" />
      <polygon points="29,14 29,38 52,26" fill="white" />
    </svg>
  );
}

// SPH channel avatar placeholder
function ChannelAvatar({ size = 36 }) {
  return (
    <div
      className="rounded-full bg-linear-to-br from-brand-green to-brand-blue flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <span className="text-white font-bold" style={{ fontSize: size * 0.35 }}>
        S
      </span>
    </div>
  );
}

// "Watch on YouTube" pill: a new-tab link to the video, or the same pill without navigation
// when the video link is empty/unsupported.
function WatchLink({ href, className, stopPropagation = false, children }: { href: string | null; className: string; stopPropagation?: boolean; children: ReactNode }) {
  if (!href) return <span className={className}>{children}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={stopPropagation ? (e) => e.stopPropagation() : undefined}
      className={className}
    >
      {children}
    </a>
  );
}

// Shown instead of the play button when the video link is empty/unsupported.
function VideoUnavailable() {
  return (
    <span data-video-unavailable className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md bg-black/60 px-3 py-1.5 text-sm text-white/80">
      Video unavailable
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Featured (hero) video card
// ─────────────────────────────────────────────────────────────────────────────
function FeaturedVideoCard({ video, watchOnLabel }: { video: VideoItem; watchOnLabel: string }) {
  const [playing, setPlaying] = useState(false);
  const { embedUrl, watchUrl, thumbUrl } = videoSources(video, "maxresdefault");

  const handlePlay = useCallback(() => setPlaying(true), []);

  return (
    <div className="relative w-full rounded-4xl overflow-hidden bg-[#00142d]"
      style={{ aspectRatio: "16/7" }}
    >
      {/* Thumbnail / iframe */}
      {playing && embedUrl ? (
        <CoordinatedVideoFrame
          className="absolute inset-0 w-full h-full"
          src={embedUrl}
          title={video.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <>
          {/* Dark bg + thumbnail */}
          {thumbUrl && (
            <img
              src={thumbUrl}
              alt={video.title}
              className="absolute inset-0 w-full h-full object-cover opacity-60"
            />
          )}
          {!thumbUrl && (
            <div className="absolute inset-0 bg-[#001a3d]" />
          )}

          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-linear-to-t from-black/60 via-transparent to-black/20" />

          {/* Center play button */}
          {embedUrl ? (
            <Button variant="unstyled"
              size="icon"
              onClick={handlePlay}
              className="absolute inset-0 size-full flex items-center justify-center cursor-pointer group bg-transparent hover:bg-transparent border-0 shadow-none"
              aria-label="Play video"
            >
              <div className="transform transition-transform duration-200 group-hover:scale-110">
                <YoutubePlayIcon size={72} />
              </div>
            </Button>
          ) : (
            <VideoUnavailable />
          )}

          {/* Top-left: channel info */}
          <div className="absolute top-4.5 left-6 flex items-center gap-3">
            <ChannelAvatar size={36} />
            <div className="flex flex-col">
              <span
                className="text-white font-bold text-sm leading-tight line-clamp-1 max-w-50 sm:max-w-125"
                style={{ fontFamily: "Roboto, sans-serif" }}
              >
                {video.title}
              </span>
              <span
                className="text-white/80 text-[11px] leading-tight"
                style={{ fontFamily: "Roboto, sans-serif" }}
              >
                {video.channel}
              </span>
            </div>
          </div>

          {/* Bottom-right: Watch on YouTube. On small screens it uses the compact grid-card pill
              size: on the short featured card the desktop pill would cover the play button's tap
              area and mobile taps meant for Play would open YouTube instead (hit-tested 2026-11-21). */}
          <WatchLink
            href={watchUrl}
            className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 bg-black/30 hover:bg-black/50 transition-colors rounded-full h-9 px-4 sm:bottom-7 sm:right-6 sm:gap-2 sm:h-12 sm:px-6"
          >
            <span
              className="text-white font-light text-[13px] sm:text-lg leading-none"
              style={{ fontFamily: "Roboto, sans-serif" }}
            >
              {watchOnLabel}
            </span>
            {/* YouTube wordmark */}
            <svg width="80" height="18" viewBox="0 0 90 20" aria-label="YouTube" className="h-3.5 w-14 sm:h-[18px] sm:w-20">
              <text x="0" y="16" fontFamily="Arial, sans-serif" fontWeight="bold" fontSize="17" fill="white">
                You
              </text>
              <text x="34" y="16" fontFamily="Arial, sans-serif" fontWeight="bold" fontSize="17" fill="#FF0000">
                Tube
              </text>
            </svg>
          </WatchLink>
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Small grid video card
// ─────────────────────────────────────────────────────────────────────────────
function VideoCard({ video, watchOnLabel }: { video: VideoItem; watchOnLabel: string }) {
  const [playing, setPlaying] = useState(false);
  const { embedUrl, watchUrl, thumbUrl } = videoSources(video, "hqdefault");

  const handlePlay = useCallback(() => setPlaying(true), []);

  return (
    <div
      className="relative w-full rounded-3xl overflow-hidden bg-[#00142d] group cursor-pointer"
      style={{ aspectRatio: "16/9" }}
    >
      {playing && embedUrl ? (
        <CoordinatedVideoFrame
          className="absolute inset-0 w-full h-full"
          src={embedUrl}
          title={video.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <>
          {/* Thumbnail */}
          {thumbUrl && (
            <img
              src={thumbUrl}
              alt={video.title}
              className="absolute inset-0 w-full h-full object-cover opacity-60 transition-transform duration-500 group-hover:scale-105"
            />
          )}
          {!thumbUrl && (
            <div className="absolute inset-0 bg-[#001a3d]" />
          )}

          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-linear-to-t from-black/60 via-transparent to-black/20" />

          {/* Center play button */}
          {embedUrl ? (
            <Button variant="unstyled"
              size="icon"
              onClick={handlePlay}
              className="absolute inset-0 size-full flex items-center justify-center cursor-pointer group bg-transparent hover:bg-transparent border-0 shadow-none"
              aria-label="Play video"
            >
              <div className="transform transition-transform duration-200 group-hover:scale-110">
                <YoutubePlayIcon size={44} />
              </div>
            </Button>
          ) : (
            <VideoUnavailable />
          )}

          {/* Top-left: channel info */}
          <div className="absolute top-2.25 left-3 flex items-center gap-2">
            <ChannelAvatar size={28} />
            <div className="flex flex-col">
              <span
                className="text-white font-bold text-[11px] leading-tight line-clamp-1 max-w-37.5"
                style={{ fontFamily: "Roboto, sans-serif" }}
              >
                {video.title}
              </span>
              <span
                className="text-white/70 text-2.5 leading-tight"
                style={{ fontFamily: "Roboto, sans-serif" }}
              >
                {video.channel}
              </span>
            </div>
          </div>

          {/* Bottom-right: Watch on YouTube */}
          <WatchLink
            href={watchUrl}
            stopPropagation
            className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 bg-black/30 hover:bg-black/50 transition-colors rounded-full h-9 px-4"
          >
            <span
              className="text-white font-light text-[13px] leading-none"
              style={{ fontFamily: "Roboto, sans-serif" }}
            >
              {watchOnLabel}
            </span>
            <svg width="56" height="13" viewBox="0 0 90 20" aria-label="YouTube">
              <text x="0" y="16" fontFamily="Arial, sans-serif" fontWeight="bold" fontSize="17" fill="white">
                You
              </text>
              <text x="34" y="16" fontFamily="Arial, sans-serif" fontWeight="bold" fontSize="17" fill="#FF0000">
                Tube
              </text>
            </svg>
          </WatchLink>
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Pagination config
// Page 1: featured card + 14 grid cards  = 15 items total
// Page 2+: 15 grid cards per page
// ─────────────────────────────────────────────────────────────────────────────
const GRID_PER_PAGE = 15;          // grid cards shown per page
const FIRST_PAGE_GRID = 14;        // grid cards on page 1 (featured takes 1 slot)

// Chevron arrow icon
function ChevronIcon({ direction = "left" }) {
  return (
    <svg
      width="20" height="20" viewBox="0 0 20 20" fill="none"
      className={direction === "right" ? "rotate-180" : ""}
      aria-hidden
    >
      <path
        d="M12.5 15L7.5 10L12.5 5"
        stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round"
      />
    </svg>
  );
}

export type VideoGridProps = Partial<typeof DEFAULT_CONTENT>;

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────
export default function VideoGrid({
  featuredTitle = DEFAULT_CONTENT.featuredTitle,
  featuredChannel = DEFAULT_CONTENT.featuredChannel,
  featuredYoutubeUrl = DEFAULT_CONTENT.featuredYoutubeUrl,
  featuredThumbnail = DEFAULT_CONTENT.featuredThumbnail,
  featuredArchived = DEFAULT_CONTENT.featuredArchived,
  watchOnLabel = DEFAULT_CONTENT.watchOnLabel,
  videos = DEFAULT_CONTENT.videos,
}: VideoGridProps = {}) {
  const [page, setPage] = useState(1); // 1-indexed

  // Archived videos are hidden
  const visibleVideos = videos.filter((video) => !video.archived);
  const featuredVideo: VideoItem = {
    title: featuredTitle,
    channel: featuredChannel,
    youtubeUrl: featuredYoutubeUrl,
    thumbnail: featuredThumbnail,
  };

  // Work out which slice of the videos to show
  // Page 1 shows indices 0–13 (14 cards), page 2 shows 14–28 (15 cards), etc.
  const gridStart = page === 1 ? 0 : FIRST_PAGE_GRID + (page - 2) * GRID_PER_PAGE;
  const gridEnd   = page === 1 ? FIRST_PAGE_GRID : gridStart + GRID_PER_PAGE;
  const pageVideos = visibleVideos.slice(gridStart, gridEnd);

  // Total pages
  const remainingAfterPage1 = Math.max(0, visibleVideos.length - FIRST_PAGE_GRID);
  const totalPages = 1 + Math.ceil(remainingAfterPage1 / GRID_PER_PAGE);

  const goToPage = (p: number) => {
    setPage(p);
    // Scroll back to top of section smoothly
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const BTN_GRAD = "linear-gradient(140.84deg, #00923F 12.704%, #3163FF 87.17%)";

  return (
    <section className="w-full py-10 px-5 sm:px-25" style={{ backgroundColor: "#e8f0f9" }}>

      {/* ── Featured video — only on page 1 ── */}
      {page === 1 && !featuredArchived && (
        <div className="mb-6">
          <FeaturedVideoCard video={featuredVideo} watchOnLabel={watchOnLabel} />
        </div>
      )}

      {/* ── Grid: 1 col mobile, 2 col tablet, 3 col desktop ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {pageVideos.map((video, i) => (
          <VideoCard key={`${page}-${gridStart + i}-${video.youtubeUrl}`} video={video} watchOnLabel={watchOnLabel} />
        ))}
      </div>

      {/* ── Pagination bar ── */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-12">

          {/* Previous */}
          <Button variant="unstyled"
            onClick={() => goToPage(page - 1)}
            disabled={page === 1}
            className="flex items-center gap-2 h-11 px-5 rounded-full font-medium text-sm transition-all duration-200 disabled:opacity-40 disabled:pointer-events-none shadow-none border-0"
            style={{
              fontFamily: "Inter, sans-serif",
              backgroundImage: page === 1 ? undefined : BTN_GRAD,
              backgroundColor: page === 1 ? "#e0e8f4" : undefined,
              color: page === 1 ? "#79859b" : "white",
            }}
          >
            <ChevronIcon direction="left" />
            Previous
          </Button>

          {/* Page numbers */}
          <div className="flex items-center gap-2">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => {
              const isActive = p === page;
              return (
                <Button variant="unstyled"
                  key={p}
                  onClick={() => goToPage(p)}
                  className="size-11 rounded-full text-sm font-semibold transition-all duration-200 hover:shadow-md active:scale-[0.97] border-0 p-0"
                  style={{
                    fontFamily: "Inter, sans-serif",
                    backgroundImage: isActive ? BTN_GRAD : undefined,
                    backgroundColor: isActive ? undefined : "white",
                    color: isActive ? "white" : "#1a1a1a",
                    boxShadow: isActive ? "0 4px 16px rgba(49,99,255,0.25)" : "0 2px 8px rgba(0,0,0,0.06)",
                  }}
                >
                  {p}
                </Button>
              );
            })}
          </div>

          {/* Next */}
          <Button variant="unstyled"
            onClick={() => goToPage(page + 1)}
            disabled={page === totalPages}
            className="flex items-center gap-2 h-11 px-5 rounded-full font-medium text-sm transition-all duration-200 disabled:opacity-40 disabled:pointer-events-none shadow-none border-0"
            style={{
              fontFamily: "Inter, sans-serif",
              backgroundImage: page === totalPages ? undefined : BTN_GRAD,
              backgroundColor: page === totalPages ? "#e0e8f4" : undefined,
              color: page === totalPages ? "#79859b" : "white",
            }}
          >
            Next
            <ChevronIcon direction="right" />
          </Button>

        </div>
      )}

    </section>
  );
}
