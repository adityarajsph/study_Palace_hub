"use client";

import chhattisgarhImg from "@/public/countries/russia/chhattisgarh.webp";
import { ArrowRight } from "lucide-react";
import type { StaticImageData } from "next/image";
import Link from "next/link";
import OptionalImage from "@/components/ui/OptionalImage";

type OverviewProps = {
    /** Accessible label for the section (visually hidden). */
    sectionLabel?: string;
    /** Heading part rendered in green (first line). */
    titleGreen?: string;
    /** Heading part rendered in blue (second line). */
    titleBlue?: string;
    /** Intro paragraphs shown under the heading. */
    paragraphs?: string[];
    /** CTA link target. */
    ctaHref?: string;
    /** CTA link text. */
    ctaLabel?: string;
    /** Photo on the right (static import or URL string). */
    imageSrc?: StaticImageData | string;
    /** Alt text for the photo. */
    imageAlt?: string;
    /** Big number inside the overlapping badge, e.g. "14+ Years". */
    badgeCount?: string;
    /** Small caption inside the overlapping badge. */
    badgeText?: string;
};

export const DEFAULT_CONTENT: Required<OverviewProps> = {
    sectionLabel: "University overview and introduction",
    titleGreen: "University Overview &",
    titleBlue: "Introduction",
    paragraphs: [
        "Located in the city of Samara, this university has become a preferred destination for international students, especially Indian students who are looking for MBBS in Russia. With modern infrastructure, experienced faculty, and globally recognized degrees, Samara State Medical University offers a strong foundation for a successful medical career.",
        "One of the key reasons behind its popularity is the balance it offers between quality and affordability. Students not only receive theoretical excellence but also gain practical exposure through clinical training in well-equipped hospitals.",
        "Established in 1919, the university has a long-standing academic excellence and is highly trusted for MBBS in Russia for Indian students, offering a stable and reputed medical education system.",
    ],
    ctaHref: "/contact-us",
    ctaLabel: "Read More About Us",
    imageSrc: chhattisgarhImg,
    imageAlt: "University campus interior",
    badgeCount: "14+ Years",
    badgeText: "Academic Excellence & Heritage",
};

export default function UniversityOverview({
    sectionLabel = DEFAULT_CONTENT.sectionLabel,
    titleGreen = DEFAULT_CONTENT.titleGreen,
    titleBlue = DEFAULT_CONTENT.titleBlue,
    paragraphs = DEFAULT_CONTENT.paragraphs,
    ctaHref = DEFAULT_CONTENT.ctaHref,
    ctaLabel = DEFAULT_CONTENT.ctaLabel,
    imageSrc = DEFAULT_CONTENT.imageSrc,
    imageAlt = DEFAULT_CONTENT.imageAlt,
    badgeCount = DEFAULT_CONTENT.badgeCount,
    badgeText = DEFAULT_CONTENT.badgeText,
}: OverviewProps) {
    return (
        <section aria-label={sectionLabel} className="bg-[#f3f8f6] py-16 lg:py-24">
            <div className="mx-auto grid max-w-7xl grid-cols-1
             items-center gap-12 px-4 sm:px-8 lg:px-25 lg:grid-cols-[5fr_6fr] lg:gap-16">
                {/* Left: heading + paragraphs + CTA */}
                <div>
                    <div className="flex gap-4">
                        <div
                            aria-hidden="true"
                            className="w-1.5 flex-none rounded-full bg-green-600"
                        />
                        <h2 className="text-3xl font-semibold leading-snug lg:text-4xl">
                            <span className="text-green-600">{titleGreen}</span>{" "}
                            <span className="block text-blue-600">{titleBlue}</span>
                        </h2>
                    </div>

                    <div className="mt-8 space-y-6 text-sm leading-relaxed text-gray-600 lg:pl-5.5">
                        {paragraphs.map((paragraph, index) => (
                            <p key={`paragraph-${index}`}>{paragraph}</p>
                        ))}
                    </div>

                    <Link
                        href={ctaHref}
                        className="mt-10 inline-flex items-center gap-2 rounded-lg bg-linear-to-r from-green-600 to-blue-600 px-8 py-4 text-sm font-medium text-white shadow-md transition-opacity hover:opacity-90 lg:ml-5.5"
                    >
                        {ctaLabel}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                </div>

                {/* Right: photo with overlapping badge */}
                <div className="relative">
                    <div className="overflow-hidden rounded-2xl">
                        <OptionalImage
                            src={imageSrc}
                            alt={imageAlt}
                            width={imageSrc && typeof imageSrc === "object" ? imageSrc.width : chhattisgarhImg.width}
                            height={imageSrc && typeof imageSrc === "object" ? imageSrc.height : chhattisgarhImg.height}
                            className="h-full w-full object-cover"
                            sizes="(max-width: 640px) calc(100vw - 32px), (max-width: 1024px) calc(100vw - 64px), 554px"
                            placeholder={imageSrc && typeof imageSrc === "object" ? "blur" : "empty"}
                        />
                    </div>

                    {/* The badge is shown only when it has text (no empty dark box). */}
                    {(badgeCount.trim() || badgeText.trim()) && <div className="absolute bottom-4 left-4 rounded-xl bg-[#0e1b2a] px-6 py-5 shadow-xl lg:-bottom-4 lg:-left-10">
                        <p className="text-xl font-bold text-white">{badgeCount}</p>
                        <p className="mt-1 text-xs text-blue-100">{badgeText}</p>
                    </div>}
                </div>
            </div>
        </section>
    );
}
