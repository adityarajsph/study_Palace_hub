"use client";

/**
 * Shared editor screen for the Global Components (Footer, Navbar): one component document saved
 * through its own `/api/admin/<key>` (lib/cms/homepage/store.ts) and published independently of
 * every page. Draft / Publish / Update / Unpublish, version history and a live preview of unsaved
 * changes.
 *
 * Scrolling: the page itself is the only main scroll area. The Save / Publish bar is sticky so it
 * stays reachable from any field (the footer form is ~9,000px tall), the preview column is sticky
 * on wide screens with its own bounded scroll, and `scroll-padding-top` keeps focused fields from
 * being hidden under the sticky bar.
 */
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Globe2, History, RotateCcw, Save } from "lucide-react";
import { FieldEditor, linkProblems } from "@/components/cms/pages/FieldEditor";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { editableFromDefaults, propsFromData, type HomeSection } from "@/lib/cms/homepage/content";
import type { HomeComponentInfo } from "@/lib/cms/homepage/registry";

type Status = "none" | "draft" | "published";
type VersionInfo = { version: number; status: string; createdAt: string; components: number };
type Payload = { page: { status: Status; publishedAt: string | null } | null; version: number; saved: { status: string; sections: HomeSection[] } | null; hasUnpublishedChanges: boolean };

export type GlobalComponentEditorConfig = {
  /** "footer" | "navbar": API path /api/admin/<key>, test ids and element ids. */
  key: string;
  /** "Footer" | "Navbar": used in headings, buttons and messages. */
  noun: string;
  component: HomeComponentInfo;
  defaults: Record<string, unknown>;
  mediaFolder: string;
  description: string;
  notice: string;
  /** Renders the component with the editor's (unsaved) props. */
  renderPreview: (props: Record<string, unknown>) => ReactNode;
  /** Classes of the preview's scroll area. */
  previewClassName?: string;
  /**
   * The component picks its layout from viewport breakpoints, so from lg up (desktop layout) it is rendered
   * on a canvas at least this many px wide inside the scroll area instead of squeezed into a narrower pane.
   */
  previewDesktopMinWidth?: number;
};

export default function GlobalComponentEditor({ config }: { config: GlobalComponentEditorConfig }) {
  const { key, noun, component, defaults } = config;
  const lower = noun.toLowerCase();
  const api = `/api/admin/${key}`;
  const router = useRouter();
  const { notify, confirm } = useAdminFeedback();
  const [section, setSection] = useState<HomeSection | null>(null);
  const [version, setVersion] = useState(0);
  const [status, setStatus] = useState<Status>("none");
  const [baseline, setBaseline] = useState("");
  const [versions, setVersions] = useState<VersionInfo[]>([]);
  const [selectedVersion, setSelectedVersion] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"edit" | "preview">("edit");

  const blank = useCallback((): HomeSection => ({ id: crypto.randomUUID(), type: component.type, visible: true, data: editableFromDefaults(component.fields, defaults) }), [component, defaults]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [response, historyResponse] = await Promise.all([
        fetch(api, { cache: "no-store" }),
        fetch(`${api}?versions=1`, { cache: "no-store" }),
      ]);
      if (response.status === 401 || historyResponse.status === 401) { router.replace("/admin/login"); return; }
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.data) throw new Error(payload?.error?.message ?? `The ${lower} could not be loaded.`);
      const data = payload.data as Payload;
      const saved = data.saved?.sections.find((item) => item.type === component.type);
      // Fields added after a version was saved start from the original content.
      const next = saved ? { ...saved, data: { ...editableFromDefaults(component.fields, defaults), ...saved.data } } : blank();
      setSection(next); setVersion(data.version); setStatus(data.page?.status ?? "none"); setBaseline(JSON.stringify(next));
      const history = await historyResponse.json().catch(() => null);
      setVersions(historyResponse.ok && Array.isArray(history?.data) ? history.data : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : `The ${lower} could not be loaded.`); }
    finally { setLoading(false); }
  }, [api, blank, component, defaults, lower, router]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  const snapshot = useMemo(() => section ? JSON.stringify(section) : "", [section]);
  const dirty = Boolean(section) && snapshot !== baseline;
  const preview = useMemo(() => section ? propsFromData(component.fields, section.data, defaults) : null, [component, defaults, section]);
  const changeField = (field: string, value: unknown) => setSection((current) => current ? { ...current, data: { ...current.data, [field]: value } } : current);

  const save = async (action: "draft" | "publish" | "unpublish") => {
    if (!section || saving) return;
    const problems = action === "unpublish" ? [] : linkProblems(component.fields, section.data, noun);
    if (problems.length) { const message = `Fix the ${lower} fields below before saving.`; setError(message); setFieldErrors(problems); notify("error", `${message} ${problems[0]}`); return; }
    if (action === "publish" && !await confirm({ title: status === "published" ? `Update ${noun}?` : `Publish ${noun}?`, message: status === "published" ? `Update the ${lower} on every public page?` : `Publish this ${lower} on every public page?`, confirmLabel: status === "published" ? "Update" : "Publish" })) return;
    if (action === "unpublish" && !await confirm({ title: `Unpublish ${noun}?`, message: `Unpublish the CMS ${lower}? Every public page will show the original ${lower} again.`, confirmLabel: "Unpublish", danger: true })) return;
    setSaving(true); setError(""); setFieldErrors([]); setNotice("");
    try {
      const response = await fetch(api, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, expectedVersion: version, ...(action === "unpublish" ? {} : { sections: [section] }) }) });
      const payload = await response.json().catch(() => null);
      if (response.status === 401) { router.replace("/admin/login"); return; }
      if (!response.ok) { setFieldErrors(Array.isArray(payload?.error?.fieldErrors) ? payload.error.fieldErrors : []); throw new Error(payload?.error?.message ?? `The ${lower} could not be saved.`); }
      setVersion(payload.data.version); setStatus(payload.data.status);
      if (action !== "unpublish") setBaseline(snapshot);
      setNotice("");
      notify("success", action === "draft" ? `${noun} draft saved. The live ${lower} is unchanged.` : action === "publish" ? `${noun} published across the website.` : `${noun} unpublished. The original ${lower} is visible again.`);
      const historyResponse = await fetch(`${api}?versions=1`, { cache: "no-store" });
      const history = await historyResponse.json().catch(() => null);
      if (historyResponse.ok && Array.isArray(history?.data)) setVersions(history.data);
    } catch (cause) { const message = cause instanceof Error ? cause.message : `The ${lower} could not be saved.`; setError(message); notify("error", message); }
    finally { setSaving(false); }
  };

  const restoreVersion = async () => {
    if (!selectedVersion) return;
    const response = await fetch(`${api}?version=${encodeURIComponent(selectedVersion)}`, { cache: "no-store" });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.data?.sections?.[0]) { setError(payload?.error?.message ?? "That version could not be loaded."); return; }
    const restored = payload.data.sections.find((item: HomeSection) => item.type === component.type);
    if (!restored) { setError(`That version does not contain a ${noun} component.`); return; }
    setSection(restored); setNotice(`Version ${selectedVersion} loaded into the editor. Save Draft to keep it, or Publish to make it live.`); setError("");
  };

  const label = status === "published" ? "Published on all pages" : status === "draft" ? "Draft (not live)" : `Original ${lower}`;

  if (loading) return <main className="mx-auto max-w-7xl p-6 text-sm text-slate-500">Loading Global {noun}…</main>;
  if (!section) return <main className="mx-auto max-w-3xl p-6"><p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-800">{error || `The ${lower} is unavailable.`}</p><button type="button" onClick={() => void load()} className="mt-3 rounded-lg border px-3 py-2 text-sm">Try again</button></main>;

  return <main className="mx-auto max-w-[1600px] px-4 pb-6 sm:px-6">
    {/* Focused fields scroll into view below the sticky action bar, not under it. */}
    <style>{"html{scroll-padding-top:7rem}"}</style>
    <div className="pt-4 sm:pt-6"><p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">Global Components</p><h1 className="mt-1 text-2xl font-bold text-slate-900">{noun}</h1><p className="mt-1 text-sm text-slate-500">{config.description}</p></div>
    <header aria-label={`${noun} actions`} className="sticky top-0 z-20 -mx-4 mb-4 mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-slate-200 bg-[#f5f7f6]/95 py-2.5 pl-16 pr-4 backdrop-blur sm:-mx-6 sm:pr-6 lg:pl-6">
      <div className="flex min-w-0 items-center gap-2"><span data-testid={`global-${key}-status`} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">{label}</span><span className={`hidden text-xs sm:inline ${dirty ? "font-semibold text-amber-700" : "text-slate-500"}`}>{dirty ? "Unsaved changes" : "Saved"}</span></div>
      <div className="flex flex-wrap items-center gap-2"><Link href="/" target="_blank" aria-label="Open public site" title="Open public site" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-700 sm:px-3"><Eye size={16}/><span className="hidden sm:inline">Open public site</span></Link><button type="button" disabled={saving} onClick={() => void save("draft")} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><Save size={16}/>Save Draft</button><button type="button" disabled={saving} onClick={() => void save("publish")} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Globe2 size={16}/>{status === "published" ? `Update ${noun}` : `Publish ${noun}`}</button>{status === "published" && <button type="button" disabled={saving} onClick={() => void save("unpublish")} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm font-semibold text-rose-700 disabled:opacity-50">Unpublish</button>}</div>
    </header>
    <div className="mb-4 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">{config.notice}</div>
    {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}{fieldErrors.length > 0 && <ul className="mt-2 list-disc pl-5">{fieldErrors.map((item) => <li key={item}>{item}</li>)}</ul>}</div>}
    {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2"><History size={16} className="text-slate-500"/><label htmlFor={`${key}-history`} className="text-sm font-semibold text-slate-700">Version history</label><select id={`${key}-history`} value={selectedVersion} onChange={(event) => setSelectedVersion(event.target.value)} className="w-full min-w-0 max-w-[18rem] rounded-lg border border-slate-200 px-2 py-1.5 text-sm"><option value="">Select a saved version</option>{versions.map((item) => <option key={item.version} value={item.version}>v{item.version} · {item.status} · {new Date(item.createdAt).toLocaleString()}</option>)}</select></div>
      <button type="button" disabled={!selectedVersion || saving} onClick={() => void restoreVersion()} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"><RotateCcw size={15}/>Load version</button>
    </div>
    <nav aria-label={`${noun} editor views`} className="mb-3 grid grid-cols-2 rounded-xl border border-slate-200 bg-white p-1 xl:hidden"><button type="button" aria-pressed={tab === "edit"} onClick={() => setTab("edit")} className={`rounded-lg py-2 text-sm font-semibold ${tab === "edit" ? "bg-emerald-50 text-emerald-800" : "text-slate-500"}`}>Edit content</button><button type="button" aria-pressed={tab === "preview"} onClick={() => setTab("preview")} className={`rounded-lg py-2 text-sm font-semibold ${tab === "preview" ? "bg-emerald-50 text-emerald-800" : "text-slate-500"}`}>Preview</button></nav>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(22rem,0.85fr)_minmax(0,1.5fr)]">
      <section aria-label={`${noun} settings`} className={`${tab === "edit" ? "block" : "hidden"} min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 xl:block`}><h2 className="mb-4 text-lg font-bold">{noun} content</h2><div className="space-y-4">{component.fields.map((field) => <FieldEditor key={field.key} field={field} value={section.data[field.key]} original={defaults[field.key]} mediaFolder={config.mediaFolder} onChange={(value) => changeField(field.key, value)} />)}</div></section>
      {/* Wide screens: the preview stays in view beside the long form, with one bounded scroll area. */}
      <section aria-label={`${noun} preview`} className={`${tab === "preview" ? "flex" : "hidden"} min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white xl:sticky xl:top-20 xl:flex xl:max-h-[calc(100dvh-6.5rem)]`}><div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3"><h2 className="font-bold">Live {noun} preview</h2><span className="text-right text-xs text-slate-500">Unsaved changes preview here only{config.previewDesktopMinWidth ? <span className="hidden lg:inline"> · desktop layout, scroll sideways if needed</span> : null}</span></div><div className={`min-h-0 flex-1 overflow-auto ${config.previewClassName ?? "bg-slate-950"}`} data-testid={`global-${key}-preview`}>{preview && (config.previewDesktopMinWidth ? <div data-preview-frame={config.previewDesktopMinWidth} className="lg:min-w-(--preview-desktop-min)" style={{ "--preview-desktop-min": `${config.previewDesktopMinWidth}px` } as CSSProperties}>{config.renderPreview(preview)}</div> : config.renderPreview(preview))}</div></section>
    </div>
    <p data-testid={`${key}-dirty-state`} className="mt-3 text-xs text-slate-500">{dirty ? `Unsaved ${lower} changes` : `All ${lower} changes saved`}</p>
  </main>;
}
