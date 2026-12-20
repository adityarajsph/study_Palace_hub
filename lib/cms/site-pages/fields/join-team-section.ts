import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable content of components/career/JoinTeamSection.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "heading", label: "Heading", kind: "text" },
  { key: "description", label: "Subheading", kind: "textarea" },
  { key: "image", label: "Office photo", kind: "image", altKey: "imageAlt", hint: "Leave empty to keep the original.", size: size(2030, 1200) },
  { key: "imageAlt", label: "Office photo alt text", kind: "text" },
  { key: "aboutTitle", label: "Card title", kind: "text", hint: "White card beside the photo (desktop only)." },
  { key: "aboutText", label: "Card text", kind: "textarea" },
  { key: "brochuresLabel", label: "Card button text", kind: "text" },
  { key: "brochuresHref", label: "Card button file / link", kind: "file", hint: "A brochure PDF (opens in a new tab). Empty = the original button that goes nowhere." },
];
