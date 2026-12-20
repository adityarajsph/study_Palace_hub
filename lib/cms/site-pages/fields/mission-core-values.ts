import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/about-us/MissionCoreValues.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "title", label: "Section heading", kind: "text" },
  { key: "subtitle", label: "Section subheading", kind: "textarea" },
  {
    key: "rows",
    label: "Mission / Vision / Goals rows",
    kind: "rows",
    itemLabel: "Row",
    titleKey: "title",
    maxItems: 8,
    hint: "Photo and text swap sides on every other row (photo on the left for the 1st, 3rd, … row).",
    fields: [
      { key: "title", label: "Title", kind: "text", hint: "Large gradient heading (e.g. \"Our Mission\")." },
      { key: "quote", label: "Statement", kind: "textarea", hint: "Include the quotation marks if you want them shown." },
      { key: "subHead", label: "Sub-heading above the list", kind: "text" },
      { key: "bullets", label: "Ticked points", kind: "strings", itemLabel: "Point", maxItems: 15 },
      { key: "image", label: "Photo", kind: "image", altKey: "imageAlt", hint: "Leave empty to keep the original photo.", size: size(1124, 848) },
      { key: "imageAlt", label: "Photo alt text", kind: "text", hint: "Empty = the row title." },
    ],
  },
];
