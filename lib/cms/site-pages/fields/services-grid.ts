import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable content of components/services/ServicesGrid.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  {
    key: "services",
    label: "Service cards",
    kind: "rows",
    itemLabel: "Service",
    titleKey: "title",
    maxItems: 30,
    hint: "Shown 3 per row on desktop, in this order.",
    fields: [
      { key: "title", label: "Title", kind: "text" },
      { key: "image", label: "Photo", kind: "image", hint: "Alt text is the title. Leave empty to keep the original photo of this card." },
      { key: "body", label: "Text paragraphs", kind: "strings", itemLabel: "Paragraph", maxItems: 6 },
    ],
  },
];
