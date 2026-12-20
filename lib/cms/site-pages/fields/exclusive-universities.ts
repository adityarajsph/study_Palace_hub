import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable content of components/partner-with-us/ExclusiveUniversities.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "eyebrow", label: "Small label above the heading", kind: "text" },
  { key: "heading", label: "Heading", kind: "text" },
  { key: "description", label: "Intro text", kind: "textarea" },
  {
    key: "filters",
    label: "Filter tabs",
    kind: "rows",
    itemLabel: "Tab",
    titleKey: "label",
    maxItems: 12,
    hint: "The FIRST tab is selected on load and shows every university; the other tabs show only their universities.",
    fields: [
      { key: "label", label: "Tab label", kind: "text" },
      { key: "key", label: "Tab key", kind: "slug", hint: "Short id (e.g. russia) used by the universities' “Tab” field." },
    ],
  },
  {
    key: "universities",
    label: "University cards",
    kind: "rows",
    itemLabel: "University",
    titleKey: "name",
    maxItems: 60,
    fields: [
      { key: "name", label: "University name", kind: "text", hint: "Also the logo's alt text." },
      { key: "filter", label: "Tab", kind: "text", hint: "The key of the tab it belongs to (e.g. russia)." },
      { key: "bg", label: "Card background photo (tablets / desktops)", kind: "image", hint: "Decorative. Leave empty to keep the original." },
      { key: "logo", label: "Logo (tablets / desktops)", kind: "image", hint: "Leave empty to keep the original.", size: size(350, 350) },
      { key: "mobileLogo", label: "Logo (phones)", kind: "image", hint: "Leave empty to keep the original.", size: size(160, 160) },
      { key: "footerBg", label: "Name strip colour", kind: "text", hint: "CSS colour, e.g. #1d6eb7. Empty = the original colour." },
      { key: "mobileBg", label: "Logo area colour (phones)", kind: "text", hint: "CSS colour, e.g. #dfe7f1. Empty = the original colour." },
    ],
  },
];
