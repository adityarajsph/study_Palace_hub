/**
 * Editable country landing page (the /countries/[slug] design built from the components in
 * components/countries/mbbs-russia). Pure and client-safe: shared by the admin editor, the admin
 * API and the public renderer.
 *
 * Text fields that the original design renders with inline formatting use a small markup:
 *   **bold**   ==red highlight==   ++green lead-in++   [link text](/path or https://…)   newline = line break
 */
import { z } from "zod";
import { isSafeCountryImage } from "@/lib/cms/validation";
import { countryPageSeoExtraShape } from "@/lib/cms/country-page-seo";
import { PLACEHOLDER_TEXT_PATTERN } from "@/lib/cms/content-accuracy";

// This module also runs in the browser, where the CSP forbids eval: skip Zod's `Function("")` probe (and the CSP
// violation report it causes) and use its non-compiled parser. Same validation results; Zod's global setting.
z.config({ jitless: true });

/** Components of the existing country page, in their original (fixed) order. */
export const COUNTRY_PAGE_SECTIONS = [
  { key: "hero", name: "Hero banner", component: "RussiaBanner", description: "Title, subtitle, languages and currency over the banner image." },
  { key: "intro", name: "Introduction", component: "CountryIntro", description: "Gradient heading, paragraphs and the photo beside them." },
  { key: "why", name: "Why study here", component: "WhyRussia", description: "Reasons, exam checklist, benefit cards and a closing paragraph with the map." },
  { key: "eligibility", name: "Eligibility", component: "EligibilitySection", description: "Numbered eligibility cards." },
  { key: "durations", name: "MBBS duration", component: "SSMUDurations", description: "Total course length and study stages." },
  { key: "documents", name: "Documents required", component: "StepsSSMU", description: "Intro paragraphs and document cards." },
  { key: "admission", name: "Admission process", component: "stepSection", description: "Numbered admission steps." },
  { key: "counselling", name: "Free counselling form", component: "EventContactForm", description: "The site-wide enquiry form, as on every country page (its course list starts with MBBS in Russia). No page-specific content; hide it if it does not suit this page.", shared: true },
  { key: "mbbsAbroad", name: "MBBS abroad destinations", component: "MBBSAbroadHero", description: "The site-wide destinations block, as on every country page (it lists several countries, including Russia). No page-specific content; hide it if it does not suit this page.", shared: true },
  { key: "about", name: "About the country", component: "AboutRussia", description: "Banner, summary paragraphs and fact cards." },
  { key: "faq", name: "FAQs", component: "Faq", description: "Questions and answers." },
] as const;
export type CountryPageSectionKey = (typeof COUNTRY_PAGE_SECTIONS)[number]["key"];

const imageField = z.string().trim().max(1_000).refine((value) => value === "" || isSafeCountryImage(value), "Choose an image from the Media Library or use a site image path");
/** Photos of a component that first had only its design's built-in ones. Optional: pages saved before these fields stay valid; empty = built-in photo. */
const optionalImage = imageField.optional();
const shortText = z.string().max(300);
const longText = z.string().max(10_000);
const textList = z.array(longText).max(60);
const numbered = z.object({ number: z.string().max(20), title: shortText, description: longText }).strict();

export const countryPageContentSchema = z.object({
  hero: z.object({ visible: z.boolean(), title: shortText, subtitle: z.string().max(2_000), languages: shortText, currency: shortText, imageUrl: imageField }).strict(),
  intro: z.object({ visible: z.boolean(), heading: shortText, paragraphs: textList, imageUrl: imageField, imageAlt: shortText }).strict(),
  why: z.object({ visible: z.boolean(), heading: shortText, points: textList, exams: z.array(shortText).max(30), additionalLabel: shortText, benefits: z.array(z.string().max(1_000)).max(30), outro: longText, mapImage: imageField, mapAlt: shortText }).strict(),
  eligibility: z.object({ visible: z.boolean(), heading: shortText, cards: z.array(numbered).max(30) }).strict(),
  durations: z.object({ visible: z.boolean(), university: shortText, totalYears: z.number().multipleOf(0.5).min(0).max(20).nullable(), stages: z.array(z.object({ badge: z.string().max(60), title: shortText, description: z.string().max(1_000), years: z.number().multipleOf(0.5).min(0).max(20) }).strict()).max(10) }).strict(),
  documents: z.object({ visible: z.boolean(), heading: shortText, intro: textList, items: z.array(z.object({ label: z.string().max(500), tone: z.enum(["", "red"]), wide: z.boolean() }).strict()).max(40), images: z.array(imageField).max(3).optional() }).strict(),
  admission: z.object({ visible: z.boolean(), heading: shortText, steps: z.array(numbered).max(30), imageUrl: optionalImage }).strict(),
  counselling: z.object({ visible: z.boolean() }).strict(),
  mbbsAbroad: z.object({ visible: z.boolean() }).strict(),
  about: z.object({ visible: z.boolean(), heading: shortText, subtitle: z.string().max(1_000), paragraphs: textList, facts: z.array(z.object({ label: shortText, value: z.string().max(500), wide: z.boolean() }).strict()).max(30), imageUrl: optionalImage }).strict(),
  faq: z.object({ visible: z.boolean(), heading: shortText, items: z.array(z.object({ question: z.string().max(500), answer: z.string().max(5_000) }).strict()).max(60) }).strict(),
}).strict();
export type CountryPageContent = z.infer<typeof countryPageContentSchema>;

/** title/description/keywords for every page; the optional extras are kept only for the 13 MBBS pages (lib/cms/country-page-seo). */
export const countryPageSeoSchema = z.object({ title: z.string().trim().max(255), description: z.string().trim().max(5_000), keywords: z.string().trim().max(2_000), ...countryPageSeoExtraShape }).strict();
export type CountryPageSeo = z.infer<typeof countryPageSeoSchema>;

export const countryPageSaveSchema = z.object({
  action: z.enum(["draft", "publish", "unpublish", "archive", "restore"]),
  expectedVersion: z.number().int().min(0).max(1_000_000),
  content: countryPageContentSchema.optional(),
  seo: countryPageSeoSchema.optional(),
  /** Publishing content that mentions another country requires this explicit confirmation. */
  reviewConfirmed: z.boolean().optional(),
  /** Russia Template samples the administrator marked as correct for this country (ids from country-templates.ts). */
  checkedSamples: z.array(z.string().max(60)).max(200).optional(),
}).strict().refine((value) => !["draft", "publish"].includes(value.action) || (value.content && value.seo), "Content and SEO are required to save or publish");

/**
 * A new page on the shared country design: only the country's own name is filled in. No
 * country-specific facts are copied from another country; empty components are not shown publicly.
 */
export function blankCountryPage(countryName: string): CountryPageContent {
  return {
    hero: { visible: true, title: `MBBS in ${countryName}`, subtitle: "", languages: "", currency: "", imageUrl: "" },
    intro: { visible: true, heading: "", paragraphs: [], imageUrl: "", imageAlt: "" },
    why: { visible: true, heading: "", points: [], exams: [], additionalLabel: "", benefits: [], outro: "", mapImage: "", mapAlt: "" },
    eligibility: { visible: true, heading: "", cards: [] },
    durations: { visible: true, university: "", totalYears: null, stages: [] },
    documents: { visible: true, heading: "", intro: [], items: [] },
    admission: { visible: true, heading: "", steps: [] },
    counselling: { visible: true },
    mbbsAbroad: { visible: true },
    about: { visible: true, heading: "", subtitle: "", paragraphs: [], facts: [] },
    faq: { visible: true, heading: "Frequently Asked Questions", items: [] },
  };
}

const filled = (value: unknown): boolean => typeof value === "string" ? value.trim() !== "" : Array.isArray(value) ? value.some(filled) : value !== null && typeof value === "object" ? Object.values(value).some(filled) : typeof value === "number";

/** Whether a component has content to show (shared blocks always do; the hero always has a title). */
export function countrySectionHasContent(key: CountryPageSectionKey, content: CountryPageContent): boolean {
  switch (key) {
    case "hero": return true;
    case "counselling": case "mbbsAbroad": return true;
    case "intro": return content.intro.paragraphs.some(filled) || filled(content.intro.heading);
    case "why": return [content.why.points, content.why.exams, content.why.benefits, content.why.outro].some(filled) || filled(content.why.heading);
    case "eligibility": return content.eligibility.cards.some(filled);
    case "durations": return content.durations.stages.some(filled) || filled(content.durations.university);
    case "documents": return content.documents.items.some(filled) || content.documents.intro.some(filled);
    case "admission": return content.admission.steps.some(filled);
    case "about": return content.about.paragraphs.some(filled) || content.about.facts.some(filled);
    case "faq": return content.faq.items.some((item) => item.question.trim() !== "");
  }
}

export type CountryReviewFlag = { section: string; field: string; country: string; excerpt: string };
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Text that belongs to the Russia page (or its universities) without naming the country. */
const RUSSIA_REFERENCE = /\b(?:Russian (?:medical|universit\w*|government|federation|embassy|visa|education|degree|ruble|cit(?:y|ies)|winter|climate|culture)|(?<!Belarusian )rubles?|RUB|Moscow|St\.? Petersburg|Saint Petersburg|Samara|Kazan|Novosibirsk|Siberia|Volga|Ural State|Tver|North Caucasus|Kabardino-Balkarian|Tatar|Bashkir)\b/i;
/** Russia's figures in the Russia Template's fact cards (country-templates.ts): they name no place, so match them exactly. */
const RUSSIA_FACTS = new Set(["14.38 crores", "Eastern Europe and North Asia", "6 hours and 38 minutes", "+2.5 hours IST", "351,500+ in 2022"]);
/** Readable SEO values; addresses, images and switches are not text. */
const SEO_TEXT_FIELDS = { title: "page title", description: "page description", keywords: "keywords", primaryKeyword: "primary keyword", ogTitle: "social title", ogDescription: "social description", tags: "tags" } as const;

/**
 * Text that names another country (the page may have been written for, or copied from, another
 * destination). "India" is excluded because every page addresses Indian students. Russia, its cities and its
 * universities are always checked, even when Russia is inactive or has no record: it is the page others start from.
 */
export function findOtherCountryMentions(content: CountryPageContent, ownName: string, countryNames: string[], seo?: CountryPageSeo): CountryReviewFlag[] {
  const isRussia = /\brussia\b/i.test(ownName);
  const others = countryNames.filter((name) => name && name.toLowerCase() !== ownName.toLowerCase() && name.toLowerCase() !== "india");
  if (!isRussia && !others.some((name) => name.toLowerCase() === "russia")) others.push("Russia");
  const patterns = others.map((name) => ({ name, pattern: new RegExp(`\\b${escapeRegExp(name)}\\b`, "i") }));
  const flags: CountryReviewFlag[] = [];
  const visit = (section: string, field: string, value: unknown) => {
    if (typeof value === "string") {
      const add = (country: string, match: RegExpExecArray) => flags.push({ section, field, country, excerpt: value.slice(Math.max(0, match.index - 40), match.index + match[0].length + 40).replace(/\s+/g, " ").trim() });
      let namesRussia = isRussia;
      for (const { name, pattern } of patterns) {
        const match = pattern.exec(value);
        if (match) { add(name, match); namesRussia ||= name.toLowerCase() === "russia"; }
      }
      const reference = namesRussia ? null : RUSSIA_REFERENCE.exec(value) ?? (RUSSIA_FACTS.has(value.trim()) ? /.+/.exec(value) : null);
      if (reference) add("Russia", reference);
    } else if (Array.isArray(value)) value.forEach((item, index) => visit(section, `${field} ${index + 1}`, item));
    else if (value && typeof value === "object") for (const [key, child] of Object.entries(value)) if (!["imageUrl", "images", "mapImage", "visible"].includes(key)) visit(section, field ? `${field} › ${key}` : key, child);
  };
  for (const section of COUNTRY_PAGE_SECTIONS) visit(section.name, "", content[section.key]);
  if (seo) for (const [key, label] of Object.entries(SEO_TEXT_FIELDS)) visit("Search preview", label, seo[key as keyof typeof SEO_TEXT_FIELDS]);
  return flags;
}

/** Unfilled template text: {name}, [Country Name] (but not a [link](/path)), or lorem ipsum. */
const TEMPLATE_TOKEN = /\{\s*[a-z][\w ]{0,40}\}|\[(?:country|name|insert|add|your)\b[^\]]*\](?!\()/i;
const hasPlaceholder = (value: unknown): boolean => typeof value === "string" ? TEMPLATE_TOKEN.test(value) || PLACEHOLDER_TEXT_PATTERN.test(value)
  : Array.isArray(value) ? value.some(hasPlaceholder) : value !== null && typeof value === "object" ? Object.values(value).some(hasPlaceholder) : false;

/** Search text a page needs before it first goes live. */
export function missingCountrySeo(seo: CountryPageSeo): string[] {
  return [
    ...(seo.title.trim() ? [] : ["Search preview: add a page title."]),
    ...(seo.description.trim() ? [] : ["Search preview: add a page description."]),
  ];
}

/**
 * What must be completed before a country page is published, as messages for the editor. Hidden components are not
 * checked, and an empty component is allowed (visitors never see it), so only text that would look unfinished blocks.
 * `alreadyPublished`: a live page may have been published before SEO was required, so it can still be updated without it
 * (the editor shows missingCountrySeo as a warning instead).
 */
export function countryPublishIssues(content: CountryPageContent, seo: CountryPageSeo, alreadyPublished = false): string[] {
  const issues: string[] = [];
  const name = (key: CountryPageSectionKey) => COUNTRY_PAGE_SECTIONS.find((section) => section.key === key)!.name;
  const blank = (value: string) => value.trim() === "";
  const { hero, intro, why, eligibility, admission, about, faq } = content;
  if (hero.visible && blank(hero.subtitle)) issues.push(`${name("hero")}: add a subtitle for this country.`);
  if (intro.visible && !intro.paragraphs.some(filled)) issues.push(`${name("intro")}: add at least one paragraph, or hide the component.`);
  if (why.visible) {
    if (filled(why.heading) && ![why.points, why.exams, why.benefits, why.outro].some(filled)) issues.push(`${name("why")}: only the heading is filled in. Add reasons, or hide the component.`);
    else if (filled(why.additionalLabel) && !why.benefits.some(filled)) issues.push(`${name("why")}: add benefits under “${why.additionalLabel.trim()}”, or clear that label.`);
  }
  for (const [key, visible, cards] of [["eligibility", eligibility.visible, eligibility.cards], ["admission", admission.visible, admission.steps]] as const) {
    if (visible) cards.forEach((card, index) => { if (blank(card.description)) issues.push(`${name(key)}: “${card.title.trim() || `Item ${index + 1}`}” has no description. Add one, or remove it.`); });
  }
  if (about.visible) about.facts.forEach((fact, index) => { if (blank(fact.value)) issues.push(`${name("about")}: “${fact.label.trim() || `Fact ${index + 1}`}” has no value. Add one, or remove it.`); });
  if (faq.visible) faq.items.forEach((item) => { if (!blank(item.question) && blank(item.answer)) issues.push(`${name("faq")}: “${item.question.trim()}” has no answer. Add one, or remove it.`); });
  for (const section of COUNTRY_PAGE_SECTIONS) {
    if (content[section.key].visible && hasPlaceholder(content[section.key])) issues.push(`${section.name}: replace the leftover template text ({…}, […] or lorem ipsum).`);
  }
  if (!alreadyPublished) issues.push(...missingCountrySeo(seo));
  if (hasPlaceholder(Object.keys(SEO_TEXT_FIELDS).map((key) => seo[key as keyof typeof SEO_TEXT_FIELDS]))) issues.push("Search preview: replace the leftover template text ({…}, […] or lorem ipsum).");
  return issues;
}
