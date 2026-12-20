"use client";
/**
 * Renders a CMS homepage (ordered component instances) with the ORIGINAL homepage components.
 * Public mode renders visible instances exactly like ClassicHomePage; editor mode wraps every
 * instance in a selectable frame and shows hidden ones as editor-only placeholders.
 */
import { memo, type ComponentType, type MouseEvent, type ReactNode } from "react";
import HeroBanner, { DEFAULT_CONTENT as HERO } from "@/components/homepage/HeroBanner";
import PartnersMarquee, { DEFAULT_CONTENT as PARTNERS } from "@/components/homepage/Marquee";
import OurStrength, { DEFAULT_CONTENT as STRENGTH } from "@/components/homepage/OurStrength";
import MBBSAbroadHero, { DEFAULT_CONTENT as ABROAD_HERO } from "@/components/homepage/MBBSAbroadHero";
import BigNewsSection, { DEFAULT_CONTENT as BIG_NEWS, BIG_NEWS_TOP_GAP_CLASS } from "@/components/homepage/BigNewsSection";
import AmbassadorSection, { DEFAULT_CONTENT as AMBASSADOR } from "@/components/homepage/AmbassadorSection";
import TestimonialsSection, { DEFAULT_CONTENT as TESTIMONIALS } from "@/components/homepage/TestimonialsSection";
import AboutSection, { DEFAULT_CONTENT as ABOUT } from "@/components/homepage/AboutSection";
import PersonalisedServices, { DEFAULT_CONTENT as SERVICES } from "@/components/homepage/PersonalisedServices";
import GloballyRecognizedUniversities, { DEFAULT_CONTENT as UNIVERSITIES } from "@/components/homepage/GloballyRecognizedUniversities";
import SearchSection, { DEFAULT_CONTENT as SEARCH_SECTION } from "@/components/homepage/SearchSection";
import LatestBlogs, { DEFAULT_CONTENT as BLOGS } from "@/components/homepage/LatestBlogs";
import type { LatestBlogCard } from "@/lib/cms/blogs/latest";
import MBBSAbroad, { DEFAULT_CONTENT as ABROAD, type CatalogueCountry } from "@/components/homepage/MBBSAbroad";
import MeetOurTeam, { DEFAULT_CONTENT as TEAM } from "@/components/homepage/MeetOurTeam";
import ExpertCounsellingSection, { DEFAULT_CONTENT as COUNSELLING } from "@/components/homepage/ExpertCounsellingSection";
import FreshersPartyHighlights, { DEFAULT_CONTENT as FRESHERS } from "@/components/homepage/FreshersPartyHighlights";
import EnrollNowSection, { DEFAULT_CONTENT as ENROLL } from "@/components/homepage/EnrollNowSection";
import MBBSCountries, { DEFAULT_CONTENT as COUNTRIES } from "@/components/homepage/MBBSCountries";
import { SearchBar } from "@/components/ui/searchbar";
import { HERO_SEARCH_BAR_DEFAULTS, HERO_SEARCH_CLASS } from "@/components/homepage/heroSearchBar";
import { SectionErrorBoundary } from "@/components/cms/universitySectionRegistry";
import { HOME_COMPONENTS, homeComponent } from "@/lib/cms/homepage/registry";
import type { HomeSection } from "@/lib/cms/homepage/content";
import { editableFromDefaults, propsFromData } from "@/lib/cms/homepage/props";

type AnyComponent = ComponentType<Record<string, unknown>>;
/**
 * The hero search bar is rendered inside the visible hero banner (HeroBanner's `children` slot, below the hero
 * content), as on the original page, so it cannot cover the hero's CTAs or float over other sections in the
 * editor canvas, the full-page preview or a reordered page. Without a visible hero banner it is shown in normal
 * flow at its own position instead.
 */
const IN_FLOW_SEARCH_CLASS = "relative z-20 mx-auto my-8 max-w-224.25 rounded-xl";
const HeroSearchBar = ({ inFlow, ...props }: Record<string, unknown>) => <SearchBar {...props} color="white" className={inFlow ? IN_FLOW_SEARCH_CLASS : HERO_SEARCH_CLASS} />;
const Counselling = (props: Record<string, unknown>) => <ExpertCounsellingSection {...props} type="flight" />;

/** type -> [component, its original content]. Fixed props match the original homepage usage. */
const RENDERERS: Record<string, [AnyComponent, Record<string, unknown>]> = {
  "hero-banner": [HeroBanner as unknown as AnyComponent, HERO],
  "search-bar": [HeroSearchBar, HERO_SEARCH_BAR_DEFAULTS],
  "partners-marquee": [PartnersMarquee as unknown as AnyComponent, PARTNERS],
  "our-strength": [OurStrength as unknown as AnyComponent, STRENGTH],
  "mbbs-abroad-hero": [MBBSAbroadHero as unknown as AnyComponent, ABROAD_HERO],
  "big-news": [BigNewsSection as unknown as AnyComponent, BIG_NEWS],
  ambassador: [AmbassadorSection as unknown as AnyComponent, AMBASSADOR],
  testimonials: [TestimonialsSection as unknown as AnyComponent, TESTIMONIALS],
  about: [AboutSection as unknown as AnyComponent, ABOUT],
  "personalised-services": [PersonalisedServices as unknown as AnyComponent, SERVICES],
  "globally-recognized-universities": [GloballyRecognizedUniversities as unknown as AnyComponent, UNIVERSITIES],
  "search-section": [SearchSection as unknown as AnyComponent, SEARCH_SECTION],
  "latest-blogs": [LatestBlogs as unknown as AnyComponent, BLOGS],
  "mbbs-abroad": [MBBSAbroad as unknown as AnyComponent, ABROAD],
  "meet-our-team": [MeetOurTeam as unknown as AnyComponent, TEAM],
  "expert-counselling": [Counselling, COUNSELLING],
  "freshers-party": [FreshersPartyHighlights as unknown as AnyComponent, FRESHERS],
  "enroll-now": [EnrollNowSection as unknown as AnyComponent, ENROLL],
  "mbbs-countries": [MBBSCountries as unknown as AnyComponent, COUNTRIES],
};

/** Original content of each component type (for the editor's "original image" previews and new instances). */
export const HOME_DEFAULTS: Record<string, Record<string, unknown>> = Object.fromEntries(Object.entries(RENDERERS).map(([type, [, defaults]]) => [type, defaults]));

/** The current homepage as CMS data: every component in its original order with its original content. */
export function originalHomeSections(): HomeSection[] {
  return HOME_COMPONENTS.map((component) => ({ id: crypto.randomUUID(), type: component.type, visible: true, data: editableFromDefaults(component.fields, HOME_DEFAULTS[component.type] ?? {}) }));
}

const Section = memo(function Section({ section, inFlow = false, topGap = false, catalogueCards, latestBlogs, children }: { section: HomeSection; inFlow?: boolean; topGap?: boolean; catalogueCards?: CatalogueCountry[]; latestBlogs?: LatestBlogCard[]; children?: ReactNode }) {
  const entry = RENDERERS[section.type];
  const info = homeComponent(section.type);
  if (!entry || !info) return null;
  const [Component, defaults] = entry;
  // Live data from the Blog CMS (public page); the editor passes none and shows a placeholder instead.
  const placement = section.type === "search-bar" ? { inFlow } : section.type === "mbbs-abroad" && catalogueCards ? { initialCatalogue: catalogueCards } : section.type === "latest-blogs" ? { posts: latestBlogs } : {};
  const component = <SectionErrorBoundary sectionName={info.name} resetKey={section}><Component {...propsFromData(info.fields, section.data, defaults)} {...placement}>{children}</Component></SectionErrorBoundary>;
  return topGap ? <div className={BIG_NEWS_TOP_GAP_CLASS}>{component}</div> : component;
});

/** The visible hero banner and the hero search bar that is shown inside it (if both are on the page). */
export function heroSearchAnchor(sections: HomeSection[]): { heroId: string; search: HomeSection } | null {
  const hero = sections.find((section) => section.type === "hero-banner" && section.visible);
  const search = sections.find((section) => section.type === "search-bar" && section.visible);
  return hero && search ? { heroId: hero.id, search } : null;
}

/** `catalogueCards`: the Countries catalogue read on the server, for a "Study MBBS abroad" component that stores no cards. */
/** `latestBlogs`: the newest published Blogs read on the server (the "Our Latest Blogs" carousel); not passed in the editor. */
type Props = { sections: HomeSection[]; mode?: "public" | "editor"; selectedId?: string | null; onSelect?: (id: string) => void; catalogueCards?: CatalogueCountry[]; latestBlogs?: LatestBlogCard[] };

export default function HomePageRenderer({ sections, mode = "public", selectedId = null, onSelect, catalogueCards, latestBlogs }: Props) {
  const editor = mode === "editor";
  const anchor = heroSearchAnchor(sections);
  // The gap belongs only to the first visible Big News section, and only when it directly follows the MBBS section.
  // Computed from visible sections in both modes, so the editor preview matches the public page.
  const visibleSections = sections.filter((section) => section.visible);
  const firstBigNews = visibleSections.findIndex((section) => section.type === "big-news");
  const bigNewsGapId = firstBigNews > 0 && visibleSections[firstBigNews - 1].type === "mbbs-abroad-hero" ? visibleSections[firstBigNews].id : null;
  // Clicks select the innermost component frame (the search bar's frame sits inside the hero's).
  const selectHandler = (id: string) => (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("[data-home-section]") !== event.currentTarget) return;
    if (event.target instanceof Element && event.target.closest("a[href], button[type=submit], input[type=submit]")) event.preventDefault();
    onSelect?.(id);
  };
  return (
    <div className="flex flex-col @container" style={{ backgroundColor: "#e8f0f9" }} data-home-page={editor ? "editor" : undefined}>
      {sections.map((section) => {
        if (anchor && section.id === anchor.search.id) return null; // rendered inside the hero below
        const isHero = anchor?.heroId === section.id;
        const inFlow = section.type === "search-bar"; // only reached when there is no visible hero
        if (!editor) {
          if (!section.visible) return null;
          if (isHero) return <Section key={section.id} section={section}><Section section={anchor.search} /></Section>;
          return <Section key={section.id} section={section} inFlow={inFlow} topGap={section.id === bigNewsGapId} catalogueCards={catalogueCards} latestBlogs={latestBlogs} />;
        }
        const name = homeComponent(section.type)?.name ?? section.type;
        const selected = section.id === selectedId;
        const searchSelected = anchor?.search.id === selectedId;
        // The hero search bar keeps its own frame (selectable) but is rendered inside the hero, as for visitors.
        const searchFrame = isHero && anchor ? <div data-home-section={anchor.search.id} data-home-type="search-bar" onClickCapture={selectHandler(anchor.search.id)}
          className={`contents ${searchSelected ? "*:outline *:outline-[3px] *:outline-offset-2 *:outline-emerald-500" : "*:hover:outline *:hover:outline-2 *:hover:outline-offset-2 *:hover:outline-emerald-300"}`}>
          <Section section={anchor.search} />
        </div> : null;
        const content: ReactNode = section.visible ? <Section section={section} inFlow={inFlow} topGap={section.id === bigNewsGapId}>{searchFrame}</Section>
          : <div data-editor-placeholder="hidden" className="mx-6 my-4 flex min-h-32 flex-col items-center justify-center rounded-2xl border-[3px] border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center text-slate-600"><p className="text-sm font-bold uppercase tracking-[.14em]">Hidden · editor only</p><p className="mt-2 text-2xl font-bold">{name}</p><p className="mt-1 text-lg">Not shown to visitors. Click to edit it or show it again.</p></div>;
        return <div key={section.id} data-home-section={section.id} data-home-type={section.type}
          className={`group/frame relative scroll-mt-3 ${selected ? "z-[1] outline outline-[3px] -outline-offset-[3px] outline-emerald-500" : "hover:outline hover:outline-2 hover:-outline-offset-2 hover:outline-emerald-300"}`}
          onClickCapture={selectHandler(section.id)}>
          <button type="button" aria-label={`Edit ${name}`} aria-pressed={selected} onClick={() => onSelect?.(section.id)} className={`absolute left-3 top-3 z-30 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-base font-semibold text-white shadow-md focus-visible:opacity-100 ${selected ? "opacity-100" : "opacity-0 group-hover/frame:opacity-100"}`}>{name}</button>
          {content}
        </div>;
      })}
    </div>
  );
}
