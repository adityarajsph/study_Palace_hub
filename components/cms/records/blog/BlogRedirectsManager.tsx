"use client";

/**
 * Blog redirects (permanent): automatic ones created when a published article's slug changes plus manual ones.
 * The server enforces local paths only, no loops / chains, and refuses a source still used by an article.
 */
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { blogApi, BlogRequestError, formatDateTime } from "@/components/cms/records/blog/blogApi";

type Redirect = { id: string; oldPath: string; newPath: string; createdAt: string; type: number; status: string };
const input = "mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";

export default function BlogRedirectsManager() {
  const { confirm, notify } = useAdminFeedback();
  const [rows, setRows] = useState<Redirect[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [form, setForm] = useState({ oldPath: "/collections/blog/", newPath: "/collections/blog/" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setState("loading");
    try { setRows((await blogApi<{ data: Redirect[] }>("/api/admin/blog-redirects")).data); setState("ready"); }
    catch (error) { setMessage({ ok: false, text: error instanceof Error ? error.message : "Could not load redirects" }); setState("error"); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  async function add() {
    setBusy(true); setErrors({}); setMessage(null);
    try { await blogApi("/api/admin/blog-redirects", { method: "POST", json: form }); setMessage({ ok: true, text: "Redirect added." }); setForm({ oldPath: "/collections/blog/", newPath: "/collections/blog/" }); await load(); }
    catch (error) {
      if (error instanceof BlogRequestError) setErrors(Object.fromEntries(error.issues.filter((issue) => issue.path?.length).map((issue) => [String(issue.path![0]), issue.message ?? "Invalid"])));
      setMessage({ ok: false, text: error instanceof Error ? error.message : "Could not add the redirect" });
    } finally { setBusy(false); }
  }
  async function remove(row: Redirect) {
    if (!await confirm({ title: "Delete Blog redirect?", message: `Delete the redirect ${row.oldPath} → ${row.newPath}? The old URL will return 404.`, confirmLabel: "Delete redirect", danger: true })) return;
    try { await blogApi(`/api/admin/blog-redirects?id=${row.id}`, { method: "DELETE" }); setMessage({ ok: true, text: "Redirect deleted." }); notify("success", "Blog redirect deleted."); await load(); }
    catch (error) { const text = error instanceof Error ? error.message : "Delete failed"; setMessage({ ok: false, text }); notify("error", text); }
  }
  return <div className="space-y-4" data-blog-redirects>
    <form onSubmit={(event) => { event.preventDefault(); void add(); }} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-[1fr_1fr_auto] md:items-end" aria-label="Add redirect">
      <label className="block text-xs font-semibold text-slate-700">Old Blog URL{errors.oldPath && <span className="ml-2 font-normal text-rose-700">{errors.oldPath}</span>}<input value={form.oldPath} onChange={(event) => setForm({ ...form, oldPath: event.target.value })} className={input} /></label>
      <label className="block text-xs font-semibold text-slate-700">Destination path{errors.newPath && <span className="ml-2 font-normal text-rose-700">{errors.newPath}</span>}<input value={form.newPath} onChange={(event) => setForm({ ...form, newPath: event.target.value })} className={input} /></label>
      <button type="submit" disabled={busy} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Add 301 redirect</button>
      <p className="text-[11px] text-slate-500 md:col-span-3">Changing a published article&apos;s slug creates its redirect automatically. Only site-relative paths are accepted.</p>
    </form>
    {message && <p role={message.ok ? "status" : "alert"} className={`rounded-lg p-3 text-sm ${message.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>{message.text}</p>}
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="p-3">Old URL</th><th className="p-3">Destination</th><th className="p-3">Type</th><th className="p-3">Created</th><th className="p-3 text-right">Actions</th></tr></thead>
        <tbody>
          {state === "loading" && <tr><td colSpan={5} className="p-8 text-center text-slate-500">Loading…</td></tr>}
          {state === "error" && <tr><td colSpan={5} className="p-8 text-center"><button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 font-semibold"><RefreshCw size={15} />Retry</button></td></tr>}
          {state === "ready" && !rows.length && <tr><td colSpan={5} className="p-8 text-center text-slate-500">No Blog redirects.</td></tr>}
          {state === "ready" && rows.map((row) => <tr key={row.id} className="border-t border-slate-100">
            <td className="break-all p-3 font-mono text-xs">{row.oldPath}</td><td className="break-all p-3 font-mono text-xs">{row.newPath}</td><td className="p-3">301 permanent</td><td className="p-3 text-xs text-slate-600">{formatDateTime(row.createdAt)}</td>
            <td className="p-3 text-right"><button type="button" onClick={() => void remove(row)} className="text-sm font-semibold text-rose-700">Delete</button></td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </div>;
}
