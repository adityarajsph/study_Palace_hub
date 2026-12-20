"use client";

/**
 * Replace Image: swaps the photograph in one component slot for a new one (uploaded now or chosen from the Media
 * Library). The administrator sets ALT text and caption before applying. The slot keeps its position and the
 * component keeps its layout. The previous file is never deleted: it stays in the Media Library.
 */
import { useState } from "react";
import { uploadCmsMedia, CMS_UPLOAD_ACCEPT_IMAGES, type UploadProgress } from "@/components/cms/media/uploadMedia";
import { altFromName, photoFromMedia, type MediaRecord } from "@/components/cms/gallery/galleryPhotoSources";
import type { GalleryPhoto } from "@/lib/cms/gallery/model";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import ImageSizeHint from "@/components/cms/media/ImageSizeHint";

type LibraryRow = MediaRecord & { originalName: string | null; fileName: string; altText: string };

const btn = "rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40";
/** Confirm action: its own colours (combining it with btn left both bg-white and text-white, so it read as blank). */
const primaryBtn = "rounded-md border border-emerald-700 bg-emerald-700 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40";
const field = "w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";

export default function GalleryReplaceImage({ folder, current, onReplace, label = "Replace image" }: {
  folder: string;
  current: GalleryPhoto | null;
  onReplace: (photo: GalleryPhoto) => void;
  label?: string;
}) {
  const { notify } = useAdminFeedback();
  const [open, setOpen] = useState(false);
  const [candidate, setCandidate] = useState<GalleryPhoto | null>(null);
  const [library, setLibrary] = useState<LibraryRow[] | null>(null);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function reset() { setOpen(false); setCandidate(null); setLibrary(null); setError(""); setProgress(null); }

  async function upload(file: File) {
    setBusy(true); setError(""); setCandidate(null);
    try {
      if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
      const form = new FormData();
      form.set("file", file);
      form.set("folder", folder);
      form.set("altText", altFromName(file.name));
      form.set("caption", "");
      form.set("usage", "gallery");
      const result = await uploadCmsMedia(form, setProgress);
      setCandidate(photoFromMedia(result.data as unknown as MediaRecord, altFromName(file.name)));
      notify("success", "Replacement image uploaded successfully. Review the details before applying it.");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "The upload failed. The current image is unchanged.";
      setError(message); notify("error", message);
    } finally { setBusy(false); setProgress(null); }
  }

  async function openLibrary() {
    setError("");
    try {
      const response = await fetch("/api/admin/media?type=images&pageSize=40", { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "The Media Library could not be opened.");
      setLibrary(payload.data as LibraryRow[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The Media Library could not be opened.");
    }
  }

  if (!open) {
    return <button type="button" className={btn} onClick={() => setOpen(true)}>{label}</button>;
  }

  return (
    <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/40 p-2" aria-label="Replace image">
      <p className="text-[11px] text-slate-600">The new photograph takes this position. The previous file stays in the Media Library.</p>
      <div className="flex flex-wrap gap-1.5">
        <label className={`${btn} cursor-pointer`}>
          Upload new photograph
          <input type="file" accept={CMS_UPLOAD_ACCEPT_IMAGES} className="sr-only" disabled={busy}
            onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void upload(file); }} />
        </label>
        <button type="button" className={btn} onClick={() => void openLibrary()} disabled={busy}>Choose from Media Library</button>
        <button type="button" className={btn} onClick={reset}>Cancel</button>
      </div>
      {busy && <p className="text-[11px] text-slate-600" role="status">{progress?.phase === "processing" ? "Optimising the image…" : `Uploading ${progress?.percent ?? 0}%`}</p>}
      {error && <p className="text-[11px] text-rose-700" role="alert">{error}</p>}

      {library && !candidate && (
        <ul className="grid max-h-48 grid-cols-4 gap-1.5 overflow-y-auto" aria-label="Media Library images">
          {library.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => setCandidate(photoFromMedia(item, item.altText || undefined))} className="block w-full rounded border border-slate-200 p-0.5 hover:border-emerald-600" aria-label={`Use ${item.originalName || item.fileName}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- Media Library thumbnail */}
                <img src={item.thumbUrl || item.fileUrl} alt="" loading="lazy" className="aspect-square w-full rounded object-cover" />
              </button>
            </li>
          ))}
          {library.length === 0 && <li className="col-span-4 text-[11px] text-slate-500">No images in the Media Library.</li>}
        </ul>
      )}

      {candidate && (
        <div className="space-y-2">
          <ImageSizeHint src={candidate.url} />
          <div className="flex gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- candidate thumbnail */}
            <img src={candidate.thumbUrl || candidate.url} alt="" className="h-16 w-16 flex-none rounded object-cover" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-700">ALT text
                <input value={candidate.alt} maxLength={300} onChange={(event) => setCandidate({ ...candidate, alt: event.target.value })} className={`${field} mt-0.5`} />
              </label>
              <label className="block text-[11px] font-semibold text-slate-700">Caption
                <input value={candidate.caption} maxLength={300} onChange={(event) => setCandidate({ ...candidate, caption: event.target.value })} className={`${field} mt-0.5`} />
              </label>
            </div>
          </div>
          <div className="flex gap-1.5">
            <button type="button" className={primaryBtn} onClick={() => { onReplace(candidate); reset(); }}>
              {current ? "Use this photograph" : "Add to this slot"}
            </button>
            <button type="button" className={btn} onClick={() => setCandidate(null)}>Choose another</button>
          </div>
        </div>
      )}
    </div>
  );
}
