"use client";

import AdvancedTrainingSection, { type AdvancedTrainingProps } from "./advancedTraining";

type WhyChooseReason = {
    title: string;
    description: string;
};

type WhyChooseUsProps = {
    /** Anchor id for the sub-nav (WITHOUT the leading "#" — e.g. "why-choose-us"). */
    anchorId?: string;
    /** Accessible label for the section (visually hidden). */
    sectionLabel?: string;
    /** Heading part in green (before the university name). */
    titleGreen?: string;
    /** Heading part in blue (the university name part). */
    titleBlue?: string;
    /** Centered subtitle under the heading (two lines in the design). */
    subtitle?: string;
    /** Six numbered reason cards. Numbers are derived from the array order. */
    reasons?: WhyChooseReason[];
    /** Content for the embedded "Advanced Clinical Training & Labs" card; omitted fields keep its defaults. */
    training?: AdvancedTrainingProps;
    /** Hide the training card (e.g. a CMS page that has no training content). */
    showTraining?: boolean;
};

export const DEFAULT_CONTENT: Required<WhyChooseUsProps> = {
    anchorId: "why-choose-us",
    sectionLabel: "Why choose this university",
    titleGreen: "Why Choose",
    titleBlue: "Samara State Medical University?",
    subtitle:
        "Choosing the right university is a crucial decision for every medical aspirant. Here are compelling reasons to study at SamSMU.",
    reasons: [
        {
            title: "Globally Recognized Degree",
            description:
                "Recognized by major medical bodies such as WHO and NMC, making its degree valid for practicing in India after qualifying licensing exams like FMGE/NExT.",
        },
        {
            title: "Affordable MBBS Fees",
            description:
                "Compared to private medical colleges in India, the fees are much more affordable, making it an excellent option for middle-class families.",
        },
        {
            title: "English Medium Curriculum",
            description:
                "The MBBS program is offered in English, which ensures that international students can easily understand and adapt to the course.",
        },
        {
            title: "Advanced Infrastructure",
            description:
                "Equipped with modern laboratories, digital classrooms, and simulation-based training facilities for hands-on experience.",
        },
        {
            title: "Indian Student-Friendly",
            description:
                "Significant number of Indian students, availability of Indian food, and cultural inclusivity adds to the comfort.",
        },
        {
            title: "Safe Living Environment",
            description:
                "Samara is considered a safe city for international students, with good public transport and a peaceful environment.",
        },
    ],
    training: {},
    showTraining: true,
};

export default function WhyChooseUsSection({
    anchorId = DEFAULT_CONTENT.anchorId,
    sectionLabel = DEFAULT_CONTENT.sectionLabel,
    titleGreen = DEFAULT_CONTENT.titleGreen,
    titleBlue = DEFAULT_CONTENT.titleBlue,
    subtitle = DEFAULT_CONTENT.subtitle,
    reasons = DEFAULT_CONTENT.reasons,
    training = DEFAULT_CONTENT.training,
    showTraining = DEFAULT_CONTENT.showTraining,
}: WhyChooseUsProps) {
    return (
        <>
            <section
                id={anchorId}
                aria-label={sectionLabel}
                className="bg-[linear-gradient(120deg,#e6f3ec_0%,#eef4ef_50%,#edf0fa_100%)] py-16 lg:py-24"
            >
                <div className="mx-auto max-w-6xl px-4 sm:px-6">
                    {/* Single-line gradient heading (design); it wraps only when the university name is
                        too long for one line (a forced single line pushed long names past the screen). */}
                    <h2 className="text-center text-[clamp(1.25rem,4vw,1.875rem)] font-semibold leading-tight">
                        <span className="inline-block bg-linear-to-r from-emerald-600 to-brand-navy bg-clip-text text-transparent">
                            {titleGreen} {titleBlue}
                        </span>
                    </h2>
                    <p className="mx-auto mt-4 max-w-xl text-center text-sm leading-relaxed text-slate-500">
                        {subtitle}
                    </p>

                    <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {reasons.map((reason, index) => (
                            <div
                                key={`reason-${index}`}
                                className="relative rounded-xl bg-white p-5 pl-7 shadow-sm"
                            >
                                <div
                                    aria-hidden="true"
                                    className="absolute bottom-3 left-0 top-3 w-1 rounded-r-full bg-green-600"
                                />
                                <h3 className="text-base font-semibold text-[#16224a]">
                                    {index + 1}. {reason.title}
                                </h3>
                                <p className="mt-3 text-xs leading-relaxed text-slate-500">
                                    {reason.description}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>
              {showTraining && <AdvancedTrainingSection {...training} />}
            </section>
        </>
    );
}
