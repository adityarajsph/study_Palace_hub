"use client";

/**
 * Listing Page Designer preview for the Blog page: renders the draft listing sections with the published Blog CMS
 * articles merged in exactly like /collections/blog (lib/cms/blogs/listing.ts), so the designer shows the cards
 * visitors will see. The merge happens at render time only (`__runtime`); nothing is copied into the draft.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { HomeSection } from "@/lib/cms/homepage/content";
import { blogPostsFromRows, type BlogPostRecord } from "@/lib/cms/site-pages/blog";
import { composeListing, type ListingSettings } from "@/lib/cms/blogs/listing";

export default function BlogListingPreview({ sections, render }: { sections: HomeSection[]; render: (sections: HomeSection[]) => ReactNode }) {
  const [published, setPublished] = useState<{ cards: BlogPostRecord[]; suppressed: string[] } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/blogs/listing", { cache: "no-store" }).then((response) => response.ok ? response.json() : null)
      .then((payload) => { if (alive && payload?.data) setPublished({ cards: payload.data.cards, suppressed: payload.data.suppressed }); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const merged = useMemo(() => !published ? sections : sections.map((section) => section.type !== "blogs-grid" ? section : {
    ...section, data: { ...section.data, __runtime: { posts: composeListing(blogPostsFromRows(section.data.posts), published.cards, published.suppressed, section.data as ListingSettings) } },
  }), [sections, published]);
  return <>{render(merged)}</>;
}
