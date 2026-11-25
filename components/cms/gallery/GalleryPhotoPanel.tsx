"use client";

/**
 * Album photograph collection: every photograph the album holds, with its ALT text, caption, cover and order. It is shown
 * under Album Details, not above every component. Adding here only extends the album collection; the components choose
 * their own photographs from it. Removing a photograph here removes its references only (the file stays in the Media Library).
 */
import { useRef, useState } from "react";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { CMS_UPLOAD_ACCEPT_IMAGES } from "@/components/cms/media/uploadMedia";
import { uploadGalleryImages, albumFolder, type UploadEntry } from "@/components/cms/gallery/galleryUpload";
import type { GalleryAlbumRecord, GalleryPhoto } from "@/lib/cms/gallery/model";

export { albumFolder };

const btn = "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
const input = "w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";

export default function GalleryPhotoPanel({ album, folder, onChange, onOpenPicker, onNotify }: {
  album: GalleryAlbumRecord;
  folder: string;
  onChange: (changer: (current: GalleryAlbumRecord) => GalleryAlbumRecord) => void;
  onOpenPicker: () => void;
  onNotify: (text: string) => void;
}) {
  const { confirm } = useAdminFeedback();
  const [uploads, setUploads] = useState<UploadEntry[]>([]);
  const cancelled = useRef({ current: false });
  const fileInput = useRef<HTMLInputElement | null>(null);
  const running = uploads.some((item) => item.status === "uploading" || item.status === "queued");

  const patchUpload = (key: string, patch: Partial<UploadEntry>) => setUploads((items) => items.map((item) => item.key === key ? { ...item, ...patch } : item));

  function upload(files: File[]) {
    if (files.length === 0) return;
    cancelled.current = { current: false };
    const entries = files.map((file) => ({ key: crypto.randomUUID(), name: file.name, status: "queued" as const, percent: 0, error: "" }));
    setUploads((current) => [...current, ...entries]);
    // Each file is added to the album as soon as it is registered, so a later failure keeps the earlier photographs.
    void uploadGalleryImages(files, folder, {
      onUpdate: (key, patch) => patchUpload(key, patch),
      onPhoto: (photo: GalleryPhoto) => onChange((current) => ({ ...current, photos: [...current.photos, photo], coverPhotoId: current.coverPhotoId || photo.id })),
    }, () => cancelled.current.current).then(() => onNotify("Upload finished. Check each file's status above."));
  }

  function patchPhoto(id: string, patch: Partial<GalleryPhoto>) {
    onChange((current) => ({ ...current, photos: current.photos.map((photo) => photo.id === id ? { ...photo, ...patch } : photo) }));
  }
  function movePhoto(id: string, delta: number) {
    onChange((current) => {
      const index = current.photos.findIndex((photo) => photo.id === id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= current.photos.length) return current;
      const next = [...current.photos];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, photos: next };
    });
  }
  async function removePhoto(photo: GalleryPhoto) {
    if (!await confirm({ title: "Remove photograph from album?", message: "Components that show it will no longer show it. The file stays in the Media Library.", confirmLabel: "Remove photograph", danger: true })) return;
    onChange((current) => ({
      ...current,
      photos: current.photos.filter((item) => item.id !== photo.id),
      coverPhotoId: current.coverPhotoId === photo.id ? "" : current.coverPhotoId,
      components: current.components.map((component) => ({
        ...component,
        data: Object.fromEntries(Object.entries(component.data).map(([key, value]) => [key,
          key === "photoIds" && Array.isArray(value) ? value.filter((id) => id !== photo.id)
          : key === "photoId" && value === photo.id ? "" : value])),
      })),
    }));
  }

  return (
    <section aria-label="Album photographs" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-700">Album photographs ({album.photos.length})</p>
        <div className="flex gap-1.5">
          <button type="button" className={btn} onClick={onOpenPicker}>Add from Media Library</button>
          <button type="button" className={btn} onClick={() => fileInput.current?.click()}>Upload</button>
          <input ref={fileInput} type="file" multiple accept={CMS_UPLOAD_ACCEPT_IMAGES} className="sr-only" aria-label="Choose photographs to add to the album"
            onChange={(event) => { const files = Array.from(event.target.files ?? []); event.target.value = ""; upload(files); }} />
        </div>
      </div>
      <p className="text-[11px] text-slate-500">Photographs added here join the album collection. Components choose from this collection in their own settings.</p>
      {running && <button type="button" className="text-[11px] font-semibold text-slate-600 underline" onClick={() => { cancelled.current.current = true; }}>Cancel uploads still waiting</button>}
      {uploads.length > 0 && (
        <ul aria-label="Album upload progress" className="space-y-1 text-xs">
          {uploads.map((item) => (
            <li key={item.key} className="flex items-center gap-2 rounded-md bg-slate-50 px-2 py-1">
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              <span className={item.status === "failed" ? "text-rose-700" : item.status === "done" ? "text-emerald-800" : "text-slate-600"}>
                {item.status === "uploading" ? `${item.percent}%` : item.status === "queued" ? "Waiting" : item.status === "done" ? "Added" : item.error || "Failed"}
              </span>
            </li>
          ))}
        </ul>
      )}
      {album.photos.length === 0 && <p className="text-xs text-slate-500">No photographs yet.</p>}
      <ol className="space-y-2">
        {album.photos.map((photo, index) => (
          <li key={photo.id} className="flex gap-2 rounded-xl border border-slate-200 bg-white p-2">
            <div className="h-14 w-14 flex-none overflow-hidden rounded-md bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element -- CMS media thumbnail */}
              <img src={photo.thumbUrl || photo.url} alt="" loading="lazy" className="h-full w-full object-cover" />
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-700">ALT text
                <input value={photo.alt} onChange={(event) => patchPhoto(photo.id, { alt: event.target.value })} maxLength={300} disabled={photo.decorative} className={`${input} mt-0.5`} />
              </label>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <label className="flex items-center gap-1"><input type="checkbox" checked={photo.decorative} onChange={(event) => patchPhoto(photo.id, { decorative: event.target.checked })} /> Decorative</label>
                <button type="button" className={btn} disabled={album.coverPhotoId === photo.id} onClick={() => onChange((current) => ({ ...current, coverPhotoId: photo.id }))}>{album.coverPhotoId === photo.id ? "Cover ✓" : "Set cover"}</button>
                <button type="button" className={btn} disabled={index === 0} onClick={() => movePhoto(photo.id, -1)} aria-label="Move photograph earlier">↑</button>
                <button type="button" className={btn} disabled={index === album.photos.length - 1} onClick={() => movePhoto(photo.id, 1)} aria-label="Move photograph later">↓</button>
                <button type="button" className={`${btn} text-rose-700`} onClick={() => removePhoto(photo)}>Remove from album</button>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
