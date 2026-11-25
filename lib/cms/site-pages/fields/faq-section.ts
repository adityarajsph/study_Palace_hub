import type { HomeField } from "@/lib/cms/homepage-fields";

/**
 * Editable fields of components/about-us/lastsection.tsx (FaqSection; keys = its DEFAULT_CONTENT
 * keys). The `slim` layout prop is set by each page and is not content.
 */
export const FIELDS: HomeField[] = [
  { key: "eyebrow", label: "Small label above the heading", kind: "text" },
  { key: "titleLine1", label: "Heading — line 1", kind: "text" },
  { key: "titleLine2", label: "Heading — line 2", kind: "text" },
  {
    key: "faqs",
    label: "Questions",
    kind: "rows",
    itemLabel: "Question",
    titleKey: "question",
    maxItems: 30,
    hint: "The first question starts open.",
    fields: [
      { key: "question", label: "Question", kind: "text" },
      { key: "answer", label: "Answer", kind: "textarea" },
    ],
  },
];
