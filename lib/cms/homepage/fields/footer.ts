import type { HomeField, HomeLinkKind } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/**
 * Editable fields of components/ui/Footer.tsx (keys = its DEFAULT_CONTENT keys). The footer is the
 * shared site footer (app/(site)/layout.tsx); it is stored separately from the homepage and
 * published on its own. Only content that exists in the original footer is editable.
 */
const NAV: HomeLinkKind[] = ["path", "https", "mailto", "tel"];
const linkRow = (itemLabel: string): HomeField[] => [
  { key: "label", label: `${itemLabel} label`, kind: "text" },
  { key: "href", label: `${itemLabel} link`, kind: "url", allow: NAV, hint: "Site path (/contact-us), https://, mailto: or tel:. Empty = shown as text, not a link." },
];

export const FIELDS: HomeField[] = [
  { key: "searchPlaceholder", label: "Search box placeholder", kind: "text" },
  { key: "searchTags", label: "Quick links next to the search box", kind: "rows", itemLabel: "Quick link", titleKey: "label", maxItems: 12, fields: linkRow("Quick link") },
  { key: "brandName", label: "Company name", kind: "text" },
  { key: "description", label: "Company description", kind: "textarea" },
  { key: "readMoreLabel", label: "“Read more” button label", kind: "text" },
  { key: "readMoreHref", label: "“Read more” button link", kind: "url", allow: NAV, hint: "Empty = the original button that goes nowhere." },
  { key: "officeTitle", label: "International office title", kind: "text" },
  { key: "officeAddressLines", label: "International office address", kind: "strings", itemLabel: "Address line", maxItems: 8 },
  { key: "countriesHeading", label: "Countries column heading", kind: "text" },
  { key: "countryLinks", label: "Countries column links", kind: "rows", itemLabel: "Country link", titleKey: "label", maxItems: 30, fields: linkRow("Country") },
  { key: "usefulLinksHeading", label: "Useful links column heading", kind: "text" },
  { key: "usefulLinks", label: "Useful links", kind: "rows", itemLabel: "Useful link", titleKey: "label", maxItems: 30, fields: linkRow("Useful link") },
  { key: "contactHeading", label: "Contact column heading", kind: "text" },
  { key: "helplineLabel", label: "Helpline card label", kind: "text" },
  { key: "helplineValue", label: "Helpline phone numbers", kind: "text" },
  { key: "headOfficeLabel", label: "Head office card label", kind: "text" },
  { key: "headOfficeValue", label: "Head office address", kind: "text" },
  { key: "mailLabel", label: "Email card label", kind: "text" },
  { key: "mailValue", label: "Email address", kind: "text" },
  { key: "socialsHeading", label: "Socials column heading", kind: "text" },
  {
    key: "socials", label: "Social media links", kind: "rows", itemLabel: "Social link", titleKey: "label", maxItems: 12,
    fields: [
      { key: "label", label: "Name", kind: "text", hint: "Also the icon’s alt text." },
      { key: "icon", label: "Icon", kind: "image", size: size(36, 36) },
      { key: "href", label: "Profile URL", kind: "url", allow: ["https"], hint: "https:// link to the profile. Empty = this network is hidden from the footer." },
    ],
  },
  { key: "copyright", label: "Copyright text", kind: "text" },
  { key: "legalLinks", label: "Bottom links (policies)", kind: "rows", itemLabel: "Bottom link", titleKey: "label", maxItems: 12, fields: linkRow("Bottom link") },
];
