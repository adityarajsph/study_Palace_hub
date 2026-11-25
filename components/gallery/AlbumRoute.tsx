/**
 * One published Gallery album, rendered exactly as the former app/(site)/gallery/images/[slug]/page.tsx did. Shared by
 * the root URL `/{slug}` and the legacy `/gallery/images/{slug}` route. `path` is the address it is served at.
 * Drafts, archived albums and albums in hidden categories return null (the caller shows 404).
 */
import type { Metadata } from "next";
import AlbumRenderer, { type RenderAlbum } from "@/components/gallery/AlbumRenderer";
import JsonLd from "@/components/seo/JsonLd";
import { getPublicAlbum, listPublicAlbums, publicEventLink, relatedAlbums, type PublicAlbum } from "@/lib/cms/gallery/store";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function loadAlbum(slug: string): Promise<PublicAlbum | null> {
  if (!SLUG.test(slug) || slug.length > 160) return null;
  return getPublicAlbum(slug);
}

export async function albumMetadata(slug: string, path: string): Promise<Metadata> {
  const album = await loadAlbum(slug);
  if (!album) return { title: "Album not found | Study Palace Hub", robots: { index: false, follow: false } };
  const seo = album.seo;
  const title = seo.metaTitle || `${album.title} | Gallery | Study Palace Hub`;
  const description = seo.metaDescription || album.shortDescription || `Photographs from ${album.title}, a Study Palace Hub ${album.categoryName} album.`;
  const noindex = seo.robots === "noindex";
  return {
    title,
    description,
    alternates: { canonical: seo.canonical || path },
    robots: noindex ? { index: false, follow: true } : { index: true, follow: true },
    openGraph: { title, description, url: path, images: seo.ogImage ? [seo.ogImage] : album.coverUrl ? [album.coverUrl] : [] },
  };
}

export async function renderAlbum(slug: string, path: string): Promise<React.ReactNode | null> {
  const album = await loadAlbum(slug);
  if (!album) return null;

  const [all, eventLink] = await Promise.all([listPublicAlbums(), publicEventLink(album.record.eventId)]);
  const relatedConfig = album.record.components.find((component) => component.type === "related-albums")?.data;
  const related = relatedAlbums(all, album, {
    max: Math.min(6, Math.max(1, Number(relatedConfig?.max ?? 3))),
    sameCategory: relatedConfig?.sameCategory === true,
  });

  const view: RenderAlbum = {
    title: album.title,
    categoryName: album.categoryName,
    dateLabel: album.dateLabel,
    location: album.location,
    shortDescription: album.shortDescription,
    photoCount: album.photoCount,
    photos: album.record.photos.map((photo) => ({ id: photo.id, url: photo.url, thumbUrl: photo.thumbUrl, alt: photo.alt, caption: photo.caption, decorative: photo.decorative, width: photo.width, height: photo.height })),
    coverPhotoId: album.record.coverPhotoId,
    components: album.record.components,
    related: related.map((item) => ({ slug: item.slug, title: item.title, coverUrl: item.coverUrl, coverAlt: item.coverAlt, categoryName: item.categoryName, dateLabel: item.dateLabel, photoCount: item.photoCount })),
  };

  const structured = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: album.title,
    description: album.shortDescription || undefined,
    url: path,
    ...(album.coverUrl ? { image: album.coverUrl } : {}),
    isPartOf: { "@type": "WebPage", name: "Gallery — Images", url: "/gallery/images" },
  };

  return (
    <div className="flex flex-col bg-white">
      <JsonLd id="gallery-album-jsonld" data={structured} />

      <AlbumRenderer album={view} mode="public" topBar={{ title: album.title, eventLink }} />
    </div>
  );
}
