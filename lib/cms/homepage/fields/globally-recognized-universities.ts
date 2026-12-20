import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/homepage/GloballyRecognizedUniversities.tsx (keys = DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "title", label: "Heading", kind: "text" },
  { key: "descriptionPrefix", label: "Description: text before highlight", kind: "textarea", hint: "End with a space to keep a gap before the highlighted text." },
  { key: "descriptionAccent", label: "Description: highlighted text", kind: "text" },
  { key: "descriptionSuffix", label: "Description: text after highlight", kind: "textarea", hint: "Start with a space to keep a gap after the highlighted text." },
  { key: "tagline", label: "Tagline (WHO & NMC line)", kind: "text" },
  { key: "campusImage", label: "Campus photo", kind: "image", altKey: "campusImageAlt", size: size(1616, 1548) },
  { key: "campusImageAlt", label: "Campus photo alt text", kind: "text" },
  {
    key: "universities",
    label: "University cards",
    kind: "rows",
    itemLabel: "University",
    maxItems: 6,
    hint: "Up to 6 cards (3 × 2). Card colours follow the card position. A card only shows if a university with the same name is active in the Universities database.",
    fields: [
      { key: "name", label: "University name", kind: "text" },
      { key: "logo", label: "Logo", kind: "image", size: size(326, 326) },
      { key: "logoSize", label: "Logo size (px on a 253 × 375 card)", kind: "number", hint: "Original logos use 117–163." },
    ],
  },
];
