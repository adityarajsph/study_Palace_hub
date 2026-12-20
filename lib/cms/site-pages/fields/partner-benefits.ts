import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable content of components/partner-with-us/PartnerBenefits.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "heading", label: "Heading", kind: "text", hint: "Same on phones and desktops." },
  { key: "description", label: "Intro text (tablets / desktops)", kind: "textarea" },
  { key: "mobileDescription", label: "Intro text (phones)", kind: "textarea" },
  {
    key: "benefits",
    label: "Benefit cards",
    kind: "rows",
    itemLabel: "Benefit",
    titleKey: "title",
    maxItems: 12,
    hint: "4 per row on desktop.",
    fields: [
      { key: "title", label: "Title", kind: "text", hint: "Also the icon's alt text." },
      { key: "desktopIcon", label: "Icon (tablets / desktops)", kind: "image", hint: "Leave empty to keep the original icon.", size: size(112, 112) },
      { key: "mobileIcon", label: "Icon (phones)", kind: "image", hint: "Leave empty to keep the original icon.", size: size(88, 88) },
      { key: "desktopBody", label: "Text (tablets / desktops)", kind: "textarea" },
      { key: "mobileBody", label: "Text (phones)", kind: "textarea", hint: "A shorter version for small screens." },
    ],
  },
];
