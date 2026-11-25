"use client";

import { Info } from "lucide-react";
import { FEES_SAMPLE_CONTENT } from "./sampleContent";

/**
 * FeeStructure — "University Fee <Year>" section:
 * mint→periwinkle band; green-bar heading, a row of dark navy per-year fee
 * cards (rows of label→value pairs + a TOTAL footer, first card highlightable),
 * then an "approx total" navy chip and a mess-charge note pill.
 *
 * CMS compatibility (same approach as the other university sections):
 *  - Every prop is optional with a default from `DEFAULT_CONTENT`, so a CMS can
 *    render it with plain JSON via `<FeeStructureSection {...cmsContent} />`.
 *  - Fees are plain strings ("4,50,000 RUB") — no parsing, formatting stays
 *    exactly what the CMS author wrote.
 *  - Cards render in array order; any number of years works. The highlighted
 *    (orange-bordered) card is driven by `highlight: true`, not by position.
 */

type FeeRow = {
    /** Row label, e.g. "Tuition Fee". Doubles as the React key. */
    label: string;
    /** Row value as display text, e.g. "25,000 RUB" or "—" for none. */
    value: string;
};

type FeeCard = {
    /** Big year label, e.g. "1st Year". */
    year: string;
    /** Optional small tag rendered above the card (e.g. "First Year"). */
    tag?: string;
    /** List of fee rows. */
    rows: FeeRow[];
    /** Total line, e.g. "5,07,000 RUB + 1400 USD". */
    total: string;
    /** Highlight the card (orange border + orange total), per the design's 1st card. */
    highlight?: boolean;
};

type FeeStructureProps = {
    /** Accessible label for the section (visually hidden). */
    sectionLabel?: string;
    /** Heading part in green (before the university name). */
    titleGreen?: string;
    /** Heading part in blue (the university name part). */
    titleBlue?: string;
    /** Per-year fee cards. */
    cards?: FeeCard[];
    /** Left label of the approx-total chip (uppercased by CSS). */
    approxLabel?: string;
    /** Right value of the approx-total chip. */
    approxTotal?: string;
    /** Text of the mess-charge note pill. */
    messChargeNote?: string;
};

export const DEFAULT_CONTENT: Required<FeeStructureProps> = FEES_SAMPLE_CONTENT;

export default function FeeStructureSection({
    sectionLabel = DEFAULT_CONTENT.sectionLabel,
    titleGreen = DEFAULT_CONTENT.titleGreen,
    titleBlue = DEFAULT_CONTENT.titleBlue,
    cards = DEFAULT_CONTENT.cards,
    approxLabel = DEFAULT_CONTENT.approxLabel,
    approxTotal = DEFAULT_CONTENT.approxTotal,
    messChargeNote = DEFAULT_CONTENT.messChargeNote,
}: FeeStructureProps) {
    return (
        <section
            aria-label={sectionLabel}
            className="bg-[linear-gradient(120deg,#e6f3ec_0%,#eef4ef_50%,#edf0fa_100%)] py-16 lg:py-24"
        >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-25">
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

                    {/* Per-year fee cards — horizontally scrollable when they overflow */}
                    <div className="mt-10 flex gap-3 overflow-x-auto pb-3 pt-2 lg:grid lg:grid-cols-6 lg:gap-3 lg:overflow-visible lg:pb-0">
                        {cards.map((card, index) => (
                            <div
                                key={`card-${index}`}
                                className={`flex w-52 flex-none flex-col rounded-xl bg-[#0b1a2b] p-4 text-white shadow-md lg:w-auto ${
                                    card.highlight
                                        ? "border-2 border-orange-400"
                                        : "border border-[#0b1a2b]"
                                }`}
                            >
                                {card.tag && (
                                    <p className="text-[12px] lg:text-[9px] font-semibold uppercase tracking-wide text-orange-400">
                                        {card.tag}
                                    </p>
                                )}
                                <p className="text-[12px] lg:text-[9px] uppercase tracking-wide text-slate-400">
                                    Year
                                </p>
                                <p className="text-sm font-bold">{card.year}</p>

                                <dl className="mt-3 space-y-2">
                                    {card.rows.map((row, rowIndex) => (
                                        <div
                                            key={`row-${rowIndex}`}
                                            className="flex items-baseline justify-between gap-2"
                                        >
                                            <dt className="text-[12px] lg:text-[10px] text-slate-400">
                                                {row.label}
                                            </dt>
                                            <dd className="text-[12px] lg:text-[10px] font-semibold text-white">
                                                {row.value}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>

                                <div className="mt-4 border-t border-white/15 pt-3">
                                    <p className="text-[12px] lg:text-[9px] uppercase tracking-wide text-slate-400">
                                        Total:
                                    </p>
                                    <p
                                        className={`mt-0.5 text-xs font-bold leading-snug ${
                                            card.highlight
                                                ? "text-orange-400"
                                                : "text-white"
                                        }`}
                                    >
                                        {card.total}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Approx-total chip + mess-charge note */}
                    <div className="mt-6 flex flex-wrap items-center gap-4">
                        <div className="flex items-center gap-3 rounded-lg bg-[#0b1a2b] py-3 pl-4 pr-5 shadow-md">
                            <div
                                aria-hidden="true"
                                className="h-9 w-1 flex-none rounded-full bg-green-600"
                            />
                            <div>
                                <p className="text-[12px] lg:text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                                    {approxLabel}
                                </p>
                                <p className="mt-0.5 text-sm font-bold text-white">
                                    {approxTotal}
                                </p>
                            </div>
                        </div>

                        <p className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
                            <Info
                                aria-hidden="true"
                                className="h-4 w-4 text-orange-500"
                            />
                            {messChargeNote}
                        </p>
                    </div>
            </div>
        </section>
    );
}
