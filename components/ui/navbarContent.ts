/**
 * Original Navbar content (pure data, client- and server-safe). Every key is also an optional prop
 * of components/ui/Navbar.tsx; the published Global Components › Navbar document overrides keys.
 * Values below are exactly what the hand-built Navbar showed, so the Navbar without CMS content is
 * unchanged. Icons are stored by name (NAV_ICON_OPTIONS) and mapped to lucide icons in NavDropdown.
 *
 * Not editable here on purpose: the country list in the Countries menu (it comes from the
 * Countries CMS), and the Login destination (/admin/login, fixed so the sign-in flow cannot be
 * re-pointed from content).
 */
export type NavbarMenu = "none" | "about" | "collections" | "countries" | "gallery";
export type NavbarIcon = "building" | "concierge" | "briefcase" | "handshake" | "newspaper" | "calendar" | "book" | "film" | "image" | "video";
export type NavbarLink = { label: string; href: string; menu: NavbarMenu; hidden?: boolean };
export type NavbarMenuItem = { label: string; href: string; icon: NavbarIcon; hidden?: boolean };

export const NAV_MENU_OPTIONS: ReadonlyArray<{ value: NavbarMenu; label: string }> = [
  { value: "none", label: "No dropdown (plain link)" },
  { value: "about", label: "About Us dropdown" },
  { value: "collections", label: "Collections dropdown" },
  { value: "countries", label: "Countries mega-menu" },
  { value: "gallery", label: "Gallery dropdown" },
];

export const NAV_ICON_OPTIONS: ReadonlyArray<{ value: NavbarIcon; label: string }> = [
  { value: "building", label: "Building" },
  { value: "concierge", label: "Service bell" },
  { value: "briefcase", label: "Briefcase" },
  { value: "handshake", label: "Handshake" },
  { value: "newspaper", label: "Newspaper" },
  { value: "calendar", label: "Calendar" },
  { value: "book", label: "Book" },
  { value: "film", label: "Film" },
  { value: "image", label: "Image" },
  { value: "video", label: "Video" },
];

/** The Login button always goes here (not editable). */
export const NAVBAR_LOGIN_HREF = "/admin/login";

export const NAVBAR_DEFAULTS = {
  logo: "/study_ph_logo.png",
  logoAlt: "Study Palace Hub",
  links: [
    { label: "Home", href: "/", menu: "none" },
    { label: "About Us", href: "/about-us", menu: "about" },
    { label: "Collections", href: "/collections", menu: "collections" },
    { label: "Countries", href: "/countries", menu: "countries" },
    { label: "Gallery", href: "/gallery", menu: "gallery" },
    { label: "Contact Us", href: "/contact-us", menu: "none" },
  ] as NavbarLink[],

  aboutImage: "/home/about-graduation.jpg",
  aboutImageAlt: "About Study Palace Hub",
  aboutItems: [
    { label: "Overview", href: "/about-us", icon: "building" },
    { label: "Our Services", href: "/about-us/services", icon: "concierge" },
    { label: "Career", href: "/about-us/career", icon: "briefcase" },
    { label: "Partner With Us", href: "/about-us/partner-with-us", icon: "handshake" },
  ] as NavbarMenuItem[],

  collectionsImage: "/home/about-graduation.jpg",
  collectionsImageAlt: "Collections",
  collectionsOverviewLabel: "Collections Overview",
  collectionsItems: [
    { label: "Blog", href: "/collections/blog", icon: "newspaper" },
    { label: "Upcoming Events", href: "/collections/upcoming-event", icon: "calendar" },
    { label: "Brochures", href: "/collections/brochures", icon: "book" },
    { label: "Web Stories", href: "/web-stories", icon: "film" },
  ] as NavbarMenuItem[],

  countriesImage: "/home/about-graduation.jpg",
  countriesImageAlt: "Study abroad",
  countriesStudyLabel: "Study Abroad",
  countriesMbbsLabel: "MBBS Abroad",
  countriesAllLabel: "See All Countries",
  countriesOverviewLabel: "All Countries",

  galleryImage: "/home/about-graduation.jpg",
  galleryImageAlt: "Gallery",
  galleryOverviewLabel: "Gallery Overview",
  galleryItems: [
    { label: "Images", href: "/gallery/images", icon: "image" },
    { label: "Videos", href: "/gallery/videos", icon: "video" },
  ] as NavbarMenuItem[],

  loginLabel: "Login",
  contactLabel: "Contact Us",
  contactHref: "/contact-us",
  contactHidden: false,
};

export type NavbarContent = typeof NAVBAR_DEFAULTS;
export type NavbarProps = Partial<NavbarContent>;

/** Props (possibly partial, from the CMS) merged over the original content. */
export function resolveNavbarContent(props: NavbarProps | null | undefined): NavbarContent {
  const content = { ...NAVBAR_DEFAULTS } as Record<string, unknown>;
  for (const [key, value] of Object.entries(props ?? {})) {
    if (!(key in NAVBAR_DEFAULTS) || value === undefined || value === null) continue;
    const original = (NAVBAR_DEFAULTS as Record<string, unknown>)[key];
    if (typeof original !== typeof value || Array.isArray(original) !== Array.isArray(value)) continue;
    // An emptied image or label falls back to the original rather than rendering nothing.
    if (typeof value === "string" && value.trim() === "" && /(?:logo|Image|Label)$/.test(key)) continue;
    content[key] = value;
  }
  return content as NavbarContent;
}
