"use client";
import OptionalImage from "@/components/ui/OptionalImage";
import { FACULTY_SAMPLE_CONTENT } from "./sampleContent";

/**
 * Faculty — "Faculty of <University>, Russia" section:
 * dark navy band with a decorative circle; white left-aligned heading, a thin
 * divider, a muted intro paragraph and a responsive grid of numbered white
 * faculty cards (auto-numbered label + blue faculty name).
 *
 * CMS compatibility (same approach as the other university sections):
 *  - Every prop is optional with a default from `DEFAULT_CONTENT`, so a CMS can
 *    render it with plain JSON via `<FacultySection {...cmsContent} />`.
 *  - The univNav wiring passes `universityName` and swaps the hard-coded
 *    "Samara …" tokens at render time (see `universityName.ts`) — no React
 *    nodes required in the data.
 *  - Card numbers derive from array order, NOT stored in the data.
 */

type FacultyItem = {
    /** Faculty name as it should be displayed, e.g. "Institute of Pharmacy". */
    label: string;
    /** Optional link target — an <a> when set, plain text otherwise. */
    href?: string;
    department?: string;
    designation?: string;
    description?: string;
    imageSrc?: string;
    imageAlt?: string;
};

type FacultyProps = {
    /** Accessible label for the section (visually hidden). */
    sectionLabel?: string;
    /** Full heading — plain white (per the design, not two-tone). */
    title?: string;
    /** Intro paragraph under the divider. */
    intro?: string;
    /** Faculty cards (grid, order preserved; numbers come from array order). */
    items?: FacultyItem[];
};

export const DEFAULT_CONTENT: Required<FacultyProps> = FACULTY_SAMPLE_CONTENT;

export default function FacultySection({
    sectionLabel = DEFAULT_CONTENT.sectionLabel,
    title = DEFAULT_CONTENT.title,
    intro = DEFAULT_CONTENT.intro,
    items = DEFAULT_CONTENT.items,
}: FacultyProps) {
    return (
        <section
            aria-label={sectionLabel}
            className="relative overflow-hidden bg-[linear-gradient(150deg,#0e2438_0%,#0b1a2b_100%)] py-16 lg:py-24"
        >
            {/* Decorative circle (bottom-right, as in the design) */}
            <div
                aria-hidden="true"
                className="absolute right-[-0.5rem] top-1/2 size-[18rem] -translate-y-1/2 rounded-full bg-blue-800/25"
            />

            <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-25">
                <h2 className="text-[clamp(1.5rem,3vw,2.25rem)] font-medium leading-tight text-white">
                    {title}
                </h2>
                <div
                    aria-hidden="true"
                    className="mt-4 h-px bg-white/40"
                />
                <p className="mt-4 text-xs leading-relaxed text-gray-300 sm:text-sm">
                    {intro}
                </p>

                {/* Numbered faculty cards */}
                <ul className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {items.map((item, index) => (
                        <li
                            key={`item-${index}`}
                            className="flex items-center gap-2 rounded-md bg-white px-4 py-3 shadow-sm"
                        >
                            <span
                                aria-hidden="true"
                                className="text-base font-bold text-green-600"
                            >
                                {index + 1}.
                            </span>
                            <OptionalImage src={item.imageSrc} alt={item.imageAlt || item.label} width={40} height={40} className="size-10 rounded-full object-cover" unoptimized />
                            <span className="min-w-0">
                            {item.href ? (
                                <a
                                    href={item.href}
                                    className="bg-linear-to-r from-green-600 to-blue-600 bg-clip-text text-xs font-medium text-transparent hover:underline"
                                >
                                    {item.label}
                                </a>
                            ) : (
                                <span className="bg-linear-to-r from-green-600 to-blue-600 bg-clip-text text-xs font-medium text-transparent">
                                    {item.label}
                                </span>
                            )}
                            {(item.designation || item.department) && <span className="block text-[10px] text-slate-500">{[item.designation, item.department].filter(Boolean).join(" · ")}</span>}
                            {item.description && <span className="mt-1 block text-[10px] text-slate-600">{item.description}</span>}
                            </span>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
