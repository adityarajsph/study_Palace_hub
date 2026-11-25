"use client";

/**
 * Events management dashboard: statistics, search, filters (status, lifecycle, category, city, date range), sorting,
 * pagination and row actions. Uses only the Event admin APIs; every action reports the server's result.
 */
import Link from "next/link";
import OptionalImage from "@/components/ui/OptionalImage";
import { useEffect, useState } from "react";
import { Archive, CalendarPlus, Copy, Eye, Globe, Pencil, Trash2, XCircle, Undo2 } from "lucide-react";
import { input } from "@/components/cms/events/EventFieldEditor";
import { LIFECYCLE_LABELS } from "@/lib/cms/events/dates";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { deleteConfirmMessage, deletedNotice } from "@/lib/cms/events/deletion-copy";

type Row = {
  id: string; slug: string; title: string; status: string; lifecycle: keyof typeof LIFECYCLE_LABELS; hasDraftChanges: boolean;
  startAt: string; endAt: string; timezone: string; city: string; venueName: string; featuredImage: string; category?: string;
  registrations: number; draftVersion: number; publishedVersion: number | null; updatedAt: string; scheduledFor: string | null; neverPublished: boolean;
};
type Stats = { total: number; published: number; drafts: number; archived: number; scheduled: number; upcoming: number; ongoing: number; past: number; cancelled: number };
const EMPTY_STATS: Stats = { total: 0, published: 0, drafts: 0, archived: 0, scheduled: 0, upcoming: 0, ongoing: 0, past: 0, cancelled: 0 };

const STATUS_TABS: Array<{ value: string; label: string; query: Record<string, string> }> = [
  { value: "all", label: "All Events", query: {} },
  { value: "upcoming", label: "Upcoming Events", query: { lifecycle: "upcoming" } },
  { value: "ongoing", label: "Ongoing Events", query: { lifecycle: "ongoing" } },
  { value: "past", label: "Past Events", query: { lifecycle: "completed" } },
  { value: "draft", label: "Drafts", query: { status: "draft" } },
  { value: "scheduled", label: "Scheduled", query: { status: "scheduled" } },
  { value: "cancelled", label: "Cancelled", query: { lifecycle: "cancelled" } },
  { value: "archived", label: "Archived", query: { status: "archived" } },
];



export default function EventsDashboard({ initialTab = "all", canPublish, canWrite = false }: { initialTab?: string; canPublish: boolean; canWrite?: boolean }) {
  const { notify, confirm } = useAdminFeedback();
  const tab = STATUS_TABS.find((item) => item.value === initialTab) ?? STATUS_TABS[0];
  const [rows, setRows] = useState<Row[]>([]);
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [city, setCity] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState("updated");
  const [refresh, setRefresh] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Loads the current page from the list API (filters, sort and page are query parameters of the request).
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true); setError("");
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), sort, ...tab.query });
      if (q.trim()) params.set("q", q.trim());
      if (category.trim()) params.set("category", category.trim());
      if (city.trim()) params.set("city", city.trim());
      if (from) params.set("from", new Date(from).toISOString());
      if (to) params.set("to", new Date(`${to}T23:59:59`).toISOString());
      try {
        const response = await fetch(`/api/admin/events?${params.toString()}`, { cache: "no-store" });
        const data = await response.json().catch(() => null);
        if (!active) return;
        if (!response.ok) { setError(data?.error?.message ?? "The events could not be loaded."); setRows([]); return; }
        setRows(data.data); setTotal(data.meta.total); setStats(data.meta.stats ?? EMPTY_STATS);
      } catch {
        if (active) setError("Could not reach the server. Check your connection and try again.");
      } finally { if (active) setLoading(false); }
    }, 150);
    return () => { active = false; window.clearTimeout(timer); };
  }, [page, pageSize, sort, tab.value, q, category, city, from, to, refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  async function act(row: Row, name: "publish" | "unpublish" | "archive" | "cancel" | "duplicate" | "delete") {
    const labels: Record<string, string> = { publish: "published", unpublish: "unpublished", archive: "archived", cancel: "cancelled", duplicate: "duplicated", delete: "deleted" };
    const confirmation = name === "cancel" ? { title: "Cancel event?", message: `Cancel “${row.title}”? Registration closes.`, confirmLabel: "Cancel event" }
      : name === "archive" ? { title: "Archive event?", message: `Archive “${row.title}”? It leaves every public list.`, confirmLabel: "Archive event" }
        : null;
    if (name === "delete") {
      // Shown before any request: a cancelled dialog changes nothing. The server re-checks everything.
      if (!await confirm({ title: "Delete Event?", message: deleteConfirmMessage(row.title, row.registrations, row.status, false), confirmLabel: "Delete", danger: true })) return;
    } else if (confirmation && !await confirm({ ...confirmation, danger: true })) return;
    setBusyId(row.id); setError(""); setMessage("");
    try {
      let response: Response;
      if (name === "delete") response = await fetch(`/api/admin/events/${row.id}`, { method: "DELETE" });
      else {
        const body = name === "publish" || name === "cancel" ? JSON.stringify({ expectedVersion: row.draftVersion }) : undefined;
        response = await fetch(`/api/admin/events/${row.id}/${name}`, { method: "POST", headers: body ? { "Content-Type": "application/json" } : undefined, body });
      }
      const data = await response.json().catch(() => null);
      if (!response.ok) { const message = response.status === 401 ? "Your admin session has expired. Sign in again." : response.status === 403 ? "You do not have permission to perform this event action." : `${row.title}: ${data?.error?.message ?? "The action failed. Nothing was changed."}`; setError(message); notify("error", message); return; }
      setMessage(`“${row.title}” ${labels[name]}.`);
      notify("success", name === "delete" ? deletedNotice(Number(data?.data?.registrationsDeleted ?? 0)) : `Event ${labels[name]} successfully.`);
      setRefresh((value) => value + 1);
    } catch {
      const message = `${row.title}: could not reach the server. Nothing was confirmed; check the status and try again.`; setError(message); notify("error", message);
    } finally { setBusyId(null); }
  }

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const cards: Array<[string, number]> = [["Total Events", stats.total], ["Published", stats.published], ["Upcoming", stats.upcoming], ["Ongoing", stats.ongoing], ["Completed", stats.past], ["Drafts", stats.drafts], ["Scheduled", stats.scheduled], ["Cancelled", stats.cancelled]];

  return <div className="space-y-6">
    <section aria-label="Event statistics" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {cards.map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{value}</p></div>)}
    </section>

    <nav aria-label="Event views" className="flex flex-wrap gap-2">
      {STATUS_TABS.map((item) => <Link key={item.value} href={item.value === "all" ? "/admin/dashboard/events" : `/admin/dashboard/events?tab=${item.value}`} aria-current={tab.value === item.value ? "page" : undefined} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${tab.value === item.value ? "bg-emerald-700 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{item.label}</Link>)}
    </nav>

    <section aria-label="Filters" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-3 xl:grid-cols-6">
      <label className="block text-xs font-semibold text-slate-700 md:col-span-2">Search<input aria-label="Search events" value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} placeholder="Title, web address or city" className={input} /></label>
      <label className="block text-xs font-semibold text-slate-700">Category<input aria-label="Category filter" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} className={input} /></label>
      <label className="block text-xs font-semibold text-slate-700">City<input aria-label="City filter" value={city} onChange={(event) => { setCity(event.target.value); setPage(1); }} className={input} /></label>
      <label className="block text-xs font-semibold text-slate-700">Starts from<input aria-label="Starts from" type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} className={input} /></label>
      <label className="block text-xs font-semibold text-slate-700">Starts until<input aria-label="Starts until" type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(1); }} className={input} /></label>
      <label className="block text-xs font-semibold text-slate-700">Sort by<select aria-label="Sort by" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }} className={input}><option value="updated">Last updated</option><option value="start">Event date</option><option value="title">Title</option></select></label>
    </section>

    {(message || error) && <p role={error ? "alert" : "status"} className={`rounded-lg px-4 py-2.5 text-sm ${error ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-900"}`}>{error || message}</p>}

    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[1100px] text-left text-sm">
        <caption className="sr-only">Events</caption>
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr><th scope="col" className="px-3 py-3">Image</th><th scope="col" className="px-3 py-3">Event</th><th scope="col" className="px-3 py-3">Category</th><th scope="col" className="px-3 py-3">City</th><th scope="col" className="px-3 py-3">Venue</th><th scope="col" className="px-3 py-3">Date and time</th><th scope="col" className="px-3 py-3">Publication</th><th scope="col" className="px-3 py-3">Lifecycle</th><th scope="col" className="px-3 py-3 text-right">Registrations</th><th scope="col" className="px-3 py-3">Last updated</th><th scope="col" className="px-3 py-3">Actions</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {loading && <tr><td colSpan={11} className="px-3 py-10 text-center text-slate-500">Loading events…</td></tr>}
          {!loading && rows.length === 0 && <tr><td colSpan={11} className="px-3 py-10 text-center text-slate-500">No events match these filters.{tab.value === "all" && " Create an event to get started."}</td></tr>}
          {!loading && rows.map((row) => {
            const when = row.startAt ? new Date(row.startAt).toLocaleString("en-IN", { timeZone: row.timezone, dateStyle: "medium", timeStyle: "short" }) : "Not set";
            const published = row.status === "published";
            return <tr key={row.id} className="align-top">
              <td className="px-3 py-3"><div className="relative h-10 w-16 overflow-hidden rounded-md bg-slate-100">{row.featuredImage && <OptionalImage src={row.featuredImage} alt="" fill sizes="64px" className="object-cover" />}</div></td>
              <td className="px-3 py-3"><p className="font-semibold text-slate-900">{row.title || "Untitled"}</p><p className="text-xs text-slate-500">/{row.slug}</p></td>
              <td className="px-3 py-3 text-slate-700">{row.category || "—"}</td>
              <td className="px-3 py-3 text-slate-700">{row.city || "—"}</td>
              <td className="px-3 py-3 text-slate-700">{row.venueName || "—"}</td>
              <td className="px-3 py-3 text-slate-700">{when}</td>
              <td className="px-3 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${published ? "bg-emerald-100 text-emerald-800" : row.status === "archived" ? "bg-slate-200 text-slate-700" : "bg-amber-100 text-amber-800"}`}>{row.status === "archived" ? "Archived" : published ? (row.hasDraftChanges ? "Published · changes" : "Published") : row.scheduledFor ? "Scheduled" : "Draft"}</span></td>
              <td className="px-3 py-3 text-xs text-slate-700">{LIFECYCLE_LABELS[row.lifecycle] ?? row.lifecycle}</td>
              <td className="px-3 py-3 text-right tabular-nums text-slate-700">{row.registrations}</td>
              <td className="px-3 py-3 text-xs text-slate-500">{new Date(row.updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td>
              <td className="px-3 py-3"><div className="flex flex-wrap gap-1.5 text-xs">
                <Link href={`/admin/dashboard/events/${row.id}`} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50"><Pencil size={12} />Edit</Link>
                {published ? <a href={`/${row.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50"><Eye size={12} />View live</a> : <Link href={`/admin/dashboard/events/${row.id}`} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50"><Eye size={12} />Preview</Link>}
                <button type="button" disabled={busyId === row.id} onClick={() => void act(row, "duplicate")} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"><Copy size={12} />Duplicate</button>
                {canPublish && row.status !== "archived" && !published && <button type="button" disabled={busyId === row.id} onClick={() => void act(row, "publish")} className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2 py-1 font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"><Globe size={12} />Publish</button>}
                {canPublish && published && <button type="button" disabled={busyId === row.id} onClick={() => void act(row, "unpublish")} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"><Undo2 size={12} />Unpublish</button>}
                {canPublish && row.status !== "archived" && row.lifecycle !== "cancelled" && <button type="button" disabled={busyId === row.id} onClick={() => void act(row, "cancel")} className="inline-flex items-center gap-1 rounded-md border border-amber-300 px-2 py-1 font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-40"><XCircle size={12} />Cancel</button>}
                {canPublish && row.status !== "archived" && <button type="button" disabled={busyId === row.id} onClick={() => void act(row, "archive")} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"><Archive size={12} />Archive</button>}
                {canWrite && (canPublish || (row.neverPublished && row.status === "draft")) && <button type="button" disabled={busyId === row.id} onClick={() => void act(row, "delete")} className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"><Trash2 size={12} />Delete</button>}
                {row.scheduledFor && <span className="inline-flex items-center gap-1 px-1 text-slate-500"><CalendarPlus size={12} />Scheduled</span>}
              </div></td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>

    <nav aria-label="Pagination" className="flex items-center justify-between text-sm text-slate-700">
      <p>{total} event{total === 1 ? "" : "s"} · page {page} of {pages}</p>
      <div className="flex gap-2">
        <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold disabled:opacity-40">Previous</button>
        <button type="button" disabled={page >= pages || loading} onClick={() => setPage((value) => Math.min(pages, value + 1))} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold disabled:opacity-40">Next</button>
      </div>
    </nav>
  </div>;
}
