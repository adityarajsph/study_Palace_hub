import type { HomeField } from "@/lib/cms/homepage-fields";

/**
 * Editable fields of components/site-pages/DropCapIntro.tsx (keys = its DEFAULT_CONTENT keys,
 * except `size`, which is fixed per page by design).
 */
export const FIELDS: HomeField[] = [
  { key: "title", label: "Heading", kind: "text" },
  { key: "dropCap", label: "Large first letter", kind: "text", hint: "Usually one letter, e.g. \"W\"." },
  { key: "lead", label: "First line (after the large letter)", kind: "textarea", hint: "Continues directly after the large letter, without a space (e.g. \"elcome to …\")." },
  { key: "paragraphs", label: "Paragraphs", kind: "strings", itemLabel: "Paragraph", hint: "Shown below the first line, separated by a blank line." },
];
