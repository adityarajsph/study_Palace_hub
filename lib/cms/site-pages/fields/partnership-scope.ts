import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable content of components/partner-with-us/PartnershipScope.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "heading", label: "Heading", kind: "text" },
  {
    key: "partners",
    label: "Partner type cards",
    kind: "rows",
    itemLabel: "Partner type",
    titleKey: "title",
    maxItems: 12,
    hint: "Card colours alternate blue / green automatically.",
    fields: [
      { key: "title", label: "Title", kind: "text", hint: "Also the icon's alt text." },
      { key: "subtitle", label: "Subtitle", kind: "text", hint: "e.g. \"(Sponsorships, training programs)\"." },
      { key: "desktopIcon", label: "Icon (tablets / desktops)", kind: "image", hint: "Leave empty to keep the original icon.", size: size(96, 96) },
      { key: "mobileIcon", label: "Icon (phones)", kind: "image", hint: "Leave empty to keep the original icon.", size: size(80, 80) },
    ],
  },
];
