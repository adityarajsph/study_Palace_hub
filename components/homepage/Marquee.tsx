"use client";

import type { StaticImageData } from "next/image";
import { useEffect, useState } from "react";
import { useHiddenCatalogue } from "@/components/ui/HiddenCatalogueProvider";
import { isHiddenItem } from "@/lib/cms/hidden-catalogue";
import OptionalImage from "@/components/ui/OptionalImage";

// ── Partner logos — mapped to existing files in /public/home/partner/ ─────
// Figma shows 11 logos in the marquee strip, each in a 222×100 card
// bg=#f2f5ff, border=#bacbff, rounded=12px
// We use all available SVGs for a richer, seamless loop
const partners: PartnerItem[] = [
  { name: "Novosibirsk State University",         src: "/home/partner/novosibirsk.svg"       },
  { name: "Samara State Medical University",      src: "/home/partner/samarastatemedical.svg" },
  { name: "Kabardino-Balkarian State University", src: "/home/partner/kabardinobalkarian.svg" },
  { name: "East European University",             src: "/home/partner/easteuropian.svg"       },
  { name: "Kokand / Gruni University",            src: "/home/partner/gruni.svg"              },
  { name: "North Caucasus State Academy",         src: "/home/partner/ncsa.svg"               },
  { name: "International Black Sea University",   src: "/home/partner/logo-ibsu.png"          },
  { name: "Ural State Medical University",        src: "/home/partner/ural.svg"               },
  { name: "Grigol Robakidze University",          src: "/home/partner/grigol.svg"             },
  { name: "European University",                  src: "/home/partner/europeanuniveristy.svg" },
  { name: "Amur State Medical Academy",           src: "/home/partner/amur.svg"               },
  { name: "Bashkir State Medical University",     src: "/home/partner/bau.svg"                },
  { name: "Dagestan State Medical University",    src: "/home/partner/dtmu.svg"               },
  { name: "Jalal-Abad International University",  src: "/home/partner/jalalabadinternational.svg" },
  { name: "Jalal-Abad State University",          src: "/home/partner/jalalabadstate.svg"     },
  { name: "Kazan Federal University",             src: "/home/partner/kazanfederal.svg"       },
  { name: "Kazan State Medical University",       src: "/home/partner/kazanstate.svg"         },
  { name: "Osh International Medical University", src: "/home/partner/oshinternational.svg"   },
  { name: "Osh State University",                 src: "/home/partner/oshstate.svg"           },
];

export type PartnerItem = { name: string; src: string | StaticImageData };

/**
 * Original "Our Partner" content; every key is also an optional prop (CMS-editable).
 * Note: after mount the strip is still filtered by /api/content/universities — a partner is kept
 * only when slugify(name) matches an active university slug (and shows that university's name).
 */
export const DEFAULT_CONTENT = {
  title: "Our Partner",
  subtitle: "A Trusted Network Spanning the Entire Country",
  partners,
};

type PartnersMarqueeProps = {
  title?: string;
  subtitle?: string;
  partners?: PartnerItem[];
};

// Duplicate for seamless infinite loop
const slugify = (name: string) => name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function PartnersMarquee({
  title = DEFAULT_CONTENT.title,
  subtitle = DEFAULT_CONTENT.subtitle,
  partners = DEFAULT_CONTENT.partners,
}: PartnersMarqueeProps = {}) {
  const [visiblePartners, setVisiblePartners] = useState(partners);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/content/universities")
      .then(async (response) => response.ok ? response.json() : null)
      .then((payload: { data?: Array<{ slug: string; name: string }> } | null) => {
        if (cancelled || !payload || !Array.isArray(payload.data)) return;
        const activeNames = new Map(payload.data.map((row) => [row.slug, row.name]));
        setVisiblePartners(partners.flatMap((partner) => {
          const name = activeNames.get(slugify(partner.name));
          return name ? [{ ...partner, name }] : [];
        }));
      })
      .catch(() => { /* keep the existing logo strip while the catalog is unavailable */ });
    return () => { cancelled = true; };
  }, [partners]);
  // Universities of inactive countries are left out of the first paint too.
  const hidden = useHiddenCatalogue();
  const shownPartners = visiblePartners.filter((partner) => !isHiddenItem(hidden, { name: partner.name }));
  const track = [...shownPartners, ...shownPartners];
  return (
    <>
      <style>{`
        @keyframes partnersScroll {
          0%   { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }

        .partners-track {
          display: inline-flex;
          align-items: center;
          gap: 48px;
          width: max-content;
          animation: partnersScroll 40s linear infinite;
        }
        .partners-track:hover {
          animation-play-state: paused;
        }

        /* Card hover lift */
        .partner-card {
          transition: box-shadow 0.25s ease, transform 0.25s ease, border-color 0.25s ease;
        }
        .partner-card:hover {
          transform: translateY(-3px);
          box-shadow: 0 8px 24px rgba(49,99,255,0.14);
          border-color: #7697ff;
        }
      `}</style>

      <section
        className="w-full flex flex-col items-center overflow-hidden"
        style={{
          backgroundColor: "#e8f2f4",
          gap: "clamp(24px, 2.5vw, 48px)",
          padding: "clamp(32px, 3.33vw, 64px) 0",
        }}
      >
        {/* ── Header ── */}
        <div className="flex flex-col items-center" style={{ gap: "clamp(6px, 0.63vw, 12px)" }}>

          {/* Title — Figma: Poppins Bold 64px, gradient 160deg #00923F→#3163FF */}
          <h2
            className="font-bold text-center pt-19"
            style={{
              fontFamily: "'Poppins', sans-serif",
              fontSize: "clamp(28px, 3.33vw, 64px)",
              lineHeight: "clamp(32px, 2.5vw, 48px)",
              backgroundImage: "linear-gradient(160deg, #00923F 12.7%, #3163FF 87.2%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              margin: 0,
            }}
          >
            {title}
          </h2>

          {/* Subtitle — Figma: Lexend Regular 16px #5a6777 */}
          <p
            className="text-center font-normal"
            style={{
              fontFamily: "'Lexend', sans-serif",
              fontSize: "clamp(12px, 0.83vw, 16px)",
              lineHeight: "24px",
              color: "#5a6777",
              margin: 0,
            }}
          >
            {subtitle}
          </p>
        </div>

        {/* ── Marquee strip ── */}
        <div className="relative w-full overflow-hidden">

          {/* Left edge fade */}
          <div
            aria-hidden
            className="pointer-events-none absolute left-0 top-0 h-full z-10"
            style={{ width: "clamp(40px,6vw,120px)", background: "linear-gradient(to right, #e8f2f4, transparent)" }}
          />
          {/* Right edge fade */}
          <div
            aria-hidden
            className="pointer-events-none absolute right-0 top-0 h-full z-10"
            style={{ width: "clamp(40px,6vw,120px)", background: "linear-gradient(to left, #e8f2f4, transparent)" }}
          />

          <div className="partners-track">
            {track.map((partner, i) => (
              <div
                key={i}
                className="partner-card shrink-0 relative overflow-hidden flex items-center justify-center"
                style={{
                  // Figma: w=222px h=100px, rounded=12px, bg=#f2f5ff, border=#bacbff
                  width:  "clamp(120px, 11.56vw, 222px)",
                  height: "clamp(54px,  5.21vw, 100px)",
                  backgroundColor: "#f2f5ff",
                  borderRadius: "clamp(6px, 0.63vw, 12px)",
                  border: "1px solid #bacbff",
                  padding: "clamp(8px, 0.63vw, 12px)",
                }}
              >
                {/* No fallback: a blank logo renders nothing rather than another university's logo */}
                <OptionalImage
                  src={partner.src}
                  alt={partner.name}
                  width={180}
                  height={80}
                  className="object-contain w-full h-full"
                  draggable={false}
                  style={{ maxWidth: "82%", maxHeight: "86%" }}
                />
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
