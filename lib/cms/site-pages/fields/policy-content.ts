import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/site-pages/PolicyContent.tsx (Privacy Policy, Refund Policy, Social Awareness). */
export const FIELDS: HomeField[] = [
  { key: "lastUpdated", label: "“Last updated” line", kind: "text", hint: "For example “Last updated: 1 December 2026”. Leave empty to hide it." },
  {
    key: "sections", label: "Sections", kind: "rows", itemLabel: "Section", titleKey: "heading", maxItems: 40,
    hint: "Add, remove and reorder sections. Text marked [TO BE PROVIDED: …] must be replaced with approved wording before the page can be published.",
    fields: [
      { key: "heading", label: "Heading", kind: "text" },
      { key: "body", label: "Text", kind: "richtext", hint: "Paragraphs, lists, links, tables and images." },
      { key: "image", label: "Image (optional)", kind: "image", altKey: "imageAlt", size: size(1632, 918) },
      { key: "imageAlt", label: "Image alt text", kind: "text" },
    ],
  },
];
