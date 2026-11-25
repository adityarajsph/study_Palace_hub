/**
 * Editor field schemas per section type (+ display names).
 *
 * Keys are the section components' real prop names (DEFAULT_CONTENT) for
 * universities, and `CountryContent` field names for countries (see
 * `lib/constants.tsx`). The editor seeds values from those sources and writes
 * changed values into `useCmsStore.overrides` (FE-only, never persisted).
 */
import { SECTION_OPTIONS } from "./sectionOptions";

type FieldKind = "text" | "textarea" | "list";

export type FieldSpec = {
  key: string;
  label: string;
  kind: FieldKind;
  hint?: string;
};

export type SectionSchema = {
  fields: FieldSpec[];
  /** true when the section's component doesn't accept content props yet */
  readOnly?: boolean;
};

const text = (key: string, label: string, hint?: string): FieldSpec => ({ key, label, kind: "text", hint });
const area = (key: string, label: string, hint?: string): FieldSpec => ({ key, label, kind: "textarea", hint });
const list = (key: string, label: string, hint?: string): FieldSpec => ({ key, label, kind: "list", hint });

/** ---------- universities (keys = university section component props) ---------- */
const UNIVERSITY_SCHEMAS: Record<string, SectionSchema> = {
  hero: {
    fields: [
      text("sectionLabel", "Banner aria-label"),
      text("title", "Hero title"),
      area("subtitle", "Hero subtitle"),
      text("rating", "Rating (e.g. 4.0)"),
      text("ratingLabel", "Rating label"),
      text("consultationLabel", "CTA label"),
      text("consultationHref", "CTA link"),
      text("languagesLabel", "Languages label"),
      text("languages", "Languages spoken"),
      text("currencyLabel", "Currency label"),
      text("currency", "Currency"),
    ],
  },
  overview: {
    fields: [
      text("sectionLabel", "Section label"),
      text("titleGreen", "Title (green part)"),
      text("titleBlue", "Title (blue part)"),
      list("paragraphs", "Paragraphs", "One paragraph per line"),
      text("ctaLabel", "Button label"),
      text("ctaHref", "Button link"),
    ],
  },
  accreditation: {
    fields: [
      text("sectionLabel", "Section label"),
      text("eyebrow", "Eyebrow"),
      text("heading", "Heading"),
      list("paragraphs", "Paragraphs", "One paragraph per line"),
      area("quote", "Quote"),
      text("checklistLabel", "Checklist heading"),
      text("highlightTitle", "Highlight title"),
      text("highlightText", "Highlight text"),
    ],
  },
  "fmge-classes": {
    fields: [
      text("sectionLabel", "Section label"),
      text("title", "Title"),
      area("intro", "Intro"),
      text("videoTitle", "Video title"),
      text("videoCaption", "Video caption"),
    ],
  },
  "why-choose-us": {
    fields: [
      text("sectionLabel", "Section label"),
      text("titleGreen", "Title (green part)"),
      text("titleBlue", "Title (blue part)"),
      area("subtitle", "Intro text"),
    ],
  },
  eligibility: {
    fields: [
      text("sectionLabel", "Section label"),
      text("heading", "Heading"),
      area("intro", "Intro"),
      area("footer", "Footer note"),
    ],
  },
  "mbbs-duration": {
    fields: [
      text("sectionLabel", "Section label"),
      text("titleGreen", "Title (green part)"),
      text("titleBlue", "Title (blue part)"),
      text("totalLabel", "Total label"),
      text("totalDuration", "Total duration"),
      text("totalUnit", "Total unit"),
      text("cardTitle", "Card title"),
      area("cardIntro", "Card intro"),
    ],
  },
  "admission-process": {
    fields: [
      text("sectionLabel", "Section label"),
      text("title", "Title"),
      area("subtitle", "Subtitle"),
      text("ctaLabel", "Button label"),
      text("ctaHref", "Button link"),
    ],
  },
  documents: {
    fields: [
      text("sectionLabel", "Section label"),
      text("titleGreen", "Title (green part)"),
      text("titleBlue", "Title (blue part)"),
      list("paragraphs", "Intro paragraphs", "One paragraph per line"),
    ],
  },
  benefits: {
    fields: [
      text("sectionLabel", "Section label"),
      text("eyebrow", "Eyebrow"),
      text("titleGreen", "Title (green part)"),
      text("titleBlue", "Title (blue part)"),
    ],
  },
  "fees-structure": {
    fields: [
      text("sectionLabel", "Section label"),
      text("titleGreen", "Title (green part)"),
      text("titleBlue", "Title (blue part)"),
      text("approxLabel", "Approx. label"),
      text("approxTotal", "Approx. total"),
      area("messChargeNote", "Mess charge note"),
    ],
  },
  faculty: {
    fields: [text("sectionLabel", "Section label"), text("title", "Title"), area("intro", "Intro")],
  },
  "hostel-facilities": {
    fields: [
      text("sectionLabel", "Section label"),
      text("eyebrow", "Eyebrow"),
      text("title", "Title"),
      area("intro", "Intro"),
      text("featuresHeading", "Features heading"),
      area("closingNote", "Closing note"),
      text("messEyebrow", "Mess eyebrow"),
      text("messTitle", "Mess title"),
      area("messIntro", "Mess intro"),
    ],
  },
  events: {
    fields: [
      text("sectionLabel", "Section label"),
      text("titleMain", "Title (main)"),
      text("titleAccent", "Title (accent)"),
      list("paragraphs", "Paragraphs", "One paragraph per line"),
    ],
  },
  "free-counselling": { fields: [], readOnly: true },
  testimonials: { fields: [], readOnly: true },
  faq: { fields: [], readOnly: true },
  content: {
    fields: [
      text("heading", "Heading"),
      area("body", "Body"),
    ],
  },
};

/** ---------- countries (keys = CountryContent fields from lib/constants.tsx) ---------- */
const COUNTRY_SCHEMAS: Record<string, SectionSchema> = {
  hero: {
    fields: [
      text("heroTitle", "Hero title"),
      area("heroSubtitle", "Hero subtitle"),
      text("languages", "Languages spoken"),
      text("currency", "Currency"),
    ],
  },
  intro: { fields: [area("intro", "Intro", "Intro paragraph under the hero")] },
  "why-russia": { fields: [list("whyPoints", "Why points", "One point per line")] },
  eligibility: { fields: [list("eligibility", "Eligibility criteria", "One criterion per line")] },
};

export function getSectionSchema(active: "universities" | "countries", type: string): SectionSchema {
  return (active === "countries" ? COUNTRY_SCHEMAS[type] : UNIVERSITY_SCHEMAS[type]) ?? {
    fields: [],
    readOnly: true,
  };
}

/**
 * University Page Builder only: visible component content that the legacy live
 * editor above does not expose. These are persisted per page in cms_sections.
 */
const UNIVERSITY_PAGE_EXTRA_FIELDS: Record<string, FieldSpec[]> = {
  overview: [text("badgeCount", "Badge figure"), text("badgeText", "Badge text")],
  accreditation: [list("checklist", "Checklist", "One item per line")],
  "fmge-classes": [
    area("quote", "Quote"),
    text("videoUrl", "YouTube video URL", "Leave empty to show the thumbnail image"),
    text("pathwaysTitle", "Career pathways heading"),
    list("pathwaysParagraphs", "Career pathways paragraphs", "One paragraph per line"),
    text("standardsLabel", "Standards label"),
  ],
  "why-choose-us": [
    text("trainingTitleGreen", "Training card title (green)"),
    text("trainingTitleBlue", "Training card title (blue)"),
    area("trainingIntro", "Training card intro"),
    list("trainingHighlights", "Training card highlights", "One item per line"),
  ],
  eligibility: [text("footerHighlight", "Highlighted words in footer note")],
  benefits: [
    text("videoUrl", "YouTube video URL", "Leave empty to show the thumbnail image"),
    text("videoTitle", "Video title"),
    text("videoBadge", "Video badge"),
    text("watchLabel", "Watch label"),
  ],
  "hostel-facilities": [list("messPoints", "Mess highlights", "One item per line")],
  testimonials: [text("heading", "Heading"), area("subtitle", "Intro text")],
};

/** Every text/list field the University Page Builder edits for a component type. */
export function getUniversityPageFields(type: string): FieldSpec[] {
  return [...(UNIVERSITY_SCHEMAS[type]?.fields ?? []), ...(UNIVERSITY_PAGE_EXTRA_FIELDS[type] ?? [])];
}

/** The one replaceable photo of a component: CMS `data.imageUrl`/`data.imageAlt` map to these props. */
export type UniversitySectionImage = { label: string; srcProp: string; altProp?: string; nested?: "training" };
export const UNIVERSITY_SECTION_IMAGES: Record<string, UniversitySectionImage> = {
  overview: { label: "Introduction image", srcProp: "imageSrc", altProp: "imageAlt" },
  events: { label: "Event image", srcProp: "eventImageSrc", altProp: "imageAlt" },
  documents: { label: "Documents photo", srcProp: "imageSrc", altProp: "imageAlt" },
  "admission-process": { label: "Background image", srcProp: "backgroundImageSrc", altProp: "imageAlt" },
  "hostel-facilities": { label: "Mess photo", srcProp: "messImageSrc", altProp: "messImageAlt" },
  "fmge-classes": { label: "Video thumbnail", srcProp: "videoPoster" },
  benefits: { label: "Video thumbnail", srcProp: "videoPoster" },
  "why-choose-us": { label: "Training card photo", srcProp: "imageSrc", altProp: "imageAlt", nested: "training" },
};

export function getSectionLabel(active: "universities" | "countries", type: string): string {
  const countryNames: Record<string, string> = {
    hero: "Hero banner",
    intro: "Country intro",
    "why-russia": "Why this country",
    eligibility: "Eligibility",
  };
  if (active === "countries") return countryNames[type] ?? type;
  const univNames: Record<string, string> = {
    hero: "Hero banner",
    testimonials: "Student Testimonials",
    faq: "FAQ",
  };
  return univNames[type] ?? SECTION_OPTIONS.find((o) => o.type === type)?.name ?? type;
}
