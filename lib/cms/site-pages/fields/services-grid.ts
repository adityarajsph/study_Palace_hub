import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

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
      { key: "image", label: "Photo", kind: "image", hint: "Alt text is the title. Leave empty to keep the original photo of this card.", size: size(626, 540) },
      { key: "body", label: "Text paragraphs", kind: "strings", itemLabel: "Paragraph", maxItems: 6 },
    ],
  },
];
