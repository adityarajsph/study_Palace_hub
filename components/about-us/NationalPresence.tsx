"use client";

import { useEffect, useRef, useState } from "react";
import CurveCard from "@/components/ui/curveCard";
import { imageSource } from "@/lib/image-source";

// ── Country data ─────────────────────────────────────────────────────────────────
const Country = [
  { name: "Russia", src: "/about-us/bengaluru.webp" },
  { name: "Canada", src: "/about-us/chennai.webp" },
  { name: "Australia", src: "/about-us/gujarat.webp" },
  { name: "Germany", src: "/about-us/gujarat.webp" },
  { name: "Japan", src: "/about-us/nagpur.webp" },
  { name: "France", src: "/about-us/indore.webp" }
];
  
// ── City data ─────────────────────────────────────────────────────────────────
const CITIES = [
  { name: "Bangalore", image: "/about-us/bengaluru.webp" },
  { name: "Chennai", image: "/about-us/chennai.webp" },
  { name: "Ahmedabad", image: "/about-us/gujarat.webp" },
  { name: "Surat", image: "/about-us/gujarat.webp" },
  { name: "Nagpur", image: "/about-us/nagpur.webp" },
  { name: "Indore", image: "/about-us/indore.webp" },
  { name: "Mysore", image: "/about-us/chennai.webp" },
  { name: "Mumbai", image: "/about-us/mumbai.webp" },
  { name: "Bareily", image: "/about-us/bareily.webp" },
  { name: "Bhubaneshwar", image: "/about-us/bhubaneshwar.webp" },
  { name: "Varanasi", image: "/about-us/varanasi.webp" },
  { name: "Latur", image: "/about-us/latur.webp" },
  { name: "Gorakhpur", image: "/about-us/gorakhpur.webp" },
  { name: "Ranchi", image: "/about-us/ranchi.webp" },
  { name: "Sri Nagar", image: "/about-us/srinagar.webp" },
  { name: "Nashik", image: "/about-us/nashik.webp" },
  { name: "Tripura", image: "/about-us/tripura.webp" },
  { name: "Patna", image: "/about-us/patna.webp" },
  { name: "Kolhapur", image: "/about-us/kolhapur.webp" },
  { name: "Kota", image: "/about-us/kota.webp" },
  { name: "Gorakhpur", image: "/about-us/gorakhpur.webp" },
  { name: "Kannur", image: "/about-us/kannur.webp" },
  { name: "Hyderabad", image: "/about-us/hyderabad.webp" },
  { name: "Kolkata", image: "/about-us/kolkata.webp" },
];

export type PresenceCity = { name: string; image: string };

/** Original content; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  title: "Our National Presence",
  subtitle: "Uncover more additional about us and how we help make your dreams a reality.",
  /** City cards, 5 per row on desktop. */
  cities: CITIES as PresenceCity[],
};

type NationalPresenceProps = {
  title?: string;
  subtitle?: string;
  cities?: PresenceCity[];
};

/** CurveCard needs a usable string path: an empty/invalid image falls back to the original card's image. */
function cityImage(value: unknown, index: number): string {
  const original = CITIES[index]?.image ?? CITIES[0].image;
  const usable = imageSource(value) ?? original;
  return typeof usable === "string" ? usable : usable.src;
}

// ── Animated header ───────────────────────────────────────────────────────────
function AnimatedHeader({ title, subtitle }: { title: string; subtitle: string }) {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={[
        "flex flex-col items-center gap-4",
        "transition-[opacity,transform] duration-600ms ease-[ease]",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-5",
      ].join(" ")}
    >
      <h2
        className="text-green-700 text-[46px] font-bold leading-[1.2] text-center m-0 max-sm:text-4xl "
        style={{ fontFamily: "'Poppins', sans-serif" }}
      >
        {title}
      </h2>
      <p
        className="text-zinc-600 text-base font-normal leading-6 text-center max-w-234.5 m-0 max-sm:text-sm"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        {subtitle}
      </p>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function NationalPresence({
  title = DEFAULT_CONTENT.title,
  subtitle = DEFAULT_CONTENT.subtitle,
  cities = DEFAULT_CONTENT.cities,
}: NationalPresenceProps = {}) {
  return (
   <section className="w-full max-w-420.25 mx-auto flex flex-col gap-18 px-7.5 py-8 box-border max-sm:gap-12 max-sm:px-4">
      {/* ── Header ── */}
      <AnimatedHeader title={title} subtitle={subtitle} />

      {/* ── Proper CSS Grid: 5 columns ── */}
       <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-4.5 gap-y-12">
        {cities.map((city, idx) => {
          // Calculate the original staggered animation delay using purely math
          const rowIdx = Math.floor(idx / 5);
          const colIdx = idx % 5;

          return (
            <div key={`${city.name}-${idx}`} className="w-full">
              <CurveCard
                src={cityImage(city.image, idx)}
                name={city.name}
                animationDelay={rowIdx * 80 + colIdx * 60}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}