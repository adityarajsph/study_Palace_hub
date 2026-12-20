import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable content of components/brochures/BrochuresIntro.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "heading", label: "Heading", kind: "text", hint: "Shown capitalised (\"brochures\" displays as \"Brochures\")." },
  { key: "paragraphs", label: "Intro paragraphs", kind: "strings", itemLabel: "Paragraph" },
  { key: "doctorImage", label: "Collage photo — top left", kind: "image", altKey: "doctorImageAlt", size: size(502, 430) },
  { key: "doctorImageAlt", label: "Top-left photo alt text", kind: "text" },
  { key: "laptopImage", label: "Collage photo — bottom left", kind: "image", altKey: "laptopImageAlt", size: size(466, 472) },
  { key: "laptopImageAlt", label: "Bottom-left photo alt text", kind: "text" },
  { key: "microscopeImage", label: "Collage photo — centre right (front)", kind: "image", altKey: "microscopeImageAlt", size: size(458, 504) },
  { key: "microscopeImageAlt", label: "Centre-right photo alt text", kind: "text" },
];
