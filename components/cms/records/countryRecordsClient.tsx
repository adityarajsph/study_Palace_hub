"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import RootUrlPanel from "@/components/cms/RootUrlPanel";

type CountryRow = {
  id: string; name: string; slug: string; countryCode: string | null; flag: string | null;
  description: string | null; shortDescription: string | null; featuredImage: string | null;
  isActive: boolean; sortOrder: number; seoTitle: string | null; seoDescription: string | null;
  createdAt: string; updatedAt: string; universityCount: number;
};
type CountryForm = Omit<CountryRow, "id" | "createdAt" | "updatedAt" | "universityCount">;
const blankCountry: CountryForm = {
  name: "", slug: "", countryCode: "", flag: "", description: "", shortDescription: "",
  featuredImage: "", isActive: true, sortOrder: 1, seoTitle: "", seoDescription: "",
};
const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100";
const buttonClass = "rounded-xl px-3.5 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const errorMessage = async (response: Response) => (await response.json().catch(() => null))?.error?.message ?? `Request failed (${response.status})`;

export default function CountryRecordsClient() {
  const { notify, confirm } = useAdminFeedback();
  const [rows, setRows] = useState<CountryRow[]>([]);
  const [stats, setStats] = useState({ total: 0, active: 0, inactive: 0 });
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("order");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<CountryForm>(blankCountry);
  const [selected, setSelected] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const pageSize = 25;

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ q: query, status, sort, page: String(page), pageSize: String(pageSize) });
      const response = await fetch(`/api/admin/countries?${params}`, { cache: "no-store" });
      if (response.status === 401) { window.location.assign("/admin/login"); return; }
      if (!response.ok) throw new Error(await errorMessage(response));
      const payload = await response.json();
      setRows(payload.data ?? []); setStats(payload.stats ?? { total: 0, active: 0, inactive: 0 });
      setTotal(payload.pagination?.total ?? 0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load countries");
    } finally { setLoading(false); }
  }, [page, query, sort, status]);
  useEffect(() => { const timer = setTimeout(() => void load(), query ? 250 : 0); return () => clearTimeout(timer); }, [load, query]);

  function startCreate() { setSelected(null); setForm({ ...blankCountry, sortOrder: total + 1 }); setEditorOpen(true); setError(""); }
  function startEdit(row: CountryRow) {
    setSelected(row.id);
    setForm({
      name: row.name, slug: row.slug, countryCode: row.countryCode ?? "", flag: row.flag ?? "",
      description: row.description ?? "", shortDescription: row.shortDescription ?? "", featuredImage: row.featuredImage ?? "",
      isActive: row.isActive, sortOrder: row.sortOrder, seoTitle: row.seoTitle ?? "", seoDescription: row.seoDescription ?? "",
    });
    setEditorOpen(true); setError("");
  }
  function setField<K extends keyof CountryForm>(key: K, value: CountryForm[K]) { setForm((current) => ({ ...current, [key]: value })); }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const response = await fetch(selected ? `/api/admin/countries/${selected}` : "/api/admin/countries", {
        method: selected ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      });
      if (response.status === 401) { window.location.assign("/admin/login"); return; }
      if (!response.ok) throw new Error(await errorMessage(response));
      setEditorOpen(false); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save country"); }
    finally { setSaving(false); }
  }
  async function update(row: CountryRow, body: CountryForm, endpoint = `/api/admin/countries/${row.id}`, method = "PATCH") {
    setError("");
    try {
      const response = await fetch(endpoint, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (response.status === 401) { window.location.assign("/admin/login"); return false; }
      if (!response.ok) throw new Error(await errorMessage(response));
      await load(); return true;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Action failed"); return false; }
  }
  async function remove(row: CountryRow) {
    const dependentMessage = row.universityCount > 0 ? ` It currently has ${row.universityCount} universities; reassign or delete those first.` : "";
    if (!await confirm({ title: `Delete ${row.name}?`, message: `${dependentMessage.trim()} This cannot be undone.`, confirmLabel: "Delete country", danger: true })) return;
    try {
      const response = await fetch(`/api/admin/countries/${row.id}`, { method: "DELETE" });
      if (response.status === 401) { window.location.assign("/admin/login"); return; }
      if (!response.ok) throw new Error(await errorMessage(response));
      await load();
      notify("success", `${row.name} was deleted.`);
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Unable to delete country"; setError(message); notify("error", message); }
  }

  return <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-7 lg:px-10">
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div><div className="mb-2 text-xs font-semibold text-slate-400"><Link href="/admin/dashboard" className="hover:text-emerald-700">CMS</Link> / Countries</div><h1 className="text-2xl font-bold text-slate-900">Countries</h1><p className="mt-1 text-sm text-slate-500">Manage country pages and their university relationships.</p></div>
        <div className="flex gap-2"><Link href="/admin/dashboard/universities" className={`${buttonClass} border border-slate-200 bg-white text-slate-700`}>Manage Universities</Link><button onClick={startCreate} className={`${buttonClass} bg-emerald-700 text-white hover:bg-emerald-800`}>+ Create Country</button></div>
      </div>
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[['Total countries', stats.total, 'bg-white'], ['Active', stats.active, 'bg-emerald-50'], ['Inactive', stats.inactive, 'bg-amber-50']].map(([label, value, color]) => <div key={String(label)} className={`rounded-2xl border border-slate-100 ${color} p-4`}><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{value}</p></div>)}
      </div>
      {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
      {editorOpen && <form onSubmit={save} className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">{selected ? "Edit country" : "Create country"}</h2><button type="button" onClick={() => setEditorOpen(false)} className="text-sm text-slate-500">Close</button></div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm font-medium text-slate-700">Country name<input required className={`${inputClass} mt-1`} value={form.name} onChange={(e) => { const name=e.target.value; setForm((current)=>({...current,name,...(!selected && !current.slug ? {slug:slugify(name)} : {})})); }} /></label>
          <label className="text-sm font-medium text-slate-700">URL slug<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" className={`${inputClass} mt-1`} value={form.slug} onChange={(e)=>setField("slug", e.target.value)} /><RootUrlPanel type="country" id={selected} slug={form.slug} savedSlug={rows.find((row)=>row.id===selected)?.slug ?? null} published={Boolean(rows.find((row)=>row.id===selected)?.isActive)} className="mt-2" /></label>
          <label className="text-sm font-medium text-slate-700">Country code<input maxLength={2} className={`${inputClass} mt-1`} placeholder="RU" value={form.countryCode ?? ""} onChange={(e)=>setField("countryCode",e.target.value.toUpperCase())} /></label>
          <label className="text-sm font-medium text-slate-700">Flag image URL<input className={`${inputClass} mt-1`} placeholder="https://flagcdn.com/w320/ru.png" value={form.flag ?? ""} onChange={(e)=>setField("flag",e.target.value)} /></label>
          <label className="text-sm font-medium text-slate-700">Featured image<input className={`${inputClass} mt-1`} placeholder="/countries/russia/hero.webp" value={form.featuredImage ?? ""} onChange={(e)=>setField("featuredImage",e.target.value)} /></label>
          <label className="text-sm font-medium text-slate-700">Display order<input required type="number" min={1} className={`${inputClass} mt-1`} value={form.sortOrder} onChange={(e)=>setField("sortOrder",Number(e.target.value))} /></label>
          <label className="text-sm font-medium text-slate-700 md:col-span-2 lg:col-span-3">Short description<textarea rows={2} className={`${inputClass} mt-1`} value={form.shortDescription ?? ""} onChange={(e)=>setField("shortDescription",e.target.value)} /></label>
          <label className="text-sm font-medium text-slate-700 md:col-span-2 lg:col-span-3">Description<textarea rows={4} className={`${inputClass} mt-1`} value={form.description ?? ""} onChange={(e)=>setField("description",e.target.value)} /></label>
          <label className="text-sm font-medium text-slate-700">SEO title<input className={`${inputClass} mt-1`} value={form.seoTitle ?? ""} onChange={(e)=>setField("seoTitle",e.target.value)} /></label>
          <label className="text-sm font-medium text-slate-700 md:col-span-2">SEO description<textarea rows={2} className={`${inputClass} mt-1`} value={form.seoDescription ?? ""} onChange={(e)=>setField("seoDescription",e.target.value)} /></label>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={form.isActive} onChange={(e)=>setField("isActive",e.target.checked)} /> Active and publicly visible</label>
        </div>
        <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={()=>setEditorOpen(false)} className={`${buttonClass} border border-slate-200 text-slate-600`}>Cancel</button><button disabled={saving} className={`${buttonClass} bg-emerald-700 text-white`}>{saving ? "Saving…" : "Save country"}</button></div>
      </form>}
      <div className="mb-4 flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-3">
        <input aria-label="Search countries" placeholder="Search by country or slug…" value={query} onChange={(e)=>{setQuery(e.target.value);setPage(1);}} className={`${inputClass} min-w-56 flex-1`} />
        <select aria-label="Filter country status" value={status} onChange={(e)=>{setStatus(e.target.value);setPage(1);}} className={`${inputClass} w-auto min-w-36`}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
        <select aria-label="Sort countries" value={sort} onChange={(e)=>{setSort(e.target.value);setPage(1);}} className={`${inputClass} w-auto min-w-40`}><option value="order">Display order</option><option value="name">Name</option><option value="universities">University count</option><option value="updated">Recently updated</option><option value="newest">Recently created</option></select>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[1000px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Country</th><th className="px-4 py-3">Slug</th><th className="px-4 py-3">Code</th><th className="px-4 py-3">Universities</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Last updated</th><th className="px-4 py-3">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{loading ? <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">Loading countries…</td></tr> : rows.length === 0 ? <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">No countries found. Create a country or adjust the filters.</td></tr> : rows.map((row)=><tr key={row.id} className="hover:bg-slate-50/70">
            <td className="px-4 py-3"><div className="flex items-center gap-3">{row.flag?.startsWith("http") || row.flag?.startsWith("/") ? <img src={row.flag} alt="" className="h-7 w-10 rounded border border-slate-200 object-cover" /> : <span className="grid h-7 w-10 place-items-center rounded bg-slate-100">{row.countryCode ?? "—"}</span>}<span className="font-semibold text-slate-900">{row.name}</span></div></td>
            <td className="px-4 py-3 font-mono text-xs text-slate-500">{row.slug}</td><td className="px-4 py-3 text-slate-600">{row.countryCode ?? "—"}</td><td className="px-4 py-3 text-slate-600">{row.universityCount}</td>
            <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{row.isActive ? "Active" : "Inactive"}</span></td>
            <td className="px-4 py-3 text-xs text-slate-500">{new Date(row.updatedAt).toLocaleDateString()}</td>
            <td className="px-4 py-3"><div className="flex flex-wrap gap-1.5"><button onClick={()=>startEdit(row)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50">Edit</button><button onClick={()=>void update(row,{...form,name:row.name,slug:row.slug,countryCode:row.countryCode??"",flag:row.flag??"",description:row.description??"",shortDescription:row.shortDescription??"",featuredImage:row.featuredImage??"",isActive:!row.isActive,sortOrder:row.sortOrder,seoTitle:row.seoTitle??"",seoDescription:row.seoDescription??""})} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold">{row.isActive ? "Deactivate" : "Activate"}</button><button onClick={()=>void update(row,{name:row.name,slug:row.slug,countryCode:row.countryCode??"",flag:row.flag??"",description:row.description??"",shortDescription:row.shortDescription??"",featuredImage:row.featuredImage??"",isActive:row.isActive,sortOrder:row.sortOrder,seoTitle:row.seoTitle??"",seoDescription:row.seoDescription??""},`/api/admin/countries/${row.id}/top`,"POST")} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold">Move to Top</button><Link href={`/countries/${row.slug}`} target="_blank" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold">View</Link><Link href={`/admin/dashboard/universities?countryId=${row.id}`} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold">Universities</Link><button disabled={row.universityCount>0} title={row.universityCount>0?"Reassign or delete universities first":"Delete country"} onClick={()=>void remove(row)} className="rounded-lg border border-rose-100 px-2.5 py-1.5 text-xs font-semibold text-rose-700 disabled:opacity-40">Delete</button></div></td>
          </tr>)}</tbody></table>
      </div>
      <div className="mt-4 flex items-center justify-between text-sm text-slate-500"><span>{total} countries · page {page} of {Math.max(1,Math.ceil(total/pageSize))}</span><div className="flex gap-2"><button disabled={page<=1||loading} onClick={()=>setPage((value)=>value-1)} className={`${buttonClass} border border-slate-200 bg-white`}>Previous</button><button disabled={page>=Math.max(1,Math.ceil(total/pageSize))||loading} onClick={()=>setPage((value)=>value+1)} className={`${buttonClass} border border-slate-200 bg-white`}>Next</button></div></div>
    </div>
  </main>;
}
