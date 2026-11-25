import { publishedSections } from "@/lib/cms/homepage/page";
import type { HomeSection } from "@/lib/cms/homepage/content";
import { sitePage, sitePageSlug, sitePageTypes } from "@/lib/cms/site-pages/registry";

/**
 * Published CMS sections of a Website Page, or null when the page has no published version (the
 * original built-in page is shown). Never throws: a database problem falls back to the original page.
 */
export async function getPublishedSitePage(key: string): Promise<HomeSection[] | null> {
  const page = sitePage(key);
  if (!page) return null;
  try {
    const sections = await publishedSections(sitePageSlug(key), new Set(sitePageTypes(page)));
    return sections && sections.some((section) => section.visible) ? sections : null;
  } catch (error) {
    console.error("getPublishedSitePage failed", key, error instanceof Error ? error.message : "Unknown error");
    return null;
  }
}

/** Data of the first visible published component of `type` on a Website Page (e.g. the blog posts). */
export async function getPublishedComponentData(key: string, type: string): Promise<Record<string, unknown> | null> {
  const sections = await getPublishedSitePage(key);
  return sections?.find((section) => section.type === type && section.visible)?.data ?? null;
}
