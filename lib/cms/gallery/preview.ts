/** Client-safe Gallery listing types and render-time preview transformation. */
import type { HomeSection } from "@/lib/cms/homepage/content";

/** One album card of the listing (the shape GalleryGrid renders). */
export type GalleryCard = {
  year: string;
  slug: string;
  category: string;
  image: string;
  body: string;
  location: string;
  photos: never[];
  archived: false;
  /** Epoch milliseconds of the album date (newest/oldest sorting); 0 when undated. */
  sortValue: number;
};

export type LiveGallery = { albums: GalleryCard[]; categories: string[]; categoryOptions: Array<{ name: string; slug: string }> };

/** Sections with the live gallery data as render-time props. Only the gallery section the page already has is changed. Stored historical values (albums, categories, shared location) are overridden: the listing never shows them. */
export function withLiveGallery(sections: HomeSection[] | null, live: LiveGallery): HomeSection[] {
  return (sections ?? []).map((section) => section.type === "gallery-grid"
    ? { ...section, data: { ...section.data, __runtime: { ...(typeof section.data.__runtime === "object" ? section.data.__runtime as object : {}), albums: live.albums, categories: live.categories, categoryOptions: live.categoryOptions, location: undefined } } }
    : section);
}
