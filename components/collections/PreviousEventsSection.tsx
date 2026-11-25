"use client";

import OptionalImage from "@/components/ui/OptionalImage";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Button } from "@/components/ui/Button";

// ── Editable content (CMS) ────────────────────────────────────────────────────
// One `groups` row per year: heading "<headingPrefix> <year> — <headingSuffix>" + its event
// cards. Archived events are not shown; a year with no visible events is not shown.
export const DEFAULT_CONTENT = {
  headingPrefix: "Previous Events",
  headingSuffix: "— Completed",
  /** No demo events: the live Event records (grouped by year) are passed in by the page. */
  groups: [] as EventYearGroup[],
  viewAllLabel: "View All",
  showLessLabel: "Show Less",
};

export interface EventCardData {
  date: string;
  title: string;
  city: string;
  venue: string;
  address: string;
  image: string;
  imageAlt?: string;
  registerHref?: string;
  archived?: boolean;
}

export interface EventYearGroup {
  year: string;
  events: EventCardData[];
}

export type PreviousEventsSectionProps = {
  headingPrefix?: string;
  headingSuffix?: string;
  groups?: EventYearGroup[];
  viewAllLabel?: string;
  showLessLabel?: string;
};

/** A visible event plus the original design photo of the same row (empty/invalid image fallback). */
type ShownEvent = { event: EventCardData; key: number; fallbackImage?: string };

interface EventCardProps {
  event: EventCardData;
  index: number;
  visible: boolean;
  fallbackImage?: string;
}

function EventCardShell({ href, className, style, children }: { href?: string; className: string; style?: CSSProperties; children: ReactNode }) {
  const target = typeof href === "string" ? href.trim() : "";
  return target && target !== "#" ? <a href={target} className={className} style={style}>{children}</a> : <div className={className} style={style}>{children}</div>;
}

// ── Single event card ─────────────────────────────────────────────────────────
function EventCard({ event, index, visible, fallbackImage }: EventCardProps) {
  return (
    <EventCardShell
      href={event.registerHref}
      className="pes-card relative overflow-hidden rounded-[16px] shrink-0 w-full"
      style={{
        aspectRatio: "3 / 4",
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0) scale(1)" : "translateY(28px) scale(0.98)",
        transition: `opacity 0.65s ease ${0.05 + (index % 4) * 0.08}s, transform 0.65s cubic-bezier(0.22,1,0.36,1) ${0.05 + (index % 4) * 0.08}s`,
      }}
    >
      {/* Background photo + gradient overlay */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden>
        <OptionalImage
          src={event.image}
          fallback={fallbackImage}
          alt={event.imageAlt?.trim() || event.city}
          fill
          className="object-cover"
          sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 25vw"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 53.515%)",
          }}
        />
      </div>

      {/* Date badge — top-left, blue rounded-br pill */}
      <div
        className="absolute top-0 left-0 flex items-center px-4 py-2 rounded-br-[28px]"
        style={{ backgroundColor: "#0039ea" }}
      >
        <span
          className="text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
          style={{ fontFamily: "'Lexend', sans-serif" }}
        >
          {event.date}
        </span>
      </div>

      {/* Text overlay — bottom */}
      <div className="absolute bottom-0 left-0 right-0 p-5 flex flex-col gap-1">
        {/* Event title */}
        <h3
          className="text-white text-xl sm:text-2xl lg:text-[28px] font-bold leading-tight m-0 line-clamp-2"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {event.title}
        </h3>
        {/* Venue */}
        <p
          className="text-white text-sm sm:text-base font-semibold leading-tight m-0 truncate"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {event.venue}
        </p>
        {/* Address */}
        <p
          className="text-white/90 text-xs sm:text-sm font-light leading-snug m-0 line-clamp-2"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {event.address}
        </p>
      </div>
    </EventCardShell>
  );
}

// ── Mobile card — photo + white caption row ──────────────────────────────────
function CompactEventCard({ event, fallbackImage }: { event: EventCardData; fallbackImage?: string }) {
  return (
    <EventCardShell href={event.registerHref} className="block w-full overflow-hidden rounded-2xl bg-white shadow-[0_4px_16px_rgba(0,20,45,0.08)]">
      <div className="relative aspect-[2/1] w-full">
        <OptionalImage
          src={event.image}
          fallback={fallbackImage}
          alt={event.imageAlt?.trim() || event.city}
          fill
          className="object-cover"
          sizes="100vw"
        />
        <div
          className="absolute top-0 left-0 flex items-center rounded-br-2xl px-3 py-1.5"
          style={{ backgroundColor: "#0039ea" }}
        >
          <span
            className="text-[11px] leading-none font-semibold whitespace-nowrap text-white"
            style={{ fontFamily: "'Lexend', sans-serif" }}
          >
            {event.date}
          </span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
        <h3
          className="m-0 min-w-0 truncate text-base leading-tight font-bold text-[#00142d]"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {event.title}
        </h3>
        <p
          className="m-0 max-w-[52%] min-w-0 shrink-0 truncate text-xs leading-tight font-medium text-[#68788e]"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {event.venue}
        </p>
      </div>
    </EventCardShell>
  );
}

interface YearGroupProps {
  year: string;
  events: ShownEvent[];
  /** id of the mobile list (aria-controls target). */
  listId: string;
  headingPrefix: string;
  headingSuffix: string;
  viewAllLabel: string;
  showLessLabel: string;
}

// ── Year group block ──────────────────────────────────────────────────────────
function YearGroup({ year, events, listId, headingPrefix, headingSuffix, viewAllLabel, showLessLabel }: YearGroupProps) {
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -60px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={sectionRef} className="flex flex-col gap-8 md:gap-16">
      {/* Section heading */}
      <h2
        className="pes-heading text-[#00142d] text-[28px] md:text-[36px] font-bold leading-tight m-0"
        style={{
          fontFamily: "'Inter', sans-serif",
          opacity: visible ? 1 : 0,
          transform: visible ? "translateY(0)" : "translateY(20px)",
          transition: "opacity 0.7s ease 0.05s, transform 0.7s cubic-bezier(0.22,1,0.36,1) 0.05s",
        }}
      >
        {/* "MBBS Abroad Guidance Seminar " in normal weight */}
        <span style={{ fontWeight: 700 }}>{`${headingPrefix} `}</span>
        {/* Year in green italic */}
        <span
          className="italic"
          style={{ color: "#00923f", fontWeight: 700 }}
        >
          {year}
        </span>
        {/* " — " italic */}
        <span className="italic" style={{ fontWeight: 700 }}>{" \u2014 "}</span>
        {/* "Successfully Conducted" in green italic */}
        <span
          className="italic"
          style={{ color: "#00923f", fontWeight: 700 }}
        >
          {headingSuffix}
        </span>
      </h2>

      {/* ── Mobile: 2 compact cards, "View All" reveals the rest ── */}
      <div className="flex flex-col gap-4 md:hidden">
        <div id={listId} className="flex flex-col gap-5">
          {(expanded ? events : events.slice(0, 2)).map(({ event, key, fallbackImage }) => (
            <CompactEventCard key={key} event={event} fallbackImage={fallbackImage} />
          ))}
        </div>

        {events.length > 2 && (
          <Button
            fullWidth
            variant="brandOutline"
            size="bare"
            shape="pill"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-controls={listId}
            className="px-6 py-3 text-sm font-semibold"
          >
            {expanded ? showLessLabel : viewAllLabel}
          </Button>
        )}
      </div>

      {/* ── Tablet / desktop: 4 cols desktop, 3 cols laptop, 2 cols tablet ── */}
      <div className="hidden grid-cols-2 gap-4 md:grid lg:grid-cols-3 xl:grid-cols-4">
        {events.map(({ event, key, fallbackImage }, i) => (
          <EventCard
            key={key}
            event={event}
            index={i}
            visible={visible}
            fallbackImage={fallbackImage}
          />
        ))}
      </div>
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
export default function PreviousEventsSection({
  headingPrefix = DEFAULT_CONTENT.headingPrefix,
  headingSuffix = DEFAULT_CONTENT.headingSuffix,
  groups = DEFAULT_CONTENT.groups,
  viewAllLabel = DEFAULT_CONTENT.viewAllLabel,
  showLessLabel = DEFAULT_CONTENT.showLessLabel,
}: PreviousEventsSectionProps = {}) {
  const usedIds = new Set<string>();
  const shownGroups = (Array.isArray(groups) ? groups : [])
    .map((group, groupIndex) => {
      const events: ShownEvent[] = (Array.isArray(group?.events) ? group.events : [])
        .map((event, key) => ({ event, key }))
        .filter(({ event }) => event && !event.archived);
      const year = typeof group?.year === "string" ? group.year : "";
      // Unique, attribute-safe id for the mobile list ("past-events-2025" for the originals).
      let listId = `past-events-${year.trim().replace(/[^A-Za-z0-9_-]+/g, "-")}`;
      if (usedIds.has(listId)) listId = `${listId}-${groupIndex}`;
      usedIds.add(listId);
      return { year, events, listId, groupIndex };
    })
    .filter((group) => group.events.length > 0);

  return (
    <>
      <style>{`
        .pes-card {
          transition: box-shadow 0.3s ease, transform 0.3s ease;
        }
        .pes-card:hover {
          box-shadow: 0 20px 56px rgba(0, 57, 234, 0.20);
          transform: translateY(-4px) scale(1.01) !important;
        }
      `}</style>

      <section className="flex flex-col gap-12 px-[clamp(10px,5.29vw,110px)] py-[clamp(38px,4.5vw,66px)] md:gap-24">
        {shownGroups.map((group) => (
          <YearGroup
            key={group.groupIndex}
            year={group.year}
            events={group.events}
            listId={group.listId}
            headingPrefix={headingPrefix}
            headingSuffix={headingSuffix}
            viewAllLabel={viewAllLabel}
            showLessLabel={showLessLabel}
          />
        ))}
      </section>
    </>
  );
}
