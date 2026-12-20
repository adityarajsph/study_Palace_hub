import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/**
 * Editable fields of components/partner-with-us/PartnerContactSection.tsx (keys = its
 * DEFAULT_CONTENT keys). Only presentation content is editable; the inquiry form's inputs,
 * state and submit behaviour are not.
 */
export const FIELDS: HomeField[] = [
  { key: "image", label: "Photo", kind: "image", altKey: "imageAlt", hint: "Above the contact details (desktop) / above the form (phones). Leave empty to keep the original.", size: size(1604, 730) },
  { key: "imageAlt", label: "Photo alt text", kind: "text" },
  { key: "contactHeading", label: "Contact details heading", kind: "text" },
  {
    key: "contacts",
    label: "Contact detail cards",
    kind: "rows",
    itemLabel: "Contact card",
    titleKey: "label",
    maxItems: 8,
    fields: [
      { key: "label", label: "Label", kind: "text", hint: "e.g. \"Helpline No.\"." },
      { key: "value", label: "Value", kind: "text", hint: "Phone numbers, address or email (shown as text)." },
      { key: "icon", label: "Icon", kind: "image", hint: "Decorative. Leave empty to keep the original icon.", size: size(40, 40) },
    ],
  },
  { key: "socialsHeading", label: "Social links heading", kind: "text" },
  {
    key: "socials",
    label: "Social media links",
    kind: "rows",
    itemLabel: "Social link",
    titleKey: "handle",
    maxItems: 12,
    fields: [
      { key: "handle", label: "Handle shown", kind: "text" },
      { key: "href", label: "Profile URL", kind: "url", allow: ["https"], hint: "https:// link; opens in a new tab. Empty = shown without a link." },
      { key: "icon", label: "Icon", kind: "image", hint: "Decorative. Leave empty to keep the original icon.", size: size(40, 40) },
    ],
  },
  { key: "firstNamePlaceholder", label: "Form: first name placeholder", kind: "text" },
  { key: "lastNamePlaceholder", label: "Form: last name placeholder", kind: "text" },
  { key: "phonePlaceholder", label: "Form: phone placeholder", kind: "text" },
  { key: "emailPlaceholder", label: "Form: email placeholder", kind: "text" },
  { key: "organizationPlaceholder", label: "Form: organization placeholder", kind: "text" },
  { key: "countryPlaceholder", label: "Form: country dropdown placeholder", kind: "text", hint: "Shown until a country is chosen." },
  { key: "countryOptions", label: "Form: country options", kind: "strings", itemLabel: "Country", maxItems: 60 },
  { key: "cityPlaceholder", label: "Form: city placeholder", kind: "text" },
  { key: "statePlaceholder", label: "Form: state placeholder", kind: "text" },
  { key: "detailsLabel", label: "Form: message label", kind: "text" },
  { key: "messagePlaceholder", label: "Form: message placeholder", kind: "text" },
  { key: "submitLabel", label: "Form: submit button text", kind: "text" },
  { key: "successTitle", label: "After sending: title", kind: "text" },
  { key: "successText", label: "After sending: message", kind: "textarea" },
  { key: "successButtonLabel", label: "After sending: button text", kind: "text", hint: "The button shows the form again." },
];
