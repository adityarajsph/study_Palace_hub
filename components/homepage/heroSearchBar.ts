import { SEARCH_BAR_DEFAULTS } from "@/components/ui/searchbar";

/**
 * The homepage hero's search bar has no search handler, so its quick-link chips did nothing. Chips
 * whose destination is clear link to existing pages; "Courses" and "Nearby Counsellor" have no
 * single matching page and stay as they were (an admin can set them in Main Page).
 * The shared SearchBar defaults (used by the search section, where chips run a search) are unchanged.
 */
export const HERO_SEARCH_BAR_DEFAULTS = {
  ...SEARCH_BAR_DEFAULTS,
  tags: SEARCH_BAR_DEFAULTS.tags.map((tag) => ({ ...tag, href: tag.label === "Services" ? "/about-us/services" : tag.label === "Contact Us" ? "/contact-us" : tag.href })),
  compact: true,
};

/**
 * Class of the search bar shown inside the hero (HeroBanner's `children` slot, below the hero content, in normal
 * flow). `hero-search` is a marker class only (no styles), for locating the bar.
 */
export const HERO_SEARCH_CLASS = "hero-search relative z-20 mx-auto max-w-224.25 rounded-xl";
