"use client";

import type { StaticImageData } from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import OptionalImage from "@/components/ui/OptionalImage";
import { imageSource } from "@/lib/image-source";
import { useHiddenCatalogue } from "@/components/ui/HiddenCatalogueProvider";
import { isHiddenItem } from "@/lib/cms/hidden-catalogue";
import UnivCard from "./univCard"

// ── Editable content (CMS) — plain data only ──────────────────────────────
export const DEFAULT_CONTENT = {
  title: "Globally Recognized Universities",
  descriptionPrefix: "Turn your dream of ",
  descriptionAccent: "Study MBBS Abroad",
  descriptionSuffix:
    " into reality with top‑ranked, globally recognized universities abroad. Study Palace Hub ensures you get the best guidance for a brighter medical journey.",
  tagline: "WHO & NMC‑approved Universities for a future‑ready medical career",
  campusImage: "/home/univ-campus.jpg" as string | StaticImageData,
  campusImageAlt: "Globally recognized university campus",
  // Max 6 cards (3×2 grid). Card colours come from CARD_COLORS by the same index.
  universities: [
    // Row 0
    { name: "Samara State Medical University", logo: "/home/partner/logo-samara.png" as string | StaticImageData, logoSize: 157 },
    { name: "Novosibirsk State University", logo: "/home/partner/logo-novosibirsk.png" as string | StaticImageData, logoSize: 157 },
    { name: "Kabardino-Balkarian State University", logo: "/home/partner/logo-kbsu.png" as string | StaticImageData, logoSize: 117 },
    // Row 1
    { name: "Ural State Medical University", logo: "/home/partner/logo-ural.png" as string | StaticImageData, logoSize: 133 },
    { name: "East European University", logo: "/home/partner/logo-eeu.png" as string | StaticImageData, logoSize: 161 },
    { name: "International Black Sea University", logo: "/home/partner/logo-ibsu.png" as string | StaticImageData, logoSize: 163 },
  ],
};

type UniversityItem = { name: string; logo?: string | StaticImageData; logoSize?: number };

// ── Design — colors ab Tailwind classes ke roop me (paired with universities by index) ──
const CARD_COLORS = [
  { cardBg: "bg-[#cbd5e1]", labelBg: "bg-[#1d6eb7]" },
  { cardBg: "bg-[#f7fee7]", labelBg: "bg-[#77c043]" },
  { cardBg: "bg-[#e0e7f3]", labelBg: "bg-[#33588b]" },
  { cardBg: "bg-[#ffedd5]", labelBg: "bg-[#864b08]" },
  { cardBg: "bg-[#fee2e2]", labelBg: "bg-[#910b0b]" },
  { cardBg: "bg-[#e0e7f3]", labelBg: "bg-[#2b62a6]" },
];

type UnivCardData = {
  id: number;
  name: string;
  logo: string | StaticImageData;
  logoSize: number;
  cardBg: string;
  labelBg: string;
};

/**
 * Content items -> card data. A missing/invalid logo falls back to the original logo at the same
 * index (UnivCard renders next/image directly, which throws on an empty src); extra items without
 * a usable logo are skipped.
 */
function toCards(items: UniversityItem[]): UnivCardData[] {
  return items.flatMap((item, i) => {
    const original = DEFAULT_CONTENT.universities[i];
    const logo = imageSource(item.logo) ?? original?.logo;
    if (!logo) return [];
    const size = typeof item.logoSize === "number" && Number.isFinite(item.logoSize) && item.logoSize > 0
      ? item.logoSize
      : original?.logoSize ?? 157;
    return [{
      id: i + 1,
      name: item.name ?? "",
      logo,
      logoSize: size,
      ...CARD_COLORS[i % CARD_COLORS.length],
    }];
  });
}

export interface UnivCardProps {
  univ: UnivCardData;
  visible: boolean;
  index: number;
}

const PECK_GAP = 5; // px, keep within 4-6
const PECK_RADII = [9, 5, 9]; // px

type Pt = [number, number];

const unit = (from: Pt, to: Pt): Pt => {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l];
};

function roundedPolygon(pts: Pt[], radii: number[]) {
  const n = pts.length;
  let d = "";
  pts.forEach((cur, i) => {
    const prev = pts[(i + n - 1) % n];
    const next = pts[(i + 1) % n];
    const t = Math.min(
      radii[i],
      Math.hypot(prev[0] - cur[0], prev[1] - cur[1]) / 2,
      Math.hypot(next[0] - cur[0], next[1] - cur[1]) / 2
    );
    const [ux, uy] = unit(cur, prev);
    const [vx, vy] = unit(cur, next);
    const p1: Pt = [cur[0] + ux * t, cur[1] + uy * t];
    const p2: Pt = [cur[0] + vx * t, cur[1] + vy * t];
    d += `${i === 0 ? "M" : "L"} ${p1[0]} ${p1[1]} Q ${cur[0]} ${cur[1]} ${p2[0]} ${p2[1]} `;
  });
  return d + "Z";
}

function peckPath(w: number, h: number) {
  const len = Math.hypot(w, h);
  const A: Pt = [(PECK_GAP * len) / h, 0];
  const B: Pt = [w, 0];
  const C: Pt = [w, h - (PECK_GAP * len) / w];
  return roundedPolygon([A, B, C], PECK_RADII);
}

export function Peck ({
  color,
  show,
  width,
  height,
}: {
  color: string;
  show: boolean;
  width: string;
  height: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) =>
      setBox({ w: e.contentRect.width, h: e.contentRect.height })
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`pointer-events-none absolute top-0 right-0 z-20
        transition-opacity duration-300 ease-in-out
        ${show ? "opacity-100" : "opacity-0"}`}
      style={{ width, height }}
    >
      {box && (
        <svg
          width={box.w}
          height={box.h}
          viewBox={`0 0 ${box.w} ${box.h}`}
          className="block overflow-visible"
        >
          <path d={peckPath(box.w, box.h)} fill={color} />
        </svg>
      )}
    </div>
  );
}

const cardGap = "gap-[clamp(10px,1.45vw,26px)]";

// ── Main component ────────────────────────────────────────────────────────
type GloballyRecognizedUniversitiesProps = {
  title?: string;
  descriptionPrefix?: string;
  descriptionAccent?: string;
  descriptionSuffix?: string;
  tagline?: string;
  campusImage?: string | StaticImageData;
  campusImageAlt?: string;
  universities?: UniversityItem[];
};

export default function GloballyRecognizedUniversities({
  title = DEFAULT_CONTENT.title,
  descriptionPrefix = DEFAULT_CONTENT.descriptionPrefix,
  descriptionAccent = DEFAULT_CONTENT.descriptionAccent,
  descriptionSuffix = DEFAULT_CONTENT.descriptionSuffix,
  tagline = DEFAULT_CONTENT.tagline,
  campusImage = DEFAULT_CONTENT.campusImage,
  campusImageAlt = DEFAULT_CONTENT.campusImageAlt,
  universities: universityItems = DEFAULT_CONTENT.universities,
}: GloballyRecognizedUniversitiesProps = {}) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);
  // Universities of inactive countries are left out of the first paint too (the fetch below confirms the rest).
  const hidden = useHiddenCatalogue();
  const universities = useMemo(() => toCards(universityItems).filter((university) => !isHiddenItem(hidden, { name: university.name })), [universityItems, hidden]);
  // slug -> database name of active universities; null until loaded (or on outage).
  const [activeBySlug, setActiveBySlug] = useState<Map<string, string> | null>(null);

  // University list is CMS-editable; this fetch only swaps in the database name of active
  // universities (matched by slug of the name). Unpublished ones keep their card and CMS name.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/content/universities")
      .then(async (response) => response.ok ? response.json() : null)
      .then((payload: { data?: Array<{ slug: string; name: string }> } | null) => {
        if (cancelled || !payload || !Array.isArray(payload.data)) return;
        setActiveBySlug(new Map(payload.data.map((row) => [row.slug, row.name])));
      })
      .catch(() => { /* retain the built-in showcase during database outages */ });
    return () => { cancelled = true; };
  }, []);

  const visibleUniversities = useMemo(() => {
    if (!activeBySlug) return universities;
    return universities.flatMap((university) => {
      const slug = university.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const name = activeBySlug.get(slug) ?? university.name;
      return name ? [{ ...university, name }] : [];
    });
  }, [activeBySlug, universities]);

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

  const row0 = visibleUniversities.slice(0, 3);
  const row1 = visibleUniversities.slice(3, 6);

  return (
  <section
  ref={sectionRef}
  className="gru-section bg-[#e8f2f4] px-[clamp(20px,4.17vw,80px)] py-[clamp(32px,3.13vw,60px)]"
  style={{ containerType: "inline-size" }}
>
  <style>{`
    @container (max-width: 767px) {
      .gru-section { padding-bottom: clamp(12px, 2vw, 16px) !important; }
      .gru-header { margin-bottom: clamp(12px, 2vw, 20px) !important; }
      .gru-layout { gap: clamp(8px, 1.5vw, 12px) !important; }
      .gru-photo { height: clamp(200px, 35vw, 300px) !important; }
    }
  `}</style>
  <div className="mx-auto max-w-[1640px]">
        {/* ── Header ── */}
        <div className="gru-header mb-[clamp(16px,2vw,32px)] flex flex-col gap-[clamp(12px,1.25vw,24px)]">
          {/* Title */}
          <h2
            className={`m-0 font-bold font-['Poppins',sans-serif] text-[clamp(28px,3.33vw,64px)] leading-[1.1]
              bg-linear-173 from-brand-green from-13% to-brand-blue to-87%
              bg-clip-text text-transparent transition-all duration-700 ease-out
              ${visible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}
            style={{ transitionDelay: "0.05s" }}
          >
            {title}
          </h2>

          {/* Description */}
          <p
            className={`m-0 max-w-[clamp(300px,52.87vw,1015px)] font-normal font-['Lexend',sans-serif]
              text-[clamp(13px,1.04vw,20px)] leading-6 text-[#79859b]
              transition-all duration-700 ease-out
              ${visible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}
            style={{ transitionDelay: "0.15s" }}
          >
            {descriptionPrefix}<span className="text-brand-royal">{descriptionAccent}</span>{descriptionSuffix}
          </p>

          {/* WHO & NMC line */}
          <p
            className={`m-0 font-normal font-['DM_Serif_Display',serif]
              text-[clamp(14px,1.25vw,24px)] leading-9 text-black
              transition-all duration-700 ease-out
              ${visible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}
            style={{ transitionDelay: "0.25s" }}
          >
            {tagline}
          </p>
        </div>

        {/* ── Layout: campus photo + 3×2 cards ── */}
        <div
          className={`gru-layout flex flex-col gap-[clamp(12px,1.46vw,24px)] transition-all duration-700 ease-out md:flex-row md:items-stretch ${visible ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`}
          style={{ transitionDelay: "0.1s" }}
        >
          {/* Left: campus photo */}
          <div className="gru-photo relative aspect-808/774 w-full overflow-hidden rounded-[clamp(12px,1.25vw,24px)] md:flex-[0_0_49.3%]">
            <OptionalImage
              src={campusImage}
              fallback={DEFAULT_CONTENT.campusImage}
              alt={campusImageAlt}
              fill
              className="object-cover object-center"
              sizes="(max-width: 768px) 90vw, 49vw"
            />
          </div>

          {/* Right: 3-col × 2-row cards */}
          {/* Phones (<640px): one 2-column grid (rows are display:contents) so names stay readable;
              from sm up the original 3×2 flex rows are unchanged. */}
          <div className={`grid w-full grid-cols-2 sm:flex sm:flex-col ${cardGap}  md:flex-[0_0_49.3%]`}>
            <div className={`contents sm:flex sm:flex-1 ${cardGap} `}>
              {row0.map((univ, i) => (
                <UnivCard key={univ.id} univ={univ} visible={visible} index={i} />
              ))}
            </div>
            <div className={`contents sm:flex sm:flex-1 ${cardGap} `}>
              {row1.map((univ, i) => (
                <UnivCard key={univ.id} univ={univ} visible={visible} index={i + 3} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
