/**
 * Turns Media Library records (uploaded now or chosen from the library) into album photographs. The thumbnail comes
 * from the optimiser output stored with the media row, so the grid never loads full-size files by default.
 */
import type { GalleryPhoto } from "@/lib/cms/gallery/model";

export type MediaRecord = {
  id: string;
  fileUrl: string;
  fileName?: string;
  originalName?: string | null;
  altText?: string | null;
  width?: number | null;
  height?: number | null;
  thumbUrl?: string | null;
  optimization?: { thumbUrl?: string | null } | null;
};

export const newPhotoId = () => crypto.randomUUID();

/** Readable default ALT text from a file name (the administrator edits it before or after adding the photo). */
export function altFromName(name: string) {
  return name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim().slice(0, 300);
}

/** A new album photograph that references a Media Library record. */
export function photoFromMedia(media: MediaRecord, alt?: string, caption = ""): GalleryPhoto {
  const thumb = media.thumbUrl || media.optimization?.thumbUrl || media.fileUrl;
  return {
    id: newPhotoId(),
    mediaId: media.id,
    url: media.fileUrl,
    thumbUrl: thumb,
    alt: (alt ?? altFromName(media.originalName || media.fileName || "")).slice(0, 300),
    caption: caption.slice(0, 300),
    decorative: false,
    width: media.width ?? null,
    height: media.height ?? null,
  };
}

/**
 * Adds Media Library files to the album photograph collection. A file that the album already holds is reused (its
 * existing photograph and ALT text are kept), so no second entry or copy is created. Returns the album and the album
 * photograph id for each input, in input order.
 */
export function addMediaToAlbumPhotos<T extends { photos: GalleryPhoto[] }>(album: T, media: Array<MediaRecord & { altText?: string | null }>): { album: T; photoIds: string[] } {
  const photos = [...album.photos];
  const ids: string[] = [];
  for (const item of media) {
    const existing = photos.find((photo) => photo.mediaId === item.id);
    if (existing) { ids.push(existing.id); continue; }
    const photo = photoFromMedia(item, item.altText || undefined);
    photos.push(photo);
    ids.push(photo.id);
  }
  return { album: { ...album, photos }, photoIds: ids };
}

/** Appends ids to a component's ordered photo list. Existing order is kept; an id already present is not added twice. */
export function appendPhotoIds(current: unknown, added: string[]): string[] {
  const base = Array.isArray(current) ? (current as string[]).filter((id) => typeof id === "string") : [];
  const next = [...base];
  for (const id of added) if (!next.includes(id)) next.push(id);
  return next;
}
