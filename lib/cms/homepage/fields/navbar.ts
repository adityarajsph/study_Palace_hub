import type { HomeField, HomeLinkKind } from "@/lib/cms/homepage-fields";
import { NAV_ICON_OPTIONS, NAV_MENU_OPTIONS } from "@/components/ui/navbarContent";
import { size } from "@/lib/cms/image-guidance";

/**
 * Editable fields of components/ui/Navbar.tsx (keys = NAVBAR_DEFAULTS in components/ui/navbarContent.ts).
 * The Navbar is the shared site header (app/(site)/layout.tsx); it is stored separately and
 * published on its own (Global Components › Navbar). Links accept site paths or https:// only;
 * admin, API and build paths are refused by the API (app/api/admin/navbar/route.ts).
 * The country list comes from the Countries CMS and the Login destination is fixed.
 */
const NAV: HomeLinkKind[] = ["path", "https"];
const LINK_HINT = "Site path (/contact-us) or https:// link.";
const menuItems = (itemLabel: string): HomeField[] => [
  { key: "label", label: `${itemLabel} label`, kind: "text" },
  { key: "href", label: `${itemLabel} link`, kind: "url", allow: NAV, hint: LINK_HINT },
  { key: "icon", label: "Icon", kind: "select", options: NAV_ICON_OPTIONS },
  { key: "hidden", label: "Hide this link", kind: "boolean" },
];

export const FIELDS: HomeField[] = [
  { key: "logo", label: "Logo", kind: "image", altKey: "logoAlt", hint: "Empty = the original Study Palace Hub logo.", size: size(442, 92) },
  { key: "logoAlt", label: "Logo alt text", kind: "text" },
  {
    key: "links", label: "Navigation links", kind: "rows", itemLabel: "Navigation link", titleKey: "label", maxItems: 10,
    hint: "Shown left to right in this order. A link with a dropdown opens it; its link is that menu's overview page.",
    fields: [
      { key: "label", label: "Label", kind: "text" },
      { key: "href", label: "Destination", kind: "url", allow: NAV, hint: LINK_HINT },
      { key: "menu", label: "Dropdown", kind: "select", options: NAV_MENU_OPTIONS },
      { key: "hidden", label: "Hide this link", kind: "boolean" },
    ],
  },
  { key: "aboutImage", label: "About Us dropdown image", kind: "image", altKey: "aboutImageAlt" },
  { key: "aboutImageAlt", label: "About Us dropdown image alt text", kind: "text" },
  { key: "aboutItems", label: "About Us dropdown links", kind: "rows", itemLabel: "About Us link", titleKey: "label", maxItems: 8, fields: menuItems("Link") },
  { key: "collectionsImage", label: "Collections dropdown image", kind: "image", altKey: "collectionsImageAlt" },
  { key: "collectionsImageAlt", label: "Collections dropdown image alt text", kind: "text" },
  { key: "collectionsOverviewLabel", label: "Collections overview label (mobile menu)", kind: "text" },
  { key: "collectionsItems", label: "Collections dropdown links", kind: "rows", itemLabel: "Collections link", titleKey: "label", maxItems: 8, fields: menuItems("Link") },
  { key: "countriesImage", label: "Countries mega-menu image", kind: "image", altKey: "countriesImageAlt" },
  { key: "countriesImageAlt", label: "Countries mega-menu image alt text", kind: "text" },
  { key: "countriesStudyLabel", label: "Countries mega-menu first tab label", kind: "text" },
  { key: "countriesMbbsLabel", label: "Countries mega-menu second tab label", kind: "text" },
  { key: "countriesAllLabel", label: "“See all countries” button label", kind: "text" },
  { key: "countriesOverviewLabel", label: "All countries label (mobile menu)", kind: "text", hint: "The countries themselves come from Countries management." },
  { key: "galleryImage", label: "Gallery dropdown image", kind: "image", altKey: "galleryImageAlt" },
  { key: "galleryImageAlt", label: "Gallery dropdown image alt text", kind: "text" },
  { key: "galleryOverviewLabel", label: "Gallery overview label (mobile menu)", kind: "text" },
  { key: "galleryItems", label: "Gallery dropdown links", kind: "rows", itemLabel: "Gallery link", titleKey: "label", maxItems: 8, fields: menuItems("Link") },
  { key: "loginLabel", label: "Login button label", kind: "text", hint: "The Login button always opens the admin sign-in page." },
  { key: "contactLabel", label: "Contact button label", kind: "text" },
  { key: "contactHref", label: "Contact button destination", kind: "url", allow: NAV, hint: LINK_HINT },
  { key: "contactHidden", label: "Hide the Contact button", kind: "boolean" },
];
