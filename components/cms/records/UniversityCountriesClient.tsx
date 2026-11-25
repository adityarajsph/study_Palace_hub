"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Search, ArrowRight, MapPin, Globe2, PenSquare } from "lucide-react";

type Country = { id: string; name: string; slug: string; flag: string | null; isActive: boolean; universityCount: number; publishedPageCount: number; draftPageCount: number };
const errorText = async (response: Response) => (await response.json().catch(() => null))?.error?.message ?? `Request failed (${response.status})`;

export default function UniversityCountriesClient() {
  const [rows, setRows] = useState<Country[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async (signal?: AbortSignal) => {
    if (signal?.aborted) return;
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/admin/university-workspace/countries?q=${encodeURIComponent(query)}`, { cache: "no-store", signal });
      if (response.status === 401) { window.location.assign("/admin/login"); return; }
      if (!response.ok) throw new Error(await errorText(response));
      const payload = await response.json(); if (!signal?.aborted) setRows(payload.data ?? []);
    } catch (cause) { if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "Unable to load countries"); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [query]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => { void load(controller.signal); }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [load]);
  return <>
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm text-slate-500">Choose a country to manage its universities and public pages.</p></div><label className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-3 sm:max-w-sm"><Search size={17} className="text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search countries" className="min-w-0 flex-1 text-sm outline-none" /></label></div>
    {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
    {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">Loading countries…</div> : rows.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><Globe2 className="mx-auto text-slate-400" /><p className="mt-3 font-semibold">No countries found</p></div> : <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="hidden grid-cols-[minmax(200px,1.6fr)_repeat(3,minmax(105px,.7fr))_220px] gap-4 border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 md:grid"><span>Country</span><span>Universities</span><span>Published pages</span><span>Draft pages</span><span>Actions</span></div>
      {rows.map((country) => <article key={country.id} className="grid gap-4 border-b border-slate-100 px-4 py-4 last:border-0 sm:px-5 md:grid-cols-[minmax(200px,1.6fr)_repeat(3,minmax(105px,.7fr))_220px] md:items-center"><div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><MapPin size={18} /></span><span><span className="block font-semibold">{country.name}</span><span className="mt-0.5 block text-xs text-slate-400">{country.slug}{!country.isActive && " · inactive"}</span></span></div><p className="text-sm text-slate-600"><span className="mr-2 text-xs text-slate-400 md:hidden">Universities</span><strong className="text-slate-900">{country.universityCount}</strong></p><p className="text-sm text-slate-600"><span className="mr-2 text-xs text-slate-400 md:hidden">Published pages</span><strong className="text-emerald-800">{country.publishedPageCount}</strong></p><p className="text-sm text-slate-600"><span className="mr-2 text-xs text-slate-400 md:hidden">Draft pages</span><strong className="text-amber-700">{country.draftPageCount}</strong></p><div className="flex flex-wrap gap-2"><Link href={`/admin/dashboard/countries/${country.id}`} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800">Open <ArrowRight size={15} /></Link><Link href={`/admin/dashboard/countries/${country.id}/edit-page`} aria-label={`Edit ${country.name} country page`} className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-700 bg-white px-4 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-50"><PenSquare size={15} />Edit Page</Link></div></article>)}
    </div>}
  </>;
}
