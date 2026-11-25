import type { Section } from "@/types/types";

/**
 * Section "options" for the CMS page editor.
 *
 * The university types mirror the live `/universities/[slug]` layout
 * (`getOptions()` in `components/universities/univNav.tsx` - same order, same
 * anchors), so adding a section in the dashboard composes the real page.
 *
 * `fields` describes which component prop each editor input feeds:
 * - `heading`: the single-line "Heading" input
 * - `body`:     the "Body" textarea (`bodyList` splits it into `string[]`)
 * Leaving them empty in the editor keeps the section component's default copy.
 */
export type SectionTypeKey =
  | "content"
  | "country-intro"
  | "why-russia"
  | "country-eligibility"
  | "country-documents"
  | "country-admission-process"
  | "about-country"
  | "overview"
  | "hero"
  | "accreditation"
  | "fmge-classes"
  | "why-choose-us"
  | "eligibility"
  | "mbbs-duration"
  | "admission-process"
  | "documents"
  | "benefits"
  | "fees-structure"
  | "faculty"
  | "hostel-facilities"
  | "events"
  | "image-gallery"
  | "free-counselling"
  | "testimonials"
  | "faq";

export type SectionFieldConfig = {
  heading?: string;
  body?: string;
  bodyList?: boolean;
};

export type SectionOption = {
  type: SectionTypeKey;
  /** Label in the "Add section" list and in the sticky sub-nav. */
  name: string;
  /** Anchor id (without "#") the wrapper div gets; "" when not on the nav. */
  anchor: string;
  fields?: SectionFieldConfig;
  category: "Basic" | "Content" | "Information" | "Universities" | "Admissions" | "Media" | "SEO & Marketing";
  description: string;
};

export const SECTION_OPTIONS: SectionOption[] = [
  { type: "hero", name: "Hero", anchor: "top", category: "Universities", description: "The university's existing full-width hero design." },
  { type: "content", name: "Text section", anchor: "", category: "Basic", description: "A flexible text block with a heading and body copy.", fields: { heading: "heading", body: "body" } },
  { type: "country-intro", name: "Country introduction", anchor: "introduction", category: "Content", description: "A designed introduction with an image and editorial text.", fields: { heading: "heading", body: "body" } },
  { type: "why-russia", name: "Why study here", anchor: "why-study", category: "Information", description: "A benefits section based on the existing country page design.", fields: { heading: "heading", body: "body" } },
  { type: "country-eligibility", name: "Eligibility cards", anchor: "eligibility", category: "Admissions", description: "Numbered admission requirement cards.", fields: { heading: "heading", body: "body" } },
  { type: "country-documents", name: "Required documents", anchor: "documents", category: "Admissions", description: "A structured document checklist.", fields: { heading: "heading", body: "body" } },
  { type: "country-admission-process", name: "Admission process", anchor: "admission-process", category: "Admissions", description: "A step-by-step admission journey.", fields: { heading: "heading", body: "body" } },
  { type: "about-country", name: "About this country", anchor: "about-country", category: "Information", description: "Country facts and supporting editorial content.", fields: { heading: "heading", body: "body" } },
  { type: "overview", name: "Overview", anchor: "overview", category: "Content", description: "An overview section from the university page library.", fields: { heading: "titleGreen", body: "paragraphs", bodyList: true } },
  { type: "accreditation", name: "Accreditation", anchor: "accreditation", category: "Information", description: "Accreditation and recognition details.", fields: { heading: "heading", body: "paragraphs", bodyList: true } },
  { type: "fmge-classes", name: "FMGE Classes", anchor: "fmge-classes", category: "Universities", description: "Preparation and academic support information.", fields: { heading: "title", body: "intro" } },
  { type: "why-choose-us", name: "Why Choose Us", anchor: "why-choose-us", category: "Information", description: "Highlights the benefits of choosing this institution.", fields: { heading: "titleGreen", body: "subtitle" } },
  { type: "eligibility", name: "Eligibility", anchor: "eligibility", category: "Admissions", description: "Admissions criteria and eligibility details.", fields: { heading: "heading", body: "intro" } },
  { type: "mbbs-duration", name: "MBBS Duration", anchor: "mbbs-duration", category: "Universities", description: "Course duration and study-stage cards.", fields: { heading: "titleGreen", body: "cardIntro" } },
  { type: "admission-process", name: "Admission Process", anchor: "admission-process", category: "Admissions", description: "University application steps and guidance.", fields: { heading: "title", body: "subtitle" } },
  { type: "documents", name: "Documents", anchor: "documents", category: "Admissions", description: "Required document information.", fields: { heading: "titleGreen", body: "paragraphs", bodyList: true } },
  { type: "benefits", name: "Benefits", anchor: "benefits", category: "Universities", description: "A benefit grid using the current university layout.", fields: { heading: "titleGreen" } },
  { type: "fees-structure", name: "Fee Structure", anchor: "fees-structure", category: "Universities", description: "Tuition and fee information in the existing design.", fields: { heading: "titleGreen", body: "messChargeNote" } },
  { type: "faculty", name: "Faculty", anchor: "faculty", category: "Universities", description: "Faculty introduction and academic information.", fields: { heading: "title", body: "intro" } },
  { type: "hostel-facilities", name: "Hostel & Facilities", anchor: "hostel-facilities", category: "Universities", description: "Student accommodation and campus facilities.", fields: { heading: "title", body: "intro" } },
  { type: "events", name: "Events", anchor: "events", category: "Media", description: "Event highlights and supporting information.", fields: { heading: "titleMain", body: "paragraphs", bodyList: true } },
  { type: "image-gallery", name: "Image Gallery", anchor: "image-gallery", category: "Media", description: "A gallery of university images and captions." },
  // Free counselling retains its existing site form. CMS testimonials and FAQs use saved university data.
  { type: "free-counselling", name: "Free Counselling", anchor: "free-counselling", category: "SEO & Marketing", description: "Consultation call to action using the existing form." },
  { type: "testimonials", name: "Student Testimonials", anchor: "", category: "Media", description: "Existing student testimonial presentation." },
  { type: "faq", name: "FAQ", anchor: "faq", category: "SEO & Marketing", description: "Frequently asked questions in the shared site design." },
];

export function getSectionOption(type: string): SectionOption | undefined {
  return SECTION_OPTIONS.find((option) => option.type === type);
}

/** New empty section for the editor; `data` left empty so defaults survive. */
export function blankTypedSection(type: SectionTypeKey): Section {
  return {
    id: crypto.randomUUID(),
    type,
    label: getSectionOption(type)?.name ?? "New section",
    visible: true,
    data: {},
  };
}

/** Allowlisted component library for database-backed country posts. */
export type PostSectionTypeKey =
  | "introduction" | "why-country" | "eligibility" | "admission-process" | "fee-structure" | "top-universities"
  | "advantages" | "disadvantages" | "faq" | "text" | "country-overview" | "required-documents"
  | "student-life" | "related-posts" | "cta" | "quote" | "callout" | "table" | "image" | "video"
  | "country-info" | "university-cards";

export type PostSectionOption = { type: PostSectionTypeKey; name: string; category: "Content" | "Admissions" | "Universities" | "Media" | "Marketing"; description: string };

export const POST_SECTION_OPTIONS: PostSectionOption[] = [
  { type: "introduction", name: "Introduction", category: "Content", description: "Opening editorial section." },
  { type: "country-overview", name: "Country Overview", category: "Content", description: "Country information with a heading and text." },
  { type: "why-country", name: "Why Study MBBS Here?", category: "Content", description: "Reasons and benefits as editable copy or bullet points." },
  { type: "eligibility", name: "Eligibility Criteria", category: "Admissions", description: "Admission criteria and requirements." },
  { type: "admission-process", name: "Admission Process", category: "Admissions", description: "Step-by-step admission information." },
  { type: "required-documents", name: "Required Documents", category: "Admissions", description: "Document checklist." },
  { type: "fee-structure", name: "Fee Structure", category: "Admissions", description: "Fee information supplied by the editor." },
  { type: "top-universities", name: "University Listing", category: "Universities", description: "Render associated published universities." },
  { type: "university-cards", name: "University Cards", category: "Universities", description: "Card layout for associated published universities." },
  { type: "advantages", name: "Advantages", category: "Content", description: "Benefits list." },
  { type: "disadvantages", name: "Disadvantages", category: "Content", description: "Considerations list." },
  { type: "student-life", name: "Student Life", category: "Content", description: "Student life information." },
  { type: "faq", name: "FAQs", category: "Content", description: "Question and answer list." },
  { type: "related-posts", name: "Related Articles", category: "Content", description: "Links to other published guides." },
  { type: "cta", name: "Call to Action", category: "Marketing", description: "Configured text and a safe link." },
  { type: "quote", name: "Quote", category: "Content", description: "Quote and attribution." },
  { type: "callout", name: "Callout Box", category: "Content", description: "Highlighted information box." },
  { type: "table", name: "Table", category: "Content", description: "Rows and cells entered as text." },
  { type: "image", name: "Image", category: "Media", description: "Image selected from the approved media library." },
  { type: "video", name: "Video", category: "Media", description: "YouTube or Vimeo video embed." },
  { type: "country-info", name: "Country Information", category: "Content", description: "Labeled country facts." },
  { type: "text", name: "Text Section", category: "Content", description: "Flexible heading, body and list section." },
];

export function getPostSectionOption(type: string): PostSectionOption | undefined {
  return POST_SECTION_OPTIONS.find((option) => option.type === type);
}
