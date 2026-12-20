import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/homepage/SearchSection.tsx (keys = DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "backgroundImage", label: "Background image", kind: "image", altKey: "backgroundImageAlt", size: size(2560, 720) },
  { key: "backgroundImageAlt", label: "Background image alt text", kind: "text", hint: "Leave empty for a decorative image." },
  { key: "recentLabel", label: "Recent searches label (under the search bar)", kind: "text" },
  { key: "recentSearchesTitle", label: "Recent searches dropdown heading", kind: "text" },
  { key: "clearAllLabel", label: "\"Clear all\" button label", kind: "text" },
  { key: "searchButtonLabel", label: "Dropdown search button label", kind: "text" },
];
