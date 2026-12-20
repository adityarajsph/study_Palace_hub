"use client";
/**
 * Renders a Website Page from CMS data with the page's ORIGINAL components (lib/cms/site-pages/registry.ts).
 * Public mode reproduces the original page (root element, wrappers, component order); editor mode
 * wraps every instance in a selectable frame and shows hidden ones as editor-only placeholders.
 */
import { createContext, memo, useContext, type ComponentType, type MouseEvent, type ReactNode } from "react";
import PageBanner, { DEFAULT_CONTENT as PAGE_BANNER } from "@/components/ui/PageBanner";
import DropCapIntro, { ABOUT_INTRO_DEFAULTS, SERVICES_INTRO_DEFAULTS } from "@/components/site-pages/DropCapIntro";
import AboutImageSection, { DEFAULT_CONTENT as ABOUT_IMAGE } from "@/components/about-us/AboutImageSection";
import AboutTextContent, { DEFAULT_CONTENT as ABOUT_TEXT } from "@/components/about-us/AboutTextContent";
import MissionCoreValues, { DEFAULT_CONTENT as MISSION } from "@/components/about-us/MissionCoreValues";
import QuoteBanner, { DEFAULT_CONTENT as QUOTE } from "@/components/about-us/QuoteBanner";
import MeetOurTeam, { DEFAULT_CONTENT as TEAM } from "@/components/homepage/MeetOurTeam";
import NationalPresence, { DEFAULT_CONTENT as PRESENCE } from "@/components/about-us/NationalPresence";
import ExpertCounsellingSection, { DEFAULT_CONTENT as COUNSELLING } from "@/components/homepage/ExpertCounsellingSection";
import FaqSection, { DEFAULT_CONTENT as FAQ } from "@/components/about-us/lastsection";
import ServicesGrid, { DEFAULT_CONTENT as SERVICES } from "@/components/services/ServicesGrid";
import AdmissionProcess, { DEFAULT_CONTENT as ADMISSION } from "@/components/services/AdmissionProcess";
import WelcomeBanner, { DEFAULT_CONTENT as WELCOME } from "@/components/career/WelcomeBanner";
import JoinTeamSection, { DEFAULT_CONTENT as JOIN_TEAM } from "@/components/career/JoinTeamSection";
import RecruitmentGrid, { DEFAULT_CONTENT as RECRUITMENT } from "@/components/career/RecruitmentGrid";
import PartnerBenefits, { DEFAULT_CONTENT as PARTNER_BENEFITS } from "@/components/partner-with-us/PartnerBenefits";
import PartnershipScope, { DEFAULT_CONTENT as PARTNERSHIP_SCOPE } from "@/components/partner-with-us/PartnershipScope";
import BenefitsGallery, { DEFAULT_CONTENT as BENEFITS_GALLERY } from "@/components/partner-with-us/BenefitsGallery";
import PartnerContactSection, { DEFAULT_CONTENT as PARTNER_CONTACT } from "@/components/partner-with-us/PartnerContactSection";
import ExclusiveUniversities, { DEFAULT_CONTENT as EXCLUSIVE } from "@/components/partner-with-us/ExclusiveUniversities";
import UpcomingEventsGrid, { DEFAULT_CONTENT as UPCOMING } from "@/components/collections/UpcomingEventsGrid";
import PreviousEventsSection, { DEFAULT_CONTENT as PREVIOUS } from "@/components/collections/PreviousEventsSection";
import BlogsGrid, { DEFAULT_CONTENT as BLOGS } from "@/components/blog-details/BlogsGrid";
import MBBSAbroadHero, { DEFAULT_CONTENT as ABROAD_HERO } from "@/components/homepage/MBBSAbroadHero";
import BrochuresIntro, { DEFAULT_CONTENT as BROCHURES_INTRO } from "@/components/brochures/BrochuresIntro";
import BrochuresGrid, { DEFAULT_CONTENT as BROCHURES } from "@/components/brochures/BrochuresGrid";
import WebStoriesViewer, { DEFAULT_CONTENT as STORIES_VIEWER } from "@/components/web-stories/WebStoriesViewer";
import WebStoriesCarousel, { DEFAULT_CONTENT as STORIES_CAROUSEL } from "@/components/web-stories/WebStoriesCarousel";
import GalleryGrid, { DEFAULT_CONTENT as GALLERY } from "@/components/images/GalleryGrid";
import VideoGrid, { DEFAULT_CONTENT as VIDEOS } from "@/components/videos/VideoGrid";
import ContactHeroBanner, { DEFAULT_CONTENT as CONTACT_HERO } from "@/components/contact-us/ContactHeroBanner";
import ContactSection, { DEFAULT_CONTENT as CONTACT } from "@/components/about-us/ContactSection";
import PolicyContent, { DEFAULT_CONTENT as POLICY } from "@/components/site-pages/PolicyContent";
import { CountryCarousal, DEFAULT_CONTENT as COUNTRIES_CAROUSEL } from "@/components/countries/countryCarousal";
import { RussianUni, DEFAULT_CONTENT as COUNTRY_UNIVERSITIES_HEADING } from "@/components/countries/russianUni";
import CollegeCards from "@/components/countries/collegeCards";
import { SectionErrorBoundary } from "@/components/cms/universitySectionRegistry";
import { SITE_COMPONENTS, sitePage, type SitePageDef } from "@/lib/cms/site-pages/registry";
import type { HomeSection } from "@/lib/cms/homepage/content";
import { editableFromDefaults, propsFromData } from "@/lib/cms/homepage/props";

type AnyComponent = ComponentType<Record<string, unknown>>;
type Entry = { Component: AnyComponent; defaults: Record<string, unknown>; fixed?: Record<string, unknown> };
const c = (Component: unknown, defaults: unknown, fixed?: Record<string, unknown>): Entry => ({ Component: Component as AnyComponent, defaults: defaults as Record<string, unknown>, fixed });

/** type -> component, its original content, and fixed (non-content) props from the original pages. */
const RENDERERS: Record<string, Entry> = {
  "page-banner": c(PageBanner, PAGE_BANNER),
  "about-intro": c(DropCapIntro, ABOUT_INTRO_DEFAULTS),
  "services-intro": c(DropCapIntro, SERVICES_INTRO_DEFAULTS, { titleAlign: "center", eyebrow: "How We Help?", bodyClassName: "max-w-4xl mx-auto text-center [&_p]:text-sm md:[&_p]:text-base" }),
  "about-image-section": c(AboutImageSection, ABOUT_IMAGE),
  "about-text-content": c(AboutTextContent, ABOUT_TEXT),
  "mission-core-values": c(MissionCoreValues, MISSION),
  "quote-banner": c(QuoteBanner, QUOTE),
  "meet-our-team": c(MeetOurTeam, TEAM),
  "national-presence": c(NationalPresence, PRESENCE),
  "expert-counselling-location": c(ExpertCounsellingSection, COUNSELLING, { type: "location" }),
  "faq-section": c(FaqSection, FAQ),
  "faq-section-full": c(FaqSection, FAQ, { slim: false }),
  "services-grid": c(ServicesGrid, SERVICES),
  "admission-process": c(AdmissionProcess, ADMISSION),
  "welcome-banner": c(WelcomeBanner, WELCOME),
  "join-team-section": c(JoinTeamSection, JOIN_TEAM),
  "recruitment-grid": c(RecruitmentGrid, RECRUITMENT),
  "partner-benefits": c(PartnerBenefits, PARTNER_BENEFITS),
  "partnership-scope": c(PartnershipScope, PARTNERSHIP_SCOPE),
  "benefits-gallery": c(BenefitsGallery, BENEFITS_GALLERY),
  "partner-contact-section": c(PartnerContactSection, PARTNER_CONTACT),
  "exclusive-universities": c(ExclusiveUniversities, EXCLUSIVE),
  "upcoming-events": c(UpcomingEventsGrid, UPCOMING),
  "previous-events": c(PreviousEventsSection, PREVIOUS),
  "upcoming-events-mirror": c(UpcomingEventsGrid, UPCOMING),
  "previous-events-mirror": c(PreviousEventsSection, PREVIOUS),
  "blogs-grid": c(BlogsGrid, BLOGS),
  "mbbs-abroad-hero": c(MBBSAbroadHero, ABROAD_HERO),
  "brochures-intro": c(BrochuresIntro, BROCHURES_INTRO),
  "brochures-grid": c(BrochuresGrid, BROCHURES),
  "web-stories-viewer": c(WebStoriesViewer, STORIES_VIEWER),
  "web-stories-carousel": c(WebStoriesCarousel, STORIES_CAROUSEL),
  "gallery-grid": c(GalleryGrid, GALLERY),
  "video-grid": c(VideoGrid, VIDEOS),
  "contact-hero-banner": c(ContactHeroBanner, CONTACT_HERO),
  "contact-section": c(ContactSection, CONTACT),
  "policy-content": c(PolicyContent, POLICY),
  "countries-carousel": c(CountryCarousal, COUNTRIES_CAROUSEL),
  "country-universities-heading": c(RussianUni, COUNTRY_UNIVERSITIES_HEADING),
  "country-university-cards": c(CollegeCards, {}),
};

/** Components that show another page's component data (the Collections overview events come from Upcoming Events). */
const MIRRORS: Record<string, { page: string; type: string }> = {
  "upcoming-events-mirror": { page: "upcoming-events", type: "upcoming-events" },
  "previous-events-mirror": { page: "upcoming-events", type: "previous-events" },
};

/** Data one component shows that is edited in another component of the same page. */
const LINKS: Array<{ from: string; key: string; to: string }> = [{ from: "web-stories-viewer", key: "stories", to: "web-stories-carousel" }];

/** Original content of `type` on `pageKey`: the component's own content plus the page's instance content. */
export function siteDefaultsFor(pageKey: string, type: string): Record<string, unknown> {
  const page = sitePage(pageKey);
  const instance = page?.instances.find((item) => item.type === type);
  return { ...(RENDERERS[type]?.defaults ?? {}), ...(instance?.content ?? {}) };
}

/** The page as it is today: its components in the original order with their original content. */
export function originalSiteSections(pageKey: string, id: (index: number) => string = () => crypto.randomUUID()): HomeSection[] {
  const page = sitePage(pageKey);
  return (page?.instances ?? []).map((instance, index) => ({
    id: id(index), type: instance.type, visible: true,
    data: editableFromDefaults(SITE_COMPONENTS[instance.type]?.fields ?? [], { ...(RENDERERS[instance.type]?.defaults ?? {}), ...(instance.content ?? {}) }),
  }));
}

/** Sections of other pages (by page key) for mirrored components; provided by the public page or the editor. */
export type SiteSources = Record<string, HomeSection[] | null>;
export const SiteSourcesContext = createContext<SiteSources | undefined>(undefined);

function sectionProps(page: SitePageDef, section: HomeSection): Record<string, unknown> {
  const entry = RENDERERS[section.type];
  const info = SITE_COMPONENTS[section.type];
  if (!entry || !info) return {};
  // Original values first (incl. non-editable props such as the intro size), then the CMS data.
  const defaults = siteDefaultsFor(page.key, section.type);
  // `__runtime`: render-time props computed by the route (e.g. the Blog listing cards and pagination); never stored.
  const runtime = section.data.__runtime && typeof section.data.__runtime === "object" ? section.data.__runtime as Record<string, unknown> : {};
  return { ...defaults, ...propsFromData(info.fields, section.data, defaults), ...(entry.fixed ?? {}), ...runtime };
}

const Section = memo(function Section({ page, section, extra }: { page: SitePageDef; section: HomeSection; extra?: Record<string, unknown> }) {
  const entry = RENDERERS[section.type];
  const info = SITE_COMPONENTS[section.type];
  if (!entry || !info) return null;
  const { Component } = entry;
  const element = <SectionErrorBoundary sectionName={info.name} resetKey={section}><Component {...sectionProps(page, section)} {...(extra ?? {})} /></SectionErrorBoundary>;
  const wrapper = page.wrappers?.[section.type];
  return wrapper !== undefined ? <div className={wrapper}>{element}</div> : element;
});

type Props = {
  pageKey: string;
  /** CMS sections; null = the original page (used when only mirrored data is published). */
  sections: HomeSection[] | null;
  mode?: "public" | "editor"; selectedId?: string | null; onSelect?: (id: string) => void;
  sources?: SiteSources;
};

export default function SitePageRenderer({ pageKey, sections: given, mode = "public", selectedId = null, onSelect, sources: sourcesProp }: Props) {
  const sourcesContext = useContext(SiteSourcesContext);
  const sources = sourcesProp ?? sourcesContext;
  const page = sitePage(pageKey);
  if (!page) return null;
  const sections = given ?? originalSiteSections(pageKey, (index) => `original-${index}`);
  const mirrored: Record<string, Record<string, unknown>> = {};
  for (const [type, mirror] of Object.entries(MIRRORS)) {
    const sourcePage = sitePage(mirror.page);
    const source = sources?.[mirror.page]?.find((section) => section.type === mirror.type);
    if (sourcePage && source) mirrored[type] = sectionProps(sourcePage, source);
  }
  const editor = mode === "editor";
  const linked: Record<string, Record<string, unknown>> = {};
  for (const link of LINKS) {
    const source = sections.find((section) => section.type === link.from && section.visible);
    if (source) linked[link.to] = { ...(linked[link.to] ?? {}), [link.key]: sectionProps(page, source)[link.key] };
  }
  const extraFor = (type: string) => (mirrored[type] || linked[type]) ? { ...(mirrored[type] ?? {}), ...(linked[type] ?? {}) } : undefined;
  const selectHandler = (id: string) => (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("[data-home-section]") !== event.currentTarget) return;
    if (event.target instanceof Element && event.target.closest("a[href], button[type=submit], input[type=submit]")) event.preventDefault();
    onSelect?.(id);
  };
  return (
    <div className={page.root.className} style={page.root.style} data-home-page={editor ? "editor" : undefined} data-site-page={editor ? pageKey : undefined}>
      {sections.map((section) => {
        if (!editor) return section.visible ? <Section key={section.id} page={page} section={section} extra={extraFor(section.type)} /> : null;
        const name = SITE_COMPONENTS[section.type]?.name ?? section.type;
        const selected = section.id === selectedId;
        const content: ReactNode = section.visible ? <Section page={page} section={section} extra={extraFor(section.type)} />
          : <div data-editor-placeholder="hidden" className="mx-6 my-4 flex min-h-32 flex-col items-center justify-center rounded-2xl border-[3px] border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center text-slate-600"><p className="text-sm font-bold uppercase tracking-[.14em]">Hidden · editor only</p><p className="mt-2 text-2xl font-bold">{name}</p><p className="mt-1 text-lg">Not shown to visitors. Click to edit it or show it again.</p></div>;
        return <div key={section.id} data-home-section={section.id} data-home-type={section.type} onClickCapture={selectHandler(section.id)}
          className={`group/frame relative scroll-mt-3 ${selected ? "z-[1] outline outline-[3px] -outline-offset-[3px] outline-emerald-500" : "hover:outline hover:outline-2 hover:-outline-offset-2 hover:outline-emerald-300"}`}>
          <button type="button" aria-label={`Edit ${name}`} aria-pressed={selected} onClick={() => onSelect?.(section.id)} className={`absolute left-3 top-3 z-30 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-base font-semibold text-white shadow-md focus-visible:opacity-100 ${selected ? "opacity-100" : "opacity-0 group-hover/frame:opacity-100"}`}>{name}</button>
          {content}
        </div>;
      })}
    </div>
  );
}
