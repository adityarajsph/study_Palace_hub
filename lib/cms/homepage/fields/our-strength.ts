import type { HomeField } from "@/lib/cms/homepage-fields";

const STAT_FIELDS: HomeField[] = [
  { key: "value", label: "Number", kind: "number", hint: "Counts up from 0 when the section scrolls into view." },
  { key: "suffix", label: "Suffix", kind: "text", hint: "Shown right after the number (e.g. \"+\")." },
  { key: "label", label: "Label", kind: "text" },
];

/** Editable fields of components/homepage/OurStrength.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "title", label: "Title", kind: "text" },
  { key: "subtitle", label: "Subtitle", kind: "text" },
  {
    key: "rowOne",
    label: "Statistics — first row",
    kind: "rows",
    itemLabel: "Statistic",
    hint: "Icons are fixed by position: graduation cap, building, globe, award.",
    fields: STAT_FIELDS,
  },
  {
    key: "rowTwo",
    label: "Statistics — second row",
    kind: "rows",
    itemLabel: "Statistic",
    hint: "Icons are fixed by position: map pin, people, book, stethoscope.",
    fields: STAT_FIELDS,
  },
];
