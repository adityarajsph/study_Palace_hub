"use client";

/**
 * Event registrations screen: overview, event selection, search, status filter, pagination, details and status updates.
 * Personal data is shown only to administrators with cms.events.registrations.read; status changes need
 * cms.events.registrations.update (the server enforces both — the controls here only follow the same flags).
 */
import { useEffect, useState } from "react";
import { input } from "@/components/cms/events/EventFieldEditor";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";

type Registration = {
  id: string; eventId: string; fullName: string; email: string; phone: string; city: string; courseInterest: string;
  message: string; status: string; consent: boolean; createdAt: string;
};
const STATUSES = ["new", "contacted", "confirmed", "attended", "cancelled"];

export default function EventRegistrations({ canUpdate }: { canUpdate: boolean }) {
  const { notify } = useAdminFeedback();
  const [events, setEvents] = useState<Array<{ id: string; title: string }>>([]);
  const [eventId, setEventId] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [rows, setRows] = useState<Registration[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      const response = await fetch("/api/admin/events?pageSize=100&sort=title", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (active && response.ok) setEvents(data.data.map((item: { id: string; title: string }) => ({ id: item.id, title: item.title })));
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true); setError("");
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (eventId) params.set("eventId", eventId);
      if (status) params.set("status", status);
      if (q.trim()) params.set("q", q.trim());
      try {
        const response = await fetch(`/api/admin/events/registrations?${params.toString()}`, { cache: "no-store" });
        const data = await response.json().catch(() => null);
        if (!active) return;
        if (!response.ok) { setError(data?.error?.message ?? "Registrations could not be loaded."); setRows([]); return; }
        setRows(data.data); setTotal(data.meta.total);
      } catch {
        if (active) setError("Could not reach the server. Try again.");
      } finally { if (active) setLoading(false); }
    }, 150);
    return () => { active = false; window.clearTimeout(timer); };
  }, [eventId, status, q, page, pageSize, refresh]);

  async function setRegistrationStatus(row: Registration, next: string) {
    setError(""); setMessage("");
    try {
      const response = await fetch(`/api/admin/events/registrations/${row.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: next }) });
      const data = await response.json().catch(() => null);
      if (!response.ok) { const text = response.status === 401 ? "Your admin session has expired. Sign in again." : response.status === 403 ? "You do not have permission to update registrations." : data?.error?.message ?? "The status could not be changed. Nothing was saved."; setError(text); notify("error", text); return; }
      setMessage(`Status changed to “${next}”.`);
      notify("success", `Registration status changed to ${next}.`);
      setRows((current) => current.map((item) => item.id === row.id ? { ...item, status: data.data.status } : item));
    } catch { setError("Could not connect to the server. The registration status was not changed."); notify("error", "Could not connect to the server. Try again."); }
  }

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const eventTitle = (id: string) => events.find((item) => item.id === id)?.title ?? "Event";

  return <div className="space-y-5">
    <section aria-label="Registration filters" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-4">
      <label className="block text-xs font-semibold text-slate-700">Event<select aria-label="Event" value={eventId} onChange={(event) => { setEventId(event.target.value); setPage(1); }} className={input}><option value="">All events</option>{events.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      <label className="block text-xs font-semibold text-slate-700">Status<select aria-label="Registration status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className={input}><option value="">All statuses</option>{STATUSES.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      <label className="block text-xs font-semibold text-slate-700 md:col-span-2">Search<input aria-label="Search registrations" value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} placeholder="Name, email or phone" className={input} /></label>
    </section>
    <p className="text-sm text-slate-600">{total} registration{total === 1 ? "" : "s"}{eventId ? ` for ${eventTitle(eventId)}` : ""}</p>
    {(error || message) && <p role={error ? "alert" : "status"} className={`rounded-lg px-4 py-2.5 text-sm ${error ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-900"}`}>{error || message}</p>}

    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[900px] text-left text-sm">
        <caption className="sr-only">Event registrations</caption>
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th scope="col" className="px-3 py-3">Student</th><th scope="col" className="px-3 py-3">Event</th><th scope="col" className="px-3 py-3">Contact</th><th scope="col" className="px-3 py-3">City</th><th scope="col" className="px-3 py-3">Registered</th><th scope="col" className="px-3 py-3">Status</th><th scope="col" className="px-3 py-3">Details</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {loading && <tr><td colSpan={7} className="px-3 py-10 text-center text-slate-500">Loading registrations…</td></tr>}
          {!loading && rows.length === 0 && <tr><td colSpan={7} className="px-3 py-10 text-center text-slate-500">No registrations match these filters.</td></tr>}
          {!loading && rows.map((row) => <tr key={row.id} className="align-top">
            <td className="px-3 py-3 font-semibold text-slate-900">{row.fullName}</td>
            <td className="px-3 py-3 text-slate-700">{eventTitle(row.eventId)}</td>
            <td className="px-3 py-3 text-xs text-slate-700"><p>{row.email}</p><p>{row.phone}</p></td>
            <td className="px-3 py-3 text-slate-700">{row.city || "—"}</td>
            <td className="px-3 py-3 text-xs text-slate-500">{new Date(row.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td>
            <td className="px-3 py-3">{canUpdate ? <select aria-label={`Status of ${row.fullName}`} value={row.status} onChange={(event) => void setRegistrationStatus(row, event.target.value)} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs">{STATUSES.map((item) => <option key={item} value={item}>{item}</option>)}</select> : <span className="text-xs">{row.status}</span>}</td>
            <td className="px-3 py-3"><button type="button" onClick={() => setOpen(open === row.id ? null : row.id)} aria-expanded={open === row.id} className="rounded-md border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">{open === row.id ? "Hide" : "View"}</button>
              {open === row.id && <dl className="mt-3 grid gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                <div><dt className="font-semibold">Course of interest</dt><dd>{row.courseInterest || "—"}</dd></div>
                <div><dt className="font-semibold">Message</dt><dd className="whitespace-pre-line">{row.message || "—"}</dd></div>
                <div><dt className="font-semibold">Consent given</dt><dd>{row.consent ? "Yes" : "No"}</dd></div>
              </dl>}
            </td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <nav aria-label="Pagination" className="flex items-center justify-between text-sm">
      <p>Page {page} of {pages}</p>
      <div className="flex gap-2"><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold disabled:opacity-40">Previous</button><button type="button" disabled={page >= pages || loading} onClick={() => setPage((value) => Math.min(pages, value + 1))} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold disabled:opacity-40">Next</button></div>
    </nav>
    <button type="button" onClick={() => setRefresh((value) => value + 1)} className="text-xs font-semibold text-emerald-800 underline">Refresh</button>
    <p className="text-[11px] leading-4 text-slate-500">Registrations are personal data. CSV export is not available: no verified export service is configured in this module. Email confirmations are not sent.</p>
  </div>;
}
