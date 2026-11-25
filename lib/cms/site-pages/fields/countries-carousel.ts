import type { HomeField } from "@/lib/cms/homepage-fields";

/**
 * Editable heading of components/countries/countryCarousal.tsx (keys = its DEFAULT_CONTENT keys). The country cards
 * (names, images, links, order) always come from the Countries records; edit them in Countries & Universities › Countries.
 */
export const FIELDS: HomeField[] = [
  { key: "prefix", label: "Heading (regular text)", kind: "text" },
  { key: "title", label: "Heading (highlighted text)", kind: "text" },
];
