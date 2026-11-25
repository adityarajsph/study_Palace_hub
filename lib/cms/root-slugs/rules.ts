/**
 * Root-level ("/{slug}") public URL rules shared by the resolver, every CMS slug check and the audit scripts.
 *
 * Dependency-free on purpose: `scripts/audit-root-slugs.mjs` loads this file directly with Node type stripping.
 * Keep it free of imports and of syntax that type stripping cannot erase (no enums, no namespaces).
 */

/** Content types that can own a root-level slug. */
export const ROOT_SLUG_TYPES = ["university", "country", "country-post", "blog", "event", "gallery-album"] as const;
export type RootSlugType = (typeof ROOT_SLUG_TYPES)[number];

export const ROOT_SLUG_TYPE_LABELS: Record<RootSlugType, string> = {
  university: "University",
  country: "Country",
  "country-post": "Country post",
  blog: "Blog article",
  event: "Event",
  "gallery-album": "Gallery album",
};

/** Lower-case words separated by single hyphens: the format every existing CMS module already stores. */
export const ROOT_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** The shortest column that stores a slug (cms_blog_posts, cms_events, cms_gallery_albums) is varchar(160). */
export const ROOT_SLUG_MAX_LENGTH = 160;

/**
 * First path segments that individual content must never claim. Covers every static route folder in `app/`
 * (public, auth, admin, API), every top-level entry in `public/`, framework/metadata files, the listing routes and
 * common technical paths. `scripts/test-root-slugs.mjs` fails if a new top-level route or public entry is missing.
 */
export const RESERVED_ROOT_SLUGS: ReadonlySet<string> = new Set([
  // app/ route folders and route groups' static segments
  "about-us", "collections", "contact-us", "countries", "gallery", "mbbs-abroad", "posts", "privacy-policy",
  "refund-policy", "social-awareness", "universities", "web-stories", "login", "signup", "admin", "api",
  // public/ top-level entries
  "blog", "home", "svg", "unused", "uploads",
  // listing / category words that must stay category routes
  "events", "event", "upcoming-event", "brochures", "images", "videos", "university", "country", "pages", "page",
  "author", "authors", "category", "categories", "tag", "tags", "search", "news", "feed", "rss",
  // framework, metadata and infrastructure paths
  "_next", "next", "static", "assets", "media", "public", "storage", "sitemap", "sitemap-xml", "robots", "robots-txt",
  "favicon", "favicon-ico", "manifest", "icon", "apple-icon", "opengraph-image", "twitter-image", "not-found",
  "error", "404", "500", "health", "healthz", "status", "preview", "draft", "drafts", "new", "edit",
  // authentication and administration words
  "auth", "logout", "signin", "sign-in", "sign-up", "register", "account", "dashboard", "cms", "wp-admin",
  "index", "www",
]);

/** Why a slug cannot be a root URL, or null when its format and reservation status allow it. */
export function rootSlugProblem(slug: string): string | null {
  if (!slug) return "A URL slug is required.";
  if (slug.length > ROOT_SLUG_MAX_LENGTH) return `The URL slug must be at most ${ROOT_SLUG_MAX_LENGTH} characters.`;
  if (!ROOT_SLUG_PATTERN.test(slug)) return "Use lower-case letters, numbers and single hyphens only (for example kazan-federal-university).";
  if (RESERVED_ROOT_SLUGS.has(slug)) return `“${slug}” is reserved for a website section or system address and cannot be used as a page URL.`;
  return null;
}

/** Site-relative canonical path of a root-level slug (no trailing slash: the site's existing URL convention). */
export const rootPath = (slug: string) => `/${slug}`;

/** Suggested slug from a title (used only for new content; never applied to existing records automatically). */
export function suggestRootSlug(title: string): string {
  return title.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, ROOT_SLUG_MAX_LENGTH).replace(/-+$/, "");
}

/** Pre-migration addresses of each content type. They permanently redirect to rootPath(slug) once that is verified. */
export const legacyUniversityPath = (slug: string) => `/universities/${slug}`;
export const legacyCountryPath = (slug: string) => `/countries/${slug}`;
export const legacyCountryPostPath = (slug: string) => `/mbbs-abroad/${slug}`;
export const legacyEventPath = (slug: string) => `/collections/events/${slug}`;
export const legacyAlbumPath = (slug: string) => `/gallery/images/${slug}`;

/**
 * Public address of a record for generated links: the root URL, unless its slug is shared with another record
 * (`ambiguous`, from registry.ambiguousRootSlugs) — then the pre-migration address that still renders it.
 */
export function publicPathFor(type: RootSlugType, slug: string, ambiguous?: ReadonlySet<string>): string {
  if (!ambiguous?.has(slug)) return rootPath(slug);
  switch (type) {
    case "university": return legacyUniversityPath(slug);
    case "country": return legacyCountryPath(slug);
    case "country-post": return legacyCountryPostPath(slug);
    case "blog": return `/collections/blog/${slug}`;
    case "event": return legacyEventPath(slug);
    case "gallery-album": return legacyAlbumPath(slug);
  }
}
