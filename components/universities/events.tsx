"use client";

import type { StaticImageData } from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";
import { imageSource } from "@/lib/image-source";
import { EVENTS_SAMPLE_CONTENT } from "./sampleContent";

/**
 * Events — "Rythm 3.0 2026 – Relive …" style event highlight band:
 * dark navy left panel (green→blue accent bar, two-tone heading, paragraphs)
 * with the event photo occupying the right half behind a DIAGONAL edge
 * (plus a thin gradient stripe along the split), matching the design.
 *
 * CMS compatibility (same approach as the other university sections):
 *  - Every prop is optional with a default from `DEFAULT_CONTENT`, so a CMS can
 *    render it with plain JSON via `<EventsSection {...cmsContent} />`.
 *  - Photo is a URL string (CMS) or static image import.
 *  - Note: the copy mentions the ORGANIZER ("Study Palace Hub"), not the
 *    university, so univNav's name substitution is a no-op here by design.
 */

type EventsProps = {
    /** Accessible label for the section (visually hidden). */
    sectionLabel?: string;
    /** Heading part rendered in WHITE (event name + opening words). */
    titleMain?: string;
    /** Heading part rendered in BLUE (closing words). */
    titleAccent?: string;
    /** Highlight paragraphs (order preserved). */
    paragraphs?: string[];
    /** Event photo — URL string (CMS) or static image import. */
    eventImageSrc?: StaticImageData | string;
    imageAlt?: string;
    eventItems?: { title: string; date?: string; description: string; imageSrc?: string; imageAlt?: string; href?: string }[];
};

export const DEFAULT_CONTENT: Required<EventsProps> = EVENTS_SAMPLE_CONTENT;

export default function EventsSection({
    sectionLabel = DEFAULT_CONTENT.sectionLabel,
    titleMain = DEFAULT_CONTENT.titleMain,
    titleAccent = DEFAULT_CONTENT.titleAccent,
    paragraphs = DEFAULT_CONTENT.paragraphs,
    eventImageSrc = DEFAULT_CONTENT.eventImageSrc,
    imageAlt = DEFAULT_CONTENT.imageAlt,
    eventItems = [],
}: EventsProps) {
    return (
        <section
            aria-label={sectionLabel}
            className="relative overflow-hidden bg-[linear-gradient(150deg,#0e2438_0%,#0b1a2b_100%)] py-16 lg:py-24">
            {/* Decorative corner slices */}
            <div
                aria-hidden="true"
                className="absolute left-0 top-0 h-40 w-14 bg-emerald-900/30 [clip-path:polygon(0_0,100%_0,0_100%)]"
            />
            <div
                aria-hidden="true"
                className="absolute bottom-0 left-0 h-32 w-24 bg-[linear-gradient(135deg,#0f9b6c,#2b6cff)] opacity-20 [clip-path:polygon(0_100%,0_0,100%_100%)]"
            />

            {/* Diagonal gradient stripe + event photo (desktop) */}
            <div
                aria-hidden="true"
                className="absolute inset-0 hidden lg:block bg-[linear-gradient(180deg,#00923f_0%,#3163ff_100%)] [clip-path:polygon(58.5%_0,60.2%_0,47.2%_100%,45.5%_100%)]"
            />
            <div
                aria-hidden="true"
                className="absolute inset-0 hidden lg:block [clip-path:polygon(60.2%_0,100%_0,100%_100%,47.2%_100%)]"
            >
                <OptionalImage
                    src={eventImageSrc}
                    alt={imageAlt}
                    fill
                    className="object-cover"
                    sizes="(max-width: 1024px) 0px, 45vw"
                    loading="lazy"
                />
            </div>

            <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-25">
                <div className="lg:w-[45%]">
                    <div className="flex gap-4">
                        <div
                            aria-hidden="true"
                            className="w-1.5 flex-none self-stretch rounded-full bg-linear-to-b from-green-400 to-blue-500"
                        />
                        <h2 className="text-[clamp(1.35rem,3vw,1.9rem)] font-semibold leading-snug">
                            <span className="text-white">{titleMain}</span>{" "}
                            <span className="text-blue-400">{titleAccent}</span>
                        </h2>
                    </div>

                    <div className="mt-6 space-y-3 lg:space-y-4">
                        {paragraphs.map((paragraph, index) => (
                            <p
                                key={`paragraph-${index}`}
                                className="text-xs leading-relaxed text-gray-300 sm:text-sm"
                            >
                                {paragraph}
                            </p>
                        ))}
                    </div>
                    {eventItems.length > 0 && <div className="mt-6 grid gap-3 sm:grid-cols-2">{eventItems.map((event, index) => <article key={`event-${index}`} className="overflow-hidden rounded-xl border border-white/15 bg-white/5 p-3 text-white">{imageSource(event.imageSrc) && <div className="relative mb-3 h-28 overflow-hidden rounded-lg"><OptionalImage src={event.imageSrc} alt={event.imageAlt ?? event.title} fill unoptimized className="object-cover" /></div>}{event.date && <p className="text-[10px] font-semibold text-emerald-300">{event.date}</p>}<h3 className="mt-1 text-sm font-semibold">{event.title}</h3><p className="mt-1 text-xs leading-relaxed text-gray-300">{event.description}</p>{event.href && <a href={event.href} className="mt-2 inline-block text-xs font-semibold text-blue-300 underline">Event details</a>}</article>)}</div>}
                </div>

                {/* Event photo block (mobile/tablet — the lg clip-path layer above is hidden) */}
                <div className="relative mt-8 h-56 overflow-hidden lg:hidden rounded-2xl">
                    <OptionalImage
                        src={eventImageSrc}
                        alt={imageAlt}
                        fill
                        className="object-cover"
                        sizes="(max-width: 1024px) 100vw, 0px"
                        loading="lazy"
                    />
                </div>
            </div>
        </section>
    );
}
