import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/about-us/QuoteBanner.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "quote", label: "Quote", kind: "textarea", hint: "Large centred text between the quotation-mark graphics." },
  { key: "openQuoteImage", label: "Opening quote-mark graphic (top left)", kind: "image", hint: "Decorative. Leave empty to keep the original.", size: size(280) },
  { key: "closeQuoteImage", label: "Closing quote-mark graphic (bottom right)", kind: "image", hint: "Decorative. Leave empty to keep the original.", size: size(276) },
];
