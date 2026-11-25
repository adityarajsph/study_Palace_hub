/**
 * Converts a country's EXISTING built-in page (lib/constants COUNTRY_CONTENT, as rendered today by
 * app/(site)/countries/[slug]/page.tsx including saved overrides and the country record's
 * descriptions) into editable country-page content. Inline JSX highlights become editor markup
 * (see lib/cms/country-page-schema.ts). Used by the admin editor (client side, because the FAQ
 * defaults live in a client component).
 */
import { isValidElement, type ReactNode } from "react";
import { COUNTRY_CONTENT, DEFAULT_COUNTRY_CONTENT, getCountryContent } from "@/lib/constants";
import { applyCountryOverrides } from "@/lib/cms/overrides";
import type { PageOverrides } from "@/lib/cms/content";
import { DEFAULT_FAQ_HEADING, DEFAULT_FAQ_ITEMS } from "@/components/ui/Faq";
import type { CountryPageContent } from "@/lib/cms/country-page-schema";

/** Same mapping as the public route's `contentSlugFor`. */
export const countryContentSlug = (slug: string) => slug === "mbbs-in-russia" || slug === "russia" ? "russia"
  : slug === "mbbs-in-kyrgyzstan" || slug === "kyrgyzstan" ? "kyrgyzstan" : slug;
export const hasBuiltInCountryPage = (slug: string) => Object.hasOwn(COUNTRY_CONTENT, countryContentSlug(slug)) && countryContentSlug(slug) !== "samara-state-medical-university";

/** JSX (as used in lib/constants) -> markup: <strong>, red/green spans, links and <br> survive. */
export function nodeToMarkup(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeToMarkup).join("");
  if (!isValidElement(node)) return "";
  const props = node.props as { children?: ReactNode; href?: unknown; style?: { color?: string }; className?: string };
  const inner = nodeToMarkup(props.children);
  if (node.type === "br") return "\n";
  if (node.type === "strong") return `**${inner}**`;
  if (node.type === "span" && props.style?.color === "#fc5046") return `==${inner}==`;
  if (node.type === "span" && typeof props.className === "string" && props.className.includes("text-green-600")) return `++${inner}++`;
  if (typeof props.href === "string") return `[${inner}](${props.href})`;
  return inner;
}
const markup = (node: ReactNode) => nodeToMarkup(node).replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n").trim();

type CountryRecordText = { shortDescription: string | null; description: string | null };

/**
 * The page exactly as /countries/[slug] renders it today, or null when the country has no built-in
 * page (it then shows the generic country directory page).
 */
export function builtInCountryPage(slug: string, record: CountryRecordText, overrides: PageOverrides): CountryPageContent | null {
  if (!hasBuiltInCountryPage(slug)) return null;
  const contentSlug = countryContentSlug(slug);
  const content = applyCountryOverrides(getCountryContent(contentSlug), overrides);
  const c = { ...DEFAULT_COUNTRY_CONTENT, ...content };
  if (record.shortDescription) c.heroSubtitle = record.shortDescription;
  if (record.description) c.intro = record.description;
  // CountryIntro renders `intro` in place of paragraph 2.
  const introParagraphs = [...(c.introParagraphs ?? [])];
  if (c.intro.trim()) introParagraphs.splice(1, 1, c.intro);
  const isRussia = contentSlug === "russia";
  return {
    hero: { visible: true, title: content.heroTitle, subtitle: c.heroSubtitle, languages: content.languages, currency: content.currency, imageUrl: "" },
    // Russia's page shows its own photo and map. Other built-in pages showed Russia's photo/map only
    // through component defaults, so they start with neutral images instead of another country's.
    intro: { visible: true, heading: c.introHeading ?? "", paragraphs: introParagraphs.map(markup), imageUrl: isRussia ? "/home/mbbs-abroad-russia.jpg" : "", imageAlt: isRussia ? "Red Square, Moscow, Russia" : "" },
    why: { visible: true, heading: c.whyHeading ?? "", points: c.whyPoints.map(markup), exams: c.whyExams ?? [], additionalLabel: c.whyAdditionalLabel ?? "", benefits: c.whyBenefits ?? [], outro: markup(c.whyOutro), mapImage: isRussia ? "/countries/russia/russia-map.svg" : "", mapAlt: isRussia ? "Illustrated Russia map sticker" : "" },
    eligibility: { visible: true, heading: c.eligibilityHeading ?? "", cards: (c.eligibilityCards ?? []).map((card) => ({ number: card.number, title: card.title, description: markup(card.description) })) },
    durations: { visible: true, university: c.durations?.university ?? "", totalYears: c.durations?.totalYears ?? null, stages: (c.durations?.stages ?? []).map((stage) => ({ ...stage })) },
    documents: { visible: true, heading: c.documents?.heading ?? "", intro: [...(c.documents?.intro ?? [])], items: (c.documents?.items ?? []).map((item) => ({ label: item.label, tone: item.tone === "red" ? "red" as const : "" as const, wide: Boolean(item.wide) })) },
    admission: { visible: true, heading: c.admissionHeading ?? "", steps: (c.admissionSteps ?? []).map((step) => ({ number: step.number, title: step.title, description: markup(step.description) })) },
    counselling: { visible: true },
    mbbsAbroad: { visible: true },
    about: { visible: true, heading: c.about?.heading ?? "", subtitle: c.about?.subtitle ?? "", paragraphs: (c.about?.paragraphs ?? []).map(markup), facts: (c.about?.facts ?? []).map((fact) => ({ label: fact.label, value: fact.value, wide: Boolean(fact.wide) })) },
    faq: { visible: true, heading: DEFAULT_FAQ_HEADING, items: DEFAULT_FAQ_ITEMS.map((item) => ({ question: item.question, answer: item.answer })) },
  };
}
