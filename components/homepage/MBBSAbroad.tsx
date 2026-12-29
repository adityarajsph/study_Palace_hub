"use client";

import React, { useState, useRef, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { imageSource } from '@/lib/image-source';
import { useHiddenCatalogue } from "@/components/ui/HiddenCatalogueProvider";
import { isHiddenItem } from "@/lib/cms/hidden-catalogue";

// Editable content (CMS). Without `cards` the country cards come from /api/content/countries
// (with the built-in fallbackCountries below while loading / on outage), exactly as before.
// With `cards` (Main Page CMS) those homepage presentation cards are shown instead; they never
// change the Countries database. `applyHref` "" keeps the original no-op "Apply Now" button.
export const DEFAULT_CONTENT = {
  title: "Study MBBS Abroad",
  description: "Building trust through years of experience, expert guidance, and proven results to help students achieve their dreams.",
  tabs: ["MBBS Abroad", "Study Abroad"],
  applyLabel: "Apply Now",
  applyHref: "/contact-us", // "Apply Now" had no destination; applications start with the enquiry form
};

/** One homepage country card (CMS). Empty flagImage shows flagEmoji; empty href uses `applyHref`. */
export type MBBSAbroadCard = { name: string; flagImage: string; flagAlt: string; flagEmoji: string; image: string; href: string };
/** One entry of GET /api/content/countries (the public Countries catalogue). */
export type CatalogueCountry = { id: string; slug: string; title: string; countryCode: string | null; flag: string | null; image: string | null };

type MBBSAbroadProps = {
  title?: string;
  description?: string;
  tabs?: string[];
  applyLabel?: string;
  applyHref?: string;
  /** Homepage cards from the CMS. Undefined = the live Countries catalogue (original behaviour). */
  cards?: MBBSAbroadCard[];
  /**
   * The Countries catalogue read on the server (the same rows the client fetch reads). Its cards are shown
   * from the first paint instead of the built-in list, so the page does not swap its country cards after
   * hydration; the client fetch still refreshes them.
   */
  initialCatalogue?: CatalogueCountry[];
};

const fallbackCountries = [
  { id: 1, name: "MBBS in Russia",      flag: "🇷🇺", image: "/home/mbbs-abroad-russia.jpg",      flagImg: "/home/mbbs-abroad-flag-russia.png" },
  { id: 2, name: "MBBS in Georgia",     flag: "🇬🇪", image: "/home/mbbs-abroad-georgia.jpg",     flagImg: null },
  { id: 3, name: "MBBS in Uzbekistan",  flag: "🇺🇿", image: "/home/mbbs-abroad-uzbekistan.jpg",  flagImg: null },
  { id: 4, name: "MBBS in Kyrgyzstan",  flag: "🇰🇬", image: "/home/mbbs-abroad-kyrgyzstan.jpg",  flagImg: null },
  { id: 5, name: "MBBS in Kazakhstan",  flag: "🇰🇿", image: "/home/mbbs-abroad-kazakhstan.jpg",  flagImg: null },
];
const COUNTRY_CARD_IMAGES: Record<string, string> = {
  russia: "/home/mbbs-abroad-russia.jpg",
  georgia: "/home/mbbs-abroad-georgia.jpg",
  uzbekistan: "/home/mbbs-abroad-uzbekistan.jpg",
  kyrgyzstan: "/home/mbbs-abroad-kyrgyzstan.jpg",
  kazakhstan: "/home/mbbs-abroad-kazakhstan.jpg",
};
const COUNTRY_EMOJI: Record<string, string> = { RU: "🇷🇺", GE: "🇬🇪", UZ: "🇺🇿", KG: "🇰🇬", KZ: "🇰🇿", IN: "🇮🇳", CN: "🇨🇳", UA: "🇺🇦", PH: "🇵🇭", BD: "🇧🇩", NP: "🇳🇵", AM: "🇦🇲", TJ: "🇹🇯", BY: "🇧🇾", CA: "🇨🇦", AU: "🇦🇺", DE: "🇩🇪", JP: "🇯🇵", FR: "🇫🇷" };

// No generic stock photo: a card without a usable image shows a neutral placeholder (see CountryCard).

/** The cards the catalogue produces (same mapping the homepage has always used). */
export function cardsFromCatalogue(data: CatalogueCountry[]): MBBSAbroadCard[] {
  return data.map((country) => ({
    name: country.title,
    flagEmoji: COUNTRY_EMOJI[country.countryCode?.toUpperCase() ?? ""] ?? "🏳️",
    image: country.image ?? COUNTRY_CARD_IMAGES[country.slug.replace(/^mbbs-in-/, "")] ?? "",
    flagImage: country.flag ?? (country.countryCode ? `https://flagcdn.com/w80/${country.countryCode.toLowerCase()}.png` : ""),
    flagAlt: "",
    href: "",
  }));
}

type Country = { id: number; name: string; flag: string; image: string; fallbackImage?: string; flagImg: string | null; flagAlt?: string; href?: string };
// `fallbackImage` is the country's featured image, used only when the card's own image is empty or fails.
const countryFromCard = (card: MBBSAbroadCard, index: number, fallbackImage?: string): Country => ({
  id: index + 1,
  name: card.name ?? "",
  flag: card.flagEmoji ?? "",
  image: card.image ?? "",
  fallbackImage,
  flagImg: card.flagImage || null,
  flagAlt: card.flagAlt ?? "",
  href: card.href ?? "",
});

type CountryCardProps = {
  country: Country;
  visible: boolean;
  index: number;
  applyLabel: string;
  applyHref: string;
};

// Original Apply Now button classes (whitespace kept byte-for-byte).
const APPLY_CLASS = `
              group/btn relative overflow-hidden
              h-auto! rounded-full! text-[17px]
              bg-black/40! backdrop-blur-md border border-white/20
              text-white font-semibold p-4
              transition-all duration-300 ease-out
              hover:bg-cyan-500! hover:border-cyan-400 hover:text-white
              hover:shadow-[0_0_25px_rgba(6,182,212,0.9)]
              active:scale-95
            `;

function ApplyContent({ label }: { label: string }) {
  return (
    <span className="relative z-10 flex items-center justify-center gap-1 sm:gap-2 drop-shadow-sm">
      {label}
      <ArrowRight className="w-5 h-5 transition-transform duration-300 group-hover/btn:translate-x-1 mbbs-arrow-mobile" />
    </span>
  );
}

const CountryCard = ({ country, applyLabel, applyHref: sharedApplyHref }: CountryCardProps) => {
  // Photo candidates in priority order: the card's own image, then the country's featured image. A candidate that
  // fails to load moves the card on to the next one; when none is left the card shows a neutral placeholder.
  const photos = [...new Set([country.image, country.fallbackImage ?? ""].map((value) => imageSource(value)).filter((src): src is string => typeof src === "string"))];
  const [photoIndex, setPhotoIndex] = useState(0);
  const photo = photos[photoIndex];
  const [flagError, setFlagError] = useState(false);
  // A card's own link wins; otherwise the shared "Apply Now" link ("" = original non-navigating button).
  const applyHref = country.href || sharedApplyHref;

  return (
    // lg:max-w-full keeps the fixed-width card inside its grid track: at 1024-1230px the
    // 3-column grid gives each track less than the card's md:w-92 (368px), which used to push
    // the page ~20px past the viewport (APP-008).
    // xl: four cards per row; each card takes 92% of its track (centred, so the spare width becomes even
    // spacing) and is shorter to keep its proportions.
    <div className="group relative w-full md:w-92 lg:max-w-full xl:w-[92%] xl:justify-self-center h-80 xl:h-64 rounded-[36px] overflow-hidden shadow-2xl bg-black shrink-0 snap-center cursor-pointer mbbs-card-mobile">
      
      {/* Background image: the card's own image, else the country's featured image, else a neutral placeholder. */}
      {photo ? (
        <img
          src={photo}
          onError={() => setPhotoIndex((index) => index + 1)}
          alt={country.name}
          // Card photos sit below the hero: fetched as they approach the viewport, not with the first paint.
          loading="lazy"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-110"
        />
      ) : (
        <div aria-hidden="true" data-card-placeholder className="absolute inset-0 bg-[#0b1626]" />
      )}

      {/* Top Gradient to ensure Country Name legibility at the top */}
      <div className="absolute top-0 left-0 right-0 h-32 bg-linear-to-b from-black/80 via-black/30 to-transparent pointer-events-none z-0" />

      {/* Light gradient from bottom to ensure legibility if glass panel fails */}
      <div className="absolute inset-0 bg-linear-to-t from-black/60 via-transparent to-transparent pointer-events-none z-0" />
      
      {/* Country Name (Moved to Top Left) */}
      <div className="absolute top-8 left-6 z-10 pointer-events-none pr-6">
        <h3 className="text-white text-3xl xl:text-[26px] font-bold tracking-tight wrap-anywhere drop-shadow-[0_4px_4px_rgba(0,0,0,0.4)] mbbs-title-mobile">
          {country.name}
        </h3>
         {/* Flag Handling (Image vs Emoji) */}
          <div className="drop-shadow-lg">
            {country.flagImg && !flagError ? (
              <img 
                src={country.flagImg} 
                width={48}
                onError={() => setFlagError(true)}
                alt={country.flagAlt || `${country.name} flag`}
                className="w-12 xl:w-10 h-auto rounded-sm object-cover shadow-sm mb-1 mbbs-flag-mobile"
              />
            ) : (
              <span className="text-5xl xl:text-4xl block leading-none mb-1 mbbs-flag-mobile">{country.flag}</span>
            )}
          </div>
      </div>

      {/* Apple-style Whiteish Translucent Glassmorphism Bottom Panel */}
      <div className="absolute bottom-4 left-4 right-4 rounded-full bg-white/0 backdrop-blur-none border border-white/0 p-0 flex flex-col items-center shadow-[0_8px_32px_rgba(0,0,0,0.15)] overflow-hidden transition-all duration-300 group-hover:bg-white/0 z-10">
        
        {/* Content Container */}
        <div className="flex flex-col items-center text-center gap-3 w-full transform transition-transform duration-500 group-hover:-translate-y-1 mbbs-content-mobile">
          
        
          {/* Apply Now Button */}
          {applyHref ? (
            <ButtonLink
              href={applyHref}
              variant="unstyled"
              size="lg"
              aria-label={`Apply for ${country.name}`}
              className={`${APPLY_CLASS} mbbs-btn-mobile mbbs-apply-btn`}
            >
              <ApplyContent label={applyLabel} />
            </ButtonLink>
          ) : (
            <Button
              variant="unstyled"   // default primary ka bg-slate-900 / dark:bg-slate-50 hataane ke liye
              size="lg"             // px-6 aur [&_svg]:size-5 (w-5 h-5 se match) already milta hai
              aria-label={`Apply for ${country.name}`}
              className={`${APPLY_CLASS} mbbs-btn-mobile mbbs-apply-btn`}
            >
              <ApplyContent label={applyLabel} />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

// ── Main component ────────────────────────────────────────────────────────────
export default function MBBSAbroad({
  title = DEFAULT_CONTENT.title,
  description = DEFAULT_CONTENT.description,
  tabs = DEFAULT_CONTENT.tabs,
  applyLabel = DEFAULT_CONTENT.applyLabel,
  applyHref = DEFAULT_CONTENT.applyHref,
  cards,
  initialCatalogue,
}: MBBSAbroadProps = {}) {
  const sectionRef = useRef<HTMLElement | null>(null); // Added TS typing for useRef
  const [visible, setVisible] = useState(false);
  const [activeTab, setActiveTab] = useState(0);
  // "Study Abroad" has no content yet: its tab shows a brief "Coming Soon!" note instead of becoming active.
  const [comingSoon, setComingSoon] = useState(false);
  const comingSoonTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (comingSoonTimer.current) clearTimeout(comingSoonTimer.current); }, []);
  const showComingSoon = () => {
    setComingSoon(true);
    if (comingSoonTimer.current) clearTimeout(comingSoonTimer.current);
    comingSoonTimer.current = setTimeout(() => setComingSoon(false), 2500);
  };
  const [catalogueCountries, setCountries] = useState<Country[]>(() => initialCatalogue?.length ? cardsFromCatalogue(initialCatalogue).map((card, i) => countryFromCard(card, i)) : fallbackCountries);
  const usesCatalogue = !Array.isArray(cards);
  // Featured image of each active country, by name (the catalogue is read on the server for public pages).
  const featuredImageByName = new Map<string, string>();
  for (const country of initialCatalogue ?? []) if (country.image) featuredImageByName.set(country.title.trim().toLowerCase(), country.image);
  // Saved and built-in cards of inactive countries are not shown (the saved cards themselves are not changed).
  const hidden = useHiddenCatalogue();
  const countries = (Array.isArray(cards)
    ? cards.map((card, i) => countryFromCard(card, i, featuredImageByName.get((card.name ?? "").trim().toLowerCase())))
    : catalogueCountries).filter((country) => !isHiddenItem(hidden, country));

  useEffect(() => {
    if (!usesCatalogue) return;
    let cancelled = false;
    fetch("/api/content/countries")
      .then(async (response) => response.ok ? response.json() : null)
      .then((payload: { data?: CatalogueCountry[] } | null) => {
        if (cancelled || !payload || !Array.isArray(payload.data)) return;
        setCountries(cardsFromCatalogue(payload.data).map((card, i) => countryFromCard(card, i)));
      })
      .catch(() => { /* retain the built-in cards while the public catalog is unavailable */ });
    return () => { cancelled = true; };
  }, [usesCatalogue]);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } },
      { threshold: 0, rootMargin: "0px 0px -60px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <style>{`
        @keyframes maFadeUp {
          0%   { opacity: 0; transform: translateY(24px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .ma-title { opacity: 0; }
        .ma-title.in { animation: maFadeUp 0.8s 0.05s forwards cubic-bezier(0.22,1,0.36,1); }
        .ma-sub { opacity: 0; }
        .ma-sub.in { animation: maFadeUp 0.7s 0.18s forwards cubic-bezier(0.22,1,0.36,1); }
        .ma-tabs { opacity: 0; }
        .ma-tabs.in { animation: maFadeUp 0.7s 0.28s forwards cubic-bezier(0.22,1,0.36,1); }

        /* Compact Apply Now pill on every card: ~72% of the glass panel (about 66% of the card), 46px tall,
           16px label, 16px arrow. Declared before the mobile block so mobile keeps its own sizing. */
        .mbbs-apply-btn {
          width: 72% !important;
          height: 46px !important;
          min-height: 46px !important;
          padding-block: 0 !important;
          margin-inline: auto;
          font-size: 16px !important;
        }
        .mbbs-apply-btn svg { width: 16px !important; height: 16px !important; }
        @container (max-width: 767px) {
          .mbbs-grid-mobile {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            gap: clamp(10px, 2vw, 14px) !important;
          }
          .mbbs-card-mobile {
            height: clamp(150px, 24vw, 280px) !important;
          }
          .mbbs-title-mobile {
            font-size: clamp(14px, 4vw, 17px) !important;
            line-height: 1.25 !important;
            max-width: 90% !important;
          }
          .mbbs-flag-mobile {
            width: clamp(26px, 6vw, 32px) !important;
            height: auto !important;
            font-size: clamp(26px, 6vw, 32px) !important;
            line-height: 1 !important;
          }
          .mbbs-btn-mobile {
            width: 100% !important;
            font-size: clamp(11px, 3vw, 13px) !important;
            padding: 0 clamp(6px, 1.5vw, 8px) !important;
            min-height: clamp(30px, 4vw, 36px) !important;
            height: auto !important;
            border-radius: clamp(20px, 3vw, 28px) !important;
            white-space: nowrap !important;
            overflow: hidden !important;
            text-overflow: unset !important;
          }
          .mbbs-arrow-mobile {
            width: clamp(12px, 3vw, 14px) !important;
            height: clamp(12px, 3vw, 14px) !important;
          }
          .mbbs-content-mobile {
            gap: clamp(8px, 2vw, 10px) !important;
            padding: 0 clamp(10px, 2.5vw, 12px) !important;
          }
        }
        /* 320px-class screens: the pill was ~4px narrower than "Apply Now" + arrow, clipping the arrow. */
        @container (max-width: 340px) {
          .mbbs-content-mobile { padding: 0 4px !important; }
        }
      `}</style>

      <section
        ref={sectionRef}
        style={{
          backgroundColor: "#e8f2f4",
          padding: "clamp(32px,3.33vw,64px) clamp(20px,4.17vw,80px)",
        }}
      >
        <div style={{ maxWidth: "1480px", margin: "0 auto", display: "flex", flexDirection: "column",
           gap: "clamp(24px,2.5vw,48px)" }}>

          {/* ── Header ── */}
          <div style={{ display: "flex", flexDirection: "column", gap: "clamp(10px,1.25vw,24px)" }}>
            <h2
              className={`ma-title${visible ? " in" : ""} font-bold`}
              style={{
                fontFamily: "'Poppins', sans-serif",
                fontSize: "clamp(28px,3.33vw,64px)",
                lineHeight: "clamp(32px,2.71vw,52px)",
                backgroundImage: "linear-gradient(167deg, #00923F 12.7%, #3163FF 87.2%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
                margin: 0,
              }}
            >
              {title}
            </h2>

            <p
              className={`ma-sub${visible ? " in" : ""} font-normal`}
              style={{
                fontFamily: "'Lexend', sans-serif",
                fontSize: "clamp(12px,0.83vw,16px)",
                lineHeight: "24px",
                color: "#5a6777",
                margin: 0,
              }}
            >
              {description}
            </p>
          </div>

          {/* ── Tab toggles ── */}
          <div
            className={`ma-tabs${visible ? " in" : ""}`}
            style={{ display: "flex", flexWrap: "wrap", gap: "clamp(10px,1.11vw,21.333px)", alignItems: "center" }}
          >
            {tabs.map((tab, i) => {
              const isActive = activeTab === i;
              const isComingSoon = /^\s*study abroad\s*$/i.test(tab);
              return (
                <Button variant="unstyled"
                  key={tab}
                  onClick={() => (isComingSoon ? showComingSoon() : setActiveTab(i))}
                  className="shadow-none border-0"
                  style={{
                    height: "clamp(36px,3.33vw,64px)",
                    padding: "0 clamp(12px,0.69vw,13.333px)",
                    minWidth: "clamp(100px,10.16vw,195px)",
                    borderRadius: "200px",
                    border: isActive ? "none" : "1.333px solid #00923f",
                    cursor: "pointer",
                    backgroundImage: isActive
                      ? "linear-gradient(136deg, #00923F 12.7%, #3163FF 87.2%)"
                      : "none",
                    backgroundColor: isActive ? "transparent" : "transparent",
                    transition: "all 0.25s ease",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <span
                    className="font-semibold"
                    style={
                      isActive
                        ? {
                            fontFamily: "'Inter', sans-serif",
                            fontSize: "clamp(12px,1.11vw,21.333px)",
                            lineHeight: "clamp(18px,1.53vw,29.333px)",
                            color: "white",
                            whiteSpace: "nowrap",
                          }
                        : {
                            fontFamily: "'Inter', sans-serif",
                            fontSize: "clamp(12px,1.11vw,21.333px)",
                            lineHeight: "clamp(18px,1.53vw,29.333px)",
                            backgroundImage: "linear-gradient(162deg, #00923F 12.7%, #3163FF 87.2%)",
                            WebkitBackgroundClip: "text",
                            WebkitTextFillColor: "transparent",
                            backgroundClip: "text",
                            whiteSpace: "nowrap",
                          }
                    }
                  >
                    {tab}
                  </span>
                </Button>
              );
            })}
            {/* Always rendered so screen readers announce the text when it appears. */}
            <span
              role="status"
              aria-live="polite"
              style={{
                fontFamily: "'Lexend', sans-serif",
                fontSize: "clamp(12px,0.94vw,18px)",
                fontWeight: 500,
                color: "#00923f",
                opacity: comingSoon ? 1 : 0,
                transition: "opacity 0.25s ease",
                whiteSpace: "nowrap",
              }}
            >
              {comingSoon ? "Coming Soon!" : ""}
            </span>
          </div>

          {/* ── Country cards grid ── */}
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 mbbs-grid-mobile"
            style={{
              rowGap: "clamp(16px, 1.8vw, 32px)",
              columnGap: "clamp(12px, 1vw, 16px)",
            }}
          >
            {countries.map((country, i) => (
              <CountryCard
                key={`${country.id}-${country.image}-${country.fallbackImage ?? ""}-${country.flagImg ?? ""}`}
                country={country}
                visible={visible}
                index={i}
                applyLabel={applyLabel}
                applyHref={applyHref}
              />
            ))}
          </div>

        </div>
      </section>
    </>
  );
}
