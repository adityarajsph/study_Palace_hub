"use client";

/**
 * Album categories: create, edit, show/hide, reorder and delete. Duplicate names and web addresses are rejected by the
 * server; a category that still holds albums can only be deleted after its albums are moved to another category.
 */
import { useEffect, useState, type FormEvent } from "react";

type Category = { id: string; name: string; slug: string; description: string; sortOrder: number; isVisible: boolean; albumCount: number; publishedCount: number };
type Draft = { name: string; slug: string; description: string; isVisible: boolean };

const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";
const button = "rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
const slugOf = (value: string) => value.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export default function GalleryCategoriesManager({ canManage }: { canManage: boolean }) {
  const [rows, setRows] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [createDraft, setCreateDraft] = useState<Draft>({ name: "", slug: "", description: "", isVisible: true });
  const [editing, setEditing] = useState<{ id: string; draft: Draft } | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; moveTo: string } | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const response = await fetch("/api/admin/gallery/categories", { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!active) return;
      if (!response.ok) setError(payload?.error?.message ?? "Categories could not be loaded.");
      else setRows(payload.data);
      setLoading(false);
    })();
    return () => { active = false; };
  }, [refresh]);

  async function request(url: string, init: RequestInit, success: string) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init.headers ?? {}) } });
      const payload = await response.json().catch(() => null);
      if (!response.ok) { setError(payload?.error?.message ?? "The change was not saved. Nothing changed."); return false; }
      setMessage(success);
      setRefresh((value) => value + 1);
      return true;
    } catch {
      setError("Could not reach the server. Nothing changed.");
      return false;
    } finally { setBusy(false); }
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    const ok = await request("/api/admin/gallery/categories", { method: "POST", body: JSON.stringify({ ...createDraft, sortOrder: rows.length + 1 }) }, `Category “${createDraft.name.trim()}” created.`);
    if (ok) setCreateDraft({ name: "", slug: "", description: "", isVisible: true });
  }

  async function saveEdit(id: string, draft: Draft, sortOrder: number) {
    const ok = await request(`/api/admin/gallery/categories/${id}`, { method: "PUT", body: JSON.stringify({ ...draft, sortOrder }) }, "Category saved.");
    if (ok) setEditing(null);
  }

  async function move(index: number, delta: number) {
    const next = [...rows];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    await request("/api/admin/gallery/categories/reorder", { method: "POST", body: JSON.stringify({ ids: next.map((row) => row.id) }) }, "Display order saved.");
  }

  async function confirmDelete(row: Category) {
    const target = deleting?.moveTo || undefined;
    const body = row.albumCount > 0 ? { moveTo: target ?? null } : {};
    const ok = await request(`/api/admin/gallery/categories/${row.id}`, { method: "DELETE", body: JSON.stringify(body) }, `Category “${row.name}” deleted.`);
    if (ok) setDeleting(null);
  }

  return (
    <div className="space-y-6">
      {(error || message) && <p role={error ? "alert" : "status"} className={`rounded-lg px-4 py-2.5 text-sm ${error ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-900"}`}>{error || message}</p>}

      {canManage && (
        <form onSubmit={create} aria-label="Create category" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-[1.2fr_1fr_1.6fr_auto] md:items-end">
          <label className="block text-xs font-semibold text-slate-700">Name
            <input required maxLength={120} value={createDraft.name} onChange={(event) => setCreateDraft((draft) => ({ ...draft, name: event.target.value, slug: draft.slug || slugOf(event.target.value) }))} className={`${field} mt-1`} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Web address
            <input required value={createDraft.slug} onChange={(event) => setCreateDraft((draft) => ({ ...draft, slug: slugOf(event.target.value) }))} className={`${field} mt-1`} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Short description (optional)
            <input maxLength={300} value={createDraft.description} onChange={(event) => setCreateDraft((draft) => ({ ...draft, description: event.target.value }))} className={`${field} mt-1`} />
          </label>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={createDraft.isVisible} onChange={(event) => setCreateDraft((draft) => ({ ...draft, isVisible: event.target.checked }))} /> Visible</label>
            <button type="submit" disabled={busy || !createDraft.name.trim() || !createDraft.slug} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">Add category</button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[860px] text-left text-sm">
          <caption className="sr-only">Image Gallery categories</caption>
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr><th scope="col" className="px-3 py-3">Order</th><th scope="col" className="px-3 py-3">Name</th><th scope="col" className="px-3 py-3">Web address</th><th scope="col" className="px-3 py-3">Albums</th><th scope="col" className="px-3 py-3">Visible</th><th scope="col" className="px-3 py-3">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && <tr><td colSpan={6} className="px-3 py-10 text-center text-slate-500">Loading categories…</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={6} className="px-3 py-10 text-center text-slate-500">No categories yet.</td></tr>}
            {!loading && rows.map((row, index) => {
              const isEditing = editing?.id === row.id;
              return (
                <tr key={row.id} className="align-top">
                  <td className="px-3 py-3 tabular-nums text-slate-600">{index + 1}</td>
                  <td className="px-3 py-3">
                    {isEditing && editing ? (
                      <div className="space-y-2">
                        <input aria-label="Category name" value={editing.draft.name} onChange={(event) => setEditing({ id: row.id, draft: { ...editing.draft, name: event.target.value } })} className={field} />
                        <input aria-label="Category description" value={editing.draft.description} onChange={(event) => setEditing({ id: row.id, draft: { ...editing.draft, description: event.target.value } })} className={field} placeholder="Short description (optional)" />
                        <input aria-label="Category web address" value={editing.draft.slug} onChange={(event) => setEditing({ id: row.id, draft: { ...editing.draft, slug: slugOf(event.target.value) } })} className={field} />
                        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={editing.draft.isVisible} onChange={(event) => setEditing({ id: row.id, draft: { ...editing.draft, isVisible: event.target.checked } })} /> Visible on the public Gallery</label>
                        <div className="flex gap-2">
                          <button type="button" className={button} disabled={busy} onClick={() => void saveEdit(row.id, editing.draft, row.sortOrder)}>Save</button>
                          <button type="button" className={button} onClick={() => setEditing(null)}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <div><p className="font-semibold text-slate-900">{row.name}</p>{row.description && <p className="text-xs text-slate-500">{row.description}</p>}</div>
                    )}
                  </td>
                  <td className="px-3 py-3 font-mono text-xs text-slate-600">{row.slug}</td>
                  <td className="px-3 py-3 text-slate-700">{row.albumCount} <span className="text-xs text-slate-500">({row.publishedCount} published)</span></td>
                  <td className="px-3 py-3">{row.isVisible ? <span className="text-emerald-800">Yes</span> : <span className="text-slate-500">Hidden</span>}</td>
                  <td className="px-3 py-3">
                    {canManage && !isEditing && (
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" className={button} disabled={busy || index === 0} onClick={() => void move(index, -1)} aria-label={`Move ${row.name} up`}>Up</button>
                        <button type="button" className={button} disabled={busy || index === rows.length - 1} onClick={() => void move(index, 1)} aria-label={`Move ${row.name} down`}>Down</button>
                        <button type="button" className={button} onClick={() => setEditing({ id: row.id, draft: { name: row.name, slug: row.slug, description: row.description, isVisible: row.isVisible } })}>Edit</button>
                        <button type="button" className={button} disabled={busy} onClick={() => void request(`/api/admin/gallery/categories/${row.id}`, { method: "PUT", body: JSON.stringify({ name: row.name, slug: row.slug, description: row.description, sortOrder: row.sortOrder, isVisible: !row.isVisible }) }, row.isVisible ? "Category hidden from the public Gallery." : "Category shown on the public Gallery.")}>{row.isVisible ? "Hide" : "Show"}</button>
                        {deleting?.id === row.id ? (
                          <div className="w-full space-y-2 rounded-lg bg-rose-50 p-2">
                            {row.albumCount > 0 && (
                              <label className="block text-xs font-semibold text-rose-900">Move its {row.albumCount} album{row.albumCount === 1 ? "" : "s"} to
                                <select aria-label="Move albums to" value={deleting.moveTo} onChange={(event) => setDeleting({ id: row.id, moveTo: event.target.value })} className={`${field} mt-1`}>
                                  <option value="">Choose a category…</option>
                                  {rows.filter((other) => other.id !== row.id).map((other) => <option key={other.id} value={other.id}>{other.name}</option>)}
                                </select>
                              </label>
                            )}
                            <div className="flex gap-2">
                              <button type="button" className={`${button} text-rose-700`} disabled={busy || (row.albumCount > 0 && !deleting.moveTo)} onClick={() => void confirmDelete(row)}>Confirm delete</button>
                              <button type="button" className={button} onClick={() => setDeleting(null)}>Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <button type="button" className={`${button} text-rose-700`} disabled={busy} onClick={() => setDeleting({ id: row.id, moveTo: "" })}>Delete</button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs leading-5 text-slate-500">Hidden categories are removed from the public filter and their albums are not shown. Categories with albums cannot be deleted until those albums are moved.</p>
    </div>
  );
}
