import type { MetadataRoute } from "next";
import { publishedAlbumEntries } from "@/lib/cms/gallery/store";
import { siteOrigin } from "@/lib/cms/blogs/seo";
import { ambiguousRootSlugs } from "@/lib/cms/root-slugs/registry";
import { publicPathFor } from "@/lib/cms/root-slugs/rules";

export const dynamic = "force-dynamic";

/**
 * /gallery/images/sitemap.xml — the Gallery listing and every PUBLISHED album in a visible category that is indexable.
 * Drafts, archived albums, hidden categories and noindex albums are never listed. Albums are listed at their root URL
 * `/{slug}` (or their previous address while the slug is shared with another record).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const [albums, ambiguous] = await Promise.all([publishedAlbumEntries(), ambiguousRootSlugs()]);
  const entries: MetadataRoute.Sitemap = [{ url: `${origin}/gallery/images`, changeFrequency: "weekly", priority: 0.6 }];
  for (const album of albums) {
    entries.push({ url: `${origin}${publicPathFor("gallery-album", album.slug, ambiguous)}`, lastModified: album.updatedAt, changeFrequency: "monthly", priority: 0.5 });
  }
  return entries;
}
