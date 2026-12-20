import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/homepage/MBBSCountries.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "title", label: "Section title", kind: "text" },
  { key: "description", label: "Description", kind: "textarea" },
  { key: "ctaLabel", label: "Button text", kind: "text" },
  { key: "ctaHref", label: "Button link", kind: "url", hint: "Leave empty to keep the button without a link (current behaviour)." },
  { key: "mapImage", label: "World map image", kind: "image", altKey: "mapImageAlt", size: size(2560, 1036) },
  { key: "mapImageAlt", label: "World map image alt text", kind: "text" },
];
