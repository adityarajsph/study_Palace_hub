import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable fields of components/about-us/AboutImageSection.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "backgroundImage", label: "Background photo", kind: "image", hint: "Wide photo behind the curved frame (tinted green/blue at the sides). Leave empty to keep the original." },
  { key: "frontImage", label: "Framed photo", kind: "image", hint: "Photo inside the curved white frame. Leave empty to keep the original." },
  { key: "badgeTitle", label: "Badge title", kind: "text", hint: "Shown on both glass badges (e.g. \"Elite Colleges\")." },
  { key: "badgeSubtitle", label: "Badge subtitle", kind: "text", hint: "Second line on both badges." },
];
