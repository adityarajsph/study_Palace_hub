/**
 * Website Pages registry (pure; client- and server-safe): every page reachable from the public Navbar
 * that is edited with the shared CMS page editor, in Navbar order, with its ORIGINAL component order
 * (copied from the page files in app/(site)) and the page-specific content of each instance.
 *
 * The homepage (Main Page) and the country pages (All Countries › Edit Page) have their own existing
 * editors and are not listed here. Each page is one `cms_pages` row (slug `__page-<key>`); until a
 * version is published, the public route renders its original built-in composition.
 */
import type { HomeComponentInfo } from "@/lib/cms/homepage/registry";
import { FIELDS as meetOurTeam } from "@/lib/cms/homepage/fields/meet-our-team";
import { FIELDS as mbbsAbroadHero } from "@/lib/cms/homepage/fields/mbbs-abroad-hero";
import { FIELDS as pageBanner } from "@/lib/cms/site-pages/fields/page-banner";
import { FIELDS as dropCapIntro } from "@/lib/cms/site-pages/fields/drop-cap-intro";
import { FIELDS as aboutImageSection } from "@/lib/cms/site-pages/fields/about-image-section";
import { FIELDS as aboutTextContent } from "@/lib/cms/site-pages/fields/about-text-content";
import { FIELDS as missionCoreValues } from "@/lib/cms/site-pages/fields/mission-core-values";
import { FIELDS as quoteBanner } from "@/lib/cms/site-pages/fields/quote-banner";
import { FIELDS as nationalPresence } from "@/lib/cms/site-pages/fields/national-presence";
import { FIELDS as expertCounsellingLocation } from "@/lib/cms/site-pages/fields/expert-counselling-location";
import { FIELDS as faqSection } from "@/lib/cms/site-pages/fields/faq-section";
import { FIELDS as servicesGrid } from "@/lib/cms/site-pages/fields/services-grid";
import { FIELDS as admissionProcess } from "@/lib/cms/site-pages/fields/admission-process";
import { FIELDS as welcomeBanner } from "@/lib/cms/site-pages/fields/welcome-banner";
import { FIELDS as joinTeamSection } from "@/lib/cms/site-pages/fields/join-team-section";
import { FIELDS as recruitmentGrid } from "@/lib/cms/site-pages/fields/recruitment-grid";
import { FIELDS as partnerBenefits } from "@/lib/cms/site-pages/fields/partner-benefits";
import { FIELDS as partnershipScope } from "@/lib/cms/site-pages/fields/partnership-scope";
import { FIELDS as benefitsGallery } from "@/lib/cms/site-pages/fields/benefits-gallery";
import { FIELDS as partnerContactSection } from "@/lib/cms/site-pages/fields/partner-contact-section";
import { FIELDS as exclusiveUniversities } from "@/lib/cms/site-pages/fields/exclusive-universities";
import { FIELDS as upcomingEvents } from "@/lib/cms/site-pages/fields/upcoming-events";
import { FIELDS as previousEvents } from "@/lib/cms/site-pages/fields/previous-events";
import { FIELDS as blogsGrid } from "@/lib/cms/site-pages/fields/blogs-grid";
import { FIELDS as brochuresIntro } from "@/lib/cms/site-pages/fields/brochures-intro";
import { FIELDS as brochuresGrid } from "@/lib/cms/site-pages/fields/brochures-grid";
import { FIELDS as webStoriesViewer } from "@/lib/cms/site-pages/fields/web-stories-viewer";
import { FIELDS as webStoriesCarousel } from "@/lib/cms/site-pages/fields/web-stories-carousel";
import { FIELDS as galleryGrid } from "@/lib/cms/site-pages/fields/gallery-grid";
import { FIELDS as videoGrid } from "@/lib/cms/site-pages/fields/video-grid";
import { FIELDS as contactHeroBanner } from "@/lib/cms/site-pages/fields/contact-hero-banner";
import { FIELDS as contactSection } from "@/lib/cms/site-pages/fields/contact-section";
import { FIELDS as policyContent } from "@/lib/cms/site-pages/fields/policy-content";
import { FIELDS as countriesCarousel } from "@/lib/cms/site-pages/fields/countries-carousel";
import { HEADING_FIELDS as countryUniversitiesHeading, CARD_FIELDS as countryUniversityCards } from "@/lib/cms/site-pages/fields/country-universities";

const info = (type: string, name: string, file: string, description: string, duplicable: boolean, fields: HomeComponentInfo["fields"]): HomeComponentInfo => ({ type, name, file, description, duplicable, fields });

/** Every component type used by the Website Pages. */
export const SITE_COMPONENTS: Record<string, HomeComponentInfo> = Object.fromEntries([
  info("page-banner", "Page banner", "components/ui/PageBanner.tsx", "Full-width banner with the page title, subtitle and background photo.", false, pageBanner),
  info("about-intro", "Know more about us (intro)", "components/site-pages/DropCapIntro.tsx", "Heading with a drop-cap introduction.", false, dropCapIntro),
  info("services-intro", "Services introduction", "components/site-pages/DropCapIntro.tsx", "Heading with a drop-cap introduction.", false, dropCapIntro),
  info("about-image-section", "About image with cards", "components/about-us/AboutImageSection.tsx", "Large photo with floating information cards.", true, aboutImageSection),
  info("about-text-content", "How can we help", "components/about-us/AboutTextContent.tsx", "Text columns about how Study Palace Hub helps.", true, aboutTextContent),
  info("mission-core-values", "Mission & core values", "components/about-us/MissionCoreValues.tsx", "Mission statement and core value cards.", true, missionCoreValues),
  info("quote-banner", "Quote banner", "components/about-us/QuoteBanner.tsx", "Large quotation banner.", true, quoteBanner),
  info("meet-our-team", "Meet our team", "components/homepage/MeetOurTeam.tsx", "Team member photos and roles.", true, meetOurTeam),
  info("national-presence", "National presence", "components/about-us/NationalPresence.tsx", "Offices and presence across India.", true, nationalPresence),
  info("expert-counselling-location", "Expert counselling (locations)", "components/homepage/ExpertCounsellingSection.tsx", "Counselling enquiry form with office locations.", false, expertCounsellingLocation),
  info("faq-section", "FAQ / get in touch", "components/about-us/lastsection.tsx", "Frequently asked questions and contact prompt.", true, faqSection),
  info("faq-section-full", "FAQ / get in touch (full width)", "components/about-us/lastsection.tsx", "Frequently asked questions and contact prompt (full-width layout).", true, faqSection),
  info("services-grid", "Services grid", "components/services/ServicesGrid.tsx", "Service cards with icons and descriptions.", true, servicesGrid),
  info("admission-process", "Admission process", "components/services/AdmissionProcess.tsx", "Step-by-step admission timeline.", true, admissionProcess),
  info("welcome-banner", "Career welcome banner", "components/career/WelcomeBanner.tsx", "Welcome message for applicants.", true, welcomeBanner),
  info("join-team-section", "Join our team", "components/career/JoinTeamSection.tsx", "Why join the team, with photo.", true, joinTeamSection),
  info("recruitment-grid", "Our recruitment (openings)", "components/career/RecruitmentGrid.tsx", "Job openings and opportunities.", false, recruitmentGrid),
  info("partner-benefits", "Partner benefits", "components/partner-with-us/PartnerBenefits.tsx", "Benefits of partnering with Study Palace Hub.", true, partnerBenefits),
  info("partnership-scope", "Partnership scope", "components/partner-with-us/PartnershipScope.tsx", "Who can partner and how.", true, partnershipScope),
  info("benefits-gallery", "Benefits gallery", "components/partner-with-us/BenefitsGallery.tsx", "Photo gallery of partnership benefits.", true, benefitsGallery),
  info("partner-contact-section", "Partner contact form", "components/partner-with-us/PartnerContactSection.tsx", "Get in touch form for partners (form behaviour is unchanged).", false, partnerContactSection),
  info("exclusive-universities", "Exclusive universities", "components/partner-with-us/ExclusiveUniversities.tsx", "Partner university logos and cards.", true, exclusiveUniversities),
  info("upcoming-events", "Upcoming events", "components/collections/UpcomingEventsGrid.tsx", "Upcoming event cards with filters (create, edit, archive events).", false, upcomingEvents),
  info("previous-events", "Previous events", "components/collections/PreviousEventsSection.tsx", "Past seminars and events.", false, previousEvents),
  info("upcoming-events-mirror", "Upcoming events (from Upcoming Events)", "components/collections/UpcomingEventsGrid.tsx", "Shows the events managed on Collections › Upcoming Events.", false, []),
  info("previous-events-mirror", "Previous events (from Upcoming Events)", "components/collections/PreviousEventsSection.tsx", "Shows the past events managed on Collections › Upcoming Events.", false, []),
  info("blogs-grid", "Blog posts", "components/blog-details/BlogsGrid.tsx", "Featured post and blog cards (create, edit, archive posts; each post has its own page).", false, blogsGrid),
  info("mbbs-abroad-hero", "MBBS abroad destinations", "components/homepage/MBBSAbroadHero.tsx", "Destination cards with photos and a registration button.", true, mbbsAbroadHero),
  info("brochures-intro", "Brochures introduction", "components/brochures/BrochuresIntro.tsx", "Introduction text with a photo collage.", true, brochuresIntro),
  info("brochures-grid", "Brochures", "components/brochures/BrochuresGrid.tsx", "Brochure cards with PDF downloads (create, edit, replace files, archive).", false, brochuresGrid),
  info("web-stories-viewer", "Web stories", "components/web-stories/WebStoriesViewer.tsx", "Full-screen story viewer (create, edit, reorder stories and slides).", false, webStoriesViewer),
  info("web-stories-carousel", "Web stories carousel", "components/web-stories/WebStoriesCarousel.tsx", "Story carousel (shows the stories from “Web stories”).", false, webStoriesCarousel),
  info("gallery-grid", "Image gallery", "components/images/GalleryGrid.tsx", "Image gallery listing (albums come from Gallery · Images).", false, galleryGrid),
  info("video-grid", "Video gallery", "components/videos/VideoGrid.tsx", "Featured video and video cards (YouTube).", false, videoGrid),
  info("contact-hero-banner", "Contact banner", "components/contact-us/ContactHeroBanner.tsx", "Contact page banner.", false, contactHeroBanner),
  info("policy-content", "Policy / information text", "components/site-pages/PolicyContent.tsx", "Sections of headings, rich text, links and images (Privacy Policy, Refund Policy, Social Awareness).", false, policyContent),
  info("contact-section", "Contact details & form", "components/about-us/ContactSection.tsx", "Office details and the contact form (form behaviour is unchanged).", false, contactSection),
  info("countries-carousel", "Countries carousel", "components/countries/countryCarousal.tsx", "Top countries carousel. The country cards come from the Countries records.", false, countriesCarousel),
  info("country-universities-heading", "Top universities heading", "components/countries/russianUni.tsx", "Heading above the university cards.", false, countryUniversitiesHeading),
  info("country-university-cards", "University cards", "components/countries/collegeCards.tsx", "University cards with Load More. The cards come from the University records.", false, countryUniversityCards),
].map((component) => [component.type, component]));

export type SiteInstance = { type: string; content?: Record<string, unknown> };
export type SitePageDef = {
  key: string;
  /** Admin name (sidebar and editor title). */
  title: string;
  /** Public route. */
  route: string;
  instances: SiteInstance[];
  /** Root element of the original page (className + inline style), reproduced by the CMS renderer. */
  root: { className: string; style?: Record<string, string> };
  /** Wrapper className around a component type (layout wrappers from the original page; "" = a plain <div>). */
  wrappers?: Record<string, string>;
  /** Extra paths to revalidate on publish (dynamic children, other pages showing this data). */
  revalidate?: Array<[path: string, type?: "page" | "layout"]>;
  /** Shown at the top of the editor. */
  note?: string;
  /** "legal" = Website pages › Legal & Information (not in the public Navbar). */
  group?: "legal";
};

const banner = (title: string, subtitle: string, backgroundImage: string, overlayOpacity: number): SiteInstance => ({ type: "page-banner", content: { title, subtitle, backgroundImage, overlayOpacity } });
const GRADUATION = "/home/about-graduation.jpg";

/** Pages reachable from the public Navbar, in Navbar order. */
const NAVBAR_SITE_PAGES: SitePageDef[] = [
  { key: "about-us", title: "About Us — Overview", route: "/about-us", root: { className: "flex flex-col", style: { backgroundColor: "#e1f0f9", width: "100%" } },
    instances: [banner("About Us", "Learn more about who we are", GRADUATION, 0.5), { type: "about-intro" }, { type: "about-image-section" }, { type: "about-text-content" }, { type: "mission-core-values" }, { type: "quote-banner" }, { type: "meet-our-team" }, { type: "national-presence" }, { type: "expert-counselling-location" }, { type: "faq-section" }] },
  { key: "services", title: "Our Services", route: "/about-us/services", root: { className: "flex flex-col", style: { backgroundColor: "#e8f0f9" } },
    wrappers: { "faq-section": "" },
    instances: [banner("Our Services", "Comprehensive guidance for every step of your MBBS abroad journey", "/bg-doctor.jpg", 0.5), { type: "services-intro" }, { type: "services-grid" }, { type: "admission-process" }, { type: "faq-section" }] },
  { key: "career", title: "Career", route: "/about-us/career", root: { className: "flex flex-col", style: { backgroundColor: "#ffffff" } },
    instances: [banner("Career - Study Palace Hub Pvt Ltd", "Celebrate individuals who have made a meaningful difference. Fill out the nomination form to bestow a prestigious title. Acknowledge exceptional leaders for their societal contributions. Nominate someone today!", GRADUATION, 0.5), { type: "welcome-banner" }, { type: "join-team-section" }, { type: "recruitment-grid" }, { type: "faq-section" }] },
  { key: "partner-with-us", title: "Partner With Us", route: "/about-us/partner-with-us", root: { className: "flex flex-col", style: { backgroundColor: "#e8f0f9" } },
    instances: [banner("Partner With Us", "Join us in empowering aspiring medical students to achieve their dreams of studying MBBS abroad.", GRADUATION, 0.5), { type: "partner-benefits" }, { type: "partnership-scope" }, { type: "benefits-gallery" }, { type: "partner-contact-section" }, { type: "exclusive-universities" }, { type: "faq-section-full" }] },
  { key: "collections", title: "Collections — Overview", route: "/collections", root: { className: "flex flex-col min-h-screen", style: { backgroundColor: "#f8fafc" } },
    wrappers: { "upcoming-events-mirror": "pt-12", "previous-events-mirror": "pb-12" },
    note: "The events on this page are managed on Collections › Upcoming Events, so both pages always show the same events.",
    instances: [banner("Events & Collections", "Stay updated with our latest webinars, educational fairs, and events", GRADUATION, 0.6), { type: "upcoming-events-mirror" }, { type: "previous-events-mirror" }] },
  { key: "blog", title: "Blog", route: "/collections/blog", root: { className: "flex flex-col @container", style: { backgroundColor: "#f6f7fb" } },
    revalidate: [["/collections/blog/[slug]", "page"]],
    note: "Blog posts are managed in “Blog posts”: each post has its own page at /collections/blog/<address>. Archived posts are hidden and their page returns 404. Use Preview Page to preview the listing and any draft post.",
    instances: [banner("Blog", "Insights, guides, and stories to help you navigate your journey of studying abroad.", GRADUATION, 0.5), { type: "blogs-grid" }, { type: "mbbs-abroad-hero" }] },
  { key: "upcoming-events", title: "Upcoming Events", route: "/collections/upcoming-event", root: { className: "flex flex-col", style: { background: "linear-gradient(90deg, #e4f4eb 0%, #e9f0fe 100%)" } },
    revalidate: [["/collections"]],
    note: "Events published here are also shown on Collections — Overview (/collections).",
    instances: [banner("Upcoming Events", "Join us at an MBBS Admission Gateway seminar near you. Meet our counsellors, explore top universities, and take the first step towards your medical career abroad.", GRADUATION, 0.5), { type: "upcoming-events" }, { type: "previous-events" }] },
  { key: "brochures", title: "Brochures", route: "/collections/brochures", root: { className: "flex flex-col", style: { backgroundColor: "#e8f2f4" } },
    instances: [banner("Brochures", "Download all official Study Palace Hub brochures and get complete information about studying MBBS abroad.", GRADUATION, 0.5), { type: "brochures-intro" }, { type: "brochures-grid" }] },
  { key: "web-stories", title: "Web Stories", route: "/web-stories", root: { className: "flex flex-col min-h-screen @container", style: { backgroundColor: "#f8fafc" } },
    wrappers: { "web-stories-carousel": "mx-auto px-4 py-16 w-full bg-brand-sky" },
    note: "Stories are edited in “Web stories”; the carousel shows the same stories.",
    instances: [banner("Web Stories", "Explore quick visual stories and updates about medical education abroad", GRADUATION, 0.6), { type: "web-stories-viewer" }, { type: "web-stories-carousel" }, { type: "mbbs-abroad-hero" }] },
  { key: "gallery-images", title: "Gallery — Images", route: "/gallery/images", root: { className: "flex flex-col @container", style: { backgroundColor: "#e8f0f9" } },
    revalidate: [["/gallery/images/[slug]", "page"], ["/[slug]", "page"]],
    note: "Albums are managed in Admin › Gallery · Images; this page shows the published albums.",
    instances: [banner("Seminars, Academic Fests & Events at Study Palace Hub in pictures", "Explore our memorable moments from events, seminars, and academic fests. Celebrate inspiration, learning of students. Look at community workshops and events through our gallery. ", GRADUATION, 0.5), { type: "gallery-grid" }] },
  { key: "gallery-videos", title: "Gallery — Videos", route: "/gallery/videos", root: { className: "flex flex-col", style: { backgroundColor: "#e8f0f9" } },
    instances: [banner("Gallery", "Watch our memorable moments from events, seminars, and academic fests", GRADUATION, 0.5), { type: "video-grid" }] },
  { key: "contact-us", title: "Contact Us", route: "/contact-us", root: { className: "flex flex-col min-h-screen" },
    note: "The contact form keeps working exactly as before; only its presentation content is edited here.",
    instances: [{ type: "contact-hero-banner" }, { type: "contact-section" }] },
  // Countries & Universities › Total Countries (not in the Website Pages list). Country and university cards are live records.
  { key: "countries", title: "Total Countries", route: "/countries", root: { className: "" },
    note: "Country cards come from Countries & Universities › Countries and university cards from › Universities; edit names, images and order there.",
    instances: [banner("Top Countries for studies in Abroad", "Explore the best countries for studying abroad, offering diverse cultures, world-class education, and unique experiences.", "/bg-doctor.jpg", 0.9), { type: "countries-carousel" }, { type: "country-universities-heading" }, { type: "country-university-cards" }] },
];

/**
 * Text shown in place of wording the business has not supplied yet. Pages containing it can be
 * saved as drafts but not published (app/api/admin/site-pages/[page]/route.ts).
 */
export const PLACEHOLDER_MARK = "[TO BE PROVIDED";
const placeholderText = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: `${PLACEHOLDER_MARK}: ${text}]` }] }] });
const policy = (key: string, title: string, route: string, subtitle: string, what: string): SitePageDef => ({
  key, title, route, group: "legal",
  root: { className: "flex flex-col", style: { backgroundColor: "#e8f0f9" } },
  note: `This page has no approved ${what} yet. Replace every [TO BE PROVIDED: …] placeholder with wording approved by the business, then publish. Until it is published, ${route} shows a neutral “being prepared” notice.`,
  instances: [
    banner(title, subtitle, GRADUATION, 0.5),
    { type: "policy-content", content: {
      lastUpdated: `${PLACEHOLDER_MARK}: “Last updated” date of the approved ${what}]`,
      sections: [{ heading: `${PLACEHOLDER_MARK}: section heading]`, body: placeholderText(`approved ${what} text. Add, remove and reorder sections as needed.`), image: "", imageAlt: "" }],
    } },
  ],
});

/** Information pages linked from the footer (Website pages › Legal & Information). Drafts only until an admin publishes them. */
export const LEGAL_PAGES: SitePageDef[] = [
  policy("privacy-policy", "Privacy Policy", "/privacy-policy", "", "privacy policy"),
  policy("refund-policy", "Refund Policy", "/refund-policy", "", "refund policy"),
  policy("social-awareness", "Social Awareness", "/social-awareness", "", "social awareness content"),
];
export const SITE_PAGES: SitePageDef[] = [...NAVBAR_SITE_PAGES, ...LEGAL_PAGES];

export const sitePage = (key: string) => SITE_PAGES.find((page) => page.key === key);
export const sitePageSlug = (key: string) => `__page-${key}`;
/** Component types that can appear on a page (its original types). */
export const sitePageTypes = (page: SitePageDef) => [...new Set(page.instances.map((instance) => instance.type))];
export const sitePageComponents = (page: SitePageDef) => sitePageTypes(page).map((type) => SITE_COMPONENTS[type]).filter(Boolean);
export const sitePageEditorPath = (key: string) => `/admin/dashboard/pages/${key}`;
