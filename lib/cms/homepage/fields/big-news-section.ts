import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

const TEXT_SEGMENT_FIELDS: HomeField[] = [
  { key: "text", label: "Text", kind: "textarea", hint: "Include leading/trailing spaces and punctuation; segments are joined as-is." },
  { key: "bold", label: "Bold (white)", kind: "boolean" },
];

/** Editable fields of components/homepage/BigNewsSection.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "heading", label: "Heading", kind: "text" },
  { key: "cardLabel", label: "Floating card label", kind: "text", hint: "Bold serif text at the start of the white card on every slide." },
  {
    key: "slides",
    label: "News slides",
    kind: "rows",
    itemLabel: "Slide",
    hint: "Visitors switch between slides with the Previous / Next buttons.",
    fields: [
      { key: "image", label: "Photo", kind: "image", altKey: "imageAlt", size: size(1896, 1880) },
      { key: "imageAlt", label: "Photo alt text", kind: "text" },
      { key: "title", label: "Headline", kind: "text" },
      { key: "body", label: "Body paragraph", kind: "rows", itemLabel: "Text segment", fields: TEXT_SEGMENT_FIELDS },
      { key: "footer", label: "Closing paragraph", kind: "rows", itemLabel: "Text segment", fields: TEXT_SEGMENT_FIELDS },
      { key: "card", label: "Floating card text", kind: "textarea", hint: "Shown after the card label." },
    ],
  },
];
