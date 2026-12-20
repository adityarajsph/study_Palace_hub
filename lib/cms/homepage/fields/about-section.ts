import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable content of components/homepage/AboutSection.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "badge", label: "Badge text", kind: "text" },
  { key: "title", label: "Heading", kind: "text" },
  { key: "description", label: "Description", kind: "textarea" },
  {
    key: "features",
    label: "Feature cards",
    kind: "rows",
    itemLabel: "Feature card",
    hint: "Icons (blue, green, orange tick) are assigned by position.",
    fields: [
      { key: "title", label: "Title", kind: "text" },
      { key: "description", label: "Description", kind: "text" },
    ],
  },
  { key: "readMoreLabel", label: "\"Read more\" button label", kind: "text" },
  { key: "readMoreHref", label: "\"Read more\" button link", kind: "url", hint: "Site path such as /about-us. Leave empty to keep it as a plain button that goes nowhere." },
  { key: "image", label: "Main image", kind: "image", altKey: "imageAlt", size: size(2084, 1638) },
  { key: "imageAlt", label: "Main image alt text", kind: "text" },
  { key: "topCardTitle", label: "Top-right floating card – title", kind: "text" },
  { key: "topCardText", label: "Top-right floating card – text", kind: "text" },
  { key: "bottomCardTitle", label: "Bottom-left floating card – title", kind: "text" },
  { key: "bottomCardText", label: "Bottom-left floating card – text", kind: "text" },
];
