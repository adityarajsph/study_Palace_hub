/**
 * Homepage component registry (pure; client- and server-safe). The order is the ORIGINAL rendering
 * order of app/(site)/page.tsx and is used to build the initial CMS homepage.
 * `duplicable: false` = the component can appear once (it uses page-level anchors, fixed overlays
 * or one-per-page interactive state).
 */
import type { HomeField } from "@/lib/cms/homepage-fields";
import { FIELDS as heroBanner } from "@/lib/cms/homepage/fields/hero-banner";
import { FIELDS as searchBar } from "@/lib/cms/homepage/fields/search-bar";
import { FIELDS as partnersMarquee } from "@/lib/cms/homepage/fields/partners-marquee";
import { FIELDS as ourStrength } from "@/lib/cms/homepage/fields/our-strength";
import { FIELDS as mbbsAbroadHero } from "@/lib/cms/homepage/fields/mbbs-abroad-hero";
import { FIELDS as bigNewsSection } from "@/lib/cms/homepage/fields/big-news-section";
import { FIELDS as ambassadorSection } from "@/lib/cms/homepage/fields/ambassador-section";
import { FIELDS as testimonialsSection } from "@/lib/cms/homepage/fields/testimonials-section";
import { FIELDS as aboutSection } from "@/lib/cms/homepage/fields/about-section";
import { FIELDS as personalisedServices } from "@/lib/cms/homepage/fields/personalised-services";
import { FIELDS as globallyRecognizedUniversities } from "@/lib/cms/homepage/fields/globally-recognized-universities";
import { FIELDS as searchSection } from "@/lib/cms/homepage/fields/search-section";
import { FIELDS as latestBlogs } from "@/lib/cms/homepage/fields/latest-blogs";
import { FIELDS as mbbsAbroad } from "@/lib/cms/homepage/fields/mbbs-abroad";
import { FIELDS as meetOurTeam } from "@/lib/cms/homepage/fields/meet-our-team";
import { FIELDS as expertCounsellingSection } from "@/lib/cms/homepage/fields/expert-counselling-section";
import { FIELDS as freshersPartyHighlights } from "@/lib/cms/homepage/fields/freshers-party-highlights";
import { FIELDS as enrollNowSection } from "@/lib/cms/homepage/fields/enroll-now-section";
import { FIELDS as mbbsCountries } from "@/lib/cms/homepage/fields/mbbs-countries";
import { FIELDS as footer } from "@/lib/cms/homepage/fields/footer";
import { FIELDS as navbar } from "@/lib/cms/homepage/fields/navbar";

export type HomeComponentInfo = { type: string; name: string; file: string; description: string; duplicable: boolean; fields: HomeField[] };

export const HOME_COMPONENTS: HomeComponentInfo[] = [
  { type: "hero-banner", name: "Hero banner", file: "components/homepage/HeroBanner.tsx", description: "Full-width banner with the main heading, subtitle and two buttons.", duplicable: false, fields: heroBanner },
  { type: "search-bar", name: "Hero search bar", file: "components/ui/searchbar.tsx", description: "Search box overlaid on the hero banner, with quick links.", duplicable: false, fields: searchBar },
  { type: "partners-marquee", name: "Our partners", file: "components/homepage/Marquee.tsx", description: "Scrolling partner university logos.", duplicable: true, fields: partnersMarquee },
  { type: "our-strength", name: "Our strength in numbers", file: "components/homepage/OurStrength.tsx", description: "Animated statistics cards.", duplicable: true, fields: ourStrength },
  { type: "mbbs-abroad-hero", name: "MBBS abroad destinations", file: "components/homepage/MBBSAbroadHero.tsx", description: "Destination cards with photos and a registration button.", duplicable: true, fields: mbbsAbroadHero },
  { type: "big-news", name: "Big news", file: "components/homepage/BigNewsSection.tsx", description: "News carousel with photos and story text.", duplicable: true, fields: bigNewsSection },
  { type: "ambassador", name: "Ambassador", file: "components/homepage/AmbassadorSection.tsx", description: "Ambassador story with a YouTube video.", duplicable: true, fields: ambassadorSection },
  { type: "testimonials", name: "Student testimonials", file: "components/homepage/TestimonialsSection.tsx", description: "Video testimonial carousel.", duplicable: true, fields: testimonialsSection },
  { type: "about", name: "About Study Palace Hub", file: "components/homepage/AboutSection.tsx", description: "About teaser with features, photo and a Read more button.", duplicable: true, fields: aboutSection },
  { type: "personalised-services", name: "Personalised services", file: "components/homepage/PersonalisedServices.tsx", description: "Service cards with icons.", duplicable: true, fields: personalisedServices },
  { type: "globally-recognized-universities", name: "Globally recognised universities", file: "components/homepage/GloballyRecognizedUniversities.tsx", description: "University logo cards and campus photo.", duplicable: true, fields: globallyRecognizedUniversities },
  { type: "search-section", name: "Search section", file: "components/homepage/SearchSection.tsx", description: "Large search band with recent searches.", duplicable: false, fields: searchSection },
  { type: "latest-blogs", name: "Latest blogs", file: "components/homepage/LatestBlogs.tsx", description: "Blog story carousel.", duplicable: true, fields: latestBlogs },
  { type: "mbbs-abroad", name: "Study MBBS abroad (countries)", file: "components/homepage/MBBSAbroad.tsx", description: "Country cards from the database with an Apply button.", duplicable: true, fields: mbbsAbroad },
  { type: "meet-our-team", name: "Meet our team", file: "components/homepage/MeetOurTeam.tsx", description: "Team member photos and roles.", duplicable: true, fields: meetOurTeam },
  { type: "expert-counselling", name: "Expert counselling form", file: "components/homepage/ExpertCounsellingSection.tsx", description: "Counselling enquiry form with illustration.", duplicable: false, fields: expertCounsellingSection },
  { type: "freshers-party", name: "Freshers party highlights", file: "components/homepage/FreshersPartyHighlights.tsx", description: "Photo marquee and YouTube highlights.", duplicable: true, fields: freshersPartyHighlights },
  { type: "enroll-now", name: "Enroll now", file: "components/homepage/EnrollNowSection.tsx", description: "Enrolment banner with a button to the contact page.", duplicable: true, fields: enrollNowSection },
  { type: "mbbs-countries", name: "MBBS countries map", file: "components/homepage/MBBSCountries.tsx", description: "World map with the countries summary and a button.", duplicable: true, fields: mbbsCountries },
];

export const HOME_COMPONENT_TYPES: ReadonlySet<string> = new Set(HOME_COMPONENTS.map((component) => component.type));

/** The independently saved shared site footer (app/(site)/layout.tsx), edited at Global Components > Footer. */
export const FOOTER_COMPONENT: HomeComponentInfo = {
  type: "footer", name: "Footer — Shared across website", file: "components/ui/Footer.tsx",
  description: "The footer shown on every public page. Publishing it updates the footer across the whole website.",
  duplicable: false, fields: footer,
};
/** The independently saved shared site header (app/(site)/layout.tsx), edited at Global Components > Navbar. */
export const NAVBAR_COMPONENT: HomeComponentInfo = {
  type: "navbar", name: "Navbar — Shared across website", file: "components/ui/Navbar.tsx",
  description: "The navigation bar shown on every public page. Publishing it updates the navbar across the whole website.",
  duplicable: false, fields: navbar,
};
export const homeComponent = (type: string) => HOME_COMPONENTS.find((component) => component.type === type);
