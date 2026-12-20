import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable content of components/homepage/PersonalisedServices.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "tagline", label: "Small tagline above heading", kind: "text" },
  { key: "title", label: "Heading", kind: "text" },
  { key: "subtitle", label: "Subheading", kind: "text" },
  {
    key: "services",
    label: "Service cards",
    kind: "rows",
    itemLabel: "Service",
    hint: "Shown in a 3-column grid. The service title is also used as the icon's alt text.",
    fields: [
      { key: "title", label: "Service title", kind: "text" },
      { key: "icon", label: "Icon image", kind: "image", altKey: "title", size: size(92, 92) },
    ],
  },
];
