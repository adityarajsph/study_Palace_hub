import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable content of components/services/AdmissionProcess.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "heading", label: "Heading", kind: "text" },
  { key: "subheading", label: "Subheading", kind: "text" },
  {
    key: "steps",
    label: "Steps",
    kind: "rows",
    itemLabel: "Step",
    titleKey: "title",
    maxItems: 4,
    hint: "Numbered automatically and placed alternately left / right along the drawn path, which is designed for 4 steps.",
    fields: [
      { key: "title", label: "Title", kind: "text" },
      { key: "description", label: "Description", kind: "textarea" },
    ],
  },
  { key: "registerLabel", label: "Button text", kind: "text" },
  { key: "registerHref", label: "Button link", kind: "url", allow: ["path", "https", "mailto", "tel"], hint: "Empty = the original button that goes nowhere." },
];
