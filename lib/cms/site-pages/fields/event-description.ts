import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable fields of components/images/EventDescription.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "title", label: "Event title", kind: "text" },
  { key: "badgeLabel", label: "Badge above the title", kind: "text" },
  { key: "introLead", label: "Intro — start", kind: "textarea", hint: "Text before the green highlight." },
  { key: "introHighlight", label: "Intro — green highlight", kind: "text" },
  { key: "introMiddle", label: "Intro — middle", kind: "textarea", hint: "Text between the green and the blue highlight." },
  { key: "introPlace", label: "Intro — blue highlight", kind: "text", hint: "Usually the university name." },
  { key: "introEnd", label: "Intro — end", kind: "textarea", hint: "Follows the blue highlight directly (start with \".\" or a space)." },
  {
    key: "highlights",
    label: "Highlight cards",
    kind: "rows",
    itemLabel: "Card",
    titleKey: "title",
    hint: "Icons and colours follow the card order (graduation cap, compass, plane, people, then repeat).",
    fields: [
      { key: "title", label: "Card title", kind: "text" },
      { key: "text", label: "Card text", kind: "textarea" },
    ],
  },
  { key: "conclusionLabel", label: "Closing banner — small heading", kind: "text" },
  { key: "conclusionLead", label: "Closing banner — start", kind: "textarea", hint: "Text before the bold part (end with a space)." },
  { key: "conclusionHighlight", label: "Closing banner — bold part", kind: "text" },
  { key: "conclusionEnd", label: "Closing banner — end", kind: "textarea", hint: "Follows the bold part directly." },
];
