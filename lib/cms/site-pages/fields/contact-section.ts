import type { HomeField, HomeLinkKind } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/**
 * Editable fields of components/about-us/ContactSection.tsx (keys = its DEFAULT_CONTENT keys).
 * Only presentation content is editable; the form's inputs, validation and submission are not.
 */
const NAV: HomeLinkKind[] = ["path", "https", "mailto", "tel"];

export const FIELDS: HomeField[] = [
  { key: "headingLine1Bold", label: "Heading line 1 — bold part", kind: "text", hint: "e.g. \"We'd love to\"." },
  { key: "headingLine1Italic", label: "Heading line 1 — italic part", kind: "text", hint: "e.g. \"hear from you,\"." },
  { key: "headingLine2Italic", label: "Heading line 2 — italic part", kind: "text", hint: "e.g. \"Don't hesitate\"." },
  { key: "headingLine2Bold", label: "Heading line 2 — bold part", kind: "text", hint: "e.g. \"to contact us.\"." },
  { key: "firstNamePlaceholder", label: "Form: first name placeholder", kind: "text" },
  { key: "lastNamePlaceholder", label: "Form: last name placeholder", kind: "text" },
  { key: "phonePlaceholder", label: "Form: phone placeholder", kind: "text" },
  { key: "emailPlaceholder", label: "Form: email placeholder", kind: "text" },
  { key: "cityPlaceholder", label: "Form: city placeholder", kind: "text" },
  { key: "statePlaceholder", label: "Form: state placeholder", kind: "text" },
  { key: "branchLabel", label: "Form: branch dropdown label", kind: "text" },
  { key: "branchPlaceholder", label: "Form: branch dropdown placeholder", kind: "text", hint: "Shown until a branch is chosen." },
  { key: "branches", label: "Form: branch options", kind: "strings", itemLabel: "Branch", maxItems: 40 },
  { key: "messageLabel", label: "Form: message label", kind: "text" },
  { key: "messagePlaceholder", label: "Form: message placeholder", kind: "text" },
  { key: "submitLabel", label: "Form: submit button text", kind: "text" },
  { key: "successTitle", label: "After sending: title", kind: "text" },
  { key: "successText", label: "After sending: message", kind: "textarea" },
  { key: "successButtonLabel", label: "After sending: button text", kind: "text", hint: "The button resets the form." },
  { key: "illustrationImage", label: "Illustration beside the form", kind: "image", altKey: "illustrationImageAlt", hint: "Desktop only. Leave empty to keep the original.", size: size(1200, 2044) },
  { key: "illustrationImageAlt", label: "Illustration alt text", kind: "text" },
  {
    key: "offices",
    label: "Office cards",
    kind: "rows",
    itemLabel: "Office",
    titleKey: "title",
    maxItems: 8,
    fields: [
      { key: "title", label: "Office name", kind: "text" },
      { key: "address", label: "Address", kind: "textarea" },
      { key: "flag", label: "Flag stripe colours", kind: "strings", itemLabel: "Stripe colour", maxItems: 5, hint: "Top to bottom, as CSS colours (e.g. #FF9933, #fff, #138808)." },
      { key: "chakra", label: "Show the Ashoka Chakra on the middle stripe", kind: "boolean", hint: "For the Indian flag." },
    ],
  },
  { key: "officeRouteIcon", label: "Office card icon — route", kind: "image", hint: "Decorative, top-right of every office card. Leave empty to keep the original.", size: size(80, 80) },
  { key: "officeLocationIcon", label: "Office card icon — location", kind: "image", hint: "Decorative, top-right of every office card. Leave empty to keep the original.", size: size(80, 80) },
  { key: "contactsHeading", label: "Contact links heading", kind: "text" },
  {
    key: "contacts",
    label: "Phone / email links",
    kind: "rows",
    itemLabel: "Contact link",
    titleKey: "text",
    maxItems: 8,
    fields: [
      { key: "text", label: "Text shown", kind: "text", hint: "e.g. the phone number or email address." },
      { key: "href", label: "Link", kind: "url", allow: NAV, hint: "tel:+91…, mailto:…, a site path or https://. Empty = shown without a link." },
      { key: "icon", label: "Icon", kind: "image", hint: "Leave empty to keep the original icon.", size: size(36, 36) },
    ],
  },
  { key: "socialsHeading", label: "Social links heading", kind: "text" },
  {
    key: "socials",
    label: "Social media links",
    kind: "rows",
    itemLabel: "Social link",
    titleKey: "label",
    maxItems: 12,
    fields: [
      { key: "label", label: "Network name", kind: "text", hint: "Read out by screen readers (e.g. \"Facebook\")." },
      { key: "handle", label: "Handle shown", kind: "text" },
      { key: "href", label: "Profile URL", kind: "url", allow: ["https"], hint: "https:// link; opens in a new tab. Empty = shown without a link." },
      { key: "icon", label: "Icon", kind: "image", hint: "Leave empty to keep the original icon.", size: size(32, 32) },
    ],
  },
  { key: "ctaEyebrow", label: "Bottom banner: small label", kind: "text" },
  { key: "ctaTitle", label: "Bottom banner: heading", kind: "text" },
  { key: "ctaLabel", label: "Bottom banner: button text", kind: "text" },
  { key: "ctaHref", label: "Bottom banner: button link", kind: "url", allow: NAV, hint: "When the visitor is already on that page the button scrolls back to the top. Empty = no link." },
  { key: "ctaBackgroundImage", label: "Bottom banner: background pattern", kind: "image", hint: "Shown very faintly. Leave empty to keep the original." },
  { key: "ctaImage", label: "Bottom banner: photo", kind: "image", altKey: "ctaImageAlt", hint: "Leave empty to keep the original.", size: size(2560, 560) },
  { key: "ctaImageAlt", label: "Bottom banner: photo alt text", kind: "text" },
];
