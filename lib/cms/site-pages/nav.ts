/**
 * Admin "Website pages" navigation in the SAME order as the public Navbar (components/ui/Navbar.tsx
 * NAV_LINKS + components/ui/NavDropdown.tsx ABOUT_ITEMS / COLLECTIONS_ITEMS / GALLERY_ITEMS; the
 * Collections overview is the "Collections Overview" item of the mobile menu). Home opens the existing
 * Main Page editor and Countries the existing country management; every other item opens its page in
 * the shared page editor. Pure data.
 */
import { sitePageEditorPath } from "@/lib/cms/site-pages/registry";

export type WebsiteNavLink = { label: string; href: string; route: string };
export type WebsiteNavItem = WebsiteNavLink | { label: string; route: string; children: WebsiteNavLink[] };

export const WEBSITE_PAGES_NAV: WebsiteNavItem[] = [
  { label: "Home", href: "/admin/dashboard/main-page", route: "/" },
  { label: "About Us", route: "/about-us", children: [
    { label: "Overview", href: sitePageEditorPath("about-us"), route: "/about-us" },
    { label: "Our Services", href: sitePageEditorPath("services"), route: "/about-us/services" },
    { label: "Career", href: sitePageEditorPath("career"), route: "/about-us/career" },
    { label: "Partner With Us", href: sitePageEditorPath("partner-with-us"), route: "/about-us/partner-with-us" },
  ] },
  { label: "Collections", route: "/collections", children: [
    { label: "Collections Overview", href: sitePageEditorPath("collections"), route: "/collections" },
    { label: "Blog", href: sitePageEditorPath("blog"), route: "/collections/blog" },
    { label: "Upcoming Events", href: sitePageEditorPath("upcoming-events"), route: "/collections/upcoming-event" },
    { label: "Brochures", href: sitePageEditorPath("brochures"), route: "/collections/brochures" },
    { label: "Web Stories", href: sitePageEditorPath("web-stories"), route: "/web-stories" },
  ] },
  { label: "Countries", href: "/admin/dashboard/countries", route: "/countries" },
  { label: "Gallery", route: "/gallery", children: [
    { label: "Images", href: sitePageEditorPath("gallery-images"), route: "/gallery/images" },
    { label: "Videos", href: sitePageEditorPath("gallery-videos"), route: "/gallery/videos" },
  ] },
  { label: "Contact Us", href: sitePageEditorPath("contact-us"), route: "/contact-us" },
  // Not in the public Navbar: the information pages linked from the footer.
  { label: "Legal & Information", route: "", children: [
    { label: "Privacy Policy", href: sitePageEditorPath("privacy-policy"), route: "/privacy-policy" },
    { label: "Refund Policy", href: sitePageEditorPath("refund-policy"), route: "/refund-policy" },
    { label: "Social Awareness", href: sitePageEditorPath("social-awareness"), route: "/social-awareness" },
  ] },
];
