import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/homepage/ExpertCounsellingSection.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "eyebrow", label: "Small heading above the title", kind: "text" },
  { key: "title", label: "Section title", kind: "text" },
  { key: "flightImage", label: "Aeroplane image (left)", kind: "image", altKey: "flightImageAlt", size: size(1530) },
  { key: "flightImageAlt", label: "Aeroplane image alt text", kind: "text" },
  { key: "capImage", label: "Graduation cap image (over the form)", kind: "image", altKey: "capImageAlt", size: size(224, 224) },
  { key: "capImageAlt", label: "Graduation cap image alt text", kind: "text" },
];
