"use client";

import { useEffect, useState, useRef } from "react";
import { GraduationCap, Building2, Globe, Award, MapPin, Users, BookOpen, Stethoscope, LucideIcon } from "lucide-react";

export interface StatItem {
  icon: LucideIcon;
  value: number;
  suffix: string;
  label: string;
}

/** Editable part of a stat card (icon is paired by index, see ROW_ONE_ICONS / ROW_TWO_ICONS). */
export interface StatContent {
  value: number;
  suffix: string;
  label: string;
}

/** Original "Our Strength in Numbers" content; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  title: "Our Strength in Numbers",
  subtitle: "Building trust through experience, expertise, and results",
  rowOne: [
    { value: 4000, suffix: "+", label: "Students Placed" },
    { value: 50, suffix: "+", label: "Partner Universities" },
    { value: 15, suffix: "+", label: "Countries" },
    { value: 2000, suffix: "+", label: "Successful Graduates" },
  ] as StatContent[],
  rowTwo: [
    { value: 45, suffix: "+", label: "Branches Across India" },
    { value: 150, suffix: "+", label: "Team Members in India" },
    { value: 50, suffix: "+", label: "Universities Affiliated With" },
    { value: 2000, suffix: "+", label: "Doctors We Have Helped" },
  ] as StatContent[],
};

// Icons stay in code, paired with rowOne / rowTwo items by index (cycled if more items are added).
const ROW_ONE_ICONS: LucideIcon[] = [GraduationCap, Building2, Globe, Award];
const ROW_TWO_ICONS: LucideIcon[] = [MapPin, Users, BookOpen, Stethoscope];

function withIcons(items: StatContent[], icons: LucideIcon[]): StatItem[] {
  return items.map((item, i) => ({
    icon: icons[i % icons.length],
    value: Number(item.value) || 0,
    suffix: item.suffix ?? "",
    label: item.label ?? "",
  }));
}

type OurStrengthProps = {
  title?: string;
  subtitle?: string;
  rowOne?: StatContent[];
  rowTwo?: StatContent[];
};

function easeOutExpo(t: number): number {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function useCountUp(target: number, duration = 1800, start = false): number {
  const [count, setCount] = useState<number>(0);

  useEffect(() => {
    if (!start) {
      const resetFrame = requestAnimationFrame(() => setCount(0));
      return () => cancelAnimationFrame(resetFrame);
    }
    let startTime: number | null = null;
    let raf: number;
    const step = (ts: number) => {
      if (!startTime) startTime = ts;
      const progress = Math.min((ts - startTime) / duration, 1);
      setCount(Math.floor(easeOutExpo(progress) * target));
      if (progress < 1) raf = requestAnimationFrame(step);
      else setCount(target);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [start, target, duration]);

  return count;
}

function GhostCard() {
  return (
 <div
  className="strength-ghost shrink-0 rounded-2xl"
  style={{
  width: "clamp(120px, 13.5vw, 240px)",
  height: "clamp(120px, 13.5vw, 240px)",
  background: "rgba(0, 0, 0, 0.01)",
  boxShadow: "rgba(0, 0, 0, 0.36) 16px 0px 32px -8px inset",
  border: "1px solid rgba(0, 0, 0, 0.043)"
}}
/>
  );
}

export interface StatCardProps {
  item: StatItem;
  iconSize: string;
  numSize: string;
  labelSize: string;
  playing: boolean;
  cardSize?: string;
}

function StatCard({ item, iconSize, numSize, labelSize, playing }: StatCardProps) {
  const count = useCountUp(item.value, 1800, playing);
  const Icon = item.icon;
  const gradId = `grad-${item.label.replace(/\s+/g, "")}`;
  const cardSize = "clamp(120px, 13.5vw, 240px)";

  return (
    <div
      className="shrink-0 relative bg-white rounded-2xl cursor-default select-none"
      style={{
        width: cardSize,
        height: cardSize,
        boxShadow: "12px 16px 22px rgba(0,0,0,0.06)",
        outline: "1.5px solid rgba(29,78,216,0.16)",
        outlineOffset: "-1.5px",
        transition: "transform 0.35s ease, box-shadow 0.35s ease",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = "translateY(-5px)";
        e.currentTarget.style.boxShadow = "0 22px 44px rgba(0,146,63,0.13)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "translateY(0)";
        e.currentTarget.style.boxShadow = "12px 16px 22px rgba(0,0,0,0.06)";
      }}
    >
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0f766e" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </linearGradient>
        </defs>
      </svg>

      <div
        className="absolute inset-0 flex flex-col items-center justify-center"
        style={{ gap: "clamp(10px, 1.2vw, 18px)", padding: "0 10%" }}
      >
        <Icon
          style={{
            width: iconSize,
            height: iconSize,
            stroke: `url(#${gradId})`,
            flexShrink: 0,
          }}
          strokeWidth={1.7}
        />
        <div className="flex flex-col items-center w-full">
          <span
            className="text-neutral-900 font-bold text-center leading-none tabular-nums"
            style={{ fontSize: numSize, fontFamily: "'Poppins', sans-serif" }}
          >
            {count.toLocaleString()}{item.suffix}
          </span>
          <span
            className="text-neutral-400 font-normal text-center leading-snug"
            style={{ fontSize: labelSize, fontFamily: "'Poppins', sans-serif", marginTop: "4px" }}
          >
            {item.label}
          </span>
        </div>
      </div>
    </div>
  );
}

export interface StatRowProps {
  items: StatItem[];
  ghostsBefore: number;
  ghostsAfter: number;
  offsetLeft: string;
  playing: boolean;
}

function StatRow({ items, ghostsBefore, ghostsAfter, offsetLeft, playing }: StatRowProps) {
  const iconSize = "clamp(22px, 2vw, 34px)";
  const numSize = "clamp(20px, 2.2vw, 40px)";
  // 11px floor (was 9px): labels were unreadably small on phones/tablets; unchanged from ~1410px up.
  const labelSize = "clamp(11px, 0.78vw, 13px)";
  const gap = "clamp(10px, 1.2vw, 20px)";

  return (
    <div
      className="strength-row flex items-center overflow-visible relative"
      style={{ marginLeft: offsetLeft, gap }}
    >
      <div
        className="pointer-events-none absolute left-0 top-0 h-full z-10"
        style={{
          width: "clamp(40px, 6vw, 100px)",
          background: "linear-gradient(to right, #e8f2f4, transparent)",
        }}
      />
      <div
        className="pointer-events-none absolute right-0 top-0 h-full z-10"
        style={{
          width: "clamp(40px, 6vw, 100px)",
          background: "linear-gradient(to left, #e8f2f4, transparent)",
        }}
      />

      {Array.from({ length: ghostsBefore }).map((_, i) => (
        <GhostCard key={`gb-${i}`} />
      ))}

      {items.map((item) => (
        <StatCard
          key={item.label}
          item={item}
          iconSize={iconSize}
          numSize={numSize}
          labelSize={labelSize}
          playing={playing}
        />
      ))}

      {Array.from({ length: ghostsAfter }).map((_, i) => (
        <GhostCard key={`ga-${i}`} />
      ))}
    </div>
  );
}

export default function OurStrength({
  title = DEFAULT_CONTENT.title,
  subtitle = DEFAULT_CONTENT.subtitle,
  rowOne = DEFAULT_CONTENT.rowOne,
  rowTwo = DEFAULT_CONTENT.rowTwo,
}: OurStrengthProps = {}) {
  const [playing, setPlaying] = useState<boolean>(false);
  const played = useRef<boolean>(false);
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !played.current) {
          played.current = true;
          setPlaying(true);
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -50px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      className="relative w-full overflow-hidden py-19"
      style={{ backgroundColor: "#e8f2f4" }}
    >
      <style>{`
        @container (max-width: 767px) {
          .strength-row {
            margin-left: 0 !important;
            justify-content: center !important;
            flex-wrap: wrap !important;
          }
          .strength-ghost { display: none !important; }
        }
      `}</style>
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-20 -right-20 rounded-full"
        style={{
          width: 320, height: 320,
          background: "radial-gradient(circle, rgba(49,99,255,0.15), transparent 70%)",
        }}
      />

      <div className="flex flex-col items-center gap-2 px-4 text-center" style={{ marginBottom: "40px" }}>
        <h2
          className="font-bold leading-tight bg-linear-to-r from-brand-green to-brand-blue bg-clip-text text-transparent"
          style={{
            fontFamily: "'Poppins', sans-serif",
            fontSize: "clamp(28px, 3.2vw, 56px)",
            lineHeight: "1.15",
          }}
        >
          {title}
        </h2>
        <p
          className="text-gray-400 text-base font-normal leading-6 text-center"
          style={{ fontFamily: "'Lexend', sans-serif" }}
        >
          {subtitle}
        </p>
      </div>

      <div style={{ marginBottom: "20px" }}>
        <StatRow items={withIcons(rowOne, ROW_ONE_ICONS)} ghostsBefore={2} ghostsAfter={1} offsetLeft="clamp(-160px, -9vw, -20px)" playing={playing} />
      </div>

      <StatRow items={withIcons(rowTwo, ROW_TWO_ICONS)} ghostsBefore={1} ghostsAfter={2} offsetLeft="clamp(-40px, -2vw, 0px)" playing={playing} />
    </section>
  );
}
