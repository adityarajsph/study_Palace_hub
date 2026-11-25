"use client";

/**
 * All Blog Posts dashboard: summary counts (real rows), search / filters / sorting / pagination, article table
 * with row actions and safe bulk actions (archive, unpublish — never publish). Permanent deletion (single or selected
 * articles) is confirmed in a dialog and needs `cms.blog.publish`. Loading, empty and error states are separate; a failed
 * request shows the error with Retry, never "no articles". The table fits the content width at xl and up; narrower
 * screens show the same rows as cards so nothing is cut off or scrolled sideways.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { Archive, Copy, Eye, EyeOff, ExternalLink, MoreHorizontal, RefreshCw, Search, Star, Trash2, X } from "lucide-react";
import OptionalImage from "@/components/ui/OptionalImage";
import { contentReadiness } from "@/lib/cms/blogs/seo";
import type { BlogArticle } from "@/lib/cms/blogs/public";
import { blogApi, formatDateTime, STATUS_LABEL, type Option } from "@/components/cms/records/blog/blogApi";

type Row = { id: string; title: string; slug: string; status: string; workflowStatus: string; featured: boolean; draftVersion: number; publishedVersion: number | null; publishedAt: string | null; updatedAt: string; scheduledFor: string | null; scheduleError: string | null; legacyKey: string | null; draft: BlogArticle; published: BlogArticle | null };
type Counts = { total: number; published: number; drafts: number; scheduled: number; inReview: number; archived: number };
const input = "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";
const CARDS: Array<[keyof Counts, string, string]> = [["total", "Total blogs", "all"], ["published", "Published", "published"], ["drafts", "Drafts", "draft"], ["scheduled", "Scheduled", "scheduled"], ["inReview", "In review", "in_review"], ["archived", "Archived", "archived"]];
const iconButton = "grid size-8 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40";
const barButton = "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50";
const COMPACT_DATE: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
const compactDate = (value: string | null | undefined) => value ? new Date(value).toLocaleDateString(undefined, COMPACT_DATE) : "—";

function statusOf(row: Row) {
  if (row.scheduledFor) return { label: row.scheduleError ? "Schedule failed" : "Scheduled", className: row.scheduleError ? "bg-rose-50 text-rose-800" : "bg-violet-50 text-violet-800" };
  if (row.status === "published") return row.draftVersion > (row.publishedVersion ?? 0) ? { label: "Published · draft changes", className: "bg-emerald-50 text-emerald-800" } : { label: "Published", className: "bg-emerald-50 text-emerald-800" };
  if (row.status === "archived") return { label: "Archived", className: "bg-slate-100 text-slate-600" };
  return { label: STATUS_LABEL[row.workflowStatus] ?? "Draft", className: row.workflowStatus === "in_review" ? "bg-blue-50 text-blue-800" : row.workflowStatus === "changes_requested" ? "bg-amber-50 text-amber-900" : "bg-slate-100 text-slate-700" };
}

export default function BlogDashboard({ initialStatus = "all" }: { initialStatus?: string }) {
  const { confirm, notify } = useAdminFeedback();
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [total, setTotal] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filters, setFilters] = useState({ q: "", status: initialStatus, categoryId: "", authorId: "", countryId: "", tagId: "", sort: "updated" });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Row[] | null>(null);
  const [canDelete, setCanDelete] = useState(false);
  const [options, setOptions] = useState<{ authors: Option[]; categories: Option[]; tags: Option[]; countries: Array<{ id: string; title: string }> }>({ authors: [], categories: [], tags: [], countries: [] });
  const pageSize = 15;

  const load = useCallback(async () => {
    setState("loading"); setError("");
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), sort: filters.sort, status: filters.status });
    for (const key of ["q", "categoryId", "authorId", "countryId", "tagId"] as const) if (filters[key]) params.set(key, filters[key]);
    try {
      const result = await blogApi<{ data: Row[]; counts: Counts; pagination: { total: number } }>(`/api/admin/blogs?${params}`);
      // After the last article of a page is deleted, show the previous page instead of an empty one.
      if (result.data.length === 0 && page > 1 && result.pagination.total > 0) { setPage(page - 1); return; }
      setRows(result.data); setCounts(result.counts); setTotal(result.pagination.total); setState("ready"); setSelected(new Set());
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Blog articles could not be loaded"); setState("error"); }
  }, [filters, page]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), filters.q ? 250 : 0); return () => window.clearTimeout(timer); }, [load, filters.q]);
  useEffect(() => {
    Promise.all([blogApi<{ data: Option[] }>("/api/admin/blog-authors"), blogApi<{ data: Option[] }>("/api/admin/blog-categories"), blogApi<{ data: Option[] }>("/api/admin/blog-tags"), blogApi<{ data: Array<{ id: string; title: string }> }>("/api/content/countries")])
      .then(([authors, categories, tags, countries]) => setOptions({ authors: authors.data, categories: categories.data, tags: tags.data, countries: countries.data })).catch(() => {});
    fetch("/api/admin/me", { cache: "no-store" }).then((response) => response.ok ? response.json() : null)
      .then((payload) => setCanDelete(Array.isArray(payload?.data?.permissions) && payload.data.permissions.includes("cms.blog.publish"))).catch(() => {});
  }, []);
  const setFilter = (key: keyof typeof filters, value: string) => { setFilters((old) => ({ ...old, [key]: value })); setPage(1); };
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const filtered = useMemo(() => Object.entries(filters).some(([key, value]) => key !== "sort" && (key === "status" ? value !== "all" : value)), [filters]);
  const selectedRows = rows.filter((row) => selected.has(row.id));
  const emptyMessage = filtered ? "No articles match these filters." : "No Blog articles yet.";

  async function act(row: Row, action: string) {
    setMenu(null); setNotice(""); setError("");
    if (action === "delete_permanently") { setPendingDelete([row]); return; }
    const destructive = { archive: "Archive this article? It is removed from the website (restorable).", unpublish: "Unpublish this article? Its URL will return 404.", delete: "Delete this never-published draft permanently?" } as Record<string, string>;
    if (destructive[action] && !await confirm({ title: `Confirm ${action} article?`, message: destructive[action], confirmLabel: `${action[0].toUpperCase()}${action.slice(1)} article`, danger: true })) return;
    try {
      if (action === "duplicate") { const created = await blogApi<{ data: { id: string } }>(`/api/admin/blogs/${row.id}/duplicate`, { method: "POST", json: {} }); router.push(`/admin/dashboard/blogs/${created.data.id}`); return; }
      if (action === "delete") await blogApi(`/api/admin/blogs/${row.id}`, { method: "DELETE" });
      else if (action === "publish") await blogApi(`/api/admin/blogs/${row.id}/publish`, { method: "POST", json: { expectedVersion: row.draftVersion } });
      else if (action === "restore") await blogApi(`/api/admin/blogs/${row.id}/workflow`, { method: "POST", json: { action: "restore" } });
      else if (action === "cancel_schedule") await blogApi(`/api/admin/blogs/${row.id}/workflow`, { method: "POST", json: { action: "cancel_schedule" } });
      else await blogApi(`/api/admin/blogs/${row.id}/${action}`, { method: "POST", json: {} });
      setNotice(`${row.title}: ${action.replace("_", " ")} done.`); notify("success", `${row.title}: ${action.replace("_", " ")} completed.`); await load();
    } catch (cause) { const text = cause instanceof Error ? cause.message : "Action failed"; setError(text); notify("error", text); }
  }
  async function bulk(action: "archive" | "unpublish") {
    const targets = rows.filter((row) => selected.has(row.id) && (action === "unpublish" ? row.status === "published" : row.status !== "archived"));
    if (!targets.length || !await confirm({ title: `Confirm ${action}?`, message: `${action === "archive" ? "Archive" : "Unpublish"} ${targets.length} selected article(s)?`, confirmLabel: `${action} ${targets.length}`, danger: true })) return;
    const failures: string[] = [];
    setBusy(true);
    for (const row of targets) { try { await blogApi(`/api/admin/blogs/${row.id}/${action}`, { method: "POST", json: {} }); } catch (cause) { failures.push(`${row.title}: ${cause instanceof Error ? cause.message : "failed"}`); } }
    setBusy(false);
    setNotice(`${targets.length - failures.length} article(s) ${action === "archive" ? "archived" : "unpublished"}.`); if (failures.length) setError(failures.join(" · "));
    if (targets.length > failures.length) notify("success", `${targets.length - failures.length} article(s) ${action === "archive" ? "archived" : "unpublished"}.`);
    if (failures.length) notify("error", failures.join(" · "));
    await load();
  }
  async function confirmDelete() {
    if (!pendingDelete || busy) return;
    setBusy(true); setError("");
    try {
      const result = await blogApi<{ data: { deleted: number; redirectsRemoved: number } }>("/api/admin/blogs/permanent-delete", { method: "POST", json: { ids: pendingDelete.map((row) => row.id) } });
      setPendingDelete(null); setSelected(new Set());
      setNotice(`${result.data.deleted} blog post${result.data.deleted === 1 ? "" : "s"} permanently deleted.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The blog posts could not be deleted. Nothing was removed.");
    } finally { setBusy(false); }
  }
  const copyUrl = async (row: Row) => { try { await navigator.clipboard.writeText(`${window.location.origin}/collections/blog/${row.slug}`); setNotice("Article URL copied."); } catch { setNotice(`/collections/blog/${row.slug}`); } setMenu(null); };

  const menuItems = (row: Row) => [
    { key: "preview", label: "Preview / Visual Designer", href: `/admin/dashboard/blogs/${row.id}` },
    row.status === "published" && { key: "open", label: "Open published article", href: `/collections/blog/${row.slug}` },
    { key: "copy", label: "Copy URL" },
    { key: "history", label: "Revision history", href: `/admin/dashboard/blogs/${row.id}?panel=publish` },
    row.status !== "archived" && { key: "publish", label: row.status === "published" ? "Publish latest draft" : "Publish now" },
    row.scheduledFor && { key: "cancel_schedule", label: "Cancel schedule" },
    { key: "duplicate", label: "Duplicate" },
    row.status === "published" && { key: "unpublish", label: "Unpublish" },
    row.status !== "archived" && { key: "archive", label: "Archive" },
    row.status === "archived" && { key: "restore", label: "Restore as draft" },
    !row.publishedVersion && row.status !== "published" && !row.legacyKey && { key: "delete", label: "Delete draft", danger: true },
    canDelete && { key: "delete_permanently", label: "Delete permanently", danger: true },
  ].filter(Boolean) as Array<{ key: string; label: string; href?: string; danger?: boolean }>;

  const rowMenu = (row: Row) => <div className="relative">
    <button type="button" onClick={() => setMenu(menu === row.id ? null : row.id)} aria-haspopup="menu" aria-expanded={menu === row.id} aria-label={`More actions for ${row.title}`} title="More actions" className={iconButton}><MoreHorizontal size={16} /></button>
    {menu === row.id && <div role="menu" className="absolute right-0 top-full z-20 mt-1 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-left text-sm shadow-xl">
      {menuItems(row).map((item) => {
        if (item.key === "copy") return <button key={item.key} role="menuitem" type="button" onClick={() => void copyUrl(row)} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50"><Copy size={14} />{item.label}</button>;
        if (item.href) return <Link key={item.key} role="menuitem" href={item.href} target={item.key === "open" ? "_blank" : undefined} rel={item.key === "open" ? "noopener noreferrer" : undefined} onClick={() => setMenu(null)} className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50">{item.key === "open" ? <ExternalLink size={14} /> : <Eye size={14} />}{item.label}</Link>;
        return <button key={item.key} role="menuitem" type="button" onClick={() => void act(row, item.key)} className={`block w-full px-3 py-2 text-left hover:bg-slate-50 ${item.danger ? "text-rose-700" : ""}`}>{item.label}</button>;
      })}
    </div>}
  </div>;

  const Readiness = ({ row }: { row: Row }) => {
    const readiness = contentReadiness(row.draft);
    return <span title={`Content readiness (internal editorial checklist): ${readiness.score}/100${readiness.critical ? ` · ${readiness.critical} to fix` : ""}`} className={`inline-flex items-center gap-1 text-xs font-semibold ${readiness.critical ? "text-rose-700" : readiness.score >= 80 ? "text-emerald-700" : "text-amber-700"}`}><span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${readiness.critical ? "bg-rose-600" : readiness.score >= 80 ? "bg-emerald-600" : "bg-amber-500"}`} />{readiness.score}</span>;
  };
  const Select = ({ row }: { row: Row }) => <input type="checkbox" aria-label={`Select ${row.title}`} checked={selected.has(row.id)} onChange={(event) => setSelected((old) => { const next = new Set(old); if (event.target.checked) next.add(row.id); else next.delete(row.id); return next; })} className="mt-1 size-4 shrink-0" />;

  return <div className="min-w-0 space-y-5" data-blog-dashboard>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">{CARDS.map(([key, label, status]) => <button key={key} type="button" onClick={() => setFilter("status", status)} aria-pressed={filters.status === status} className={`rounded-xl border p-3 text-left transition ${filters.status === status ? "border-emerald-500 bg-emerald-50" : "border-slate-200 bg-white hover:border-emerald-300"}`}>
      <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</span><span className="mt-1 block text-2xl font-bold text-slate-900" data-count={key}>{counts ? counts[key] : "–"}</span></button>)}</div>

    <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
      <label className="relative min-w-0 flex-1 basis-56"><span className="sr-only">Search title or slug</span><Search size={15} className="absolute left-3 top-2.5 text-slate-400" /><input value={filters.q} onChange={(event) => setFilter("q", event.target.value)} placeholder="Search title or slug" className={`${input} w-full pl-9`} /></label>
      <select aria-label="Status filter" value={filters.status} onChange={(event) => setFilter("status", event.target.value)} className={`${input} max-w-full`}><option value="all">All statuses</option><option value="published">Published</option><option value="draft">Drafts</option><option value="scheduled">Scheduled</option><option value="in_review">In review</option><option value="archived">Archived</option></select>
      <select aria-label="Category filter" value={filters.categoryId} onChange={(event) => setFilter("categoryId", event.target.value)} className={`${input} max-w-full`}><option value="">All categories</option>{options.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
      <select aria-label="Author filter" value={filters.authorId} onChange={(event) => setFilter("authorId", event.target.value)} className={`${input} max-w-full`}><option value="">All authors</option>{options.authors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
      <select aria-label="Country filter" value={filters.countryId} onChange={(event) => setFilter("countryId", event.target.value)} className={`${input} max-w-full`}><option value="">All countries</option>{options.countries.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
      <select aria-label="Tag filter" value={filters.tagId} onChange={(event) => setFilter("tagId", event.target.value)} className={`${input} max-w-full`}><option value="">All tags</option>{options.tags.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
      <select aria-label="Sort" value={filters.sort} onChange={(event) => setFilter("sort", event.target.value)} className={`${input} max-w-full`}><option value="updated">Last updated</option><option value="published">Published date</option><option value="title">Title A–Z</option></select>
      {filtered && <button type="button" onClick={() => { setFilters({ q: "", status: "all", categoryId: "", authorId: "", countryId: "", tagId: "", sort: filters.sort }); setPage(1); }} className="text-sm font-semibold text-emerald-800 underline">Clear filters</button>}
      <Link href="/admin/dashboard/blogs/new" className="whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800 sm:ml-auto">Create Blog Post</Link>
    </div>

    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {error && state !== "error" && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {selected.size > 0 && <div role="toolbar" aria-label="Selected blog posts" className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm text-white">
      <span className="mr-1 whitespace-nowrap font-semibold">{selected.size} selected</span>
      <button type="button" disabled={busy || !selectedRows.some((row) => row.status === "published")} onClick={() => void bulk("unpublish")} className={`${barButton} bg-amber-400/15 text-amber-100 ring-1 ring-inset ring-amber-300/50 hover:bg-amber-400/25 focus-visible:ring-amber-300`}><EyeOff size={14} aria-hidden />Unpublish</button>
      <button type="button" disabled={busy || !selectedRows.some((row) => row.status !== "archived")} onClick={() => void bulk("archive")} className={`${barButton} bg-slate-700 text-slate-100 hover:bg-slate-600 focus-visible:ring-slate-300`}><Archive size={14} aria-hidden />Archive</button>
      <button type="button" disabled={busy || !canDelete} title={canDelete ? undefined : "Permanent deletion needs the publish permission"} onClick={() => setPendingDelete(selectedRows)} className={`${barButton} bg-rose-600 text-white hover:bg-rose-500 focus-visible:ring-rose-300`}><Trash2 size={14} aria-hidden />Delete Permanently</button>
      <button type="button" disabled={busy} onClick={() => setSelected(new Set())} className="ml-auto inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs text-slate-300 underline-offset-2 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:opacity-50"><X size={13} aria-hidden />Clear selection</button>
    </div>}

    <>
      {/* Desktop table (xl and up): fixed column widths that fit the content area; no horizontal scrolling. */}
      <div className="hidden rounded-xl border border-slate-200 bg-white xl:block">
        <table className="w-full table-fixed text-left text-sm">
          <colgroup><col className="w-9" /><col /><col className="w-28" /><col className="w-28" /><col className="w-32" /><col className="w-20" /><col className="w-20" /><col className="w-24" /><col className="w-24" /><col className="w-12" /></colgroup>
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr>
            <th className="p-2"><input type="checkbox" aria-label="Select all on this page" checked={rows.length > 0 && rows.every((row) => selected.has(row.id))} onChange={(event) => setSelected(event.target.checked ? new Set(rows.map((row) => row.id)) : new Set())} className="size-4" /></th>
            <th className="p-2 text-left">Article</th><th className="p-2 text-left">Category</th><th className="p-2 text-left">Author</th><th className="p-2 text-left">Status</th><th className="p-2 text-left" title="Content readiness: internal editorial checklist">Readiness</th><th className="p-2 text-left">Featured</th><th className="p-2 text-left">Published</th><th className="p-2 text-left">Updated</th><th className="p-2"><span className="sr-only">Actions</span></th>
          </tr></thead>
          <tbody>
            {state === "loading" && <tr><td colSpan={10} className="p-10 text-center text-slate-500">Loading articles…</td></tr>}
            {state === "error" && <tr><td colSpan={10} className="p-10 text-center"><p role="alert" className="text-rose-800">{error}</p><button type="button" onClick={() => void load()} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 font-semibold"><RefreshCw size={15} />Retry</button></td></tr>}
            {state === "ready" && rows.length === 0 && <tr><td colSpan={10} className="p-10 text-center text-slate-500">{emptyMessage} <Link href="/admin/dashboard/blogs/new" className="font-semibold text-emerald-800 underline">Create one</Link></td></tr>}
            {state === "ready" && rows.map((row) => {
              const article = row.draft; const status = statusOf(row);
              return <tr key={row.id} className="border-t border-slate-100 align-top hover:bg-slate-50/60">
                <td className="p-2"><Select row={row} /></td>
                <td className="p-2"><div className="flex min-w-0 items-start gap-2.5">
                  <div className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-slate-100">{article.featuredImage && <OptionalImage src={article.featuredImage} alt="" fill className="object-cover" sizes="40px" />}</div>
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/dashboard/blogs/${row.id}`} className="line-clamp-2 break-words font-semibold leading-snug text-slate-900 hover:text-emerald-800">{row.title}</Link>
                    <p className="line-clamp-2 break-all text-xs text-slate-500">/{row.slug}{row.legacyKey ? " · imported" : ""}</p>
                  </div></div></td>
                <td className="break-words p-2 text-slate-700">{article.category || "—"}</td>
                <td className="break-words p-2 text-slate-700">{article.author || "—"}</td>
                <td className="p-2"><span className={`inline-flex max-w-full rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 ${status.className}`}>{status.label}</span>{row.scheduledFor && <p className="mt-1 text-[11px] leading-4 text-slate-500">{compactDate(row.scheduledFor)}</p>}</td>
                <td className="p-2"><Readiness row={row} /></td>
                <td className="p-2">{row.featured ? <Star size={16} className="fill-amber-400 text-amber-500" aria-label="Featured" /> : <span className="text-slate-300">—</span>}</td>
                <td className="whitespace-nowrap p-2 text-xs text-slate-600" title={formatDateTime(row.publishedAt)}>{compactDate(row.publishedAt)}</td>
                <td className="whitespace-nowrap p-2 text-xs text-slate-600" title={formatDateTime(row.updatedAt)}>{compactDate(row.updatedAt)}</td>
                <td className="p-2 text-right">{rowMenu(row)}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>

      {/* Narrower screens: the same article data and actions as one card per article. */}
      <ul className="space-y-3 xl:hidden">
        {state === "loading" && <li className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">Loading articles…</li>}
        {state === "error" && <li className="rounded-xl border border-slate-200 bg-white p-10 text-center"><p role="alert" className="text-rose-800">{error}</p><button type="button" onClick={() => void load()} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 font-semibold"><RefreshCw size={15} />Retry</button></li>}
        {state === "ready" && rows.length === 0 && <li className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">{emptyMessage} <Link href="/admin/dashboard/blogs/new" className="font-semibold text-emerald-800 underline">Create one</Link></li>}
        {state === "ready" && rows.map((row) => {
          const article = row.draft; const status = statusOf(row);
          return <li key={row.id} className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex min-w-0 items-start gap-3">
              <Select row={row} />
              <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">{article.featuredImage && <OptionalImage src={article.featuredImage} alt="" fill className="object-cover" sizes="56px" />}</div>
              <div className="min-w-0 flex-1">
                <Link href={`/admin/dashboard/blogs/${row.id}`} className="line-clamp-2 break-words font-semibold leading-snug text-slate-900 hover:text-emerald-800">{row.title}</Link>
                <p className="line-clamp-2 break-all text-xs text-slate-500">/{row.slug}{row.legacyKey ? " · imported" : ""}</p>
              </div>
              {rowMenu(row)}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <div className="min-w-0"><dt className="text-slate-500">Category</dt><dd className="break-words text-slate-800">{article.category || "—"}</dd></div>
              <div className="min-w-0"><dt className="text-slate-500">Author</dt><dd className="break-words text-slate-800">{article.author || "—"}</dd></div>
              <div><dt className="text-slate-500">Status</dt><dd><span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${status.className}`}>{status.label}</span></dd></div>
              <div><dt className="text-slate-500">Readiness</dt><dd><Readiness row={row} /></dd></div>
              <div><dt className="text-slate-500">Featured</dt><dd>{row.featured ? <Star size={15} className="fill-amber-400 text-amber-500" aria-label="Featured" /> : <span className="text-slate-300">—</span>}</dd></div>
              <div><dt className="text-slate-500">Published</dt><dd className="text-slate-800">{compactDate(row.publishedAt)}</dd></div>
              <div><dt className="text-slate-500">Updated</dt><dd className="text-slate-800">{compactDate(row.updatedAt)}</dd></div>
            </dl>
          </li>;
        })}
      </ul>
    </>

    {state === "ready" && total > pageSize && <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="text-slate-500">Page {page} of {pages} · {total} articles</span><div className="flex gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className={`${input} disabled:opacity-40`}>Previous</button><button type="button" disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className={`${input} disabled:opacity-40`}>Next</button></div></nav>}

    {pendingDelete && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" onKeyDown={(event) => { if (event.key === "Escape" && !busy) setPendingDelete(null); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="delete-blog-title" aria-describedby="delete-blog-warning" className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="border-b border-slate-200 px-5 py-4"><h2 id="delete-blog-title" className="text-lg font-bold text-slate-900">{pendingDelete.length === 1 ? "Delete blog permanently?" : `Permanently delete ${pendingDelete.length} blog posts?`}</h2></div>
        <div className="space-y-3 px-5 py-4 text-sm text-slate-700">
          <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg bg-slate-50 p-3">{pendingDelete.map((row) => <li key={row.id} className="break-words font-medium text-slate-900">{row.title}{row.status === "published" ? <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">Published</span> : null}</li>)}</ul>
          <p id="delete-blog-warning">The selected blog posts and their revision histories will be permanently deleted. This action cannot be undone.</p>
          {pendingDelete.some((row) => row.status === "published") && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">{pendingDelete.filter((row) => row.status === "published").length === 1 ? "A selected article is published and will also be removed from the public website." : `${pendingDelete.filter((row) => row.status === "published").length} selected articles are published and will also be removed from the public website.`}</p>}
          {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-800">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button type="button" autoFocus disabled={busy} onClick={() => setPendingDelete(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 disabled:opacity-50">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void confirmDelete()} className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 disabled:cursor-wait disabled:opacity-60">{busy ? "Deleting…" : "Delete Permanently"}</button>
        </div>
      </section>
    </div>}
  </div>;
}
