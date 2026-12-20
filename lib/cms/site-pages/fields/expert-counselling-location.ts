import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/**
 * Editable fields of components/homepage/ExpertCounsellingSection.tsx as used with
 * type="location" (About Us page; keys = its DEFAULT_CONTENT keys). That variant shows the office
 * map (components/about-us/LocationMap.tsx) and the enquiry form (components/ui/form.tsx), whose
 * content lives in those components; the eyebrow, title and aeroplane image only render for
 * type="flight".
 */
export const FIELDS: HomeField[] = [
  { key: "capImage", label: "Graduation cap image (over the form)", kind: "image", altKey: "capImageAlt", hint: "Leave empty to keep the original.", size: size(224, 224) },
  { key: "capImageAlt", label: "Graduation cap image alt text", kind: "text" },
];
