"use client";

import univCampusImg from "@/public/home/univ-campus.jpg";
import { CircleCheck } from "lucide-react";
import type { StaticImageData } from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";

export type AdvancedTrainingProps = {
    /** Anchor id for the sub-nav (WITHOUT the leading "#"). */
    anchorId?: string;
    /** Accessible label for the section (visually hidden). */
    sectionLabel?: string;
    /** Heading part in green (first line). */
    titleGreen?: string;
    /** Heading part in blue (second line). */
    titleBlue?: string;
    /** Intro paragraph on the dark panel. */
    intro?: string;
    /** Teal-check bullet items. */
    highlights?: string[];
    /** Photo on the right half of the card (static import or URL string). */
    imageSrc?: StaticImageData | string;
    /** Alt text for the photo. */
    imageAlt?: string;
};

export const DEFAULT_CONTENT: Required<AdvancedTrainingProps> = {
    anchorId: "advanced-training",
    sectionLabel: "Advanced clinical training and labs",
    titleGreen: "Advanced Clinical",
    titleBlue: "Training & Labs",
    intro:
        "Strong focus on both theoretical knowledge and practical clinical training, helping students build deep medical understanding along with real-world skills. Our modern laboratories and research centers support hands-on learning and scientific research.",
    highlights: [
        "Modern simulation-based training",
        "Well-equipped medical research labs",
        "Extensive medical libraries",
    ],
    imageSrc: univCampusImg, // TODO: swap to a real laboratory photo when available
    imageAlt: "University clinical training laboratory",
};

export default function AdvancedTrainingSection({
    anchorId = DEFAULT_CONTENT.anchorId,
    sectionLabel = DEFAULT_CONTENT.sectionLabel,
    titleGreen = DEFAULT_CONTENT.titleGreen,
    titleBlue = DEFAULT_CONTENT.titleBlue,
    intro = DEFAULT_CONTENT.intro,
    highlights = DEFAULT_CONTENT.highlights,
    imageSrc = DEFAULT_CONTENT.imageSrc,
    imageAlt = DEFAULT_CONTENT.imageAlt,
}: AdvancedTrainingProps) {
    return (
        <section
            id={anchorId}
            aria-label={sectionLabel}
            className="bg-[linear-gradient(120deg,#e6f3ec_0%,#eef4ef_50%,#edf0fa_100%)] py-16 lg:py-24"
        >
            <div className="mx-auto max-w-7xl px-4 sm:px-6">
                <div className="grid overflow-hidden rounded-2xl shadow-xl lg:grid-cols-2">
                    {/* Left: dark navy panel */}
                    <div className="bg-[#142a44] p-8 lg:p-12">
                        <h2 className="text-2xl font-semibold leading-snug lg:text-3xl">
                            <span className="text-green-400">{titleGreen}</span>{" "}
                            <span className="block text-blue-400">{titleBlue}</span>
                        </h2>

                        <p className="mt-6 text-xs leading-relaxed text-blue-100/75">
                            {intro}
                        </p>

                        <ul className="mt-8 space-y-3">
                            {highlights.map((highlight) => (
                                <li
                                    key={highlight}
                                    className="flex items-start gap-2.5 text-xs text-blue-100/90"
                                >
                                    <CircleCheck
                                        className="mt-0.5 h-4 w-4 flex-none text-teal-400"
                                        aria-hidden="true"
                                    />
                                    {highlight}
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Right: photo */}
                    <div className="relative min-h-64 lg:min-h-96">
                        <OptionalImage
                            src={imageSrc}
                            fallback={DEFAULT_CONTENT.imageSrc}
                            alt={imageAlt}
                            width={imageSrc && typeof imageSrc === "object" ? imageSrc.width : univCampusImg.width}
                            height={imageSrc && typeof imageSrc === "object" ? imageSrc.height : univCampusImg.height}
                            sizes="(min-width: 1280px) 616px, (min-width: 1024px) 50vw, (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)"
                            className="h-full w-full object-cover"
                            placeholder={imageSrc && typeof imageSrc === "object" ? "blur" : "empty"}
                        />
                    </div>
                </div>
            </div>
        </section>
    );
}
