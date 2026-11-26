"use client";

import { DURATION_SAMPLE_CONTENT } from "./sampleContent";

type DurationStage = {
    duration: string;
    title: string;
    description: string;
    label: string;
    color: string;
};

type DurationProps = {
    anchorId?: string;
    sectionLabel?: string;
    titleGreen?: string;
    titleBlue?: string;
    totalLabel?: string;
    totalDuration?: string;
    totalUnit?: string;
    cardTitle?: string;
    cardIntro?: string;
    stages?: DurationStage[];
};

export const DEFAULT_CONTENT: Required<DurationProps> = DURATION_SAMPLE_CONTENT;

export default function DurationSection({
    anchorId = DEFAULT_CONTENT.anchorId,
    sectionLabel = DEFAULT_CONTENT.sectionLabel,
    titleGreen = DEFAULT_CONTENT.titleGreen,
    titleBlue = DEFAULT_CONTENT.titleBlue,
    totalLabel = DEFAULT_CONTENT.totalLabel,
    totalDuration = DEFAULT_CONTENT.totalDuration,
    totalUnit = DEFAULT_CONTENT.totalUnit,
    cardTitle = DEFAULT_CONTENT.cardTitle,
    cardIntro = DEFAULT_CONTENT.cardIntro,
    stages = DEFAULT_CONTENT.stages,
}: DurationProps) {
    return (
        <section
            id={anchorId || undefined}
            aria-label={sectionLabel}
            className="bg-[linear-gradient(115deg,#e7f5ec_0%,#edf4f5_48%,#edf0ff_100%)] py-14 sm:py-16 lg:py-20"
        >
            <div className="mx-auto max-w-6xl px-5 sm:px-8">
                <h2 className="flex items-center gap-4 text-2xl font-medium leading-tight sm:text-3xl lg:text-4xl">
                    <span
                        aria-hidden="true"
                        className="h-14 w-1 flex-none rounded-full bg-[#139c61] sm:h-16"
                    />
                    <span>
                        <span className="text-[#09965d]">{titleGreen}</span>
                        <br />
                        <span className="text-[#2378d8]">{titleBlue}</span>
                    </span>
                </h2>

                <div className="mx-auto mt-10 flex max-w-3xl flex-col overflow-hidden rounded-xl ring-1 ring-white/60 shadow-[0_14px_24px_rgba(15,35,65,0.2)] sm:flex-row">
                    <div className="relative flex min-h-56 w-full flex-col overflow-hidden bg-[linear-gradient(135deg,#078d4d_0%,#07926b_34%,#2d63f2_100%)] px-7 py-7 text-white sm:min-h-72 sm:w-[32%] sm:px-6">
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 opacity-60 [background-image:radial-gradient(rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:18px_18px]"
                        />
                        <p className="relative text-xs font-medium sm:text-sm">{totalLabel}</p>
                        <span className="relative my-auto self-center text-8xl font-light leading-none tracking-tight sm:text-9xl">
                            {totalDuration}
                        </span>
                        <span className="relative self-end text-sm sm:text-base">{totalUnit}</span>
                    </div>

                    <div className="w-full bg-[linear-gradient(135deg,#171b2b_0%,#111522_52%,#0c1020_100%)] px-5 py-5 text-white sm:w-[68%] sm:px-7 sm:py-6">
                        <h3 className="max-w-md font-serif text-base font-semibold leading-tight sm:text-lg">
                            {cardTitle}
                        </h3>
                        <p className="mt-2 text-[9px] text-slate-400 sm:text-[10px]">
                            {cardIntro}
                        </p>

                        <div className="mt-5">
                            {stages.map((stage, index) => (
                                <div
                                    key={`stage-${index}`}
                                    className={`grid grid-cols-[8px_1fr_auto] items-center gap-3 py-3 ${
                                        index > 0
                                            ? "border-t border-slate-700/70"
                                            : ""
                                    }`}
                                >
                                    <span
                                        aria-hidden="true"
                                        className="h-5 w-1 rounded-full"
                                        style={{ backgroundColor: stage.color }}
                                    />
                                    <div>
                                        <p
                                            className="text-[9px] font-medium"
                                            style={{ color: stage.color }}
                                        >
                                            {stage.duration}
                                        </p>
                                        <p className="mt-1 text-[9px] text-slate-400">
                                            {stage.title}
                                        </p>
                                    </div>
                                    <p className="text-right text-[9px] font-semibold text-white">
                                        {stage.label}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
