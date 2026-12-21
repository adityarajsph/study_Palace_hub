import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsPages, cmsSections } from "@/drizzle/schema";
import { FOOTER_SLUG, HOMEPAGE_SLUG, NAVBAR_SLUG, propsFromData, type HomeSection } from "@/lib/cms/homepage/content";
import { FOOTER_COMPONENT, HOME_COMPONENT_TYPES, NAVBAR_COMPONENT } from "@/lib/cms/homepage/registry";
import { FOOTER_DEFAULTS } from "@/components/ui/footerContent";
import { NAVBAR_DEFAULTS, type NavbarProps } from "@/components/ui/navbarContent";
import { publicDataFailure } from "@/lib/cms/public-data";

/**
 * Main Page CMS documents, each one `cms_pages` row (content_type "page", no country or university):
 * the homepage (slug `__homepage`), the shared site footer (slug `__footer`) and navbar (`__navbar`). Drafts are
 * `cms_page_versions` snapshots `{ status, sections }`; publishing writes the ordered component
 * instances to `cms_sections` (lib/cms/homepage/store.ts). Until a version is published (or after
 * unpublishing), the public site shows the original built-in homepage / footer.
 */
/**
 * A handle that can run reads: the pooled client, or a write transaction. Reads made while a transaction is open must
 * use that transaction: a second pooled connection requested while the first is held can exhaust the pool (5
 * connections) and stall every request in the process, including admin session checks.
 */
export type DbReader = Pick<ReturnType<typeof getDb>, "select">;

export async function findCmsDocument(db: DbReader, slug: string) {
  const [page] = await db.select().from(cmsPages)
    .where(and(eq(cmsPages.slug, slug), eq(cmsPages.contentType, "page"), isNull(cmsPages.universityId), isNull(cmsPages.countryId)))
    .limit(1);
  return page ?? null;
}

export const findHomepage = (db: Pick<ReturnType<typeof getDb>, "select">) => findCmsDocument(db, HOMEPAGE_SLUG);

/** Published sections of a Main Page CMS document (only the given component types), or null. Throws on database errors. */
export async function publishedSections(slug: string, types: ReadonlySet<string>, db: DbReader = getDb()): Promise<HomeSection[] | null> {
  const page = await findCmsDocument(db, slug);
  if (!page || page.status !== "published") return null;
  const rows = await db.select().from(cmsSections).where(eq(cmsSections.pageId, page.id)).orderBy(asc(cmsSections.sortOrder), asc(cmsSections.id));
  return rows
    .filter((row) => types.has(row.sectionType))
    .map((row) => ({ id: row.id, type: row.sectionType, visible: row.isVisible, data: row.content }));
}

/** Null means no visible published homepage. Database failures must not impersonate that state. */
export async function getPublishedHomepage(): Promise<HomeSection[] | null> {
  try {
    const sections = await publishedSections(HOMEPAGE_SLUG, HOME_COMPONENT_TYPES);
    return sections && sections.some((section) => section.visible) ? sections : null;
  } catch (error) {
    // Never return old built-in content during an outage; the log line carries the cause, never query parameters.
    publicDataFailure("getPublishedHomepage", error);
  }
}

/**
 * Props for the shared Footer from the published CMS footer, or null (the original footer is
 * shown). Never throws, so a database problem can never break a public page.
 */
export async function getPublishedFooterProps(): Promise<Record<string, unknown> | null> {
  try {
    const sections = await publishedSections(FOOTER_SLUG, new Set([FOOTER_COMPONENT.type]));
    const footer = sections?.find((section) => section.visible);
    if (!footer) return null;
    // Empty images resolve to the original footer images (social icons by `_origin`).
    return propsFromData(FOOTER_COMPONENT.fields, footer.data, FOOTER_DEFAULTS);
  } catch (error) {
    console.error("getPublishedFooterProps failed", error instanceof Error ? error.message : "Unknown error");
    return null;
  }
}

/**
 * Props for the shared Navbar from the published CMS navbar, or null (the original navbar is
 * shown). Never throws, so a database problem can never break a public page.
 */
export async function getPublishedNavbarProps(): Promise<NavbarProps | null> {
  try {
    const sections = await publishedSections(NAVBAR_SLUG, new Set([NAVBAR_COMPONENT.type]));
    const navbar = sections?.find((section) => section.visible);
    if (!navbar) return null;
    return propsFromData(NAVBAR_COMPONENT.fields, navbar.data, NAVBAR_DEFAULTS) as NavbarProps;
  } catch (error) {
    console.error("getPublishedNavbarProps failed", error instanceof Error ? error.message : "Unknown error");
    return null;
  }
}
