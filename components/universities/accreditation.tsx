"use client";

import { BadgeCheck, Building2, Check, GraduationCap } from "lucide-react";
import type { ReactNode } from "react";
import OptionalImage from "@/components/ui/OptionalImage";
import { ACCREDITATION_SAMPLE_CONTENT } from "./sampleContent";

type AccreditationCard = {
    title: string;
    description: string;
    /** Icon rendered left of the title. */
    icon: ReactNode | string;
    logoSrc?: string;
    logoAlt?: string;
    href?: string;
};

type AccreditationProps = {
    /** Anchor id for the sub-nav (use WITHOUT the leading "#" — e.g. "accreditation"). */
    anchorId?: string;
    /** Accessible label for the section (visually hidden). */
    sectionLabel?: string;
    /** Small uppercase label above the heading. */
    eyebrow?: string;
    heading?: string;
    paragraphs?: string[];
    /** Bold stand-out quote under the paragraphs. */
    quote?: string;
    /** Lead-in line above the checklist. */
    checklistLabel?: string;
    /** Green-check bullet items. */
    checklist?: string[];
    /** Two stacked white cards on the right. */
    cards?: AccreditationCard[];
    /** Title of the full-width white card at the bottom. */
    highlightTitle?: string;
    /** Body of the full-width white card at the bottom. */
    highlightText?: string;
    highlightIcon?: ReactNode;
};

export const DEFAULT_CONTENT: Required<AccreditationProps> = ACCREDITATION_SAMPLE_CONTENT;

export default function AccreditationSection({
    anchorId = "accreditation",
    sectionLabel = "Recognition and accreditation",
    eyebrow = DEFAULT_CONTENT.eyebrow,
    heading = DEFAULT_CONTENT.heading,
    paragraphs = DEFAULT_CONTENT.paragraphs,
    quote = DEFAULT_CONTENT.quote,
    checklistLabel = DEFAULT_CONTENT.checklistLabel,
    checklist = DEFAULT_CONTENT.checklist,
    cards = DEFAULT_CONTENT.cards,
    highlightTitle = DEFAULT_CONTENT.highlightTitle,
    highlightText = DEFAULT_CONTENT.highlightText,
    highlightIcon = DEFAULT_CONTENT.highlightIcon,
}: AccreditationProps) {
    return (
        <section
            id={anchorId}
            aria-label={sectionLabel}
            className="bg-[radial-gradient(120%_140%_at_88%_35%,#2b4fd8_0%,#17307f_45%,#0a1740_100%)] py-9 lg:py-15"
        >
            <div className="mx-auto max-w-7xl px-6 sm:px-8 lg:px-15">
                {/* Top: left copy + right cards */}
                <div className="grid grid-cols-1 gap-12 lg:grid-cols-[6fr_5fr] lg:gap-16">
                    {/* Left: heading, paragraphs, quote, checklist */}
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-teal-300">
                            {eyebrow}
                        </p>
                        <h2 className="mt-3 text-3xl font-semibold text-white lg:text-4xl">
                            {heading}
                        </h2>

                        <div className="mt-8 space-y-5 text-sm leading-relaxed text-blue-100/80">
                            {paragraphs.map((paragraph, index) => (
                                <p key={`paragraph-${index}`}>{paragraph}</p>
                            ))}
                        </div>

                        <p className="mt-6 text-sm font-semibold leading-relaxed text-white">
                            {quote}
                        </p>

                        <p className="mt-6 text-xs text-blue-100/70">{checklistLabel}</p>
                        <ul className="mt-3 space-y-2">
                            {checklist.map((item, index) => (
                                <li
                                    key={`checklist-${index}`}
                                    className="flex items-start gap-2 text-xs text-blue-100/90"
                                >
                                    <Check
                                        className="mt-0.5 h-3.5 w-3.5 flex-none text-teal-400"
                                        aria-hidden="true"
                                    />
                                    {item}
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Right: stacked accreditation cards */}
                    <div className="flex flex-col justify-center gap-6">
                        {cards.map((card, index) => (
                            (() => {
                                const icon = typeof card.icon !== "string" ? card.icon : card.icon === "building" ? <Building2 className="h-6 w-6 text-sky-400" aria-hidden="true" /> : card.icon === "graduation-cap" ? <GraduationCap className="h-6 w-6 text-teal-500" aria-hidden="true" /> : card.icon === "globe" ? <Building2 className="h-6 w-6 text-sky-400" aria-hidden="true" /> : card.icon === "shield-check" ? <Check className="h-6 w-6 text-teal-500" aria-hidden="true" /> : <BadgeCheck className="h-6 w-6 text-teal-500" aria-hidden="true" />;
                                return (
                            <div
                                key={`card-${index}`}
                                className="relative overflow-hidden rounded-2xl bg-white p-5 shadow-lg lg:p-6"
                            >
                                <div
                                    aria-hidden="true"
                                    className="absolute left-0 top-1/2 h-2/3 w-1.5 -translate-y-1/2 rounded-r-full bg-linear-to-b from-teal-400 to-blue-600"
                                />
                                <div className="flex items-center gap-4">
                                    <OptionalImage src={card.logoSrc} alt={card.logoAlt ?? card.title} width={44} height={44} unoptimized className="size-11 rounded-lg object-contain" />
                                    {icon}
                                    <h3 className="text-lg font-semibold text-[#0f1e46]">
                                        {card.title}
                                    </h3>
                                </div>
                                <div className="mt-3 border-t border-slate-200 pt-3">
                                    <p className="text-xs leading-relaxed text-slate-500">
                                        {card.description}
                                    </p>
                                </div>
                                {card.href && <a href={card.href} className="mt-3 inline-block text-xs font-semibold text-blue-700 underline">Learn more</a>}
                            </div>
                                );
                            })()
                        ))}
                    </div>
                </div>

                {/* Bottom: full-width highlight card */}
                <div className="mt-12 rounded-2xl bg-white p-6 shadow-lg lg:p-8">
                    <div className="flex items-center gap-3">
                        {highlightIcon}
                        <h3 className="text-lg font-semibold text-[#0f1e46]">
                            {highlightTitle}
                        </h3>
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-blue-600/80">
                        {highlightText}
                    </p>
                </div>
            </div>
        </section>
    );
}
