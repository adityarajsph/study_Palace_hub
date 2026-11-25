import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable content of components/brochures/BrochuresIntro.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "heading", label: "Heading", kind: "text", hint: "Shown capitalised (\"brochures\" displays as \"Brochures\")." },
  { key: "paragraphs", label: "Intro paragraphs", kind: "strings", itemLabel: "Paragraph" },
  { key: "doctorImage", label: "Collage photo — top left", kind: "image", altKey: "doctorImageAlt" },
  { key: "doctorImageAlt", label: "Top-left photo alt text", kind: "text" },
  { key: "laptopImage", label: "Collage photo — bottom left", kind: "image", altKey: "laptopImageAlt" },
  { key: "laptopImageAlt", label: "Bottom-left photo alt text", kind: "text" },
  { key: "microscopeImage", label: "Collage photo — centre right (front)", kind: "image", altKey: "microscopeImageAlt" },
  { key: "microscopeImageAlt", label: "Centre-right photo alt text", kind: "text" },
];
