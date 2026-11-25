import type { CountryContent } from "@/types/interfaces";
import type { PageOverrides } from "./content";

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() !== "" ? value : undefined;

const lines = (value: unknown): string[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const out = value.filter((v): v is string => typeof v === "string" && v.trim() !== "");
  return out.length > 0 ? out : undefined;
};

/**
 * Lay saved admin edits over a country's built-in content. Mirrors exactly what
 * the dashboard's live preview applies (components/cms/previewSection.tsx
 * CountryPreview), so the public page matches what the admin saw.
 * Empty values keep the built-in copy.
 */
export function applyCountryOverrides(content: CountryContent, overrides: PageOverrides): CountryContent {
  const next: CountryContent = { ...content };
  const hero = overrides.hero ?? {};
  const intro = overrides.intro ?? {};
  const why = overrides["why-russia"] ?? {};

  const heroTitle = text(hero.heroTitle);
  if (heroTitle) next.heroTitle = heroTitle;
  const heroSubtitle = text(hero.heroSubtitle);
  if (heroSubtitle) next.heroSubtitle = heroSubtitle;
  const languages = text(hero.languages);
  if (languages) next.languages = languages;
  const currency = text(hero.currency);
  if (currency) next.currency = currency;

  const introText = text(intro.intro);
  if (introText) next.intro = introText;
  const introHeading = text(intro.introHeading);
  if (introHeading) next.introHeading = introHeading;

  const whyPoints = lines(why.whyPoints);
  if (whyPoints) next.whyPoints = whyPoints;
  const whyHeading = text(why.whyHeading);
  if (whyHeading) next.whyHeading = whyHeading;

  return next;
}
