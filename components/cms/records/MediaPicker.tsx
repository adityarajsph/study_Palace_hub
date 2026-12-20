"use client";

import { useId, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import OptionalImage from "@/components/ui/OptionalImage";
import { ImagePlus, X } from "lucide-react";
import { CMS_UPLOAD_ACCEPT_IMAGES, describeOptimization, inferImageUsage, uploadCmsMedia, type UploadProgress } from "@/components/cms/media/uploadMedia";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import ImageSizeHint from "@/components/cms/media/ImageSizeHint";
import type { ImageSizeGuide } from "@/lib/cms/image-guidance";

type MediaItem = { id: string; fileName: string; fileUrl: string; altText: string; thumbUrl?: string | null; width?: number | null; height?: number | null };
const button = "inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-emerald-500 hover:bg-emerald-50";

/** `recommended` is the destination field's recommended pixel size (lib/cms/image-guidance.ts), shown to the editor.
 * `usage` picks the optimiser's size profile (logo, flag, hero, card, …); by default it is guessed from the label. */
export default function MediaPicker({ label, value, onChange, required = false, folder = "/", usage, validationError, recommended }: { recommended?: ImageSizeGuide; label: string; value: string; onChange: (url: string) => void; required?: boolean; folder?: string; usage?: string; validationError?: string }) {
  const { notify } = useAdminFeedback();
  const validationId = useId();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [uploadNotice, setUploadNotice] = useState("");
  async function showLibrary() {
    setOpen(true); setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/media?type=images&pageSize=100", { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to load Media Library");
      setRows(payload?.data ?? []);
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Unable to load Media Library"; setError(message); notify("error", message); }
    finally { setLoading(false); }
  }
  async function uploadImage(file: File) {
    setUploading(true); setError(""); setUploadNotice("");
    try {
      const form = new FormData();
      form.set("file", file); form.set("folder", folder); form.set("altText", file.name); form.set("caption", "");
      form.set("usage", usage ?? inferImageUsage(label));
      const result = await uploadCmsMedia(form, setProgress);
      onChange(result.data.fileUrl);
      setUploadNotice(describeOptimization(result.optimization));
      notify("success", "Image uploaded successfully.");
      setOpen(false);
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Unable to upload image"; setError(message); notify("error", message); }
    finally { setUploading(false); setProgress(null); }
  }
  return <div className="min-w-0">
    <div className="flex min-w-0 items-center justify-between gap-3"><label className="min-w-0 text-sm font-semibold text-slate-700">{label}{required && <span className="text-rose-600"> *</span>}</label><button type="button" onClick={showLibrary} className={`${button} shrink-0`}><ImagePlus size={15} />Choose image</button></div>
    <input aria-label={label} aria-invalid={Boolean(validationError)} aria-describedby={validationError ? validationId : undefined} required={required} value={value} onChange={(event) => onChange(event.target.value)} placeholder="Choose an image from the Media Library" className={`mt-2 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 ${validationError ? "!border-rose-500 focus:!border-rose-600" : ""}`} />
    <ImageSizeHint src={value} recommended={recommended} />
    {validationError && <p id={validationId} className="mt-1 text-[11px] text-rose-700">{validationError}</p>}
    {uploadNotice && <p role="status" className="mt-2 text-xs text-emerald-800">{uploadNotice}</p>}
    {value && <div className="mt-3 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5"><OptionalImage src={value} alt="Selected image" width={76} height={52} unoptimized className="h-13 w-19 rounded-lg object-cover" /><span className="min-w-0 flex-1 truncate text-xs text-slate-500">{value}</span><button type="button" onClick={() => onChange("")} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700" aria-label="Remove selected image"><X size={16} /></button></div>}
    {open && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-3" role="dialog" aria-modal="true" aria-label="Choose an image"><section className="max-h-[88dvh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6"><header className="flex items-center justify-between"><div><h2 className="text-lg font-bold">Choose an image</h2><p className="mt-1 text-sm text-slate-500">Select an image already stored in the Media Library.</p>{recommended && <p className="mt-1 text-xs font-semibold text-slate-700">This field needs: {recommended.height ? `${recommended.width} × ${recommended.height} px` : `${recommended.width} px wide (any height)`}</p>}{recommended?.storedMax && <p className="mt-0.5 text-xs text-slate-500">Stored at up to {recommended.storedMax} px on the longest side; a larger upload is reduced automatically.</p>}</div><button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button></header>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">New uploads are saved in this university’s folder.</p><label className={`cursor-pointer rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 ${uploading ? "pointer-events-none opacity-60" : ""}`}>{progress ? (progress.phase === "uploading" ? `Uploading ${progress.percent}%…` : "Optimising…") : uploading ? "Uploading…" : "Upload image"}<input type="file" accept={CMS_UPLOAD_ACCEPT_IMAGES} disabled={uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadImage(file); event.target.value = ""; }} className="sr-only" /></label></div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {loading ? <p className="py-12 text-center text-sm text-slate-500">Loading images…</p> : <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{rows.map((item) => <button type="button" key={item.id} onClick={() => { onChange(item.fileUrl); setOpen(false); }} className="overflow-hidden rounded-xl border border-slate-200 text-left hover:border-emerald-500 hover:shadow-sm"><Image src={item.thumbUrl ?? item.fileUrl} alt={item.altText || item.fileName} width={420} height={280} unoptimized loading="lazy" className="h-32 w-full object-cover" /><span className="block truncate px-3 pt-2 text-xs font-medium">{item.fileName}</span><span className="block px-3 pb-2 text-[11px] text-slate-500">{item.width && item.height ? `${item.width} × ${item.height} px` : "Size unknown"}</span></button>)}</div>}
      {!loading && !error && rows.length === 0 && <div className="py-10 text-center"><p className="text-sm text-slate-600">No images yet.</p><Link href="/admin/dashboard/media" className="mt-3 inline-block text-sm font-semibold text-emerald-800 underline">Open Media Library to upload</Link></div>}
    </section></div>}
  </div>;
}
