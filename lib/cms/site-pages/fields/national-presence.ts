import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/about-us/NationalPresence.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "title", label: "Heading", kind: "text" },
  { key: "subtitle", label: "Subheading", kind: "textarea" },
  {
    key: "cities",
    label: "City cards",
    kind: "rows",
    itemLabel: "City",
    titleKey: "name",
    maxItems: 60,
    hint: "Five cards per row on desktop.",
    fields: [
      { key: "name", label: "City name", kind: "text", hint: "Also the photo's alt text." },
      { key: "image", label: "City photo", kind: "image", hint: "Leave empty to keep the original photo (new cards then reuse an existing city photo).", size: size(1214, 270) },
    ],
  },
];
