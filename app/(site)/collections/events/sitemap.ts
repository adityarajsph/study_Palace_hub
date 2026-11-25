import type { MetadataRoute } from "next";
import { listPublishedEvents } from "@/lib/cms/events/store";
import { siteOrigin } from "@/lib/cms/blogs/seo";
import { ambiguousRootSlugs } from "@/lib/cms/root-slugs/registry";
import { publicPathFor } from "@/lib/cms/root-slugs/rules";

export const dynamic = "force-dynamic";

/**
 * /collections/events/sitemap.xml — the events listing and every PUBLISHED, indexable Event (robots index on).
 * Drafts, scheduled, archived, cancelled-and-noindex events are never listed. Each event is listed at its root URL
 * `/{slug}` (or its previous address while its slug is shared with another record).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const [events, ambiguous] = await Promise.all([listPublishedEvents(), ambiguousRootSlugs()]);
  const entries: MetadataRoute.Sitemap = [{ url: `${origin}/collections/events`, changeFrequency: "daily", priority: 0.7 }];
  for (const item of events) {
    if (item.event.seo.robotsIndex === false) continue;
    entries.push({ url: `${origin}${publicPathFor("event", item.slug, ambiguous)}`, lastModified: item.publishedAt ?? undefined, changeFrequency: "weekly", priority: 0.6 });
  }
  return entries;
}
