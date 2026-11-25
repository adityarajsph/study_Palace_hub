/**
 * Live Country and University records of the /countries listing (Countries & Universities › Total Countries), applied to
 * the page's CMS sections as render-time props (`__runtime`, never stored). Pure and client-safe: the records are loaded
 * on the server by lib/cms/site-pages/countries-data.ts.
 */
import type { HomeSection } from "@/lib/cms/homepage/content";

/** Card image of a country without its own image (the listing's original shared building photo). */
export const FALLBACK_COUNTRY_IMAGE = "/about-us/bengaluru.webp";

/**
 * A card image edited in the Total Countries inspector. `record` is the value saved on the Country/University record
 * (null = none); `display` is the image the listing card shows (null = the card's built-in placeholder).
 */
export type ImageOverride = { record: string | null; display: string | null };
export type CardImageEdits = { countries: Record<string, ImageOverride>; universities: Record<string, ImageOverride> };

export type LiveCountriesListing = {
  /** Active countries in their database order. */
  countries: Array<{ id: string; name: string; src: string; href: string }>;
  /** The database could not be read: show the original built-in destinations. */
  useFallback: boolean;
  /** The original page shows the universities block only when Russia is an active country (or the database is unavailable). */
  showUniversities: boolean;
  /** Russia's active universities; undefined = the database is unavailable (the cards keep their built-in list). */
  universities?: Array<{ id: string; name: string; featuredImage: string | null }>;
};

/** The listing with unsaved and saved card-image edits applied (edits win over the database values shown on load). */
export function applyCardImageEdits(live: LiveCountriesListing, edits: CardImageEdits): LiveCountriesListing {
  return {
    ...live,
    countries: live.countries.map((country) => edits.countries[country.id] ? { ...country, src: edits.countries[country.id].display ?? FALLBACK_COUNTRY_IMAGE } : country),
    universities: live.universities?.map((university) => edits.universities[university.id] ? { ...university, featuredImage: edits.universities[university.id].display } : university),
  };
}

/** Render-time props replace anything stored under `__runtime` (stored data never supplies cards or other props). */
const withRuntime = (section: HomeSection, runtime?: Record<string, unknown>): HomeSection => {
  const data = { ...section.data };
  delete data.__runtime;
  return { ...section, data: runtime ? { ...data, __runtime: runtime } : data };
};

export function withLiveCountries(sections: HomeSection[] | null, live: LiveCountriesListing): HomeSection[] {
  return (sections ?? []).map((section) => {
    if (section.type === "countries-carousel") return withRuntime(section, { extra: live.countries, useFallback: live.useFallback });
    if (section.type === "country-universities-heading") return { ...withRuntime(section), visible: section.visible && live.showUniversities };
    // No universities (database unavailable) = [] = the cards' built-in list, as on the original page.
    if (section.type === "country-university-cards") return { ...withRuntime(section, { universities: live.universities ?? [] }), visible: section.visible && live.showUniversities };
    return withRuntime(section);
  });
}
