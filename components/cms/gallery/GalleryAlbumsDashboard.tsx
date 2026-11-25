"use client";

/**
 * Gallery album management: statistics, search, category/status/date filters, sorting, pagination and row actions.
 * Every action calls the database-backed admin API and reports only what the server confirmed.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { Trash2 } from "lucide-react";

type AlbumItem = {
  id: string; slug: string; title: string; categoryId: string; categoryName: string; albumDate: string | null; location: string;
  coverUrl: string; photoCount: number; status: string; featured: boolean; publishedVersion: number | null; draftVersion: number;
  updatedAt: string; publishedAt: string | null;
};
type Category = { id: string; name: string };
type Stats = { totalAlbums: number; published: number; drafts: number; archived: number; totalPhotos: number; totalCategories: number };

const TAB_STATUS: Record<string, string> = { all: "all", published: "published", drafts: "draft", archived: "archived" };
const TABS: Array<{ key: keyof typeof TAB_STATUS; label: string }> = [
  { key: "all", label: "All Albums" }, { key: "published", label: "Published Albums" }, { key: "drafts", label: "Drafts" }, { key: "archived", label: "Archived Albums" },
];
const PAGE_SIZE = 20;
const field = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";
const button = "rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";

export default function GalleryAlbumsDashboard({ initialTab, canPublish }: { initialTab: string; canPublish: boolean }) {
  const router = useRouter();
  const { notify, confirm } = useAdminFeedback();
  const tab = (TABS.some((item) => item.key === initialTab) ? initialTab : "all") as keyof typeof TAB_STATUS;
  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState("updated");
  const [page, setPage] = useState(1);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<AlbumItem[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetch("/api/admin/gallery/categories", { cache: "no-store" }).then((response) => response.ok ? response.json() : null).then((payload) => {
      if (active && payload?.data) setCategories(payload.data.map((item: Category) => ({ id: item.id, name: item.name })));
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true); setError("");
      const params = new URLSearchParams({ status: TAB_STATUS[tab], sort, page: String(page), pageSize: String(PAGE_SIZE) });
      if (q.trim()) params.set("q", q.trim());
      if (categoryId) params.set("categoryId", categoryId);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      try {
        const response = await fetch(`/api/admin/gallery/albums?${params.toString()}`, { cache: "no-store" });
        const payload = await response.json().catch(() => null);
        if (!active) return;
        if (!response.ok) { setError(payload?.error?.message ?? "Albums could not be loaded."); setItems([]); return; }
        setItems(payload.data); setTotal(payload.meta.total); setStats(payload.meta.stats);
      } catch {
        if (active) setError("Could not reach the server. Try again.");
      } finally { if (active) setLoading(false); }
    }, 150);
    return () => { active = false; window.clearTimeout(timer); };
  }, [tab, q, categoryId, from, to, sort, page, refresh]);

  const act = useCallback(async (item: AlbumItem, action: string, body?: Record<string, unknown>) => {
    if (action === "delete") {
      const published = item.status === "published";
      const message = `Are you sure you want to delete “${item.title}”?\n\nThis album contains ${item.photoCount} photograph${item.photoCount === 1 ? "" : "s"}. The album and its associated album-owned photograph entries will be permanently deleted.${published ? " It will also be removed from the public website." : ""}\n\nReusable Media Library images and other albums will remain unchanged.\n\nThis action cannot be undone.`;
      if (!await confirm({ title: "Delete Album?", message, confirmLabel: "Delete", danger: true })) return;
    }
    setBusyId(item.id); setError(""); setMessage("");
    try {
      const response = action === "delete"
        ? await fetch(`/api/admin/gallery/albums/${item.id}`, { method: "DELETE" })
        : await fetch(`/api/admin/gallery/albums/${item.id}/${action}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
      const payload = await response.json().catch(() => null);
      if (!response.ok) { setError(payload?.error?.message ?? "The action was not completed. Nothing changed."); return; }
      const labels: Record<string, string> = { publish: "published", unpublish: "moved to drafts", archive: "archived", restore: "restored to drafts", duplicate: "copied as a new draft", delete: "deleted" };
      setMessage(action === "delete" ? "Album deleted successfully." : `“${item.title}” ${labels[action] ?? "updated"}.`);
      notify("success", action === "delete" ? "Album deleted successfully." : `Album ${labels[action] ?? "updated"} successfully.`);
      setRefresh((value) => value + 1);
    } catch {
      setError("Could not reach the server. Nothing changed.");
    } finally { setBusyId(null); }
  }, [confirm, notify]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const resetPage = () => setPage(1);

  return (
    <div className="space-y-5">
      <section aria-label="Gallery overview" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          ["Total albums", stats?.totalAlbums], ["Published", stats?.published], ["Drafts", stats?.drafts],
          ["Archived", stats?.archived], ["Photographs", stats?.totalPhotos], ["Categories", stats?.totalCategories],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{value ?? "—"}</p>
          </div>
        ))}
      </section>

      <nav aria-label="Album views" className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <Link key={item.key} href={item.key === "all" ? "/admin/dashboard/gallery" : `/admin/dashboard/gallery?tab=${item.key}`} scroll={false}
            onClick={() => { setPage(1); }}
            aria-current={tab === item.key ? "page" : undefined}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${tab === item.key ? "bg-emerald-700 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}>
            {item.label}
          </Link>
        ))}
      </nav>

      <section aria-label="Album filters" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2 xl:grid-cols-6">
        <label className="block text-xs font-semibold text-slate-700 xl:col-span-2">Search by title
          <input aria-label="Search albums" value={q} onChange={(event) => { setQ(event.target.value); resetPage(); }} placeholder="Album title" className={`${field} mt-1 w-full`} />
        </label>
        <label className="block text-xs font-semibold text-slate-700">Category
          <select aria-label="Category filter" value={categoryId} onChange={(event) => { setCategoryId(event.target.value); resetPage(); }} className={`${field} mt-1 w-full`}>
            <option value="">All categories</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <label className="block text-xs font-semibold text-slate-700">Album date from
          <input type="date" aria-label="Album date from" value={from} onChange={(event) => { setFrom(event.target.value); resetPage(); }} className={`${field} mt-1 w-full`} />
        </label>
        <label className="block text-xs font-semibold text-slate-700">Album date to
          <input type="date" aria-label="Album date to" value={to} onChange={(event) => { setTo(event.target.value); resetPage(); }} className={`${field} mt-1 w-full`} />
        </label>
        <label className="block text-xs font-semibold text-slate-700">Sort
          <select aria-label="Sort albums" value={sort} onChange={(event) => { setSort(event.target.value); resetPage(); }} className={`${field} mt-1 w-full`}>
            <option value="updated">Last updated</option>
            <option value="date">Album date (newest)</option>
            <option value="title">Title A–Z</option>
          </select>
        </label>
      </section>

      {(error || message) && <p role={error ? "alert" : "status"} className={`rounded-lg px-4 py-2.5 text-sm ${error ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-900"}`}>{error || message}</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[980px] text-left text-sm">
          <caption className="sr-only">Image Gallery albums</caption>
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-3 py-3">Cover</th><th scope="col" className="px-3 py-3">Album</th><th scope="col" className="px-3 py-3">Category</th>
              <th scope="col" className="px-3 py-3">Photos</th><th scope="col" className="px-3 py-3">Album date</th><th scope="col" className="px-3 py-3">Location</th>
              <th scope="col" className="px-3 py-3">Status</th><th scope="col" className="px-3 py-3">Last updated</th><th scope="col" className="px-3 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && <tr><td colSpan={9} className="px-3 py-10 text-center text-slate-500">Loading albums…</td></tr>}
            {!loading && items.length === 0 && <tr><td colSpan={9} className="px-3 py-10 text-center text-slate-500">No albums match these filters. <Link href="/admin/dashboard/gallery/new" className="font-semibold text-emerald-800 underline">Create an album</Link>.</td></tr>}
            {!loading && items.map((item) => (
              <tr key={item.id} className="align-middle">
                <td className="px-3 py-2">
                  <CoverThumb url={item.coverUrl} />
                </td>
                <td className="px-3 py-2"><Link href={`/admin/dashboard/gallery/${item.id}`} className="font-semibold text-slate-900 hover:text-emerald-800">{item.title}</Link><p className="text-xs text-slate-500">/{item.slug}</p></td>
                <td className="px-3 py-2 text-slate-700">{item.categoryName}</td>
                <td className="px-3 py-2 tabular-nums text-slate-700">{item.photoCount}</td>
                <td className="px-3 py-2 text-slate-700">{item.albumDate ?? "—"}</td>
                <td className="px-3 py-2 text-slate-700">{item.location || "—"}</td>
                <td className="px-3 py-2"><StatusBadge status={item.status} /></td>
                <td className="px-3 py-2 text-xs text-slate-500">{new Date(item.updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1.5">
                    <Link href={`/admin/dashboard/gallery/${item.id}`} className={button}>Edit</Link>
                    {item.status === "published"
                      ? <a href={`/${item.slug}`} target="_blank" rel="noreferrer" className={button}>View live</a>
                      : <Link href={`/admin/dashboard/gallery/${item.id}?view=public`} className={button}>Preview</Link>}
                    <button type="button" className={button} disabled={busyId === item.id} onClick={() => void act(item, "duplicate")}>Duplicate</button>
                    {canPublish && item.status !== "archived" && (
                      item.status === "published"
                        ? <button type="button" className={button} disabled={busyId === item.id} onClick={() => void act(item, "unpublish")}>Unpublish</button>
                        : <button type="button" className={button} disabled={busyId === item.id || item.photoCount === 0} onClick={() => void act(item, "publish", { expectedVersion: item.draftVersion })}>Publish</button>
                    )}
                    {item.status !== "archived"
                      ? <button type="button" className={button} disabled={busyId === item.id} onClick={() => void act(item, "archive")}>Archive</button>
                      : <button type="button" className={button} disabled={busyId === item.id} onClick={() => void act(item, "restore")}>Restore</button>}
                    {(item.status === "draft" && item.publishedVersion === null || canPublish) && <button type="button" className={`${button} inline-flex items-center gap-1 border-rose-200 text-rose-700 hover:bg-rose-50`} disabled={busyId === item.id} onClick={() => void act(item, "delete")}><Trash2 size={13} aria-hidden />Delete</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <nav aria-label="Pagination" className="flex items-center justify-between text-sm">
        <p>{total} album{total === 1 ? "" : "s"} · Page {page} of {pages}</p>
        <div className="flex gap-2">
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} className={button}>Previous</button>
          <button type="button" disabled={page >= pages || loading} onClick={() => setPage((value) => Math.min(pages, value + 1))} className={button}>Next</button>
        </div>
      </nav>
      <button type="button" onClick={() => { router.refresh(); setRefresh((value) => value + 1); }} className="text-xs font-semibold text-emerald-800 underline">Refresh</button>
    </div>
  );
}

/** Cover thumbnail of a row (a Media Library image, sized by its container). */
function CoverThumb({ url }: { url: string }) {
  return (
    <div className="h-12 w-16 overflow-hidden rounded-md bg-slate-100">
      {url
        // eslint-disable-next-line @next/next/no-img-element -- CMS media thumbnail
        ? <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
        : <span className="flex h-full items-center justify-center text-[10px] text-slate-400">No cover</span>}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const style = status === "published" ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : status === "archived" ? "bg-slate-100 text-slate-600 ring-slate-300" : "bg-amber-50 text-amber-800 ring-amber-200";
  const label = status === "published" ? "Published" : status === "archived" ? "Archived" : "Draft";
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${style}`}>{label}</span>;
}
