/**
 * Public Gallery listing data: published albums and visible categories, shaped for the existing listing design
 * (components/images/GalleryGrid.tsx). Injected at render time (`__runtime`) so a Website Pages version of the
 * listing never stores or shows album data of its own.
 */
import "server-only";
import type { GalleryCard, LiveGallery } from "@/lib/cms/gallery/preview";
export { withLiveGallery, type GalleryCard, type LiveGallery } from "@/lib/cms/gallery/preview";
import { listPublicAlbums, listPublicCategories, type PublicAlbum } from "@/lib/cms/gallery/store";

export function toGalleryCard(album: PublicAlbum): GalleryCard {
  return {
    year: album.title,
    slug: album.slug,
    category: album.categoryName,
    image: album.coverUrl,
    body: album.shortDescription,
    location: album.location,
    photos: [],
    archived: false,
    sortValue: album.dateValue,
  };
}

/** Published albums (in visible categories, default order) and the visible category names in display order. */
export async function liveGallery(): Promise<LiveGallery> {
  const [albums, categories] = await Promise.all([listPublicAlbums(), listPublicCategories()]);
  return {
    albums: albums.map(toGalleryCard),
    categories: categories.map((category) => category.name),
    categoryOptions: categories.map((category) => ({ name: category.name, slug: category.slug })),
  };
}

