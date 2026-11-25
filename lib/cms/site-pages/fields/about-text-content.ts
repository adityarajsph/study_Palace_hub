import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable fields of components/about-us/AboutTextContent.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "block1Heading", label: "First block — heading", kind: "text" },
  { key: "block1Paragraphs", label: "First block — paragraphs", kind: "strings", itemLabel: "Paragraph", maxItems: 10 },
  { key: "block2Heading", label: "Second block — heading", kind: "text" },
  { key: "block2Paragraphs", label: "Second block — paragraphs", kind: "strings", itemLabel: "Paragraph", maxItems: 10 },
];
