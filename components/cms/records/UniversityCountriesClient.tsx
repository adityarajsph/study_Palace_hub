"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, ArrowDown, ArrowRight, ArrowUp, MapPin, Globe2, PenSquare, Plus } from "lucide-react";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { COUNTRY_TEMPLATES, type CountryTemplateId } from "@/lib/cms/country-templates";

type Country = { id: string; name: string; slug: string; flag: string | null; isActive: boolean; universityCount: number; publishedPageCount: number; draftPageCount: number };
const errorText = async (response: Response) => (await response.json().catch(() => null))?.error?.message ?? `Request failed (${response.status})`;
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const universities = (count: number) => `${count} ${count === 1 ? "university" : "universities"}`;
const input = "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";

// The list is laid out by its own width (container queries), because the sidebar can be collapsed.
const columns = "@4xl:grid-cols-[minmax(0,1fr)_4.5rem_6rem_4.5rem_24rem] @4xl:gap-4";
const action = "inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[13px] @2xl:px-3 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-40";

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
 * All Countries, in the order of the public Countries menu. `canEditCountryPages` (cms.countries.write) offers Create
 * Country, Activate/Deactivate and the move arrows. Hiding is a convenience: the APIs behind them check the permission.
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
  async function move(country: Country, direction: "up" | "down") {
    setChanging(country.id);
    try {
      const response = await fetch(`/api/admin/countries/${country.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ move: direction }) });
      if (response.status === 401) { window.location.assign("/admin/login"); return; }
      if (!response.ok) throw new Error(await errorText(response));
      const order: string[] = (await response.json()).data.order; // the saved order, including another admin's moves
      setRows((current) => [...current].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)));
      notify("success", `${country.name} moved ${direction}. The website menu uses this order.`);
    } catch (cause) { notify("error", cause instanceof Error ? cause.message : "Unable to change the country order"); }
    finally { setChanging(""); }
  }
  // A filtered list hides the neighbours a country would move past.
  const searching = Boolean(query.trim());
  return <>
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-slate-500">Choose a country to manage its universities and public pages.</p>
      <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row">
        <label className="flex h-10 w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 focus-within:border-emerald-600 focus-within:ring-4 focus-within:ring-emerald-600/10 sm:w-60 lg:w-72"><Search size={16} className="shrink-0 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search countries" className="min-w-0 flex-1 text-sm outline-none" /></label>
        {canEditCountryPages && <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-800"><Plus size={16} />Create Country</button>}
      </div>
    </div>
    {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
    {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">Loading countries…</div> : rows.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><Globe2 className="mx-auto text-slate-400" /><p className="mt-3 font-semibold">No countries found</p></div> : <div className="@container overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className={`hidden border-b border-slate-200 bg-slate-50/80 px-5 py-2.5 text-xs font-medium text-slate-500 @4xl:grid ${columns}`}><span>Country</span><span>Universities</span><span>Published pages</span><span>Draft pages</span><span className="text-right">Actions</span></div>
      {rows.map((country, index) => <article key={country.id} className={`grid gap-3 border-b border-slate-100 px-4 py-3.5 transition-colors last:border-0 hover:bg-slate-50/70 @2xl:grid-cols-[minmax(0,1fr)_auto] @2xl:items-center @2xl:gap-x-4 @2xl:gap-y-2 @2xl:px-5 @4xl:py-3 ${columns}`}>
        <div className="flex min-w-0 items-center gap-3">
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${country.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-400"}`}><MapPin size={16} /></span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-sm font-semibold text-slate-900">{country.name}</span><span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${country.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}><span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${country.isActive ? "bg-emerald-500" : "bg-slate-400"}`} /><span>{country.isActive ? "Active" : "Inactive"}</span></span></div>
            <p className="mt-0.5 truncate text-xs text-slate-500">{country.slug}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 @2xl:col-start-1 @2xl:row-start-2 @4xl:contents">
          {([["Universities", country.universityCount, "text-slate-900"], ["Published", country.publishedPageCount, "text-emerald-700"], ["Drafts", country.draftPageCount, "text-amber-700"]] as const).map(([label, count, color]) => <p key={label} className="relative flex items-baseline gap-1.5 text-sm"><span className="text-xs text-slate-500 @4xl:sr-only">{label}</span><span className={`font-medium tabular-nums ${count ? color : "text-slate-400"}`}>{count}</span></p>)}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 @2xl:col-start-2 @2xl:gap-2 @2xl:row-span-2 @2xl:row-start-1 @2xl:justify-end @4xl:col-start-auto @4xl:row-span-1 @4xl:row-start-auto @4xl:flex-nowrap">
          <Link href={`/admin/dashboard/countries/${country.id}`} className={`${action} bg-emerald-700 text-white hover:bg-emerald-800`}>Open<ArrowRight size={14} className="hidden @2xl:block" /></Link>
          <Link href={`/admin/dashboard/countries/${country.id}/edit-page`} aria-label={`Edit ${country.name} country page`} className={`${action} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}><PenSquare size={14} className="hidden text-slate-500 @2xl:block" />Edit Page</Link>
          {canEditCountryPages && <div className="inline-flex gap-1">{(["up", "down"] as const).map((direction) => <button key={direction} type="button" disabled={searching || Boolean(changing) || index === (direction === "up" ? 0 : rows.length - 1)} onClick={() => void move(country, direction)} aria-label={`Move ${country.name} ${direction}`} title={searching ? "Clear the search to change the order" : `Move ${direction} in the website menu`} className={`${action} w-8 border border-slate-200 bg-white px-0! text-slate-600 enabled:hover:border-slate-300 enabled:hover:bg-slate-50`}>{direction === "up" ? <ArrowUp size={15} /> : <ArrowDown size={15} />}</button>)}</div>}
          {canEditCountryPages && <button type="button" disabled={changing === country.id} onClick={() => void setActive(country, !country.isActive)} aria-label={`${country.isActive ? "Deactivate" : "Activate"} ${country.name}`} className={`${action} ml-auto @2xl:ml-0 @2xl:w-[5.75rem] ${country.isActive ? "text-slate-500 hover:bg-rose-50 hover:text-rose-700" : "text-emerald-700 hover:bg-emerald-50"}`}>{country.isActive ? "Deactivate" : "Activate"}</button>}
        </div>
      </article>)}
    </div>}
    {createOpen && <CreateCountryDialog onClose={() => setCreateOpen(false)} />}
  </>;
}
