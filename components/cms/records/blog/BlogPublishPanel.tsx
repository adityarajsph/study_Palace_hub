"use client";

/**
 * Editor "Publish" tab: publication & review status, review workflow (submit / request changes / approve),
 * scheduled publication (date, time, timezone → exact UTC instant), writer / editor / reviewer assignment,
 * revision history (open in editor or restore as a new draft) and the review/publication timeline.
 * Every action is authorised and validated by the server; buttons only reflect what the server allows.
 */
import { useEffect, useState } from "react";
import type { BlogArticle } from "@/lib/cms/blogs/public";
import { blogApi, formatDateTime, STATUS_LABEL } from "@/components/cms/records/blog/blogApi";

export type BlogPostMeta = {
  id: string; status: string; workflowStatus?: string; reviewNotes?: string; draftVersion: number; publishedVersion: number | null;
  scheduledFor?: string | null; scheduledVersion?: number | null; scheduleError?: string | null;
  writerId?: string | null; editorId?: string | null; reviewerId?: string | null;
  versions?: Array<{ id: string; version: number; createdAt: string; createdByEmail?: string | null; snapshot: BlogArticle }>;
  events?: Array<{ id: string; action: string; fromStatus: string | null; toStatus: string | null; version: number | null; note: string; createdAt: string; adminEmail: string | null }>;
};
const field = "mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";
const button = "inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:border-emerald-400 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50";
const TIMEZONES = ["Asia/Kolkata", "UTC", "Europe/Moscow", "Asia/Tashkent", "Asia/Bishkek", "Asia/Almaty", "Asia/Tbilisi", "Asia/Dubai", "Europe/London"];

/** Wall-clock time in an IANA timezone → ISO instant (no library: offset taken from Intl). */
export function zonedToIso(local: string, timeZone: string): string {
  const [date, time] = local.split("T"); const [y, m, d] = date.split("-").map(Number); const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(guess)).map((part) => [part.type, part.value]));
  const asZone = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  return new Date(guess - (asZone - guess)).toISOString();
}

export default function BlogPublishPanel({ post, dirty, onReload, onOpenRevision }: { post: BlogPostMeta; dirty: boolean; onReload: () => Promise<void>; onOpenRevision: (article: BlogArticle) => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [note, setNote] = useState("");
  const [when, setWhen] = useState("");
  const [zone, setZone] = useState("Asia/Kolkata");
  const [team, setTeam] = useState<Array<{ id: string; email: string }> | null>(null);
  useEffect(() => { blogApi<{ data: Array<{ id: string; email: string }> }>("/api/admin/blog-team").then((r) => setTeam(r.data)).catch(() => setTeam(null)); }, []);
  async function act(body: Record<string, unknown>, done: string) {
    if (dirty && body.action !== "assign" && body.action !== "cancel_schedule") { setMessage({ ok: false, text: "Save the draft first: workflow actions apply to the saved revision." }); return; }
    setBusy(true); setMessage(null);
    try { await blogApi(`/api/admin/blogs/${post.id}/workflow`, { method: "POST", json: body }); setMessage({ ok: true, text: done }); setNote(""); await onReload(); }
    catch (error) { setMessage({ ok: false, text: error instanceof Error ? error.message : "Action failed" }); }
    finally { setBusy(false); }
  }
  const workflow = post.workflowStatus ?? "draft";
  return <div className="space-y-5 text-sm" data-blog-publish-panel>
    <section className="rounded-xl border border-slate-200 p-3">
      <div className="flex flex-wrap gap-2 text-[11px] font-bold uppercase">
        <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-700">{STATUS_LABEL[post.status] ?? post.status}</span>
        <span className="rounded-full bg-blue-50 px-2 py-1 text-blue-800">{STATUS_LABEL[workflow] ?? workflow}</span>
        {post.scheduledFor && <span className="rounded-full bg-violet-50 px-2 py-1 text-violet-800">Scheduled</span>}
      </div>
      <p className="mt-2 text-xs text-slate-600">Draft v{post.draftVersion}{post.publishedVersion ? ` · live v${post.publishedVersion}` : " · not published"}</p>
      {post.reviewNotes && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900"><strong>Review notes:</strong> {post.reviewNotes}</p>}
    </section>
    {message && <p role={message.ok ? "status" : "alert"} className={`rounded-lg p-2 text-xs ${message.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>{message.text}</p>}

    <section aria-label="Review workflow" className="space-y-2">
      <h3 className="text-xs font-bold text-slate-800">Review</h3>
      <textarea aria-label="Review note" value={note} onChange={(event) => setNote(event.target.value)} rows={2} maxLength={2000} placeholder="Note for the writer / reviewer" className={field} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !["draft", "changes_requested", "approved"].includes(workflow)} onClick={() => void act({ action: "submit_review", note, expectedVersion: post.draftVersion }, "Submitted for review")} className={button}>Submit for review</button>
        <button type="button" disabled={busy || !["in_review", "approved"].includes(workflow)} onClick={() => void act({ action: "request_changes", note, expectedVersion: post.draftVersion }, "Changes requested")} className={button}>Request changes</button>
        <button type="button" disabled={busy || workflow !== "in_review"} onClick={() => void act({ action: "approve", note, expectedVersion: post.draftVersion }, "Approved")} className={button}>Approve</button>
      </div>
    </section>

    <section aria-label="Scheduled publishing" className="space-y-2">
      <h3 className="text-xs font-bold text-slate-800">Schedule</h3>
      {post.scheduledFor ? <div className="rounded-lg bg-violet-50 p-2 text-xs text-violet-900">Revision v{post.scheduledVersion} publishes {formatDateTime(post.scheduledFor)} (your time).{post.scheduleError && <span className="mt-1 block font-semibold text-rose-700">Scheduler error: {post.scheduleError}</span>}
        <button type="button" disabled={busy} onClick={() => void act({ action: "cancel_schedule" }, "Schedule cancelled")} className={`${button} mt-2`}>Cancel schedule</button></div> : null}
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <label className="text-xs font-semibold text-slate-700">Publication date & time<input aria-label="Publication date and time" type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} className={field} /></label>
        <label className="text-xs font-semibold text-slate-700">Timezone<select aria-label="Timezone" value={zone} onChange={(event) => setZone(event.target.value)} className={field}>{TIMEZONES.map((tz) => <option key={tz}>{tz}</option>)}</select></label>
      </div>
      <button type="button" disabled={busy || !when} onClick={() => void act({ action: "schedule", scheduledFor: zonedToIso(when, zone), timezone: zone, expectedVersion: post.draftVersion }, post.scheduledFor ? "Schedule changed" : "Scheduled")} className={button}>{post.scheduledFor ? "Change schedule" : "Schedule this revision"}</button>
      <p className="text-[10px] leading-4 text-slate-500">The saved revision (v{post.draftVersion}) is published at that time by the server scheduler; later edits stay drafts until scheduled or published again.</p>
    </section>

    {team && <section aria-label="Content ownership" className="space-y-2">
      <h3 className="text-xs font-bold text-slate-800">Ownership</h3>
      {(["writerId", "editorId", "reviewerId"] as const).map((key) => <label key={key} className="block text-xs font-semibold capitalize text-slate-700">{key.replace("Id", "")}
        <select aria-label={key} value={post[key] ?? ""} disabled={busy} onChange={(event) => void act({ action: "assign", [key]: event.target.value || null }, "Assignment saved")} className={field}>
          <option value="">Unassigned</option>{team.map((member) => <option key={member.id} value={member.id}>{member.email}</option>)}
        </select></label>)}
    </section>}

    <section aria-label="Revision history" className="space-y-2">
      <h3 className="text-xs font-bold text-slate-800">Revision history</h3>
      <ul className="max-h-64 space-y-1 overflow-y-auto">{(post.versions ?? []).map((version) => <li key={version.id} className="rounded-lg border border-slate-100 p-2">
        <p className="text-xs font-semibold text-slate-800">v{version.version}{version.version === post.publishedVersion ? " · live" : ""}{version.version === post.scheduledVersion ? " · scheduled" : ""}</p>
        <p className="text-[11px] text-slate-500">{formatDateTime(version.createdAt)}{version.createdByEmail ? ` · ${version.createdByEmail}` : ""}</p>
        <div className="mt-1 flex gap-2"><button type="button" className={button} onClick={() => onOpenRevision(version.snapshot)}>Open in editor</button>
          <button type="button" className={button} disabled={busy || version.version === post.draftVersion} onClick={() => void act({ action: "restore_revision", version: version.version, expectedVersion: post.draftVersion }, `Restored v${version.version} as a new draft`)}>Restore as new draft</button></div>
      </li>)}</ul>
    </section>

    <section aria-label="Activity" className="space-y-1">
      <h3 className="text-xs font-bold text-slate-800">Activity</h3>
      <ol className="max-h-48 space-y-1 overflow-y-auto text-[11px] text-slate-600">{(post.events ?? []).map((event) => <li key={event.id}><span className="font-semibold text-slate-800">{event.action.replaceAll("_", " ")}</span>{event.toStatus && event.fromStatus !== event.toStatus ? ` → ${STATUS_LABEL[event.toStatus] ?? event.toStatus}` : ""} · {formatDateTime(event.createdAt)}{event.adminEmail ? ` · ${event.adminEmail}` : ""}{event.note ? ` — ${event.note}` : ""}</li>)}</ol>
    </section>
  </div>;
}
