"use client";

/**
 * Media Library picker for the Gallery builder. Multiple selection (checkbox on every photograph, selected count,
 * select all visible, clear), search and folder filter. Single mode (Cover Image and Single Image) selects one.
 * Chosen items keep the order in which they were selected; the caller appends them, so nothing already added is replaced.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";

export type PickerItem = { id: string; fileName: string; originalName: string | null; fileUrl: string; thumbUrl: string | null; altText: string; width: number | null; height: number | null; folder: string };

const PAGE = 48;
const btn = "inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40";
const btnPrimary = "inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-40";

export default function GalleryMediaPicker({ open, multiple, title, alreadyInAlbum, onClose, onAdd }: {
  open: boolean;
  multiple: boolean;
  title: string;
  /** Media ids already in this album (shown as a badge; they can still be chosen, which reuses the album entry). */
  alreadyInAlbum: Set<string>;
  onClose: () => void;
  onAdd: (items: PickerItem[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("");
  const [folders, setFolders] = useState<string[]>([]);
  const [items, setItems] = useState<PickerItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const known = useRef(new Map<string, PickerItem>());
  const searchTimer = useRef<number | null>(null);
  const [debouncedQuery, setDebouncedQuery] = useState("");

  // Search is debounced; changing it resets the list to the first page.
  useEffect(() => {
    if (searchTimer.current !== null) window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(() => { setDebouncedQuery(query.trim()); setPage(1); }, 250);
    return () => { if (searchTimer.current !== null) window.clearTimeout(searchTimer.current); };
  }, [query]);

  // Reset the selection each time the picker opens.
  useEffect(() => {
    if (!open) return;
    // Opening the picker starts a fresh selection; this is the intended reset point.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelected([]);
    setQuery("");
    setDebouncedQuery("");
    setPage(1);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const params = new URLSearchParams({ type: "images", pageSize: String(PAGE), page: String(page) });
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (folder) params.set("folder", folder);
    fetch(`/api/admin/media?${params.toString()}`, { cache: "no-store" }).then(async (response) => {
      const payload = await response.json().catch(() => null);
      if (!active) return;
      if (!response.ok) { setError(payload?.error?.message ?? "The Media Library could not be loaded."); return; }
      setError("");
      const rows = (payload.data as PickerItem[]).map((row) => ({ ...row, thumbUrl: row.thumbUrl ?? null }));
      for (const row of rows) known.current.set(row.id, row);
      setItems((current) => page === 1 ? rows : [...current, ...rows.filter((row) => !current.some((item) => item.id === row.id))]);
      setTotal(payload.pagination?.total ?? rows.length);
      if (Array.isArray(payload.folders)) setFolders(payload.folders as string[]);
    }).catch(() => { if (active) setError("Could not reach the server. Try again."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, page, debouncedQuery, folder]);

  const visibleIds = useMemo(() => items.map((item) => item.id), [items]);
  if (!open) return null;

  const toggle = (id: string) => {
    if (!multiple) { setSelected([id]); return; }
    setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  };
  const add = () => {
    const chosen = selected.map((id) => known.current.get(id)).filter((item): item is PickerItem => Boolean(item));
    onAdd(chosen);
  };
  const count = selected.length;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 p-3" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[.14em] text-emerald-700">Media Library</p>
            <h2 className="truncate text-base font-bold text-slate-900">{title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close picker" className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={18} /></button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2.5">
          <label className="flex min-w-[12rem] flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 focus-within:border-emerald-600 focus-within:bg-white">
            <Search size={14} className="text-slate-400" /><span className="sr-only">Search images</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search images" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">Folder
            <select value={folder} onChange={(event) => { setFolder(event.target.value); setPage(1); }} className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm">
              <option value="">All folders</option>
              {folders.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {error && <p role="alert" className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
          {!loading && items.length === 0 && !error && <p className="py-10 text-center text-sm text-slate-500">No images match these filters.</p>}
          <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5" aria-label="Images">
            {items.map((item) => {
              const isSelected = selected.includes(item.id);
              const order = selected.indexOf(item.id) + 1;
              return (
                <li key={item.id}>
                  <label className={`relative block cursor-pointer overflow-hidden rounded-lg border-2 bg-slate-50 ${isSelected ? "border-emerald-600 ring-2 ring-emerald-200" : "border-transparent hover:border-slate-300"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- Media Library thumbnail */}
                    <img src={item.thumbUrl || item.fileUrl} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                    <input type="checkbox" className="absolute left-1.5 top-1.5 h-4 w-4 accent-emerald-700" checked={isSelected} onChange={() => toggle(item.id)} aria-label={`Select ${item.originalName || item.fileName}`} />
                    {isSelected && multiple && <span className="absolute right-1.5 top-1.5 rounded-full bg-emerald-700 px-1.5 text-[11px] font-bold text-white">{order}</span>}
                    {alreadyInAlbum.has(item.id) && <span className="absolute bottom-1 left-1 rounded bg-white/90 px-1 text-[10px] font-semibold text-slate-600">In album</span>}
                    {isSelected && !multiple && <Check size={18} className="absolute right-1.5 top-1.5 rounded-full bg-emerald-700 p-0.5 text-white" aria-hidden />}
                    <span className="block truncate px-1.5 py-1 text-[11px] text-slate-600">{item.originalName || item.fileName}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          {items.length < total && (
            <div className="mt-4 text-center">
              <button type="button" disabled={loading} onClick={() => setPage((value) => value + 1)} className={btn}>{loading ? "Loading…" : `Load more (${total - items.length} more)`}</button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-sm font-semibold text-slate-700" aria-live="polite">{count} image{count === 1 ? "" : "s"} selected</p>
          <div className="flex flex-wrap items-center gap-2">
            {multiple && <button type="button" className={btn} onClick={() => setSelected((current) => [...current, ...visibleIds.filter((id) => !current.includes(id))])} disabled={visibleIds.length === 0}>Select all visible</button>}
            {multiple && <button type="button" className={btn} onClick={() => setSelected([])} disabled={count === 0}>Clear selection</button>}
            <button type="button" className={btn} onClick={onClose}>Cancel</button>
            <button type="button" className={btnPrimary} disabled={count === 0} onClick={add}>
              {multiple ? `Add ${count} image${count === 1 ? "" : "s"}` : "Use image"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
