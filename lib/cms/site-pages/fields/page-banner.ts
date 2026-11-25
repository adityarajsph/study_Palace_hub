import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable fields of components/ui/PageBanner.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "title", label: "Title", kind: "text" },
  { key: "subtitle", label: "Subtitle", kind: "textarea", hint: "Leave empty for no subtitle." },
  { key: "backgroundImage", label: "Background image", kind: "image", hint: "Decorative photo behind the title." },
  { key: "overlayOpacity", label: "Photo opacity", kind: "number", hint: "0 to 1 (0.5 = half visible over black)." },
];
