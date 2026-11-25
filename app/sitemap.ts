import type { MetadataRoute } from "next";
import { siteSitemapEntries } from "@/lib/seo/site-sitemap";

export const dynamic = "force-dynamic";

/**
 * /sitemap.xml — homepage, Website Pages, listing pages, active countries, and published country posts and university
 * pages (self-canonical only). Blog, Events and the Image Gallery have their own sitemaps (see robots.txt).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return siteSitemapEntries();
}
