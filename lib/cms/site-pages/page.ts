import { publishedSections, type DbReader } from "@/lib/cms/homepage/page";
import type { HomeSection } from "@/lib/cms/homepage/content";
import { sitePage, sitePageSlug, sitePageTypes } from "@/lib/cms/site-pages/registry";
import { publicDataFailure } from "@/lib/cms/public-data";

/**
 * Published CMS sections of a Website Page, or null when the page has no published version (the
 * original built-in page is shown). A database error throws (lib/cms/public-data.ts) instead of showing the original page.
 */
export async function getPublishedSitePage(key: string, db?: DbReader): Promise<HomeSection[] | null> {
  const page = sitePage(key);
  if (!page) return null;
  try {
    const sections = await publishedSections(sitePageSlug(key), new Set(sitePageTypes(page)), db);
    return sections && sections.some((section) => section.visible) ? sections : null;
  } catch (error) {
    publicDataFailure(`getPublishedSitePage(${key})`, error);
  }
}

/** Data of the first visible published component of `type` on a Website Page (e.g. the blog posts). */
export async function getPublishedComponentData(key: string, type: string, db?: DbReader): Promise<Record<string, unknown> | null> {
  const sections = await getPublishedSitePage(key, db);
  return sections?.find((section) => section.type === type && section.visible)?.data ?? null;
}
