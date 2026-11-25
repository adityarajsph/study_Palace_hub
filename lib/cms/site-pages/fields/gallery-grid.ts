import type { HomeField } from "@/lib/cms/homepage-fields";

/**
 * Presentation settings of components/images/GalleryGrid.tsx that the Website Pages editor may change.
 * Album data (titles, categories, cover and photos, locations, publication) is managed only in the Image Gallery CMS
 * (Admin › Gallery · Images); the listing receives it at render time. Older stored album rows are not rendered.
 */
export const FIELDS: HomeField[] = [
  { key: "allTabLabel", label: "\"Show all\" tab label", kind: "text", hint: "First filter tab; shows every published album." },
  { key: "viewGalleryLabel", label: "Album button text", kind: "text" },
  { key: "emptyMessage", label: "Empty category message (desktop)", kind: "text" },
  { key: "emptyMessageMobile", label: "Empty category message (mobile)", kind: "text" },
  // Historical album data from before the Gallery CMS: kept as stored so saving this section never deletes it, never shown,
  // and never rendered (the listing takes albums, categories and locations from the Gallery CMS only).
  { key: "albums", label: "Historical album rows", kind: "legacy" },
  { key: "categories", label: "Historical category tabs", kind: "legacy" },
  { key: "location", label: "Historical shared location", kind: "legacy" },
];
