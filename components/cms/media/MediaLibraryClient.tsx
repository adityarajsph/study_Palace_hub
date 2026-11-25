"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { CMS_UPLOAD_ACCEPT_ALL, describeOptimization, formatBytes, uploadCmsMedia, type UploadProgress } from "@/components/cms/media/uploadMedia";

type MediaItem = { id: string; fileName: string; originalName: string | null; fileUrl: string; mimeType: string | null; fileSize: number | null; altText: string; caption: string | null; folder: string; createdAt: string | null; width?: number | null; height?: number | null; originalSize?: number | null; thumbUrl?: string | null };
const input = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100";
const message = async (response: Response) => (await response.json().catch(() => null))?.error?.message ?? `Request failed (${response.status})`;
const formatSize = (bytes: number | null) => formatBytes(bytes);
const dimensions = (item: MediaItem) => item.width && item.height ? `${item.width}×${item.height}` : "";

export default function MediaLibraryClient() {
  const { notify, confirm } = useAdminFeedback();
  const router = useRouter();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [query, setQuery] = useState("");
  // Existing uploads keep their module-specific logical folders; default to all of them.
  const [folder, setFolder] = useState("all");
  const [folders, setFolders] = useState<string[]>(["/"]);
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [form, setForm] = useState({ originalName: "", altText: "", caption: "", folder: "/" });
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadAlt, setUploadAlt] = useState("");
  const [uploadFolder, setUploadFolder] = useState("/");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [progress, setProgress] = useState<UploadProgress | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ q: query, type: "images", pageSize: "100" });
      if (folder !== "all") params.set("folder", folder);
      const response = await fetch(`/api/admin/media?${params}`, { cache: "no-store" });
      if (response.status === 401) { router.replace("/admin/login"); return; }
      if (!response.ok) throw new Error(await message(response));
      const payload = await response.json(); setItems(payload.data ?? []); setFolders(payload.folders?.length ? payload.folders : ["/"]);
    } catch (cause) { const text = cause instanceof Error ? cause.message : "Unable to load media"; setError(text); notify("error", text); }
    finally { setLoading(false); }
  }, [folder, notify, query, router]);
  useEffect(() => { const timer = setTimeout(() => void load(), query ? 200 : 0); return () => clearTimeout(timer); }, [load, query]);

  function edit(item: MediaItem) { setSelected(item); setForm({ originalName: item.originalName ?? item.fileName, altText: item.altText ?? "", caption: item.caption ?? "", folder: item.folder || "/" }); setNotice(""); }
  async function saveMetadata(event: React.FormEvent) {
    event.preventDefault(); if (!selected) return; setBusy(true); setError("");
    try { const response = await fetch(`/api/admin/media/${selected.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) }); if (!response.ok) throw new Error(await message(response)); setSelected(null); setNotice("Media details saved."); notify("success", "Media details saved."); await load(); }
    catch (cause) { const text = cause instanceof Error ? cause.message : "Unable to save media details"; setError(text); notify("error", text); }
    finally { setBusy(false); }
  }
  async function upload(event: React.FormEvent) {
    event.preventDefault(); if (!uploadFile) return; setBusy(true); setError(""); setNotice("");
    try { const body = new FormData(); body.set("file", uploadFile); body.set("altText", uploadAlt); body.set("folder", uploadFolder); const result = await uploadCmsMedia(body, setProgress); setUploadFile(null); setUploadAlt(""); setNotice(describeOptimization(result.optimization)); notify("success", "Media uploaded and registered successfully."); await load(); }
    catch (cause) { const text = cause instanceof Error ? cause.message : "Unable to upload image"; setError(text); notify("error", text); }
    finally { setBusy(false); setProgress(null); }
  }
  async function remove(item: MediaItem) {
    if (!await confirm({ title: "Delete media file?", message: `${item.originalName ?? item.fileName} can only be deleted if no page uses it.`, confirmLabel: "Delete media", danger: true })) return;
    setBusy(true); setError(""); setNotice("");
    try { const response = await fetch(`/api/admin/media/${item.id}`, { method: "DELETE" }); if (!response.ok) throw new Error(await message(response)); if (selected?.id === item.id) setSelected(null); setNotice("Media deleted."); notify("success", "Media deleted."); await load(); }
    catch (cause) { const text = cause instanceof Error ? cause.message : "Unable to delete media"; setError(text); notify("error", text); }
    finally { setBusy(false); }
  }
  async function copyUrl(item: MediaItem) { try { await navigator.clipboard.writeText(item.fileUrl); setNotice("Media URL copied."); } catch { setNotice(item.fileUrl); } }

  return <div className="mx-auto max-w-7xl"><div>
    <p className="mb-4 text-right text-xs font-semibold text-slate-500">{items.length} files shown</p>
    {error&&<div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}{notice&&<div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"><h2 className="font-bold text-slate-900">Upload image</h2><form onSubmit={(event)=>void upload(event)} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="text-sm font-medium">Image file<input required type="file" accept={CMS_UPLOAD_ACCEPT_ALL} className={`${input} mt-1`} onChange={(event)=>setUploadFile(event.target.files?.[0]??null)}/><span className="mt-1 block text-xs text-slate-500">JPG, PNG, WebP, AVIF, GIF, SVG or PDF (brochures). Maximum 10 MB. Images are optimised automatically.</span></label><label className="text-sm font-medium">Alternative text<input className={`${input} mt-1`} value={uploadAlt} onChange={(event)=>setUploadAlt(event.target.value)} maxLength={500}/></label><label className="text-sm font-medium">Folder<input className={`${input} mt-1`} value={uploadFolder} onChange={(event)=>setUploadFolder(event.target.value)} placeholder="/countries/russia/"/></label><div className="flex items-end"><button disabled={busy||!uploadFile} className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">{progress?(progress.phase==="uploading"?`Uploading ${progress.percent}%…`:"Optimising…"):busy?"Working…":"Upload image"}</button></div></form></section>
    <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]"><div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"><div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]"><label className="sr-only" htmlFor="media-search">Search media</label><input id="media-search" className={input} value={query} onChange={(event)=>setQuery(event.target.value)} placeholder="Search name, alt text or caption"/><label className="sr-only" htmlFor="media-folder">Filter folder</label><select id="media-folder" className={input} value={folder} onChange={(event)=>setFolder(event.target.value)}><option value="all">All folders</option>{folders.map((value)=><option value={value} key={value}>{value}</option>)}</select></div>
      {loading?<p className="py-14 text-center text-sm text-slate-500">Loading media…</p>:items.length?<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{items.map((item,index)=><article key={item.id} className={`overflow-hidden rounded-xl border ${selected?.id===item.id?"border-emerald-500 ring-2 ring-emerald-100":"border-slate-200"}`}><button type="button" onClick={()=>edit(item)} className="block w-full text-left">{item.mimeType==="application/pdf"?<span className="grid h-36 w-full place-items-center bg-slate-100 text-sm font-bold text-slate-500">PDF document</span>:<Image src={item.thumbUrl??item.fileUrl} alt={item.altText} width={360} height={240} unoptimized loading={index<8?"eager":"lazy"} className="h-36 w-full bg-slate-100 object-cover"/>}<span className="block truncate px-3 pt-2 text-sm font-semibold text-slate-800">{item.originalName??item.fileName}</span><span className="block px-3 pb-3 text-xs text-slate-500">{formatSize(item.fileSize)}{dimensions(item)?` · ${dimensions(item)}`:""} · {item.folder}</span></button><div className="flex border-t border-slate-100"><button type="button" onClick={()=>void copyUrl(item)} className="flex-1 px-2 py-2 text-xs font-semibold text-blue-700 hover:bg-slate-50">Copy URL</button><button type="button" onClick={()=>edit(item)} className="flex-1 border-l border-slate-100 px-2 py-2 text-xs font-semibold text-emerald-800 hover:bg-slate-50">Edit</button></div></article>)}</div>:<p className="rounded-xl border border-dashed border-slate-200 p-12 text-center text-sm text-slate-500">No images match this search. Upload the first image above.</p>}</div>
      <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><h2 className="font-bold text-slate-900">File details</h2>{selected?<form onSubmit={(event)=>void saveMetadata(event)} className="mt-4 space-y-3">{selected.mimeType==="application/pdf"?<a href={selected.fileUrl} target="_blank" rel="noopener noreferrer" className="grid h-32 w-full place-items-center rounded-xl bg-slate-100 text-sm font-semibold text-emerald-800 underline">Open PDF document</a>:<Image src={selected.fileUrl} alt={selected.altText} width={640} height={420} unoptimized className="max-h-52 w-full rounded-xl bg-slate-100 object-contain"/>}<label className="block text-sm font-medium">Display name<input required maxLength={255} className={`${input} mt-1`} value={form.originalName} onChange={(event)=>setForm((old)=>({...old,originalName:event.target.value}))}/></label><label className="block text-sm font-medium">Alternative text<textarea maxLength={500} rows={2} className={`${input} mt-1`} value={form.altText} onChange={(event)=>setForm((old)=>({...old,altText:event.target.value}))}/></label><label className="block text-sm font-medium">Caption<textarea maxLength={1000} rows={2} className={`${input} mt-1`} value={form.caption} onChange={(event)=>setForm((old)=>({...old,caption:event.target.value}))}/></label><label className="block text-sm font-medium">Folder<input className={`${input} mt-1`} value={form.folder} onChange={(event)=>setForm((old)=>({...old,folder:event.target.value}))}/></label>{selected.originalSize&&selected.fileSize&&selected.mimeType!=="application/pdf"?<p className="text-xs text-slate-500">{dimensions(selected)?`${dimensions(selected)} · `:""}{selected.originalSize>selected.fileSize?`Optimised: ${formatSize(selected.originalSize)} → ${formatSize(selected.fileSize)} (${Math.round((1-selected.fileSize/selected.originalSize)*1000)/10}% smaller)`:`${formatSize(selected.fileSize)} (kept as uploaded)`}</p>:null}<p className="break-all text-xs text-slate-500">{selected.fileUrl}</p><div className="flex gap-2"><button type="submit" disabled={busy} className="flex-1 rounded-xl bg-emerald-700 px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Save details</button><button type="button" disabled={busy} onClick={()=>void remove(selected)} className="rounded-xl border border-rose-200 px-3 py-2.5 text-sm font-semibold text-rose-700 disabled:opacity-50">Delete</button></div></form>:<p className="mt-3 text-sm leading-6 text-slate-500">Select an image to rename it, update alt text or caption, organize it, copy the URL or safely delete it when it is unused.</p>}</aside>
    </section>
  </div></div>;
}
