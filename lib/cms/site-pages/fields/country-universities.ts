import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable heading of components/countries/russianUni.tsx (keys = its DEFAULT_CONTENT keys). */
export const HEADING_FIELDS: HomeField[] = [
  { key: "prefix", label: "Heading (regular text)", kind: "text" },
  { key: "title", label: "Heading (highlighted text)", kind: "text" },
];

/** components/countries/collegeCards.tsx: the cards always come from the University records (Countries & Universities › Universities). */
export const CARD_FIELDS: HomeField[] = [];
