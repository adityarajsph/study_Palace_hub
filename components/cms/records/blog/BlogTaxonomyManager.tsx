"use client";

/**
 * Blog authors / categories / tags management: list with usage counts, search, create, edit, archive / restore
 * and safe delete. The server refuses deleting a record still used by an article (archive it instead) and
 * refuses writes without cms.blog.publish; the error is shown as returned.
 */
import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import MediaPicker from "@/components/cms/records/MediaPicker";
import { blogApi, BlogRequestError } from "@/components/cms/records/blog/blogApi";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { size } from "@/lib/cms/image-guidance";

type Kind = "author" | "category" | "tag";
type Row = Record<string, unknown> & { id: string; name: string; slug: string; status: string; usage: number };
const API: Record<Kind, string> = { author: "/api/admin/blog-authors", category: "/api/admin/blog-categories", tag: "/api/admin/blog-tags" };
const LABEL: Record<Kind, string> = { author: "author", category: "category", tag: "tag" };
const input = "mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";
const label = "block text-xs font-semibold text-slate-700";
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 160);

function blank(kind: Kind): Record<string, unknown> {
  if (kind === "author") return { name: "", slug: "", designation: "", bio: "", qualifications: "", photo: "", status: "active", social: { linkedin: "", twitter: "", website: "" } };
  if (kind === "category") return { name: "", slug: "", description: "", kind: "topic", countryId: null, status: "active", sortOrder: 0 };
  return { name: "", slug: "", status: "active" };
}
function editable(kind: Kind, row: Row): Record<string, unknown> {
  const base = blank(kind);
  return Object.fromEntries(Object.keys(base).map((key) => [key, row[key] ?? base[key]]));
}

export default function BlogTaxonomyManager({ kind }: { kind: Kind }) {
  const { notify, confirm } = useAdminFeedback();
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; values: Record<string, unknown> } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [countries, setCountries] = useState<Array<{ id: string; title: string }>>([]);

  const load = useCallback(async () => {
    setState("loading");
    try { setRows((await blogApi<{ data: Row[] }>(`${API[kind]}${q ? `?q=${encodeURIComponent(q)}` : ""}`)).data); setState("ready"); }
    catch (error) { const text = error instanceof BlogRequestError && error.status === 401 ? "Your admin session has expired. Sign in again." : error instanceof BlogRequestError && error.status === 403 ? "You do not have permission to view Blog taxonomy." : error instanceof TypeError ? "Unable to connect to the server. Please try again." : "Unable to load Blog taxonomy. Please try again."; setMessage({ ok: false, text }); notify("error", text); setState("error"); }
  }, [kind, q, notify]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), q ? 250 : 0); return () => window.clearTimeout(timer); }, [load, q]);
  useEffect(() => { if (kind === "category") blogApi<{ data: Array<{ id: string; title: string }> }>("/api/content/countries").then((r) => setCountries(r.data)).catch(() => {}); }, [kind]);

  const values = editing?.values ?? {};
  const set = (key: string, value: unknown) => {
    setErrors((old) => Object.fromEntries(Object.entries(old).filter(([path]) => key === "social" ? !path.startsWith("social.") : key === "name" ? path !== "name" && path !== "slug" : path !== key)));
    setEditing((old) => old && { ...old, values: { ...old.values, [key]: value, ...(key === "name" && !old.id && (!old.values.slug || old.values.slug === slugify(String(old.values.name ?? ""))) ? { slug: slugify(String(value)) } : {}) } });
  };
  const social = (values.social ?? {}) as Record<string, string>;

  async function save() {
    if (!editing) return;
    setBusy(true); setErrors({}); setMessage(null);
    try {
      await blogApi(editing.id ? `${API[kind]}/${editing.id}` : API[kind], { method: editing.id ? "PATCH" : "POST", json: editing.values });
      setMessage({ ok: true, text: `The ${LABEL[kind]} was saved.` }); notify("success", `Blog ${LABEL[kind]} saved successfully.`); setEditing(null); await load();
    } catch (error) {
      if (error instanceof BlogRequestError) setErrors(Object.fromEntries(error.issues.filter((issue) => issue.path?.length).map((issue) => [issue.path!.join("."), issue.message ?? "Invalid"])));
      const text = error instanceof BlogRequestError && error.status === 401 ? "Your admin session has expired. Sign in again." : error instanceof BlogRequestError && error.status === 403 ? "You do not have permission to save Blog taxonomy." : error instanceof BlogRequestError && error.status === 409 ? `That ${LABEL[kind]} slug is already in use. Choose another slug.` : error instanceof BlogRequestError && error.issues.length ? `Please correct ${error.issues.length} highlighted ${error.issues.length === 1 ? "field" : "fields"}.` : error instanceof TypeError ? "Unable to connect to the server. Please try again." : "Unable to save changes. Please try again.";
      setMessage({ ok: false, text }); notify("error", text);
    } finally { setBusy(false); }
  }
  async function patch(row: Row, change: Record<string, unknown>, text: string) {
    setMessage(null);
    try { await blogApi(`${API[kind]}/${row.id}`, { method: "PATCH", json: { ...editable(kind, row), ...change } }); setMessage({ ok: true, text }); notify("success", text); await load(); }
    catch (error) { const detail = error instanceof TypeError ? "Unable to connect to the server. Please try again." : error instanceof Error ? error.message : "Update failed"; setMessage({ ok: false, text: detail }); notify("error", detail); }
  }
  async function remove(row: Row) {
    if (!await confirm({ title: `Delete ${LABEL[kind]}?`, message: `Delete the ${LABEL[kind]} “${row.name}”? This cannot be undone.`, confirmLabel: "Delete permanently", danger: true })) return;
    setMessage(null);
    try { await blogApi(`${API[kind]}/${row.id}`, { method: "DELETE" }); setMessage({ ok: true, text: `The ${LABEL[kind]} was deleted.` }); notify("success", `Blog ${LABEL[kind]} permanently deleted.`); await load(); }
    catch (error) { const detail = error instanceof TypeError ? "Unable to connect to the server. Please try again." : error instanceof Error ? error.message : "Delete failed"; setMessage({ ok: false, text: detail }); notify("error", detail); }
  }
  const errorId = (key: string) => `taxonomy-error-${key.replace(/[^a-z0-9]+/gi, "-")}`;
  const fieldA11y = (key: string) => ({ "aria-invalid": Boolean(errors[key]), "aria-describedby": errors[key] ? errorId(key) : undefined });
  const fieldClass = (key: string) => `${input} ${errors[key] ? "!border-rose-500 focus:!border-rose-600 focus:ring-rose-100" : ""}`;
  const err = (key: string) => errors[key] && <span id={errorId(key)} className="mt-1 block font-normal text-rose-700">{errors[key]}</span>;

  return <div className="space-y-4" data-blog-taxonomy={kind}>
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-52 flex-1"><span className="sr-only">Search</span><Search size={15} className="absolute left-3 top-3 text-slate-400" /><input value={q} onChange={(event) => setQ(event.target.value)} placeholder={`Search ${LABEL[kind]} name or slug`} className={`${input} mt-0 pl-9`} /></label>
      <button type="button" onClick={() => { setErrors({}); setEditing({ id: null, values: blank(kind) }); }} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800">Add {LABEL[kind]}</button>
    </div>
    {message && <p role={message.ok ? "status" : "alert"} className={`rounded-lg p-3 text-sm ${message.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>{message.text}</p>}

    {editing && <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="grid gap-4 rounded-xl border border-emerald-200 bg-white p-4 md:grid-cols-2" aria-label={`${editing.id ? "Edit" : "New"} ${LABEL[kind]}`}>
      <label className={label}>Name<input required value={String(values.name ?? "")} onChange={(event) => set("name", event.target.value)} className={fieldClass("name")} {...fieldA11y("name")} />{err("name")}</label>
      <label className={label}>Slug<input required value={String(values.slug ?? "")} onChange={(event) => set("slug", slugify(event.target.value))} className={fieldClass("slug")} {...fieldA11y("slug")} />{err("slug")}</label>
      {kind === "author" && <>
        <label className={label}>Designation<input value={String(values.designation ?? "")} onChange={(event) => set("designation", event.target.value)} className={fieldClass("designation")} {...fieldA11y("designation")} />{err("designation")}</label>
        <label className={label}>Qualifications<input value={String(values.qualifications ?? "")} onChange={(event) => set("qualifications", event.target.value)} className={fieldClass("qualifications")} {...fieldA11y("qualifications")} />{err("qualifications")}</label>
        <label className={`${label} md:col-span-2`}>Biography<textarea rows={4} value={String(values.bio ?? "")} onChange={(event) => set("bio", event.target.value)} className={fieldClass("bio")} {...fieldA11y("bio")} />{err("bio")}</label>
        <div className="md:col-span-2">{err("photo")}<MediaPicker label="Author photo" recommended={size(288, 288)} value={String(values.photo ?? "")} onChange={(value) => set("photo", value)} folder="/blog/authors/" usage="card" /></div>
        {(["linkedin", "twitter", "website"] as const).map((key) => <label key={key} className={label}>{key === "twitter" ? "X / Twitter" : key[0].toUpperCase() + key.slice(1)} URL<input value={social[key] ?? ""} onChange={(event) => set("social", { ...social, [key]: event.target.value })} placeholder="https://…" className={fieldClass(`social.${key}`)} {...fieldA11y(`social.${key}`)} />{err(`social.${key}`)}</label>)}
      </>}
      {kind === "category" && <>
        <label className={label}>Type<select value={String(values.kind)} onChange={(event) => set("kind", event.target.value)} className={input}><option value="topic">Topic</option><option value="country">Country</option></select></label>
        <label className={label}>Country<select value={String(values.countryId ?? "")} onChange={(event) => set("countryId", event.target.value || null)} className={fieldClass("countryId")} {...fieldA11y("countryId")}><option value="">None</option>{countries.map((country) => <option key={country.id} value={country.id}>{country.title}</option>)}</select>{err("countryId")}</label>
        <label className={`${label} md:col-span-2`}>Description<textarea rows={3} value={String(values.description ?? "")} onChange={(event) => set("description", event.target.value)} className={fieldClass("description")} {...fieldA11y("description")} />{err("description")}</label>
        <label className={label}>Sort order<input type="number" min={0} max={9999} value={Number(values.sortOrder ?? 0)} onChange={(event) => set("sortOrder", Math.max(0, Math.min(9999, Number(event.target.value) || 0)))} className={input} /></label>
      </>}
      <div className="flex gap-2 md:col-span-2"><button type="submit" disabled={busy} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Save"}</button><button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold">Cancel</button></div>
    </form>}

    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="p-3">Name</th><th className="p-3">Slug</th>{kind === "category" && <th className="p-3">Type</th>}{kind === "author" && <th className="p-3">Designation</th>}<th className="p-3">Articles</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th></tr></thead>
        <tbody>
          {state === "loading" && <tr><td colSpan={6} className="p-8 text-center text-slate-500">Loading…</td></tr>}
          {state === "error" && <tr><td colSpan={6} className="p-8 text-center"><button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 font-semibold"><RefreshCw size={15} />Retry</button></td></tr>}
          {state === "ready" && !rows.length && <tr><td colSpan={6} className="p-8 text-center text-slate-500">{q ? "No matches." : `No ${LABEL[kind]} records yet.`}</td></tr>}
          {state === "ready" && rows.map((row) => <tr key={row.id} className="border-t border-slate-100">
            <td className="p-3 font-semibold text-slate-900">{row.name}</td><td className="p-3 text-slate-600">{row.slug}</td>
            {kind === "category" && <td className="p-3 capitalize text-slate-600">{String(row.kind)}{row.countryName ? ` · ${String(row.countryName)}` : ""}</td>}
            {kind === "author" && <td className="p-3 text-slate-600">{String(row.designation || "—")}</td>}
            <td className="p-3">{row.usage}</td>
            <td className="p-3"><span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${row.status === "active" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{row.status === "active" ? "Active" : "Archived"}</span></td>
            <td className="space-x-3 p-3 text-right text-sm font-semibold">
              {kind === "author" && row.status === "active" && <a href={`/collections/blog/author/${row.slug}`} target="_blank" rel="noopener noreferrer" className="text-slate-700 underline">View</a>}
              <button type="button" onClick={() => { setErrors({}); setEditing({ id: row.id, values: editable(kind, row) }); }} className="text-emerald-800">Edit</button>
              <button type="button" onClick={() => void patch(row, { status: row.status === "active" ? "archived" : "active" }, row.status === "active" ? "Archived." : "Restored.")} className="text-slate-700">{row.status === "active" ? "Archive" : "Restore"}</button>
              <button type="button" disabled={row.usage > 0} title={row.usage > 0 ? "Used by articles — archive instead" : undefined} onClick={() => void remove(row)} className="text-rose-700 disabled:cursor-not-allowed disabled:opacity-40">Delete</button>
            </td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </div>;
}
