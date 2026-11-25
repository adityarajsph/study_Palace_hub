import  CurveCard  from "@/components/ui/curveCard";

import HeadingOfCard from "../ui/HeadingOfCard";
import Carousel from "@/components/ui/carousal";
import Link from "next/link";

/** A country published from the admin panel (see app/(site)/countries/page.tsx). */
export type ExtraCountry = { name: string; src: string; href: string };

/** Original heading; every key is also an optional prop (CMS-editable). The cards are never CMS content. */
export const DEFAULT_CONTENT = { prefix: "Top Countries for ", title: "Study/MBBS in Abroad" };

export const CountryCarousal =({ extra = [], useFallback = true, prefix = DEFAULT_CONTENT.prefix, title = DEFAULT_CONTENT.title }: { extra?: ExtraCountry[]; useFallback?: boolean; prefix?: string; title?: string }) => {
    // ── Country data ─────────────────────────────────────────────────────────────────
const Country = [
  { name: "Russia", src: "/about-us/bengaluru.webp" },
  { name: "Canada", src: "/about-us/chennai.webp" },
  { name: "Australia", src: "/about-us/gujarat.webp" },
  { name: "Germany", src: "/about-us/gujarat.webp" },
  { name: "Japan", src: "/about-us/nagpur.webp" },
  { name: "France", src: "/about-us/indore.webp" }
];
    return (
        <>  
        <div className="w-full bg-[#f9f9f9] py-10 lg:py-20">

        <HeadingOfCard
                prefix={prefix}
                title={title}
                italic={true}
                type="bold"
                />

            <Carousel itemsPerSlide={4} autoPlay={true} autoPlayInterval={5000} outsideArrows>
                {extra.map((country, idx) => (
                    <Link key={`cms-${country.href}`} href={country.href} className="block" aria-label={country.name}>
                        <CurveCard src={country.src} name={country.name} animationDelay={idx * 60} />
                    </Link>
                ))}
                {/* Keep legacy destinations as a complete fallback until CMS
                    records exist; an active CMS listing is entirely database-driven. */}
                {extra.length === 0 && useFallback && Country.map((country, idx) => (
                    <CurveCard
                    key={`${country.name}-${idx}`}
                    src={country.src}
                    name={country.name}
                    animationDelay={idx * 60}
                    />
                ))}
            </Carousel>
        </div>
        </>
    )
}

