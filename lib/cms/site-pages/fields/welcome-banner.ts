import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable content of components/career/WelcomeBanner.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "backgroundImage", label: "Background photo", kind: "image", altKey: "backgroundImageAlt", hint: "Shown behind a dark blue overlay. Leave empty to keep the original." },
  { key: "backgroundImageAlt", label: "Background photo alt text", kind: "text" },
  { key: "heading", label: "Heading", kind: "text" },
  { key: "description", label: "Text", kind: "textarea" },
];
