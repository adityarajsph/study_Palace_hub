/**
 * PartnershipScope — Figma nodes 271:1145 (desktop) + 796:1694 (mobile)
 * Partner With Us page — 4th component
 *
 * Desktop: Inter ExtraBold heading, 4-col flex-wrap row of cards
 *   - Blue cards: bg-[#e9eeff] border-[rgba(49,99,255,0.5)]
 *   - Green cards: bg-[#ecffef] border-[rgba(0,86,37,0.5)]
 *   - Card shape: rounded-tl-xl rounded-tr-[82px] rounded-br-xl rounded-bl-xl
 *   - Icon: 64px bg-[#d2ddff] rounded-xl
 *   - Title: DM Serif Display 20px, subtitle: Lexend Regular 14px #79859b
 *
 * Mobile: same cards stacked 1-col, icon 40px, "View All" outline button at bottom
 */

import type { StaticImageData } from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";
import image1 from "@/public/svg/card-image.png";
import image2 from "@/public/svg/card-image2.png";
import image3 from "@/public/svg/card-image3.png";
import image4 from "@/public/svg/card-image4.png";
// ── Partner data ──────────────────────────────────────────────────────────────
/**
 * One "who can partner" card (CMS row). Cards alternate blue / green by position; empty icons
 * keep the original icon at that position.
 */
export type PartnerTypeItem = {
  desktopIcon: string | StaticImageData;
  mobileIcon: string | StaticImageData;
  title: string;
  subtitle: string;
};

/** Original "Who can partner" content; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  heading: "Who Can Partner With Us?",
  partners: [
    {
      desktopIcon: image1,
      mobileIcon: image1,
      title:    "Universities & Institutes",
      subtitle: "(Student exchanges, research collaborations)",
    },
    {
      desktopIcon: image2,
      mobileIcon: image2,
      title:    "Businesses & Corporates",
      subtitle: "(Sponsorships, training programs)",
    },
    {
      desktopIcon: image3,
      mobileIcon: image3,
      title:    "Government & NGOs",
      subtitle: "(Community development projects)",
    },
    {
      desktopIcon: image4,
      mobileIcon: image4,
      title:    "Technology & Service Providers",
      subtitle: "(Joint ventures, digital solutions)",
    },
  ] as PartnerTypeItem[],
};

type PartnershipScopeProps = {
  heading?: string;
  partners?: PartnerTypeItem[];
};

// colour tokens per variant
const VARIANT: Record<string, { bg: string; border: string }> = {
  blue:  { bg: "bg-[#e9eeff]", border: "border-[rgba(49,99,255,0.5)]"  },
  green: { bg: "bg-[#ecffef]", border: "border-[rgba(0,86,37,0.5)]"    },
};
/** Card colour by position: blue, green, blue, green, … (as in the original design). */
const variantAt = (index: number) => VARIANT[index % 2 === 0 ? "blue" : "green"];

export default function PartnershipScope({
  heading = DEFAULT_CONTENT.heading,
  partners = DEFAULT_CONTENT.partners,
}: PartnershipScopeProps = {}) {
  return (
    <section className="w-full px-4 sm:px-8 lg:px-8 xl:px-10 py-12 lg:py-16">
      <div className="max-w-[1784px] mx-auto flex flex-col gap-8 lg:gap-12">

        {/* ── Heading ── */}
        <h2
          className="font-extrabold text-[#00142d] text-2xl sm:text-3xl lg:text-4xl 
           leading-tight lg:leading-12"
          style={{ fontFamily: "Inter, sans-serif" }}
        >
          {heading}
        </h2>

        {/* ══════════════════════════════════════════
            DESKTOP cards — flex-wrap 4 col (hidden on mobile)
        ══════════════════════════════════════════ */}
        <div className="hidden sm:flex flex-wrap gap-4 items-stretch">
          {partners.map((p, i) => (
            <div
              key={i}
              className={[
                "flex flex-col gap-3 p-4 pb-3 flex-1 min-w-55",
                "border",
                variantAt(i).bg,
                variantAt(i).border,
                /* asymmetric radius: tl normal, tr large pill */
                "rounded-tl-md rounded-tr-[70px] rounded-br-md rounded-bl-md",
                "shadow-[0px_16px_40px_-8px_rgba(88,92,95,0.16)]",
                "transition-all duration-300",
                "hover:-translate-y-2 hover:shadow-[0px_24px_48px_rgba(49,99,255,0.15)]",
              ].join(" ")}
            >
              {/* Icon 64px */}
              <div className="relative w-12 h-12 rounded-lg bg-[#d2ddff] overflow-hidden shrink-0">
                <OptionalImage
                  src={p.desktopIcon}
                  fallback={DEFAULT_CONTENT.partners[i]?.desktopIcon}
                  alt={p.title}
                  fill
                  className="object-cover object-center"
                  unoptimized
                  sizes="60px"
                />
              </div>

              {/* Title + subtitle */}
              <div className="flex flex-col h-fit">
                <p
                  className="text-[#00142d] text-sm leading-4"
                  style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}
                >
                  {p.title}
                </p>
                <p
                  className="text-[#79859b] text-[9px] leading-4
                   font-normal"
                  style={{ fontFamily: "'Lexend', sans-serif" }}
                >
                  {p.subtitle}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* ══════════════════════════════════════════
            MOBILE cards — single column (hidden on sm+)
        ══════════════════════════════════════════ */}
        <div className="flex sm:hidden flex-col gap-4">
          {partners.map((p, i) => (
            <div
              key={i}
              className={[
                "flex flex-col gap-3 p-5 w-full",
                "border",
                variantAt(i).bg,
                variantAt(i).border,
                /* mobile: smaller tr pill radius */
                "rounded-tl-xl rounded-tr-[48px] rounded-br-xl rounded-bl-xl",
                "shadow-[0px_16px_40px_-8px_rgba(88,92,95,0.16)]",
              ].join(" ")}
            >
              {/* Icon 40px */}
              <div className="relative w-10 h-10 rounded-lg bg-[#d2ddff] overflow-hidden shrink-0">
                <OptionalImage
                  src={p.mobileIcon}
                  fallback={DEFAULT_CONTENT.partners[i]?.mobileIcon}
                  alt={p.title}
                  fill
                  className="object-cover object-center"
                  unoptimized
                  sizes="40px"
                />
              </div>

              {/* Title + subtitle */}
              <div className="flex flex-col gap-0.5">
                <p
                  className="text-[#00142d] text-base font-semibold leading-relaxed"
                  style={{ fontFamily: "'Lexend', sans-serif" }}
                >
                  {p.title}
                </p>
                <p
                  className="text-[#79859b] text-xs font-light leading-relaxed"
                  style={{ fontFamily: "'Lexend', sans-serif" }}
                >
                  {p.subtitle}
                </p>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
