"use client";
/**
 * The original homepage composition (moved unchanged from app/(site)/page.tsx). It is what visitors
 * see until a CMS homepage is published, and again after it is unpublished.
 */
import HeroBanner from "@/components/homepage/HeroBanner";
import PartnersMarquee from "@/components/homepage/Marquee";
import MBBSCountries from "@/components/homepage/MBBSCountries";
import MBBSAbroadHero from "@/components/homepage/MBBSAbroadHero";
import OurStrength from "@/components/homepage/OurStrength";
import BigNewsSection, { BIG_NEWS_TOP_GAP_CLASS } from "@/components/homepage/BigNewsSection";
import AmbassadorSection from "@/components/homepage/AmbassadorSection";
import TestimonialsSection from "@/components/homepage/TestimonialsSection";
import AboutSection from "@/components/homepage/AboutSection";
import PersonalisedServices from "@/components/homepage/PersonalisedServices";
import GloballyRecognizedUniversities from "@/components/homepage/GloballyRecognizedUniversities";
import SearchSection from "@/components/homepage/SearchSection";
import LatestBlogs from "@/components/homepage/LatestBlogs";
import type { LatestBlogCard } from "@/lib/cms/blogs/latest";
import MBBSAbroad, { type CatalogueCountry } from "@/components/homepage/MBBSAbroad";
import MeetOurTeam from "@/components/homepage/MeetOurTeam";
import ExpertCounsellingSection from "@/components/homepage/ExpertCounsellingSection";
import FreshersPartyHighlights from "@/components/homepage/FreshersPartyHighlights";
import EnrollNowSection from "@/components/homepage/EnrollNowSection";
import { SearchBar } from "@/components/ui/searchbar";
import { HERO_SEARCH_BAR_DEFAULTS, HERO_SEARCH_CLASS } from "@/components/homepage/heroSearchBar";

/** `catalogueCards`: the Countries catalogue read on the server, so the first paint shows the final country cards. */
export default function ClassicHomePage({ catalogueCards, latestBlogs }: { catalogueCards?: CatalogueCountry[]; latestBlogs?: LatestBlogCard[] } = {}) {
  return (
    <div className="flex flex-col @container" style={{ backgroundColor: "#e8f0f9" }}>
      <HeroBanner>
        <SearchBar {...HERO_SEARCH_BAR_DEFAULTS} color="white" className={HERO_SEARCH_CLASS} />
      </HeroBanner>
      <PartnersMarquee />
      <OurStrength />
      <MBBSAbroadHero />
      <div className={BIG_NEWS_TOP_GAP_CLASS}>
        <BigNewsSection />
      </div>
      <AmbassadorSection />
      <TestimonialsSection />
      <AboutSection />
      <PersonalisedServices />
      <GloballyRecognizedUniversities />
      <SearchSection />
      <LatestBlogs posts={latestBlogs ?? []} />
      <MBBSAbroad initialCatalogue={catalogueCards} />
      <MeetOurTeam />
      <ExpertCounsellingSection type="flight" />
      <FreshersPartyHighlights />
      <EnrollNowSection />
      <MBBSCountries />
    </div>
  );
}
