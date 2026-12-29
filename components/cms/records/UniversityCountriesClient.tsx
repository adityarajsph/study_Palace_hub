"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, ArrowRight, MapPin, Globe2, PenSquare, Plus } from "lucide-react";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { COUNTRY_TEMPLATES, type CountryTemplateId } from "@/lib/cms/country-templates";

type Country = { id: string; name: string; slug: string; flag: string | null; isActive: boolean; universityCount: number; publishedPageCount: number; draftPageCount: number };
const errorText = async (response: Response) => (await response.json().catch(() => null))?.error?.message ?? `Request failed (${response.status})`;
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const universities = (count: number) => `${count} ${count === 1 ? "university" : "universities"}`;
const input = "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";

/** Create Country: always created inactive; opens its page editor. */
function CreateCountryDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [template, setTemplate] = useState<CountryTemplateId>("blank");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const response = await fetch("/api/admin/countries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, slug, isActive: false, sortOrder: 0, template }) });
      if (response.status === 401) { window.location.assign("/admin/login"); return; }
      if (!response.ok) throw new Error(await errorText(response));
      router.push(`/admin/dashboard/countries/${(await response.json()).data.id}/edit-page`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create country"); setSaving(false); }
  }
  return <div className="fixed inset-0 z-40 grid place-items-center bg-slate-950/50 p-3" role="dialog" aria-modal="true" aria-labelledby="create-country-title" onKeyDown={(event) => { if (event.key === "Escape" && !saving) onClose(); }}>
    <form onSubmit={create} className="max-h-[94dvh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-7">
      <h2 id="create-country-title" className="text-xl font-bold">Create Country</h2>
      <p className="mt-1 text-sm text-slate-500">The country starts inactive, so visitors do not see it until you activate it.</p>
      {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">Country Name *<input autoFocus required maxLength={160} value={name} onChange={(event) => { setName(event.target.value); if (!slugTouched) { const next = slugify(event.target.value); setSlug(next && `mbbs-in-${next}`); } }} className={input} /></label>
        <label className="text-sm font-semibold">Page address *<input required maxLength={120} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" title="Lowercase letters, numbers and single hyphens" value={slug} onChange={(event) => { setSlugTouched(true); setSlug(event.target.value); }} className={input} /></label>
      </div>
      <fieldset className="mt-5"><legend className="text-sm font-semibold">Start from</legend><div className="mt-2 grid gap-3 sm:grid-cols-2">
        {COUNTRY_TEMPLATES.map((option) => <label key={option.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${template === option.id ? "border-emerald-600 bg-emerald-50/70" : "border-slate-200 hover:bg-slate-50"}`}>
          <input type="radio" name="template" value={option.id} checked={template === option.id} onChange={() => setTemplate(option.id)} className="mt-1 accent-emerald-700" />
          <span><span className="block text-sm font-semibold">{option.label}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{option.description}</span></span>
        </label>)}
      </div></fieldset>
      <div className="mt-6 flex flex-col-reverse justify-end gap-2 sm:flex-row"><button type="button" disabled={saving} onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold disabled:opacity-60">Cancel</button><button disabled={saving} className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">{saving ? "Creating…" : "Create and edit page"}</button></div>
    </form>
  </div>;
}

/**
 * All Countries. `canEditCountryPages` (cms.countries.write) offers Create Country and Activate/Deactivate. Hiding is a
 * convenience: the APIs behind them check the permission themselves.
 */
export default function UniversityCountriesClient({ canEditCountryPages = true }: { canEditCountryPages?: boolean }) {
  const [rows, setRows] = useState<Country[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [changing, setChanging] = useState("");
  const { notify, confirm } = useAdminFeedback();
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
  async function setActive(country: Country, isActive: boolean) {
    const affected = universities(country.universityCount);
    if (!await confirm(isActive
      ? { title: `Activate ${country.name}?`, message: `Visitors will see ${country.name} again. This affects ${affected}: published ones become visible too, drafts stay private.`, confirmLabel: "Activate" }
      : { title: `Deactivate ${country.name}?`, message: `${country.name}, its page and its country posts will be hidden from visitors. This also hides ${affected}.\n\nNothing is deleted or edited, and you can activate it again at any time.`, confirmLabel: "Deactivate", danger: true })) return;
    setChanging(country.id);
    try {
      const response = await fetch(`/api/admin/countries/${country.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isActive }) });
      if (response.status === 401) { window.location.assign("/admin/login"); return; }
      if (!response.ok) throw new Error(await errorText(response));
      setRows((current) => current.map((row) => row.id === country.id ? { ...row, isActive } : row));
      notify("success", `${country.name} is now ${isActive ? "active" : "inactive"}.`);
    } catch (cause) { notify("error", cause instanceof Error ? cause.message : "Unable to change the country status"); }
    finally { setChanging(""); }
  }
  return <>
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm text-slate-500">Choose a country to manage its universities and public pages.</p></div><div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-1 sm:flex-row sm:justify-end"><label className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-3 sm:max-w-sm"><Search size={17} className="text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search countries" className="min-w-0 flex-1 text-sm outline-none" /></label>{canEditCountryPages && <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800"><Plus size={17} />Create Country</button>}</div></div>
    {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
    {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">Loading countries…</div> : rows.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><Globe2 className="mx-auto text-slate-400" /><p className="mt-3 font-semibold">No countries found</p></div> : <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="hidden grid-cols-[minmax(200px,1.6fr)_repeat(3,minmax(105px,.7fr))_220px] gap-4 border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 md:grid"><span>Country</span><span>Universities</span><span>Published pages</span><span>Draft pages</span><span>Actions</span></div>
      {rows.map((country) => <article key={country.id} className="grid gap-4 border-b border-slate-100 px-4 py-4 last:border-0 sm:px-5 md:grid-cols-[minmax(200px,1.6fr)_repeat(3,minmax(105px,.7fr))_220px] md:items-center"><div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><MapPin size={18} /></span><span><span className="flex flex-wrap items-center gap-2"><span className="font-semibold">{country.name}</span><span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${country.isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}>{country.isActive ? "Active" : "Inactive"}</span></span><span className="mt-0.5 block text-xs text-slate-400">{country.slug}</span></span></div><p className="text-sm text-slate-600"><span className="mr-2 text-xs text-slate-400 md:hidden">Universities</span><strong className="text-slate-900">{country.universityCount}</strong></p><p className="text-sm text-slate-600"><span className="mr-2 text-xs text-slate-400 md:hidden">Published pages</span><strong className="text-emerald-800">{country.publishedPageCount}</strong></p><p className="text-sm text-slate-600"><span className="mr-2 text-xs text-slate-400 md:hidden">Draft pages</span><strong className="text-amber-700">{country.draftPageCount}</strong></p><div className="flex flex-wrap gap-2"><Link href={`/admin/dashboard/countries/${country.id}`} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800">Open <ArrowRight size={15} /></Link><Link href={`/admin/dashboard/countries/${country.id}/edit-page`} aria-label={`Edit ${country.name} country page`} className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-700 bg-white px-4 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-50"><PenSquare size={15} />Edit Page</Link>{canEditCountryPages && <button type="button" disabled={changing === country.id} onClick={() => void setActive(country, !country.isActive)} aria-label={`${country.isActive ? "Deactivate" : "Activate"} ${country.name}`} className={`inline-flex items-center justify-center rounded-xl border bg-white px-4 py-2.5 text-sm font-bold disabled:opacity-50 ${country.isActive ? "border-slate-300 text-slate-700 hover:bg-slate-50" : "border-emerald-700 text-emerald-800 hover:bg-emerald-50"}`}>{country.isActive ? "Deactivate" : "Activate"}</button>}</div></article>)}
    </div>}
    {createOpen && <CreateCountryDialog onClose={() => setCreateOpen(false)} />}
  </>;
}
