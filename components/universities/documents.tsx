"use client";

import type { StaticImageData } from "next/image";
import type { LucideIcon } from "lucide-react";
import { Camera, Copy, FileBadge, FileText, HeartPulse, Landmark, Mail } from "lucide-react";
import bgDoctorImg from "@/public/bg-doctor.jpg";
import OptionalImage from "@/components/ui/OptionalImage";

/**
 * Documents — "Documents Required For <University>" section:
 * mint→periwinkle gradient band; left = oval-clipped photo with an outer ring,
 * right = green-bar two-tone heading, intro paragraphs and a 2-col grid of
 * white document cards (tinted icon + label).
 *
 * CMS compatibility (same approach as `admissionProcess.tsx`):
 *  - Every prop is optional with a default from `DEFAULT_CONTENT`, so a CMS can
 *    render it with plain JSON via `<DocumentsSection {...cmsContent} />`.
 *  - Items reference icons by NAME string (see ICONS below) and colours by
 *    NAME string (see TONES below) — data stays serializable, no React nodes.
 *  - Unknown icon names fall back to "file-text", unknown tones to "blue".
 */

/* Icon registry: lucide icons indexed by CMS-friendly kebab-case names. */
const ICONS: Record<string, LucideIcon> = {
    "file-text": FileText,
    copy: Copy,
    camera: Camera,
    "file-badge": FileBadge,
    mail: Mail,
    landmark: Landmark,
    "heart-pulse": HeartPulse,
};

/* Colour tones for the icon chips, also referenced by NAME string. */
const TONES: Record<string, string> = {
    blue: "bg-blue-50 text-blue-600",
    red: "bg-red-50 text-red-600",
    green: "bg-emerald-50 text-emerald-600",
};

type DocumentItem = {
    /** Card label, e.g. "Passport-size photos". Doubles as the React key. */
    title: string;
    /** Icon NAME from the ICONS registry (kebab-case string, e.g. "mail"). */
    icon?: string;
    /** Chip colour NAME from the TONES registry ("blue" | "red" | "green"). */
    tone?: string;
};

type DocumentsProps = {
    /** Accessible label for the section (visually hidden). */
    sectionLabel?: string;
    /** Heading part in green (before the university name). */
    titleGreen?: string;
    /** Heading part in blue (the university name part). */
    titleBlue?: string;
    /** Intro paragraphs under the heading (order preserved). */
    paragraphs?: string[];
    /** Document cards (2-col grid, order preserved). */
    items?: DocumentItem[];
    /** Oval-clipped photo — URL string (CMS) or static image import. */
    imageSrc?: StaticImageData | string;
    imageAlt?: string;
};

export const DEFAULT_CONTENT: Required<DocumentsProps> = {
    sectionLabel: "Documents required",
    titleGreen: "Documents Required For",
    titleBlue: "Samara State Medical University",
    paragraphs: [
        "All Indian medical aspirants must ensure that they properly gather and organise the required documentation to avoid any unnecessary delays in the review process.",
        "The following documents are required to be submitted by Indian students for the MBBS program at Samara State Medical University.",
    ],
    items: [
        { title: "10th certificate and Mark Sheet", icon: "file-text" },
        { title: "Scan copy of 12th certificate and Mark Sheet", icon: "copy" },
        { title: "Passport-size photos", icon: "camera" },
        { title: "NEET Result / Admit Card", icon: "file-badge", tone: "red" },
        {
            title: "Official invitation letter of the Medical University of Russia",
            icon: "mail",
        },
        {
            title: "Issue of all documents by the Ministry of Foreign Affairs, New Delhi",
            icon: "landmark",
        },
        {
            title: "Medical report with HIV test result required at the time of Visa stamping",
            icon: "heart-pulse",
        },
        { title: "Xerox copy of Passport (First & Last pages)", icon: "copy" },
    ],
    imageSrc: bgDoctorImg,
    imageAlt: "Doctor in a white coat putting on surgical gloves",
};

export default function DocumentsSection({
    sectionLabel = DEFAULT_CONTENT.sectionLabel,
    titleGreen = DEFAULT_CONTENT.titleGreen,
    titleBlue = DEFAULT_CONTENT.titleBlue,
    paragraphs = DEFAULT_CONTENT.paragraphs,
    items = DEFAULT_CONTENT.items,
    imageSrc = DEFAULT_CONTENT.imageSrc,
    imageAlt = DEFAULT_CONTENT.imageAlt,
}: DocumentsProps) {
    return (
        <section
            aria-label={sectionLabel}
            className="bg-[linear-gradient(120deg,#e6f3ec_0%,#eef4ef_50%,#edf0fa_100%)] py-16 lg:py-24"
        >
            <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-4 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16">
                {/* Left: capsule-clipped photo (rectangle, top & bottom fully rounded) */}
                <div className="relative mx-auto aspect-3/4 w-64 sm:w-80 md:h-full lg:max-w-md">
                    <div
                        aria-hidden="true"
                        className="absolute -inset-3 rounded-t-full rounded-b-full border border-[#9db8d8]/50"
                    />
                    <div className="absolute inset-0 overflow-hidden rounded-t-full rounded-b-full">
                        <OptionalImage
                            src={imageSrc}
                            alt={imageAlt}
                            fill
                            className="object-cover"
                            sizes="(max-width: 640px) 256px, (max-width: 1024px) 320px, 448px"
                        />
                        
                    </div>
                </div>

                {/* Right: heading, intro paragraphs, document cards
                    (extra right padding so content breathes before the edge) */}
                <div className="lg:pr-10">
                    <div className="flex gap-4">
                        <div
                            aria-hidden="true"
                            className="w-1.5 flex-none rounded-full bg-green-600"
                        />
                        <h2 className="text-2xl font-semibold leading-snug lg:text-3xl">
                            <span className="text-green-700">{titleGreen}</span>{" "}
                            <span className="text-blue-600">{titleBlue}</span>
                        </h2>
                    </div>

                    <div className="mt-6 space-y-4 lg:pl-5.5">
                        {paragraphs.map((paragraph, index) => (
                            <p
                                key={`paragraph-${index}`}
                                className="text-xs leading-relaxed text-slate-500 sm:text-sm"
                            >
                                {paragraph}
                            </p>
                        ))}
                    </div>

                    <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {items.map((item, index) => {
                            const ItemIcon = ICONS[item.icon ?? ""] ?? FileText;
                            const tone = TONES[item.tone ?? "blue"] ?? TONES.blue;
                            return (
                                <li
                                    key={`item-${index}`}
                                    className="flex items-start gap-3 rounded-lg bg-white p-3.5 shadow-sm"
                                >
                                    <span
                                        className={`flex h-6 w-6 flex-none items-center justify-center rounded-md ${tone}`}
                                    >
                                        <ItemIcon
                                            aria-hidden="true"
                                            className="h-4 w-4"
                                        />
                                    </span>
                                    <span className="text-xs leading-relaxed text-slate-600">
                                        {item.title}
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </div>
        </section>
    );
}
