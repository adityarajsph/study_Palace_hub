"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, GraduationCap, Plus, Search, Trash2 } from "lucide-react";
import MediaPicker from "@/components/cms/records/MediaPicker";
import { size } from "@/lib/cms/image-guidance";

type Country = { id: string; name: string; slug: string; flag: string | null; isActive: boolean };
type University = { id: string; name: string; slug: string; description: string | null; featuredImage: string | null; city: string | null; pageId: string | null; pageStatus: "draft" | "published"; updatedAt: string };
type Form = { name: string; slug: string; featuredImage: string; logo: string; city: string; establishedYear: string; website: string; description: string };
const emptyForm: Form = { name: "", slug: "", featuredImage: "", logo: "", city: "", establishedYear: "", website: "", description: "" };
const input = "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const getError = async (response: Response) => (await response.json().catch(() => null))?.error?.message ?? `Request failed (${response.status})`;

export default function CountryUniversitiesClient() {
  const { notify, confirm } = useAdminFeedback();
  const params = useParams<{ countryId: string }>();
  const router = useRouter();
  const [country, setCountry] = useState<Country | null>(null);
  const [rows, setRows] = useState<University[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<Form>(emptyForm);
  const [slugTouched, setSlugTouched] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (signal?.aborted) return;
    setLoading(true); setError("");
    try {
      const url = new URL(`/api/admin/university-workspace/countries/${params.countryId}/universities`, window.location.origin);
      url.searchParams.set("q", query); url.searchParams.set("status", status);
      const response = await fetch(url, { cache: "no-store", signal });
      if (response.status === 401) { window.location.assign("/admin/login"); return; }
      const payload = await response.json().catch(() => null);
      if (signal?.aborted) return;
      if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to load universities");
      setCountry(payload.country); setRows(payload.data ?? []);
    } catch (cause) { if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "Unable to load universities"); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [params.countryId, query, status]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => { void load(controller.signal); }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [load]);

  const stats = useMemo(() => ({ total: rows.length, published: rows.filter((row) => row.pageStatus === "published").length, drafts: rows.filter((row) => row.pageStatus === "draft").length }), [rows]);
  function setField<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((current) => ({ ...current, [key]: value, ...(key === "name" && !slugTouched ? { slug: slugify(String(value)) } : {}) }));
  }
  async function createUniversity(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/universities", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name, slug: form.slug, countryId: params.countryId, description: form.description,
          featuredImage: form.featuredImage, logo: form.logo, city: form.city,
          establishedYear: form.establishedYear ? Number(form.establishedYear) : null,
          website: form.website, tuitionFee: null, universityType: "", published: false, sortOrder: 0,
          seoTitle: "", seoDescription: "",
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to create university");
      router.push(`/admin/dashboard/universities/${payload.data.id}/builder`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create university"); setSaving(false); }
  }
  async function deleteUniversity(row: University) {
    if (!await confirm({ title: `Delete ${row.name}?`, message: "Its university page and saved sections will also be removed.", confirmLabel: "Delete university", danger: true })) return;
    setError("");
    try {
      const response = await fetch(`/api/admin/universities/${row.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await getError(response));
      setRows((current) => current.filter((item) => item.id !== row.id));
      setNotice(`${row.name} was deleted.`);
      notify("success", `${row.name} was deleted.`);
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Unable to delete university"; setError(message); notify("error", message); }
  }

  return <>
    <div className="mb-4 flex items-center justify-between gap-3"><Link href="/admin/dashboard/countries" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-emerald-800"><ArrowLeft size={16} />All Countries</Link><Link href="/mbbs-abroad" target="_blank" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-emerald-800">View website <ExternalLink size={13} /></Link></div>
    <p className="mb-5 text-sm text-slate-500">Manage universities and build an independent page for each one.</p>
    {error && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}{notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <div className="mb-5 grid grid-cols-3 gap-3">{[{ label: "Universities", value: stats.total, tone: "text-slate-900", bg: "bg-white" }, { label: "Published pages", value: stats.published, tone: "text-emerald-800", bg: "bg-emerald-50/70" }, { label: "Draft pages", value: stats.drafts, tone: "text-amber-800", bg: "bg-amber-50/70" }].map((item) => <article key={item.label} className={`rounded-2xl border border-slate-200 ${item.bg} p-3 sm:p-4`}><p className="text-xs text-slate-500">{item.label}</p><p className={`mt-1 text-2xl font-bold ${item.tone}`}>{item.value}</p></article>)}</div>
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-lg font-bold">{country?.name ?? "Country"} universities</h2><p className="mt-1 text-xs text-slate-400">{country?.slug}</p></div><button type="button" onClick={() => { setForm(emptyForm); setSlugTouched(false); setCreateOpen(true); }} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800"><Plus size={17} />Create University</button></div>
    <div className="mb-4 flex flex-col gap-2 sm:flex-row"><label className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5"><Search size={16} className="text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search universities" className="min-w-0 flex-1 text-sm outline-none" /></label><select aria-label="Filter by page status" value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="all">All page statuses</option><option value="published">Published</option><option value="draft">Drafts</option></select></div>
    {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">Loading universities…</div> : rows.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><GraduationCap className="mx-auto text-slate-400" size={25} /><p className="mt-3 font-semibold">No universities found</p><p className="mt-1 text-sm text-slate-500">Create the first university for {country?.name ?? "this country"}.</p></div> : <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">{rows.map((row) => <article key={row.id} className="flex flex-col gap-4 border-b border-slate-100 p-4 last:border-0 sm:flex-row sm:items-center sm:p-5"><div className="flex min-w-0 flex-1 items-center gap-3"><div className="grid h-16 w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-slate-100">{row.featuredImage ? <img src={row.featuredImage} alt="" className="h-full w-full object-cover" /> : <GraduationCap size={21} className="text-slate-400" />}</div><div className="min-w-0"><h3 className="truncate font-bold">{row.name}</h3><p className="mt-1 truncate text-xs text-slate-400">{row.city ? `${row.city} · ` : ""}{row.slug}</p></div></div><span className={`w-fit rounded-full px-3 py-1 text-xs font-bold ${row.pageStatus === "published" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{row.pageStatus === "published" ? "Published" : "Draft"}</span><div className="flex shrink-0 items-center gap-2"><Link href={`/admin/dashboard/universities/${row.id}/builder`} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-800">Edit page</Link><button type="button" onClick={() => void deleteUniversity(row)} aria-label={`Delete ${row.name}`} className="rounded-xl border border-slate-200 p-2 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"><Trash2 size={16} /></button></div></article>)}</div>}
    {createOpen && <div className="fixed inset-0 z-40 grid place-items-center bg-slate-950/50 p-3" role="dialog" aria-modal="true" aria-labelledby="create-university-title"><form onSubmit={createUniversity} className="max-h-[94dvh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-700">{country?.name ?? "Country"}</p><h2 id="create-university-title" className="mt-1 text-xl font-bold">Create University</h2><p className="mt-1 text-sm text-slate-500">The country is assigned from this workspace.</p></div><button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-slate-100">Close</button></div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold sm:col-span-2">University Name *<input required maxLength={200} value={form.name} onChange={(event) => setField("name", event.target.value)} className={`${input} mt-1.5`} /></label><label className="text-sm font-semibold">University Slug *<input required maxLength={120} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={form.slug} onChange={(event) => { setSlugTouched(true); setField("slug", event.target.value); }} className={`${input} mt-1.5`} /></label><label className="text-sm font-semibold">City<input maxLength={160} value={form.city} onChange={(event) => setField("city", event.target.value)} className={`${input} mt-1.5`} /></label><div className="sm:col-span-2"><MediaPicker label="Featured Image" recommended={size(1600, 643)} required value={form.featuredImage} folder={form.slug && country ? `/universities/${country.slug}/${form.slug}/` : "/"} onChange={(value) => setField("featuredImage", value)} /></div><div className="sm:col-span-2"><MediaPicker label="University Logo (optional)" recommended={size(96, 96)} value={form.logo} folder={form.slug && country ? `/universities/${country.slug}/${form.slug}/` : "/"} onChange={(value) => setField("logo", value)} /></div><label className="text-sm font-semibold">Established Year<input inputMode="numeric" type="number" min="1000" max="2100" value={form.establishedYear} onChange={(event) => setField("establishedYear", event.target.value)} className={`${input} mt-1.5`} /></label><label className="text-sm font-semibold">Official Website<input type="url" placeholder="https://" value={form.website} onChange={(event) => setField("website", event.target.value)} className={`${input} mt-1.5`} /></label><label className="text-sm font-semibold sm:col-span-2">Short Description<textarea rows={3} maxLength={20000} value={form.description} onChange={(event) => setField("description", event.target.value)} className={`${input} mt-1.5 resize-y`} /></label></div>
      <div className="mt-6 flex flex-col-reverse justify-end gap-2 sm:flex-row"><button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold">Cancel</button><button disabled={saving} className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">{saving ? "Creating…" : "Create and build page"}</button></div>
    </form></div>}
  </>;
}
