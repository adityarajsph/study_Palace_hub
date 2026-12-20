import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/homepage/Marquee.tsx (PartnersMarquee; keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "title", label: "Title", kind: "text" },
  { key: "subtitle", label: "Subtitle", kind: "text" },
  {
    key: "partners",
    label: "Partner logos (scrolling strip)",
    kind: "rows",
    itemLabel: "Partner",
    hint: "Only partners whose name matches an active university in the catalog are shown on the live site; the catalog's university name is displayed.",
    fields: [
      { key: "name", label: "University name", kind: "text", hint: "Must match the university's name in the catalog. Also used as the logo's alt text." },
      { key: "src", label: "Logo", kind: "image", altKey: "name", size: size(324, 130) },
    ],
  },
];
