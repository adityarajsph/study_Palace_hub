"use client";

/**
 * Legacy article import: dry run first (what would be imported / skipped), then an explicit import.
 * Idempotent — records already in the Blog CMS are never overwritten. Requires cms.blog.publish.
 */
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { blogApi } from "@/components/cms/records/blog/blogApi";

type Item = { slug: string; title: string; action: string; reason?: string; status: string; legacyBody: boolean; featured: boolean };

export default function BlogLegacyImport() {
  const { confirm, notify } = useAdminFeedback();
  const [plan, setPlan] = useState<Item[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setState("loading");
    try { setPlan((await blogApi<{ data: Item[] }>("/api/admin/blogs/import-legacy")).data); setState("ready"); }
    catch (error) { setMessage({ ok: false, text: error instanceof Error ? error.message : "Could not prepare the import" }); setState("error"); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  const pending = plan.filter((item) => item.action === "import").length;
  async function run() {
    if (!await confirm({ title: "Import legacy articles?", message: `Import ${pending} legacy article(s) into the Blog CMS? Existing CMS articles are not changed.`, confirmLabel: `Import ${pending}` })) return;
    setBusy(true); setMessage(null);
    try { const result = await blogApi<{ data: Item[] }>("/api/admin/blogs/import-legacy", { method: "POST", json: {} }); const text = `${result.data.filter((item) => item.action === "import").length} imported, ${result.data.filter((item) => item.action === "skip").length} skipped.`; setMessage({ ok: true, text }); notify("success", `Legacy Blog import completed: ${text}`); await load(); }
    catch (error) { const text = error instanceof Error ? error.message : "Import failed"; setMessage({ ok: false, text }); notify("error", text); }
    finally { setBusy(false); }
  }
  return <div className="space-y-4" data-blog-import>
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-semibold">Dry run — nothing has been imported yet.</p>
      <p className="mt-1">The legacy articles keep their URLs, cards and original article body. Imported articles are flagged for review: they share one original body and placeholder author names that need editorial confirmation.</p>
    </div>
    {message && <p role={message.ok ? "status" : "alert"} className={`rounded-lg p-3 text-sm ${message.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>{message.text}</p>}
    <div className="flex items-center justify-between"><p className="text-sm text-slate-600">{state === "ready" ? `${pending} to import · ${plan.length - pending} already in the CMS` : ""}</p>
      <button type="button" disabled={busy || state !== "ready" || pending === 0} onClick={() => void run()} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? "Importing…" : `Import ${pending} article(s)`}</button></div>
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="p-3">Article</th><th className="p-3">Slug</th><th className="p-3">Imported as</th><th className="p-3">Plan</th></tr></thead>
        <tbody>
          {state === "loading" && <tr><td colSpan={4} className="p-8 text-center text-slate-500">Loading…</td></tr>}
          {state === "error" && <tr><td colSpan={4} className="p-8 text-center"><button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 font-semibold"><RefreshCw size={15} />Retry</button></td></tr>}
          {state === "ready" && plan.map((item) => <tr key={item.slug} className="border-t border-slate-100">
            <td className="p-3 font-semibold">{item.title}{item.featured ? " ★" : ""}</td><td className="p-3 text-xs text-slate-600">{item.slug}</td><td className="p-3 capitalize">{item.status}{item.legacyBody ? " · original body" : ""}</td>
            <td className="p-3"><span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${item.action === "import" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{item.action === "import" ? "Import" : "Skip"}</span>{item.reason && <span className="ml-2 text-xs text-slate-500">{item.reason}</span>}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </div>;
}
