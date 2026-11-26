"use client";

import type { StaticImageData } from "next/image";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, BadgeCheck, FileText, Mail, MailOpen, Plane } from "lucide-react";
import univCampusImg from "@/public/home/univ-campus.jpg";
import OptionalImage from "@/components/ui/OptionalImage";

/**
 * AdmissionProcess — dark photo band with a horizontal step timeline
 * (heading → 5 numbered step cards on a dotted rail → gradient CTA button),
 * styled after the university page design.
 *
 * CMS compatibility:
 *  - Every prop is optional with a default from `DEFAULT_CONTENT`, so a CMS can
 *    render it with plain JSON via `<AdmissionProcessSection {...cmsContent} />`.
 *  - Steps reference icons by NAME string (see ICONS below) so step data stays
 *    serializable — no React nodes required. Unknown names fall back to "file-text".
 *  - Step numbers are derived from array order, NOT stored in the data
 *    (reordering/reducing the `steps` array renumbers automatically).
 *
 * Note: the section itself carries NO anchor id — when rendered via
 * `components/universities/sections.tsx` the wrapper `<div id="admission-process">`
 * provides the anchor for the sticky sub-nav. This avoids the duplicate-id
 * caveat the sibling sections have (they set the same id twice).
 */

/* Icon registry: lucide icons indexed by CMS-friendly kebab-case names. */
const ICONS: Record<string, LucideIcon> = {
    "file-text": FileText,
    mail: Mail,
    "mail-open": MailOpen,
    "badge-check": BadgeCheck,
    plane: Plane,
};

type AdmissionStep = {
    /** Card title, e.g. "Application Submission". */
    title: string;
    description: string;
    /** Icon NAME from the ICONS registry (kebab-case string, e.g. "plane"). */
    icon?: string;
    /** Optional explicit label ("Step 1" etc.); derived from array order when omitted. */
    stepLabel?: string;
};

type AdmissionProcessProps = {
    /** Accessible label for the section (visually hidden). */
    sectionLabel?: string;
    /** Full heading — rendered with a green→blue gradient (per the design). */
    title?: string;
    subtitle?: string;
    /** Step cards. Numbers come from the array order (Step 1, Step 2, …). */
    steps?: AdmissionStep[];
    ctaLabel?: string;
    /** Where the CTA button links (default: the in-page Free Counselling form). */
    ctaHref?: string;
    /** Band background photo — URL string (CMS) or static image import. */
    backgroundImageSrc?: StaticImageData | string;
    imageAlt?: string;
};

export const DEFAULT_CONTENT: Required<AdmissionProcessProps> = {
    sectionLabel: "University admission process",
    title: "Samara State Medical University Admission Process",
    subtitle:
        "The admission process is simple and transparent, here's a step-by-step guide.",
    steps: [
        {
            title: "Application Submission",
            description:
                "Students need to fill out the application form and submit the required documents, including academic certificates, passport copy, and NEET scorecard.",
            icon: "file-text",
        },
        {
            title: "Admission Letter",
            description:
                "Once the documents are verified, the university issues an official admission letter.",
            icon: "mail",
        },
        {
            title: "Invitation Letter",
            description:
                "After confirmation, students receive an official invitation from the university, which is required for the visa process.",
            icon: "mail-open",
        },
        {
            title: "Visa Application",
            description:
                "Students must apply for a Russian visa with the necessary documents.",
            icon: "badge-check",
        },
        {
            title: "Travel and Enrolment",
            description:
                "After receiving the visa, students travel to Russia and complete their enrolment at the university.",
            icon: "plane",
        },
    ],
    ctaLabel: "Start Your Admission Process",
    ctaHref: "#free-counselling",
    backgroundImageSrc: univCampusImg,
    imageAlt: "",
};

export default function AdmissionProcessSection({
    sectionLabel = DEFAULT_CONTENT.sectionLabel,
    title = DEFAULT_CONTENT.title,
    subtitle = DEFAULT_CONTENT.subtitle,
    steps = DEFAULT_CONTENT.steps,
    ctaLabel = DEFAULT_CONTENT.ctaLabel,
    ctaHref = DEFAULT_CONTENT.ctaHref,
    backgroundImageSrc = DEFAULT_CONTENT.backgroundImageSrc,
    imageAlt = DEFAULT_CONTENT.imageAlt,
}: AdmissionProcessProps) {
    return (
        <section
            aria-label={sectionLabel}
            className="relative overflow-hidden py-14 lg:py-20"
        >
            {/* Background photo + dark overlay */}
            <OptionalImage
                src={backgroundImageSrc}
                alt={imageAlt}
                fill
                className="object-cover"
                sizes="100vw"
            />
            <div
                aria-hidden="true"
                className="absolute inset-0 bg-[#0a1828]/92"
            />

            <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
                <div className="flex gap-4">
                    <div
                        aria-hidden="true"
                        className="w-1.5 flex-none rounded-full bg-green-600"
                    />
                    <h2 className="bg-linear-to-r from-brand-green to-brand-blue bg-clip-text pb-1 text-[clamp(1.5rem,3.5vw,2.25rem)] font-medium leading-tight text-transparent">
                        {title}
                    </h2>
                </div>
                <p className="mt-3 text-sm text-gray-200">
                    {subtitle}
                </p>

                {/* Timeline rail with dots — desktop only. Dots sit under each card's icon (card padding 16px + half icon 20px − half dot 6px). */}
                <div
                    aria-hidden="true"
                    className="relative mt-10 hidden lg:block"
                >
                    <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/50" />
                    <div className="grid grid-cols-5 gap-3">
                        {steps.map((step, index) => (
                            <div
                                key={`step-${index}`}
                                className="flex pl-[30px]"
                            >
                                <span
                                    className={`relative z-10 block size-3 rounded-full ${
                                        index === steps.length - 1 ? "bg-blue-600" : "bg-white"
                                    }`}
                                />
                            </div>
                        ))}
                    </div>
                </div>

                {/* Step cards */}
                <ol className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:mt-2 lg:grid-cols-5 lg:gap-3">
                    {steps.map((step, index) => {
                        const StepIcon = ICONS[step.icon ?? ""] ?? FileText;
                        return (
                            <li
                                key={`step-${index}`}
                                className="rounded-xl border border-white/15 bg-[#0b1628]/80 p-4 shadow-[0_8px_24px_rgba(0,0,0,0.3)] backdrop-blur-sm"
                            >
                                <div className="flex items-start gap-3">
                                    <span className="flex size-10 flex-none items-center justify-center rounded-lg bg-white shadow-sm">
                                        <StepIcon
                                            aria-hidden="true"
                                            className="size-5 text-slate-700"
                                            strokeWidth={1.75}
                                        />
                                    </span>
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-emerald-400">
                                            {step.stepLabel ?? `Step ${index + 1}`}
                                        </p>
                                        <h3 className="mt-0.5 text-sm font-bold leading-snug text-white">
                                            {step.title}
                                        </h3>
                                    </div>
                                </div>
                                <p className="mt-3 text-xs leading-relaxed text-gray-200">
                                    {step.description}
                                </p>
                            </li>
                        );
                    })}
                </ol>

                {/* CTA */}
                <div className="mt-10 flex justify-center">
                    <Link
                        href={ctaHref}
                        className="group inline-flex items-center gap-2 rounded-md bg-linear-to-r from-emerald-500 to-blue-600 px-6 py-3 text-sm font-medium text-white shadow-md transition-opacity hover:opacity-90"
                    >
                        {ctaLabel}
                        <ArrowRight
                            aria-hidden="true"
                            className="h-4 w-4 transition-transform group-hover:translate-x-1"
                        />
                    </Link>
                </div>
            </div>
        </section>
    );
}
