import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/contact-us/ContactHeroBanner.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "backgroundImage", label: "Background photo", kind: "image", hint: "Shown dimmed on black. Leave empty to keep the original.", size: size(2560, 560) },
  { key: "eyebrow", label: "Small label above the title", kind: "text" },
  { key: "title", label: "Page title", kind: "text", hint: "The page's main heading." },
  { key: "subtitle", label: "Subtitle", kind: "text" },
];
