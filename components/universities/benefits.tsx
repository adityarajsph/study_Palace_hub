"use client";

import CoordinatedVideoFrame from "@/components/ui/CoordinatedVideoFrame";
import { embedSrc as embedUrlFor, parseYouTubeId, videoOptionsOf } from "@/lib/cms/blogs/youtube";
import type { StaticImageData } from "next/image";
import { GraduationCap, Play } from "lucide-react";
import univCampusImg from "@/public/home/univ-campus.jpg";
import OptionalImage from "@/components/ui/OptionalImage";

/**
 * Benefits — "Benefits of Studying MBBS in <University>" section:
 * dark navy band with decorative circles; eyebrow line, green+blue two-tone
 * heading, a left stack of numbered white benefit cards and a right YouTube
 * video card (embed when `videoUrl` is set, poster + play overlay otherwise).
 *
 * CMS compatibility (same approach as `admissionProcess.tsx` / `documents.tsx`):
 *  - Every prop is optional with a default from `DEFAULT_CONTENT`, so a CMS can
 *    render it with plain JSON via `<BenefitsSection {...cmsContent} />`.
 *  - Card numbers derive from array order ("01", "02", …) — reordering or
 *    adding/removing items renumbers automatically.
 */

type BenefitItem = {
    /** Card title, e.g. "Globally Recognized Degree". Doubles as the React key. */
    title: string;
    /** Card description (small muted text). */
    description: string;
};

type BenefitsProps = {
    /** Accessible label for the section (visually hidden). */
    sectionLabel?: string;
    /** Small uppercase eyebrow above the heading (teal, with a leading dash). */
    eyebrow?: string;
    /** Heading part in green (before the university name). */
    titleGreen?: string;
    /** Heading part in blue (the university name part). */
    titleBlue?: string;
    /** Numbered benefit cards (left column). */
    benefits?: BenefitItem[];
    /** YouTube URL; empty string keeps the placeholder poster card. */
    videoUrl?: string;
    /** Title of the video (iframe title + overlay heading). */
    videoTitle?: string;
    /** Small line under the overlay title (channel/brand name). */
    videoBadge?: string;
    /** Bottom-right pseudo-YouTube label on the placeholder card. */
    watchLabel?: string;
    /** Placeholder thumbnail — URL string (CMS) or static image import. */
    videoPoster?: StaticImageData | string;
};

export const DEFAULT_CONTENT: Required<BenefitsProps> = {
    sectionLabel: "Benefits of studying at this university",
    eyebrow: "Why Samara State",
    titleGreen: "Benefits of Studying MBBS in",
    titleBlue: "Samara State Medical University, Russia",
    benefits: [
        {
            title: "Globally Recognized Degree",
            description:
                "Accredited by WHO, MCI/NMC, and UNESCO, allowing graduates to practice medicine globally after clearing the screening tests.",
        },
        {
            title: "Advanced Research Facilities",
            description:
                "Home to some of Russia's most specialized medical research centers, including their own specialized university hospitals.",
        },
        {
            title: "English Medium Education",
            description:
                "A dedicated faculty for international students providing 100% English-medium instruction for the entire duration of the course.",
        },
        {
            title: "Affordable Tuition & Living",
            description:
                "High-quality education at a fraction of the cost compared to private medical colleges in India or the West.",
        },
    ],
    // TODO: set a real YouTube URL (watch?v=… links are rewritten to embed/)
    videoUrl: "",
    videoTitle: "FMGE Classes at Samara State Medical University",
    videoBadge: "Study Palace Hub",
    watchLabel: "Watch on YouTube",
    videoPoster: univCampusImg,
};

/**
 * Rendered width of the video poster box (measured in-browser; the box is `fill` inside `aspect-video`).
 * Mobile/tablet: single column, section padding px-4 / sm:px-6.
 * Desktop (lg, 1024px+): 5fr/7fr grid inside px-25 padding with a gap-10 (40px); the video column is 7/12 of that.
 * From 1280px the max-w-7xl container stops growing and the card bleeds to the viewport's right edge, adding
 * (100vw - 1280px) / 2 + 100px (the lg:-mr-[…] rule), which gives 50vw + ~67px (≈1027px at 1920px).
 */
const VIDEO_POSTER_SIZES =
    "(max-width: 639px) calc(100vw - 2rem), " +
    "(max-width: 1023px) calc(100vw - 3rem), " +
    "(max-width: 1079px) calc((100vw - 240px) * 7 / 12), " +
    "(max-width: 1279px) calc((100vw - 240px) * 7 / 12 + (100vw - 1080px) / 2), " +
    "calc(50vw + 67px)";

export default function BenefitsSection({
    sectionLabel = DEFAULT_CONTENT.sectionLabel,
    eyebrow = DEFAULT_CONTENT.eyebrow,
    titleGreen = DEFAULT_CONTENT.titleGreen,
    titleBlue = DEFAULT_CONTENT.titleBlue,
    benefits = DEFAULT_CONTENT.benefits,
    videoUrl = DEFAULT_CONTENT.videoUrl,
    videoTitle = DEFAULT_CONTENT.videoTitle,
    videoBadge = DEFAULT_CONTENT.videoBadge,
    watchLabel = DEFAULT_CONTENT.watchLabel,
    videoPoster = DEFAULT_CONTENT.videoPoster,
}: BenefitsProps) {
    // Any supported YouTube link through the shared parser; an unsupported value shows the poster.
    const videoId = parseYouTubeId(videoUrl ?? "");
    const embedSrc = videoId ? embedUrlFor(videoId, videoOptionsOf({})) : "";

    return (
        <section
            aria-label={sectionLabel}
            className="relative overflow-hidden bg-[linear-gradient(150deg,#0e2438_0%,#0b1a2b_100%)] py-16 lg:py-24"
        >
            {/* Decorative circles */}
            <div
                aria-hidden="true"
                className="absolute -right-32 -top-44 size-112 rounded-full border border-emerald-500/10"
            />
            <div
                aria-hidden="true"
                className="absolute -left-40 top-1/2 size-[23rem] -translate-y-1/2 rounded-full bg-teal-900/30"
            />

            <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-25">
                {/* Eyebrow + two-tone heading */}
                <div className="flex items-center gap-2">
                    <span
                        aria-hidden="true"
                        className="h-px flex-none w-4 bg-teal-300"
                    />
                    <p className="text-xs font-semibold uppercase tracking-[0.25em] text-teal-300">
                        {eyebrow}
                    </p>
                </div>
                <div className="mt-3 flex gap-4">
                    <div
                        aria-hidden="true"
                        className="w-1.5 flex-none rounded-full bg-green-600"
                    />
                    <h2 className="max-w-3xl bg-linear-to-r from-brand-green to-brand-blue bg-clip-text text-[clamp(1.35rem,3vw,1.9rem)] font-medium leading-tight text-transparent">
                        <span>{titleGreen}</span>{" "}
                        <span>{titleBlue}</span>
                    </h2>
                </div>

                <div className="mt-10 grid grid-cols-1 items-center gap-12 lg:grid-cols-[5fr_7fr] lg:gap-10">
                    {/* Left: numbered benefit cards */}
                    <ul className="flex flex-col gap-4">
                        {benefits.map((benefit, index) => (
                            <li
                                key={`benefit-${index}`}
                                className="flex items-start gap-4 rounded-xl bg-white p-4 shadow-md"
                            >
                                <span
                                    aria-hidden="true"
                                    className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-sky-100 text-xs font-bold text-blue-700"
                                >
                                    {String(index + 1).padStart(2, "0")}
                                </span>
                                <div>
                                    <h3 className="text-sm font-semibold text-[#16224a]">
                                        {benefit.title}
                                    </h3>
                                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                                        {benefit.description}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ul>

                    {/* Right: video card (placeholder until videoUrl is set) */}
                    {/* Desktop: bleeds to the right edge of the viewport, rounded top-left corner only */}
                    <div className="self-center overflow-hidden rounded-2xl bg-black shadow-lg ring-1 ring-white/10 lg:-mr-[max(0px,calc((100vw-80rem)/2+6.25rem))] lg:rounded-none lg:rounded-tl-2xl">
                        {embedSrc ? (
                            <CoordinatedVideoFrame
                                src={embedSrc}
                                title={videoTitle}
                                className="aspect-video w-full"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                allowFullScreen
                            />
                        ) : (
                            <div className="relative aspect-video">
                                <OptionalImage
                                    src={videoPoster}
                                    fallback={DEFAULT_CONTENT.videoPoster}
                                    alt={videoTitle}
                                    fill
                                    className="object-cover"
                                    sizes={VIDEO_POSTER_SIZES}
                                />
                                <div
                                    aria-hidden="true"
                                    className="absolute inset-0 bg-black/20"
                                />

                                {/* Top-left caption overlay (mimics the YouTube embed header) */}
                                <div className="absolute inset-x-0 top-0 flex items-center gap-2 bg-black/25 p-3">
                                    <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-white/90">
                                        <GraduationCap
                                            aria-hidden="true"
                                            className="h-4 w-4 text-blue-700"
                                        />
                                    </span>
                                    <div className="min-w-0">
                                        <p className="truncate text-xs font-semibold text-white">
                                            {videoTitle}
                                        </p>
                                        <p className="truncate text-[10px] text-white/80">
                                            {videoBadge}
                                        </p>
                                    </div>
                                </div>

                                {/* Center play pill (placeholder, TODO: remove once videoUrl is set) */}
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <span className="flex h-12 w-16 items-center justify-center rounded-[10px] bg-[#ff0000] shadow-md">
                                        <Play
                                            aria-hidden="true"
                                            className="h-6 w-6 fill-white text-white"
                                        />
                                    </span>
                                </div>

                                {/* Bottom-right watch label */}
                                <p className="absolute bottom-2 right-4 text-[10px] text-white/90">
                                    {watchLabel}
                                </p>
                                <div
                                    aria-hidden="true"
                                    className="absolute bottom-2 right-2 flex h-4 w-10 items-center justify-center rounded text-[8px] font-bold text-white"
                                    style={{ background: "#ff0000" }}
                                >
                                    YouTube
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
}
