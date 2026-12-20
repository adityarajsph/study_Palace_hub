import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable content of components/partner-with-us/BenefitsGallery.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "heading", label: "Heading", kind: "text" },
  { key: "description", label: "Intro text", kind: "textarea" },
  {
    key: "desktopPhotos",
    label: "Photo mosaic (tablets / desktops)",
    kind: "rows",
    itemLabel: "Tile",
    titleKey: "title",
    maxItems: 5,
    hint: "By position: tiles 1–2 = left column, tile 3 = large centre photo, tiles 4–5 = right column.",
    fields: [
      { key: "title", label: "Title", kind: "text", hint: "Also the photo's alt text." },
      { key: "subtitle", label: "Subtitle", kind: "textarea" },
      { key: "image", label: "Photo", kind: "image", hint: "Leave empty to keep the original photo of this tile.", size: size(1084, 1084) },
    ],
  },
  {
    key: "mobilePhotos",
    label: "Photos (phones)",
    kind: "rows",
    itemLabel: "Photo",
    titleKey: "title",
    maxItems: 10,
    fields: [
      { key: "title", label: "Title", kind: "text", hint: "Also the photo's alt text." },
      { key: "image", label: "Photo", kind: "image", hint: "Leave empty to keep the original photo at this position.", size: size(1918, 480) },
    ],
  },
  { key: "desktopCtaLabel", label: "Button text (tablets / desktops)", kind: "text" },
  { key: "mobileCtaLabel", label: "Button text (phones)", kind: "text" },
  { key: "ctaHref", label: "Button link", kind: "url", allow: ["path", "anchor", "https", "mailto", "tel"], hint: "e.g. #partner-contact for the form below. Empty = the original button that goes nowhere." },
];
