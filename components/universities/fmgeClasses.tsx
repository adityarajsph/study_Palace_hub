"use client";

import CoordinatedVideoFrame from "@/components/ui/CoordinatedVideoFrame";
import { embedSrc as embedUrlFor, parseYouTubeId, videoOptionsOf } from "@/lib/cms/blogs/youtube";
import bgDoctorImg from "@/public/bg-doctor.jpg";
import { Play } from "lucide-react";
import type { StaticImageData } from "next/image";
import type { ReactNode } from "react";
import OptionalImage from "@/components/ui/OptionalImage";
import { FMGE_SAMPLE_CONTENT } from "./sampleContent";

type FmgeFeature = {
    label: string;
    icon: ReactNode;
};

type FmgeClassesProps = {
    /** Anchor id for the sub-nav (WITHOUT the leading "#" — e.g. "fmge-classes"). */
    anchorId?: string;
    /** Accessible label for the section (visually hidden). */
    sectionLabel?: string;
    /** Blue heading next to the green bar. */
    title?: string;
    /** Intro paragraph under the heading. */
    intro?: string;
    /** Light feature rows (icon + label bars). */
    features?: FmgeFeature[];
    /** Italic quote in the tinted box with green bar. */
    quote?: string;
    /** YouTube watch/embed URL; when empty a placeholder thumbnail is shown. */
    videoUrl?: string;
    /** Title of the video (used for the iframe title + caption link). */
    videoTitle?: string;
    /** Small caption under the video card. */
    videoCaption?: string;
    /* --- Bottom block --- */
    pathwaysTitle?: string;
    pathwaysParagraphs?: string[];
    /** Brand line under the paragraphs (uppercase label + icon). */
    standardsLabel?: string;
    standardsIcon?: ReactNode;
    /** Thumbnail shown when videoUrl is empty. */
    videoPoster?: StaticImageData | string;
};

export const DEFAULT_CONTENT: Required<FmgeClassesProps> = FMGE_SAMPLE_CONTENT;

export default function FmgeClassesSection({
    anchorId = DEFAULT_CONTENT.anchorId,
    sectionLabel = DEFAULT_CONTENT.sectionLabel,
    title = DEFAULT_CONTENT.title,
    intro = DEFAULT_CONTENT.intro,
    features = DEFAULT_CONTENT.features,
    quote = DEFAULT_CONTENT.quote,
    videoUrl = DEFAULT_CONTENT.videoUrl,
    videoTitle = DEFAULT_CONTENT.videoTitle,
    videoCaption = DEFAULT_CONTENT.videoCaption,
    videoPoster = DEFAULT_CONTENT.videoPoster,
    pathwaysTitle = DEFAULT_CONTENT.pathwaysTitle,
    pathwaysParagraphs = DEFAULT_CONTENT.pathwaysParagraphs,
    standardsLabel = DEFAULT_CONTENT.standardsLabel,
    standardsIcon = DEFAULT_CONTENT.standardsIcon,
}: FmgeClassesProps) {
    // Any supported YouTube link (watch, youtu.be, Shorts, embed, live) through the shared parser; an
    // unsupported value shows the poster instead of a broken frame.
    const videoId = parseYouTubeId(videoUrl ?? "");
    const embedSrc = videoId ? embedUrlFor(videoId, videoOptionsOf({})) : "";

    return (
        <section
            id={anchorId}
            aria-label={sectionLabel}
            className="bg-white py-16 lg:py-24"
        >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-25">
                {/* Top: left copy + right video card */}
                <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-2 lg:gap-10">
                    {/* Left: heading, intro, features, quote */}
                    <div>
                        <div className="flex gap-4">
                            <div
                                aria-hidden="true"
                                className="w-1.5 flex-none rounded-full bg-green-600"
                            />
                            <h2 className="bg-linear-to-r from-brand-green to-brand-blue bg-clip-text pb-1 text-2xl font-medium leading-tight text-transparent lg:text-3xl">
                                {title}
                            </h2>
                        </div>

                        <p className="mt-6 text-xs leading-relaxed text-slate-500">
                            {intro}
                        </p>

                        <div className="mt-6 space-y-2.5">
                            {features.map((feature, index) => (
                                <div
                                    key={`feature-${index}`}
                                    className="flex min-h-10 items-center gap-3 rounded-lg border border-slate-200 bg-[#eef0f7] px-4 py-3"
                                >
                                    {feature.icon}
                                    <span className="text-xs font-medium text-slate-700">
                                        {feature.label}
                                    </span>
                                </div>
                            ))}
                        </div>

                        <div className="mt-6 flex items-stretch gap-3 rounded-lg bg-[#eaf1fd] p-4">
                            <div
                                aria-hidden="true"
                                className="w-1 flex-none self-stretch rounded-full bg-green-600"
                            />
                            <p className="text-sm font-semibold italic">
                                <span className="bg-linear-to-r from-brand-green to-brand-blue bg-clip-text text-transparent">
                                    &ldquo;{quote}&rdquo;
                                </span>
                            </p>
                        </div>
                    </div>

                    {/* Right: video card (placeholder until videoUrl is set) */}
                    <div className="overflow-hidden rounded-2xl bg-white shadow-lg">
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
                                    width={videoPoster && typeof videoPoster === "object" ? videoPoster.width : bgDoctorImg.width}
                                    height={videoPoster && typeof videoPoster === "object" ? videoPoster.height : bgDoctorImg.height}
                                    className="h-full w-full object-cover"
                                    placeholder={videoPoster && typeof videoPoster === "object" ? "blur" : "empty"}
                                    sizes="(max-width: 639px) calc(100vw - 2rem), (max-width: 1023px) calc(100vw - 3rem), (max-width: 1279px) calc((100vw - 15rem) / 2), 520px"
                                />
                                {/* TODO: replace with a real YouTube embed once videoUrl is provided */}
                                <div
                                    aria-hidden="true"
                                    className="absolute inset-0 bg-black/20"
                                />
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <span className="flex h-12 w-16 items-center justify-center rounded-[10px] bg-[#ff0000] shadow-md">
                                        <Play
                                            className="h-6 w-6 fill-white text-white"
                                            aria-hidden="true"
                                        />
                                    </span>
                                </div>
                            </div>
                        )}
                        <div className="flex items-center gap-4 px-6 py-4">
                            <div
                                aria-hidden="true"
                                className="h-8 w-1 flex-none rounded-full bg-green-600"
                            />
                            <p className="text-sm font-medium text-blue-600">
                                {videoCaption}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Bottom: career pathways block */}
                <div className="mt-12">
                    <h3 className="text-lg font-semibold text-green-600">
                        {pathwaysTitle}
                    </h3>
                    <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-500">
                        {pathwaysParagraphs.map((paragraph, index) => (
                            <p key={`paragraph-${index}`}>{paragraph}</p>
                        ))}
                    </div>
                    <div className="mt-5 flex items-center gap-3">
                        {standardsIcon}
                        <span className="text-xs font-bold uppercase tracking-[0.15em] text-teal-600">
                            {standardsLabel}
                        </span>
                    </div>
                </div>
            </div>
        </section>
    );
}
