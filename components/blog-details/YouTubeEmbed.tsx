"use client";

/**
 * One YouTube video of the YouTube Video Embed component. The player is not loaded until the visitor presses play
 * (a lightweight thumbnail is shown instead), so a page with many videos stays fast. With "autoplay" on, a video
 * starts muted only while it is mostly on screen and pauses when it scrolls away, so videos do not play together.
 * Privacy-enhanced embed (youtube-nocookie). The "Watch on YouTube" link is always shown as the fallback.
 */
import CoordinatedVideoFrame from "@/components/ui/CoordinatedVideoFrame";
import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { embedSrc, VIDEO_ASPECTS, type VideoOptions } from "@/lib/cms/blogs/youtube";

import { pauseYouTubeFrame } from "@/lib/video-playback";

export default function YouTubeEmbed({ id, title, watchUrl, options, preview = false }: { id: string; title: string; watchUrl: string; options: VideoOptions; preview?: boolean }) {
  const [playing, setPlaying] = useState(false);
  // High-quality thumbnail first; YouTube has no HD image for some videos, so fall back to the standard one.
  const hdThumb = `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;
  const standardThumb = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  const [thumb, setThumb] = useState(hdThumb);
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const ratio = VIDEO_ASPECTS.find((item) => item.value === options.aspect)?.ratio ?? 16 / 9;
  const label = title || "YouTube video";

  useEffect(() => {
    // Editor previews never autoplay; the public page starts a video only when it is mostly visible.
    if (!options.autoplay || preview || !wrap.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.intersectionRatio >= 0.6) setPlaying(true);
        else if (entry.intersectionRatio < 0.2) pauseYouTubeFrame(frame.current);
      }
    }, { threshold: [0.2, 0.6] });
    observer.observe(wrap.current);
    return () => observer.disconnect();
  }, [options.autoplay, preview]);

  return <div className="space-y-2">
    <div ref={wrap} className="relative w-full overflow-hidden rounded-xl bg-slate-900" style={{ aspectRatio: ratio }}>
      {playing
        ? <CoordinatedVideoFrame ref={frame} src={embedSrc(id, options, { autoplay: true })} title={label} className="absolute inset-0 size-full" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen={options.fullscreen} />
        : <button type="button" onClick={() => setPlaying(true)} aria-label={`Play video: ${label}`} className="group absolute inset-0 size-full">
          {/* Remote YouTube thumbnail (i.ytimg.com is an approved image host): a plain image keeps it lazy and unoptimised. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumb} onError={() => { if (thumb !== standardThumb) setThumb(standardThumb); }} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-[1.02] motion-reduce:transition-none" />
          <span className="absolute inset-0 bg-slate-950/20 transition group-hover:bg-slate-950/10" aria-hidden />
          <span className="absolute left-1/2 top-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-emerald-800 shadow-lg transition group-hover:scale-105 motion-reduce:transition-none"><Play size={22} className="ml-0.5" aria-hidden /></span>
        </button>}
    </div>
    <p className="text-right text-xs"><a href={watchUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-800 underline underline-offset-2">Watch on YouTube</a></p>
  </div>;
}
