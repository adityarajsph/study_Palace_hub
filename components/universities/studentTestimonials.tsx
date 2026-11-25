"use client";

import { UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import OptionalImage from "@/components/ui/OptionalImage";
import { imageSource } from "@/lib/image-source";

type Testimonial = {
  name: string;
  role: string;
  quote: string;
  /** Optional: CMS testimonials may have no photo yet ("", whitespace, null or missing). */
  image?: string | null;
};

/** Initials for the no-photo placeholder ("Dr. Nadia Owen" -> "NO"); titles are skipped. */
function initialsOf(name: string): string {
  const words = name.replace(/\b(dr|mr|mrs|ms|prof)\.?\s+/gi, "").split(/\s+/).filter((word) => /^\p{L}/u.test(word));
  return words.length ? (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase() : "";
}

export const DEFAULT_TESTIMONIALS: Testimonial[] = [
  {
    name: "Dr. Nadia Owen",
    role: "Legal Counsel",
    quote:
      "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
    image: "/home/team-nadia.jpg",
  },
  {
    name: "Mr. Thomas Reed",
    role: "Software Engineer",
    quote:
      "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
    image: "/home/team-ethan.jpg",
  },
  {
    name: "Ms. Clara Bennett",
    role: "Product Manager",
    quote:
      "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.",
    image: "/home/team-chloe.jpg",
  },
  {
    name: "Dr. Emily Carter",
    role: "Data Scientist",
    quote:
      "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
    image: "/home/team-sam.jpg",
  },
];

const stars = Array.from({ length: 5 });

export const STUDENT_TESTIMONIALS_HEADING = "What Our Students Say";
export const STUDENT_TESTIMONIALS_SUBTITLE = "Hear from our happy students! See how we've helped them achieve their goals and create lasting impact.";

/**
 * Carousel geometry from the rendered cards: how many fit in view, the scroll distance of one page (cards plus their
 * gaps, not just the track width) and the number of pages. A track scrolled to its end is on the last page, even when
 * that page is only partly filled.
 */
function layoutOf(track: HTMLElement) {
  const cards = track.children.length;
  const first = track.firstElementChild as HTMLElement | null;
  const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
  const cardWidth = first ? first.getBoundingClientRect().width : track.clientWidth;
  const perView = Math.max(1, Math.floor((track.clientWidth + gap + 1) / (cardWidth + gap)));
  const step = perView * (cardWidth + gap);
  const pages = Math.max(1, Math.ceil(cards / perView));
  const maxScroll = track.scrollWidth - track.clientWidth;
  const page = maxScroll > 0 && track.scrollLeft >= maxScroll - 1 ? pages - 1 : Math.min(pages - 1, Math.round(track.scrollLeft / step));
  return { step, pages, page };
}
const pageAt = (track: HTMLElement) => layoutOf(track).page;

export default function StudentTestimonials({ testimonials: authored, heading = STUDENT_TESTIMONIALS_HEADING, subtitle = STUDENT_TESTIMONIALS_SUBTITLE }: { testimonials?: Testimonial[]; heading?: string; subtitle?: string } = {}) {
  const visibleTestimonials = (authored ?? DEFAULT_TESTIMONIALS).filter((item): item is Testimonial => typeof item === "object" && item !== null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [activePage, setActivePage] = useState(0);
  const [pageCount, setPageCount] = useState(1);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const updatePageCount = () => {
      const layout = layoutOf(track);
      setPageCount(layout.pages);
      setActivePage(layout.page);
    };

    updatePageCount();
    const observer = new ResizeObserver(updatePageCount);
    observer.observe(track);
    return () => observer.disconnect();
  }, []);

  const move = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;

    const nextPage = Math.max(
      0,
      Math.min(activePage + direction, pageCount - 1),
    );
    track.scrollTo({
      left: nextPage * layoutOf(track).step,
      behavior: "smooth",
    });
    setActivePage(nextPage);
  };

  const goToPage = (page: number) => {
    const track = trackRef.current;
    if (!track) return;

    track.scrollTo({
      left: page * layoutOf(track).step,
      behavior: "smooth",
    });
    setActivePage(page);
  };

  if (authored && authored.length === 0) return null;

  return (
    <section
      aria-labelledby="student-testimonials-title"
      className="relative overflow-hidden px-6 py-14 sm:px-8 lg:px-10 lg:py-16"
      style={{
        background:
          "linear-gradient(112deg, #e6f4f0 0%, #e8f0fc 51%, #e8edff 100%)",
      }}
    >
      <div className="mx-auto max-w-350">
        <div className="mb-10 text-center sm:mb-12">
          <h2
            id="student-testimonials-title"
            className="bg-linear-to-r from-brand-green to-brand-blue bg-clip-text text-3xl font-bold text-transparent sm:text-4xl"
          >
            {heading}
          </h2>
          <p className="mt-1 text-[9px] text-slate-500 sm:text-[10px]">
            {subtitle}
          </p>
        </div>

        <div
          ref={trackRef}
          className="student-testimonials-track flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth sm:gap-5"
          // "safe center": fewer cards than the row holds sit centred; a full, scrolling row starts at the left edge.
          style={{ scrollbarWidth: "none", justifyContent: "safe center" }}
          tabIndex={0}
          aria-label="Student testimonials carousel"
          onScroll={(event) => setActivePage(pageAt(event.currentTarget))}
        >
          {visibleTestimonials.map((testimonial, index) => (
            <article
              key={`${index}-${testimonial.name}`}
              className="flex w-[calc(100%-2px)] min-w-[calc(100%-2px)] snap-start flex-col overflow-hidden rounded-[9px] bg-white shadow-sm sm:w-[calc(50%-10px)] sm:min-w-[calc(50%-10px)] lg:w-[calc(25%-15px)] lg:min-w-[calc(25%-15px)]"
            >
                {/* The quote grows; the photo and the name footer stay aligned at the bottom of every card. */}
                <div className="flex-1 px-4 pb-4 pt-4 text-center sm:px-5">
                  <div
                    className="mb-2 flex justify-center gap-0.5 text-[10px] tracking-wide"
                    aria-label="5 out of 5 stars"
                  >
                    {stars.map((_, index) => (
                      <span key={index} aria-hidden="true" className="text-[#ffb400]">
                        ★
                      </span>
                    ))}
                  </div>
                  <p className="mx-auto min-h-16 max-w-58.75 text-[10px] leading-[1.55] text-slate-500 sm:text-[11px]">
                    &ldquo;{testimonial.quote}&rdquo;
                  </p>
                </div>

                {/* Same 4:3 frame in every card; cover never stretches, and the upper-centre focus keeps faces in portrait photos. */}
                <div className="relative mx-3 aspect-[4/3] overflow-hidden rounded-[3px]">
                  {imageSource(testimonial.image) ? (
                    <OptionalImage
                      src={testimonial.image}
                      alt={[testimonial.name, testimonial.role].filter(Boolean).join(", ") || "Student"}
                      fill
                      sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 280px"
                      className="object-cover object-[center_25%]"
                    />
                  ) : (
                    // No photo: a neutral placeholder in the card colours (never another person's photo).
                    <div
                      data-testimonial-photo="placeholder"
                      role="img"
                      aria-label={testimonial.name ? `${testimonial.name} (no photo)` : "Student (no photo)"}
                      className="flex h-full w-full items-center justify-center bg-linear-to-br from-[#e6f4f0] via-[#e8f0fc] to-[#dfe5f7]"
                    >
                      <span className="grid size-16 place-items-center rounded-full bg-white text-lg font-bold tracking-wide text-[#737d9d] shadow-sm ring-4 ring-white/60 sm:size-18">
                        {initialsOf(testimonial.name) || <UserRound aria-hidden="true" className="size-7" />}
                      </span>
                    </div>
                  )}
                </div>

                <div className="-mt-px bg-[#737d9d] px-3 py-3 text-center text-white">
                  <p className="text-[10px] font-semibold sm:text-[11px]">
                    {testimonial.name}
                  </p>
                  <p className="mt-0.5 text-[8px] text-white/85">
                    {testimonial.role}
                  </p>
                </div>
            </article>
          ))}
        </div>

        <div className="mt-5 flex justify-center gap-2">
          <button
            type="button"
            aria-label="Previous student testimonials"
            onClick={() => move(-1)}
            disabled={activePage === 0}
            className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-blue text-lg leading-none text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Next student testimonials"
            onClick={() => move(1)}
            disabled={activePage >= pageCount - 1}
            className="flex h-6 w-6 items-center justify-center rounded-full bg-linear-to-r from-brand-green to-brand-blue text-lg leading-none text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50"
          >
            ›
          </button>
        </div>
        {/* Transparent 24px-wide × 44px-tall hit areas around the unchanged 6px dots (spacing 18px). */}
        <div className="-mb-4 -mt-1.5 flex justify-center" role="group" aria-label="Choose testimonial page">
          {Array.from({ length: pageCount }, (_, page) => (
            <button
              key={page}
              type="button"
              aria-label={`Go to testimonial page ${page + 1}`}
              aria-current={activePage === page ? "true" : undefined}
              onClick={() => goToPage(page)}
              className="group flex h-11 min-w-6 items-center justify-center px-1.5 focus-visible:outline-none"
            >
              <span
                aria-hidden="true"
                className={`block h-1.5 rounded-full transition-all group-focus-visible:ring-2 group-focus-visible:ring-brand-blue/60 group-focus-visible:ring-offset-2 ${
                  activePage === page ? "w-5 bg-brand-blue" : "w-1.5 bg-slate-400/60"
                }`}
              />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
