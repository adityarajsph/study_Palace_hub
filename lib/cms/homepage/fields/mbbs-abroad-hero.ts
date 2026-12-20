import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/homepage/MBBSAbroadHero.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "backgroundImage", label: "Background texture", kind: "image", altKey: "backgroundImageAlt", hint: "Shown faintly (10% opacity) over the navy band. Leave empty to keep the original.", size: size(2560, 824) },
  { key: "backgroundImageAlt", label: "Background texture alt text", kind: "text", hint: "Usually empty — the image is decorative." },
  { key: "subtitle", label: "Small heading above the title", kind: "text" },
  { key: "titlePrefix", label: "Title — white part", kind: "text" },
  { key: "titleAccent", label: "Title — green part", kind: "text" },
  { key: "description", label: "Description — opening sentence", kind: "textarea" },
  { key: "descriptionEmphasis", label: "Description — bold phrase", kind: "text", hint: "Bold text after the opening sentence, followed by the word \"like\"." },
  { key: "countriesDescription", label: "Description — bold country list", kind: "text" },
  { key: "descriptionSuffix", label: "Description — ending", kind: "text", hint: "Text right after the country list (start with a comma or space as needed)." },
  { key: "ctaLabel", label: "Button text", kind: "text" },
  { key: "ctaAriaLabel", label: "Button accessible label", kind: "text", hint: "Read by screen readers; usually the same as the button text." },
  { key: "ctaHref", label: "Button link", kind: "url", hint: "Leave empty to keep it as a plain button that goes nowhere." },
  {
    key: "countries",
    label: "Destination cards",
    kind: "rows",
    itemLabel: "Card",
    fields: [
      { key: "name", label: "Card title", kind: "text", hint: "Also used as the photo's alt text." },
      { key: "image", label: "Photo", kind: "image", altKey: "name", size: size(676, 554) },
      { key: "href", label: "Card link", kind: "url", hint: "Leave empty to link to /universities/<card title in lower case with dashes>." },
    ],
  },
];
