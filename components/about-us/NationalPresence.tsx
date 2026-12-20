"use client";

import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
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
  { name: "Bangalore", image: "/about-us/bengaluru.webp", address: "Flat No. 401, Varanashi, No 35/A, 31st A Cross, 7th Block, Jayanagar, Bangalore - 560070" },
  { name: "Chennai", image: "/about-us/chennai.webp", address: "1/14, Floor no- S5 second, Sree Apartment, 49th street, VR nagar corattur, chennai, 600050" },
  { name: "Ahmedabad", image: "/about-us/gujarat.webp" },
  { name: "Surat", image: "/about-us/gujarat.webp" },
  { name: "Nagpur", image: "/about-us/nagpur.webp", address: "House No. - 99, Chandika Nagar No - 2, Manewada Besaroad, Nagpur, Maharashtra - 440027" },
  { name: "Indore", image: "/about-us/indore.webp", address: "16, Murai Mohalla, Chhawani, near yash Everfresh, indore 452001" },
  { name: "Mysore", image: "/about-us/chennai.webp" },
  { name: "Mumbai", image: "/about-us/mumbai.webp", address: "Office No. 20, Ground Floor, Om Heera Panna Mall Near Oshiwara Police Station, Mhadha Colony, Andheri West Mumbai - 400102" },
  { name: "Bareily", image: "/about-us/bareily.webp", address: "Rohilkhand University, Ashiyana Coloney, Alaha, Hazarat Hospital Road, Pilibhit Bypass Road, Bareilly - 243006" },
  { name: "Bhubaneshwar", image: "/about-us/bhubaneshwar.webp", address: "A/L-61 Bhimatangi, HB Colony, Bhubaneshwar - 751002" },
  { name: "Varanasi", image: "/about-us/varanasi.webp", address: "N9/36 A-11, Kedar Nagar Colony, Bazardiha - 221106" },
  { name: "Latur", image: "/about-us/latur.webp", address: "Latur Mauli Niwas, Bhakti Nagar New Renapur Naka, Sai Road, Latur, Maharashtra - 413512" },
  { name: "Gorakhpur", image: "/about-us/gorakhpur.webp", address: "Dice Tower, Betiahata Opposite Saraf Complex, Near Munshi Premchand Park - 273001" },
  { name: "Ranchi", image: "/about-us/ranchi.webp", address: "Vill - Ara P.O.- Mahilong P.S- Tatisilway Ranchi Jharkhand 835103" },
  { name: "Sri Nagar", image: "/about-us/srinagar.webp" },
  { name: "Nashik", image: "/about-us/nashik.webp", address: "Shop no 218, Roongta Business Point, Trimurti-Kamatwade Rd, near Espalier School, Trimurti Chowk, Cidco, Durganagar, Nashik, Maharashtra 422008" },
  { name: "Tripura", image: "/about-us/tripura.webp" },
  { name: "Patna", image: "/about-us/patna.webp", address: "2nd Floor, Gorakhnath Complex Boaring Road Chauraha, Near Reliance Jewellers Patna, Bihar - 800001" },
  { name: "Kolhapur", image: "/about-us/kolhapur.webp", address: "Eden Garden Commercial Complex Nagala Park, Near Khanvilkar Petrol Pump, Kolhapur - 416003" },
  { name: "Kota", image: "/about-us/kota.webp", address: "Shop No UG 35 Behind Axis Bank, Bagherwal Four Seasons, Opp. City Mall, Rajeev Gandhi Nagar, Kota (Rajasthan) - 324005" },
  { name: "Gorakhpur", image: "/about-us/gorakhpur.webp", address: "Dice Tower, Betiahata Opposite Saraf Complex, Near Munshi Premchand Park - 273001" },
  { name: "Kannur", image: "/about-us/kannur.webp" },
  { name: "Hyderabad", image: "/about-us/hyderabad.webp", address: "3-6-268 Above Domino’s Pizza, 2nd floor, Reliable Business Chambers, Opposite to Telugu Academy, Himayatnagar, Hyderabad - 500029" },
  { name: "Kolkata", image: "/about-us/kolkata.webp", address: "Shibananda Rd, Shibananda Pally, Barasat, Kolkata, West Bengal 7000124" },
];

/**
 * Supplied offices whose city has no card yet. No photo exists for these cities in public/about-us, so no
 * card is added; add the city to CITIES (with its photo) to show the address.
 */
export const OFFICES_WITHOUT_CARD: Record<string, string> = {
  Delhi: "Office No. 806, 8th floor, KLJ Tower North, Netaji Subhash Place, Pitampura, New Delhi - 110034",
  Kanpur: "117/K/15 R.S.Puram(Sector 1) Sarvoday Nagar, Kakadeo Kanpur - 208025",
  Rohtak: "Shipa Medical Hall, First Floor, Labour Chowk Near Old iti Ground, Rohtak pin -124001",
  Siliguri: "Nivedita Road, Gurung Basti, Siliguri(M. Crop), Po: Pradhan Nagar Dist: Darjeeling West Bengal- 734003",
  Chandigarh: "House no. 3070 B sector- 28 D Chandigarh 160002",
  Pune: "Office no. c 450 Gera imperium gateway, near bhosari metro station, Kasarwadi pune",
  Purnia: "House boarding road, Near Rangbhoomi, Maidan Girja Chowk, Purnia - 854301",
  Bettiah: "Coaching Campus, Kamalnath Nagar, Bettiah",
  Amroha: "M.S. Hospital, Village kala khera post, Hasanpur, Amroha, Uttar Pradesh - 244241",
  Agra: "Fatehpur Sikri, Agra - 283110",
  Ambala: "162, Vikash Nagar, Near Sabji Mandi, Bhiwani - 127021",
  Bhopal: "H n. 72F gunj Near Pushpanjali hotel hoshangabad road bhopal",
  Betul: "Awasthi Complex, Near LIC Civil lines Ganj Betul - 460001",
  Satna: "Bhagwati Complex, Jhankar talkies diversion road, Muktiyarganj, Satna MP",
};

export type PresenceCity = { name: string; image: string; address?: string };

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

// ── City card with address overlay ────────────────────────────────────────────
/** The city pill starts 118px below the card top (top-29.5) and spans 9%–91% of its width (w-[82%]). */
const PILL_TOP_PX = 118;

function PresenceCard({ city, index, animationDelay }: { city: PresenceCity; index: number; animationDelay: number }) {
  // hovered: mouse pointer over the city pill (desktop). open: tap toggle (touch).
  const [hovered, setHovered] = useState(false);
  const [open, setOpen] = useState(false);
  const showAddress = open || hovered;

  // True only over the city-name pill, never over the photo above it.
  const overPill = (clientX: number, clientY: number, card: HTMLElement) => {
    const box = card.getBoundingClientRect();
    const x = (clientX - box.left) / box.width;
    return clientY - box.top >= PILL_TOP_PX && x >= 0.09 && x <= 0.91;
  };

  // Mouse only: touch emulation must not leave a sticky hover state behind.
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse") setHovered(overPill(event.clientX, event.clientY, event.currentTarget));
  };
  const onPointerLeave = () => setHovered(false);

  // Touch only: tapping the city pill toggles between city name and address; photo taps are ignored.
  const onClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!city.address || !window.matchMedia("(hover: none)").matches) return;
    if (overPill(event.clientX, event.clientY, event.currentTarget)) setOpen((value) => !value);
  };

  return (
    <div className="relative w-full" onPointerMove={onPointerMove} onPointerLeave={onPointerLeave} onClick={onClick}>
      <CurveCard src={cityImage(city.image, index)} name={city.name} animationDelay={animationDelay} />
      {city.address && (
        // Closed: transparent, sized exactly over the pill, so the city name shows unchanged.
        // Open: the blue panel rises from the pill over the lower photo to fit the address.
        <div
          className={[
            "pointer-events-none absolute inset-x-[9%] bottom-0 flex items-center rounded-2xl px-3 py-2",
            "text-left text-white text-[11px] leading-[13px] xl:text-xs xl:leading-4",
            "transition-[top,background-color] duration-300 ease-out",
            showAddress ? "top-8 bg-blue-800" : "top-29.5 bg-transparent",
          ].join(" ")}
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          <span className={["transition-opacity duration-300 ease-out", showAddress ? "opacity-100" : "opacity-0"].join(" ")}>
            {city.address}
          </span>
        </div>
      )}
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
            <PresenceCard
              key={`${city.name}-${idx}`}
              city={city}
              index={idx}
              animationDelay={rowIdx * 80 + colIdx * 60}
            />
          );
        })}
      </div>
    </section>
  );
}