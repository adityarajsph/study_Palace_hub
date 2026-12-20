import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/homepage/EnrollNowSection.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "eyebrow", label: "Small heading above the title", kind: "text" },
  { key: "titlePrefix", label: "Title — first part", kind: "text" },
  { key: "titleAccent", label: "Title — middle part (italic)", kind: "text" },
  { key: "titleSuffix", label: "Title — last part", kind: "text" },
  { key: "ctaLabel", label: "Button text", kind: "text" },
  { key: "ctaAriaLabel", label: "Button accessible label (screen readers)", kind: "text" },
  { key: "ctaHref", label: "Button link", kind: "url", hint: "Empty falls back to /contact-us." },
  { key: "backgroundImage", label: "Background pattern (shown at 5% opacity)", kind: "image" },
  { key: "image", label: "Bottom image", kind: "image", altKey: "imageAlt", size: size(2560, 560) },
  { key: "imageAlt", label: "Bottom image alt text", kind: "text" },
];
