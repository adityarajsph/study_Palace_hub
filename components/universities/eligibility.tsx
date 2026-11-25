"use client";

import type { ReactNode } from "react";

export type EligibilityCriterion = {
    title: string;
    description: ReactNode;
};

type EligibilityProps = {
    anchorId?: string;
    sectionLabel?: string;
    heading?: string;
    intro?: string;
    criteria?: EligibilityCriterion[];
    /** Note under the cards. Plain text (CMS) or a React node. */
    footer?: ReactNode;
    /** Words inside a plain-text footer shown in the red emphasis style. */
    footerHighlight?: string;
};

/** Renders a plain-text footer with its first highlighted phrase emphasised, exactly like the original design. */
function FooterNote({ footer, highlight }: { footer: ReactNode; highlight: string }) {
    if (typeof footer !== "string" || !highlight || !footer.includes(highlight)) return <>{footer}</>;
    const start = footer.indexOf(highlight);
    return <>{footer.slice(0, start)}<strong className="text-red-400">{highlight}</strong>{footer.slice(start + highlight.length)}</>;
}

export const DEFAULT_CONTENT: Required<EligibilityProps> = {
    anchorId: "eligibility",
    sectionLabel: "Eligibility criteria",
    heading: "Eligibility Criteria",
    intro:
        "To secure admission in Samara State Medical University for MBBS, students must fulfill the following criteria:",
    criteria: [
        {
            title: "Education",
            description:
                "The applicant must have completed 10+2 education with Physics, Chemistry, and Biology.",
        },
        {
            title: "PCB marks",
            description:
                "A minimum of 50% marks in PCB subjects is required for general category students (40% for reserved categories).",
        },
        {
            title: "NEET",
            description:
                "The student must qualify for the NEET examination.",
        },
        {
            title: "Age",
            description:
                "The minimum age should be 17 years at the time of admission.",
        },
    ],
    footer: "These requirements are in line with the guidelines for Indian students planning to study MBBS abroad, ensuring eligibility for future medical licensing exams.",
    footerHighlight: "MBBS abroad",
};

export default function EligibilitySection({
    anchorId = DEFAULT_CONTENT.anchorId,
    sectionLabel = DEFAULT_CONTENT.sectionLabel,
    heading = DEFAULT_CONTENT.heading,
    intro = DEFAULT_CONTENT.intro,
    criteria = DEFAULT_CONTENT.criteria,
    footer = DEFAULT_CONTENT.footer,
    footerHighlight = DEFAULT_CONTENT.footerHighlight,
}: EligibilityProps) {
    return (
        <section
            id={anchorId}
            aria-label={sectionLabel}
            className="bg-[linear-gradient(135deg,#061d3b_0%,#0b2f80_48%,#123fe0_100%)] py-12 text-white sm:py-14 lg:py-16"
        >
            <div className="mx-auto max-w-7xl px-6 sm:px-8 lg:px-25">
                <h2 className="text-3xl font-medium tracking-tight sm:text-4xl">
                    {heading}
                </h2>
                <div
                    aria-hidden="true"
                    className="mt-2 h-0.5 w-full rounded-full bg-[#70ad52]"
                />
                <p className="mt-3 text-xs leading-relaxed text-blue-100/80 sm:text-sm">
                    {intro}
                </p>

                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {criteria.map((criterion, index) => (
                        <article
                            key={`${criterion.title}-${index}`}
                            className="min-h-24 rounded-md bg-white px-4 py-4 text-[#142549] shadow-md sm:min-h-28"
                        >
                            <h3 className="flex items-baseline gap-1 text-base font-medium">
                                <span className="text-2xl font-semibold text-[#159969]">
                                    {index + 1}.
                                </span>
                                <span className="text-[#2672ba]">
                                    {criterion.title}
                                </span>
                            </h3>
                            <p className="mt-2 text-xs leading-[1.4] text-slate-600 sm:text-[11px]">
                                {criterion.description}
                            </p>
                        </article>
                    ))}
                </div>

                <p className="mt-6 max-w-3xl text-xs leading-relaxed text-blue-100/90 sm:text-sm">
                    <FooterNote footer={footer} highlight={footerHighlight} />
                </p>
            </div>
        </section>
    );
}
