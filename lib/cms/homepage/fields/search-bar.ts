import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable fields of components/ui/searchbar.tsx (keys match its SEARCH_BAR_DEFAULTS). */
export const FIELDS: HomeField[] = [
  { key: "placeholder", label: "Search box placeholder", kind: "text" },
  {
    key: "tags",
    label: "Quick tags under the search box",
    kind: "rows",
    itemLabel: "Tag",
    fields: [
      { key: "label", label: "Tag text", kind: "text" },
      { key: "href", label: "Tag link", kind: "url", hint: "Leave empty to keep it a plain button (current behaviour)." },
    ],
  },
];
