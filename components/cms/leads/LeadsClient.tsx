"use client";

/**
 * Lead Management screen: statistics, search, filters, pagination and a lead detail panel with
 * status, assignee, admin notes and email notification status (retry). Read-only for admins without
 * `leads.update`. Personal data is fetched only from the permission-checked admin APIs and is never
 * logged.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Mail, Phone, RefreshCw, Search, X } from "lucide-react";
import {
  LEAD_STATUSES, LEAD_STATUS_LABELS, LEAD_TYPES, LEAD_TYPE_LABELS, NOTIFICATION_STATUSES, NOTIFICATION_STATUS_LABELS,
  type LeadStatus, type LeadType, type NotificationStatus,
} from "@/lib/leads/forms";

type LeadSummary = {
  id: string; reference: string; type: LeadType; formLabel: string; fullName: string | null; email: string | null; phone: string | null;
  interestedCountry: string | null; interestedUniversity: string | null; course: string | null; status: LeadStatus;
  sourceLabel: string | null; sourcePage: string | null; createdAt: string; updatedAt: string; assignedTo: string | null;
  notificationStatus: NotificationStatus;
};
type LeadDetail = LeadSummary & {
  message: string | null; details: Record<string, string | boolean>; adminNotes: string; assignedEmail: string | null;
  notification: { status: NotificationStatus; attempts: number; lastError: string | null; sentAt: string | null; nextAttemptAt: string | null };
};
type Assignee = { id: string; email: string; name: string | null };
type ListPayload = { data: LeadSummary[]; pagination: { page: number; pageSize: number; total: number }; stats: Record<string, number>; emailConfigured: boolean; canUpdate: boolean; assignees: Assignee[] };

const input = "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";
const STATUS_TONE: Record<LeadStatus, string> = { new: "bg-sky-50 text-sky-800", contacted: "bg-violet-50 text-violet-800", in_progress: "bg-amber-50 text-amber-800", converted: "bg-emerald-50 text-emerald-800", closed: "bg-slate-100 text-slate-600" };
const NOTIFY_TONE: Record<NotificationStatus, string> = { pending: "text-slate-500", sending: "text-slate-500", sent: "text-emerald-700", failed: "text-amber-700", dead: "text-rose-700", not_configured: "text-slate-500" };
const DETAIL_LABELS: Record<string, string> = { city: "City", state: "State", branch: "Preferred branch", organization: "Organisation", country: "Organisation country", formPage: "Form page", consent: "Consent", eventName: "Event", eventId: "Event ID", eventRegistrationId: "Event registration ID" };
const PAGE_NAMES: Record<string, string> = { "/": "Homepage", "/contact-us": "Contact Us", "/about-us": "About Us", "/about-us/services": "Our Services", "/about-us/career": "Career", "/about-us/partner-with-us": "Partner With Us", "/collections/blog": "Blog" };

const formatDate = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** "Homepage › Register Now → Contact Us form" */
function sourceText(lead: LeadSummary) {
  const path = lead.sourcePage?.split(/[?#]/)[0] ?? "";
  const page = PAGE_NAMES[path] ?? (path.startsWith("/universities/") || path.startsWith("/mbbs-abroad/") ? lead.interestedUniversity ?? path : path.startsWith("/countries/") ? lead.interestedCountry ?? path : path);
  return [page, lead.sourceLabel ? `› ${lead.sourceLabel}` : "", `→ ${lead.formLabel}`].filter(Boolean).join(" ");
}

export default function LeadsClient() {
  const router = useRouter();
  const params = useSearchParams();
  const [filters, setFilters] = useState({ q: "", status: "", type: "", notification: "", page: 1 });
  const [search, setSearch] = useState("");
  const [list, setList] = useState<ListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(params.get("lead"));
  const [detail, setDetail] = useState<LeadDetail | null>(null);
  const [draft, setDraft] = useState({ status: "new" as LeadStatus, adminNotes: "", assignedTo: "" });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [detailError, setDetailError] = useState("");
  const requestId = useRef(0);

  // Debounced search: one request after typing pauses.
  useEffect(() => {
    const timer = window.setTimeout(() => setFilters((current) => current.q === search.trim() ? current : { ...current, q: search.trim(), page: 1 }), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true); setError("");
    const query = new URLSearchParams({ page: String(filters.page) });
    for (const key of ["q", "status", "type", "notification"] as const) if (filters[key]) query.set(key, filters[key]);
    try {
      const response = await fetch(`/api/admin/leads?${query}`, { cache: "no-store" });
      if (response.status === 401) { router.replace("/admin/login"); return; }
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "Leads could not be loaded");
      if (id === requestId.current) setList(payload as ListPayload);
    } catch (cause) {
      if (id === requestId.current) setError(cause instanceof Error ? cause.message : "Leads could not be loaded");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [filters, router]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  const openLead = useCallback(async (id: string) => {
    setSelectedId(id); setDetail(null); setDetailError(""); setNotice("");
    try {
      const response = await fetch(`/api/admin/leads/${id}`, { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "The lead could not be loaded");
      const lead = payload.data as LeadDetail;
      setDetail(lead);
      setDraft({ status: lead.status, adminNotes: lead.adminNotes, assignedTo: lead.assignedTo ?? "" });
    } catch (cause) { setDetailError(cause instanceof Error ? cause.message : "The lead could not be loaded"); }
  }, []);
  useEffect(() => {
    if (!selectedId || detail?.id === selectedId) return;
    const timer = window.setTimeout(() => void openLead(selectedId), 0);
    return () => window.clearTimeout(timer);
  }, [selectedId, detail, openLead]);

  const canUpdate = Boolean(list?.canUpdate);
  const dirty = Boolean(detail) && (draft.status !== detail?.status || draft.adminNotes !== detail?.adminNotes || draft.assignedTo !== (detail?.assignedTo ?? ""));

  async function save() {
    if (!detail || saving) return;
    setSaving(true); setDetailError(""); setNotice("");
    try {
      const response = await fetch(`/api/admin/leads/${detail.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: draft.status, adminNotes: draft.adminNotes, assignedTo: draft.assignedTo || null, expectedUpdatedAt: detail.updatedAt }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "The lead could not be saved");
      const lead = payload.data as LeadDetail;
      setDetail(lead); setDraft({ status: lead.status, adminNotes: lead.adminNotes, assignedTo: lead.assignedTo ?? "" });
      setNotice("Lead updated.");
      void load();
    } catch (cause) { setDetailError(cause instanceof Error ? cause.message : "The lead could not be saved"); }
    finally { setSaving(false); }
  }

  async function retryEmail() {
    if (!detail || saving) return;
    setSaving(true); setDetailError(""); setNotice("");
    try {
      const response = await fetch(`/api/admin/leads/${detail.id}/notify`, { method: "POST" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "The email could not be retried");
      const lead = payload.data as LeadDetail;
      setDetail(lead);
      setNotice(lead.notification.status === "sent" ? "Email sent." : `Email status: ${NOTIFICATION_STATUS_LABELS[lead.notification.status]}.`);
      void load();
    } catch (cause) { setDetailError(cause instanceof Error ? cause.message : "The email could not be retried"); }
    finally { setSaving(false); }
  }

  // Depends on the loaded stats object itself (a `?? {}` fallback outside the memo was a new object every render).
  const loadedStats = list?.stats;
  const cards = useMemo(() => {
    const stats = loadedStats ?? {};
    return [
      { key: "total", label: "Total leads", value: stats.total ?? 0 },
      { key: "new", label: "New leads", value: stats.new ?? 0 },
      { key: "contact", label: "Contact enquiries", value: stats.contact ?? 0 },
      { key: "application", label: "Applications", value: stats.application ?? 0 },
      { key: "counselling", label: "Counselling requests", value: stats.counselling ?? 0 },
    ];
  }, [loadedStats]);
  const pages = Math.max(1, Math.ceil((list?.pagination.total ?? 0) / (list?.pagination.pageSize ?? 25)));
  const setFilter = (key: "status" | "type" | "notification", value: string) => setFilters((current) => ({ ...current, [key]: value, page: 1 }));

  return <div className="space-y-5">
    <section aria-label="Lead statistics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      {cards.map((card) => <article key={card.key} data-lead-stat={card.key} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm shadow-slate-950/[.02]"><p className="text-xs font-semibold text-slate-500">{card.label}</p><p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">{card.value}</p></article>)}
    </section>
    {list && !list.emailConfigured && <p data-testid="email-not-configured" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><AlertTriangle size={16} className="mt-0.5 shrink-0" />Email notifications are not configured yet. Leads are saved here; to also receive them by email, set LEADS_NOTIFICATION_EMAIL and the SMTP settings on the server.</p>}

    <section aria-label="Lead filters" className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
      <label className="min-w-0 flex-1 basis-56 text-xs font-semibold text-slate-600">Search
        <span className="relative mt-1 block"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, email, phone, university, reference…" className={`${input} pl-9`} /></span>
      </label>
      <label className="basis-36 text-xs font-semibold text-slate-600">Status<select value={filters.status} onChange={(event) => setFilter("status", event.target.value)} className={`${input} mt-1`}><option value="">All statuses</option>{LEAD_STATUSES.map((status) => <option key={status} value={status}>{LEAD_STATUS_LABELS[status]}</option>)}</select></label>
      <label className="basis-40 text-xs font-semibold text-slate-600">Type<select value={filters.type} onChange={(event) => setFilter("type", event.target.value)} className={`${input} mt-1`}><option value="">All types</option>{LEAD_TYPES.map((type) => <option key={type} value={type}>{LEAD_TYPE_LABELS[type]}</option>)}</select></label>
      <label className="basis-40 text-xs font-semibold text-slate-600">Email<select value={filters.notification} onChange={(event) => setFilter("notification", event.target.value)} className={`${input} mt-1`}><option value="">Any email status</option>{NOTIFICATION_STATUSES.map((status) => <option key={status} value={status}>{NOTIFICATION_STATUS_LABELS[status]}</option>)}</select></label>
    </section>

    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_26rem]">
      <section aria-label="Leads" className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><p className="text-sm font-bold text-slate-900">{list ? `${list.pagination.total} lead${list.pagination.total === 1 ? "" : "s"}` : "Leads"}</p>{loading && <span role="status" className="text-xs text-slate-500">Loading…</span>}</div>
        {list && list.data.length === 0 && !loading ? <div className="px-6 py-14 text-center"><Inbox size={22} className="mx-auto text-slate-400" /><p className="mt-3 text-sm font-semibold text-slate-700">No leads match these filters</p></div> : <ul className="divide-y divide-slate-100">
          {(list?.data ?? []).map((lead) => <li key={lead.id}><button type="button" data-lead-id={lead.id} aria-pressed={selectedId === lead.id} onClick={() => setSelectedId(lead.id)} className={`flex w-full flex-col gap-1 px-4 py-3 text-left transition hover:bg-slate-50 sm:flex-row sm:items-center sm:gap-4 ${selectedId === lead.id ? "bg-emerald-50/60" : ""}`}>
            <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-slate-900">{lead.fullName || lead.email || "—"}</span><span className="font-mono text-[11px] text-slate-400">{lead.reference}</span></span><span className="block truncate text-xs text-slate-500">{LEAD_TYPE_LABELS[lead.type]} · {sourceText(lead)}</span></span>
            <span className="flex shrink-0 items-center gap-3 text-xs"><span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_TONE[lead.status]}`}>{LEAD_STATUS_LABELS[lead.status]}</span><span className={NOTIFY_TONE[lead.notificationStatus]} title={NOTIFICATION_STATUS_LABELS[lead.notificationStatus]}><Mail size={14} className="inline" /></span><span className="text-slate-400">{formatDate(lead.createdAt)}</span></span>
          </button></li>)}
        </ul>}
        <nav aria-label="Pagination" className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500"><span>Page {filters.page} of {pages}</span><span className="flex gap-2"><button type="button" aria-label="Previous page" disabled={filters.page <= 1 || loading} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 disabled:opacity-40"><ChevronLeft size={15} /></button><button type="button" aria-label="Next page" disabled={filters.page >= pages || loading} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 disabled:opacity-40"><ChevronRight size={15} /></button></span></nav>
      </section>

      {selectedId && <aside aria-label="Lead details" className="fixed inset-0 z-40 overflow-y-auto bg-white p-4 sm:p-5 xl:sticky xl:inset-auto xl:top-24 xl:z-auto xl:max-h-[calc(100dvh-8rem)] xl:self-start xl:rounded-2xl xl:border xl:border-slate-200">
        <div className="flex items-start justify-between gap-3"><div><p className="font-mono text-xs text-slate-400">{detail?.reference ?? ""}</p><h2 className="text-lg font-bold text-slate-900">{detail ? detail.fullName || detail.email || "Lead" : "Loading…"}</h2></div><button type="button" aria-label="Close lead details" onClick={() => { setSelectedId(null); setDetail(null); }} className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={18} /></button></div>
        {detailError && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{detailError}</p>}
        {notice && <p role="status" className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
        {detail && <div className="mt-4 space-y-5 text-sm">
          <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-3 gap-y-2">
            <dt className="text-slate-500">Type</dt><dd>{LEAD_TYPE_LABELS[detail.type]}</dd>
            <dt className="text-slate-500">Email</dt><dd className="break-all">{detail.email ? <a href={`mailto:${detail.email}`} className="text-emerald-800 underline">{detail.email}</a> : "—"}</dd>
            <dt className="text-slate-500">Phone</dt><dd>{detail.phone ? <a href={`tel:${detail.phone.replace(/[^+\d]/g, "")}`} className="inline-flex items-center gap-1 text-emerald-800 underline"><Phone size={13} />{detail.phone}</a> : "—"}</dd>
            {detail.interestedUniversity && <><dt className="text-slate-500">University</dt><dd>{detail.interestedUniversity}</dd></>}
            {detail.interestedCountry && <><dt className="text-slate-500">Country</dt><dd>{detail.interestedCountry}</dd></>}
            {detail.course && <><dt className="text-slate-500">Course</dt><dd>{detail.course}</dd></>}
            {Object.entries(detail.details).map(([key, value]) => <div key={key} className="contents"><dt className="text-slate-500">{DETAIL_LABELS[key] ?? key}</dt><dd className="break-words">{typeof value === "boolean" ? (value ? "Yes" : "No") : value}</dd></div>)}
            <dt className="text-slate-500">Source</dt><dd>{sourceText(detail)}</dd>
            <dt className="text-slate-500">Page</dt><dd className="break-all">{detail.sourcePage ? <a href={detail.sourcePage} target="_blank" rel="noreferrer" className="text-emerald-800 underline">{detail.sourcePage}</a> : "—"}</dd>
            <dt className="text-slate-500">Received</dt><dd>{formatDate(detail.createdAt)}</dd>
          </dl>
          {detail.message && <div><p className="text-xs font-semibold text-slate-500">Message</p><p className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-slate-800">{detail.message}</p></div>}

          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-500">Email notification</p>
            <p data-testid="lead-notification-status" className={`mt-1 font-semibold ${NOTIFY_TONE[detail.notification.status]}`}>{NOTIFICATION_STATUS_LABELS[detail.notification.status]}</p>
            <p className="mt-0.5 text-xs text-slate-500">{detail.notification.sentAt ? `Sent ${formatDate(detail.notification.sentAt)}` : `${detail.notification.attempts} attempt${detail.notification.attempts === 1 ? "" : "s"}`}{detail.notification.lastError && detail.notification.status !== "sent" ? ` · ${detail.notification.lastError}` : ""}</p>
            {canUpdate && detail.notification.status !== "sent" && <button type="button" disabled={saving} onClick={() => void retryEmail()} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={13} />Retry email</button>}
          </div>

          <fieldset disabled={!canUpdate || saving} className="space-y-3">
            <legend className="mb-1 text-xs font-semibold text-slate-500">{canUpdate ? "Follow-up" : "Follow-up (read-only)"}</legend>
            <label className="block text-xs font-semibold text-slate-600">Status<select value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as LeadStatus }))} className={`${input} mt-1`}>{LEAD_STATUSES.map((status) => <option key={status} value={status}>{LEAD_STATUS_LABELS[status]}</option>)}</select></label>
            {canUpdate && <label className="block text-xs font-semibold text-slate-600">Assigned to<select value={draft.assignedTo} onChange={(event) => setDraft((current) => ({ ...current, assignedTo: event.target.value }))} className={`${input} mt-1`}><option value="">Unassigned</option>{(list?.assignees ?? []).map((admin) => <option key={admin.id} value={admin.id}>{admin.name ? `${admin.name} (${admin.email})` : admin.email}</option>)}</select></label>}
            {!canUpdate && detail.assignedEmail && <p className="text-xs text-slate-600">Assigned to {detail.assignedEmail}</p>}
            <label className="block text-xs font-semibold text-slate-600">Admin notes<textarea value={draft.adminNotes} onChange={(event) => setDraft((current) => ({ ...current, adminNotes: event.target.value }))} rows={4} maxLength={5000} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" /></label>
            {canUpdate && <button type="button" disabled={!dirty || saving} onClick={() => void save()} className="h-10 w-full rounded-lg bg-emerald-700 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">{saving ? "Saving…" : "Save changes"}</button>}
          </fieldset>
        </div>}
      </aside>}
    </div>
  </div>;
}
