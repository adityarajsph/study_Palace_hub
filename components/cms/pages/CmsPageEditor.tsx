"use client";

/**
 * Generic CMS page editor shared by Main Page (homepage) and every Website Page: component manager,
 * live preview with the page's REAL components (desktop / tablet / mobile), a settings panel generated
 * from each component's field spec, Save Draft, private full-page preview, Publish / Update /
 * Unpublish and version history. Each page supplies a `PageEditorConfig`; storage is the shared
 * draft/publish API (lib/cms/homepage/store.ts) at `config.apiPath`.
 */
import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { ArrowDown, ArrowLeft, ArrowUp, Copy, Ellipsis, ExternalLink, Eye, EyeOff, Globe, History, Lock, Monitor, Plus, RotateCcw, Save, Smartphone, Tablet, Trash2, X } from "lucide-react";
import { cardsFromCatalogue } from "@/components/homepage/MBBSAbroad";
import Footer from "@/components/ui/Footer";
import { FOOTER_DEFAULTS } from "@/components/ui/footerContent";
import { FieldEditor, KNOWN_ROUTES, fetchCatalogue, iconButton, linkProblems } from "@/components/cms/pages/FieldEditor";
import { FOOTER_COMPONENT, type HomeComponentInfo } from "@/lib/cms/homepage/registry";
import { editableFromDefaults, propsFromData, type HomeSection } from "@/lib/cms/homepage/content";
import { SharedEventsContext } from "@/components/cms/pages/SharedEventsContext";

type PageStatus = "none" | "draft" | "published";
const DEVICE_WIDTHS = { desktop: 1440, tablet: 768, mobile: 390 } as const;
const newId = () => crypto.randomUUID();

export type PageRendererProps = { sections: HomeSection[]; mode?: "public" | "editor"; selectedId?: string | null; onSelect?: (id: string) => void };

export type PageEditorConfig = {
  /** Header title, e.g. "Main Page" or "Our Services". */
  title: string;
  /** Word used in messages ("homepage" / "page") and its capitalised form. */
  noun: string;
  Noun: string;
  /** Public URL of the page, e.g. "/" or "/about-us/services". */
  publicPath: string;
  /** Draft/publish API, e.g. "/api/admin/homepage". */
  apiPath: string;
  /** This editor's own URL (preview = `${editorPath}?preview=1`). */
  editorPath: string;
  /** Components that can be added to this page (in the original order). */
  components: HomeComponentInfo[];
  componentInfo: (type: string) => HomeComponentInfo | undefined;
  /** Original content of a component type on this page (new instances + "original image" previews). */
  defaultsFor: (type: string) => Record<string, unknown>;
  /** The page as it is today: its components in their original order with their original content. */
  originalSections: () => HomeSection[];
  Renderer: ComponentType<PageRendererProps>;
  mediaFolder: string;
  /** Optional compatibility hook; Main Page now edits Footer in its own independent editor. */
  sharedFooter?: boolean;
  /** Keeps structural rules of the list (e.g. the hero search bar directly after the hero). */
  normalize?: (sections: HomeSection[]) => HomeSection[];
  /** Components that move together (default: each component alone). */
  moveUnits?: (sections: HomeSection[]) => HomeSection[][];
  /** Resolves a mirror component to the canonical component type that owns its editable data. */
  sharedComponentType?: (mirrorType: string) => string | undefined;
  /** Sub-label in the component list (e.g. "Inside the hero banner") and whether it is locked in place. */
  listNote?: (section: HomeSection, index: number, sections: HomeSection[]) => { text: string; locked?: boolean } | null;
  /** Extra explanation at the top of a component's settings. */
  settingsNote?: (section: HomeSection, sections: HomeSection[]) => ReactNode;
  /** Extra controls below a component's fields (e.g. record-level image pickers). */
  settingsExtra?: (section: HomeSection) => ReactNode;
  /** Extra notice shown under the page source line (e.g. where shared data is edited). */
  pageNote?: ReactNode;
  /** Full-page preview override (e.g. a blog post preview chosen by a query parameter). */
  renderFullPreview?: (sections: HomeSection[], params: URLSearchParams) => ReactNode | null;
  /** Extra controls in the full-page preview header. */
  previewHeaderExtra?: (sections: HomeSection[]) => ReactNode;
};

const singleUnits = (sections: HomeSection[]) => sections.map((section) => [section]);
function moveWithin(units: HomeSection[][], list: HomeSection[], index: number, direction: -1 | 1): HomeSection[] {
  const from = units.findIndex((unit) => unit.includes(list[index]));
  const to = from + direction;
  if (from < 0 || to < 0 || to >= units.length) return list;
  const next = [...units];
  [next[from], next[to]] = [next[to], next[from]];
  return next.flat();
}
const originalFooter = (): HomeSection => ({ id: newId(), type: FOOTER_COMPONENT.type, visible: true, data: editableFromDefaults(FOOTER_COMPONENT.fields, FOOTER_DEFAULTS) });

export default function CmsPageEditor({ config }: { config: PageEditorConfig }) {
  const { noun, Noun, Renderer } = config;
  const normalize = config.normalize ?? ((list: HomeSection[]) => list);
  const unitsOf = config.moveUnits ?? singleUnits;
  const router = useRouter();
  const { notify, confirm } = useAdminFeedback();
  const searchParams = useSearchParams();
  const sharedEvents = useContext(SharedEventsContext);
  const fullPreview = searchParams.get("preview") === "1";
  const [sections, setSections] = useState<HomeSection[] | null>(null);
  const [status, setStatus] = useState<PageStatus>("none");
  const [hasUnpublishedChanges, setHasUnpublishedChanges] = useState(false);
  const [version, setVersion] = useState(0);
  const [savedState, setSavedState] = useState("");
  const [source, setSource] = useState<"saved" | "original">("original");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState("");
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [history, setHistory] = useState<Array<{ version: number; status: string; createdAt: string; components: number }> | null>(null);
  const [device, setDevice] = useState<keyof typeof DEVICE_WIDTHS>(() => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop");
  const [mobileTab, setMobileTab] = useState<"components" | "preview" | "edit">("preview");
  const [fitZoom, setFitZoom] = useState(1);
  const canvasRef = useRef<HTMLDivElement>(null);
  // Shared site footer (Main Page only): its own document, saved and published separately.
  const [footer, setFooter] = useState<HomeSection | null>(null);
  const [footerStatus, setFooterStatus] = useState<PageStatus>("none");
  const [footerVersion, setFooterVersion] = useState(0);
  const [footerBaseline, setFooterBaseline] = useState("");
  const [footerUnpublished, setFooterUnpublished] = useState(false);
  // Country cards of "Study MBBS abroad" loaded from the Countries catalogue (once per editor).
  const catalogueCards = useRef<Array<Record<string, unknown>> | "loading" | "failed" | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [response, footerResponse] = await Promise.all([
        fetch(config.apiPath, { cache: "no-store" }),
        config.sharedFooter ? fetch("/api/admin/footer", { cache: "no-store" }) : Promise.resolve(null),
      ]);
      if (response.status === 401 || footerResponse?.status === 401) { router.replace("/admin/login"); return; }
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? `Unable to load the ${noun}`);
      const data = payload.data as { page: { status: string } | null; version: number; saved: { sections: HomeSection[] } | null; hasUnpublishedChanges: boolean };
      // Never saved yet: start from the page as it is today (its real content and order).
      const next = (config.normalize ?? ((list: HomeSection[]) => list))(data.saved?.sections ?? config.originalSections());
      setSections(next);
      setSelectedId(next[0]?.id ?? null);
      setStatus((data.page?.status as PageStatus | undefined) ?? "none");
      setHasUnpublishedChanges(data.hasUnpublishedChanges);
      setVersion(data.version);
      setSavedState(data.saved ? JSON.stringify(next) : "");
      setSource(data.saved ? "saved" : "original");
      if (footerResponse) {
        const footerPayload = await footerResponse.json().catch(() => null);
        if (footerResponse.ok && footerPayload?.data) {
          const saved = footerPayload.data as { page: { status: string } | null; version: number; saved: { sections: HomeSection[] } | null; hasUnpublishedChanges: boolean };
          const section = saved.saved?.sections.find((item) => item.type === FOOTER_COMPONENT.type) ?? originalFooter();
          setFooter(section);
          setFooterStatus((saved.page?.status as PageStatus | undefined) ?? "none");
          setFooterVersion(saved.version);
          setFooterBaseline(JSON.stringify(section));
          setFooterUnpublished(saved.hasUnpublishedChanges);
        } else {
          setFooter(null);
          setError(footerPayload?.error?.message ?? `The shared footer could not be loaded. The ${noun} can still be edited.`);
        }
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : `Unable to load the ${noun}`); }
    finally { setLoading(false); }
  }, [config, noun, router]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  const snapshot = useMemo(() => sections ? JSON.stringify(sections) : "", [sections]);
  const pageDirty = Boolean(sections) && snapshot !== savedState;
  const footerSnapshot = useMemo(() => footer ? JSON.stringify(footer) : "", [footer]);
  const footerDirty = Boolean(footer) && footerSnapshot !== footerBaseline;
  const isDirty = pageDirty || footerDirty || Boolean(sharedEvents?.dirty);
  const footerProps = useMemo(() => footer ? propsFromData(FOOTER_COMPONENT.fields, footer.data, FOOTER_DEFAULTS) : null, [footer]);

  // "Study MBBS abroad" cards come from the Countries catalogue until saved: load them into the
  // editor (also into the saved baseline, so loading alone is not an unsaved change).
  useEffect(() => {
    const needsCards = (section: HomeSection) => section.type === "mbbs-abroad" && !Array.isArray(section.data.cards);
    if (!sections?.some(needsCards) || catalogueCards.current === "loading" || catalogueCards.current === "failed") return;
    const apply = (cards: Array<Record<string, unknown>>) => {
      const fill = (list: HomeSection[]) => list.map((section) => needsCards(section) ? { ...section, data: { ...section.data, cards: cards.map((card) => ({ ...card })) } } : section);
      setSections((current) => current && fill(current));
      setSavedState((previous) => previous ? JSON.stringify(fill(JSON.parse(previous) as HomeSection[])) : previous);
    };
    const known = catalogueCards.current;
    if (Array.isArray(known)) { void Promise.resolve().then(() => apply(known)); return; }
    catalogueCards.current = "loading";
    fetchCatalogue().then((catalogue) => { const cards = cardsFromCatalogue(catalogue); catalogueCards.current = cards; apply(cards); })
      .catch(() => { catalogueCards.current = "failed"; });
  }, [sections]);
  useEffect(() => {
    if (!isDirty || fullPreview) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [fullPreview, isDirty]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const measure = () => setFitZoom(Math.min(1, Math.max(0.2, (canvas.clientWidth - 32) / DEVICE_WIDTHS[device])));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [device, loading, mobileTab]);

  const update = useCallback((id: string, change: (section: HomeSection) => HomeSection) => setSections((current) => current?.map((section) => section.id === id ? change(section) : section) ?? current), []);
  const move = (index: number, direction: -1 | 1) => setSections((current) => current ? moveWithin(unitsOf(current), current, index, direction) : current);
  const select = useCallback((id: string) => { setSelectedId(id); setMobileTab("edit"); }, []);
  const selectFromList = (id: string) => { select(id); window.requestAnimationFrame(() => canvasRef.current?.querySelector(`[data-home-section="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" })); };
  function duplicate(section: HomeSection) {
    const copy = { ...structuredClone(section), id: newId() };
    setSections((current) => { if (!current) return current; const index = current.findIndex((item) => item.id === section.id); return [...current.slice(0, index + 1), copy, ...current.slice(index + 1)]; });
    setSelectedId(copy.id);
  }
  async function remove(section: HomeSection) {
    const name = config.componentInfo(section.type)?.name ?? section.type;
    if (!await confirm({ title: `Remove ${name}?`, message: `Remove “${name}” from the ${noun}?\n\nOnly this ${noun} instance is removed (not the component, its images or other pages). Nothing changes on the live site until you publish, and saved versions keep it recoverable.`, confirmLabel: "Remove", danger: true })) return;
    setSections((current) => current?.filter((item) => item.id !== section.id) ?? current);
    setSelectedId(null);
  }
  function addComponent(type: string) {
    const component = config.componentInfo(type);
    if (!component) return;
    const section: HomeSection = { id: newId(), type, visible: true, data: editableFromDefaults(component.fields, config.defaultsFor(type)) };
    setSections((current) => current ? normalize([...current, section]) : current);
    setAddOpen(false);
    select(section.id);
    window.setTimeout(() => canvasRef.current?.querySelector(`[data-home-section="${CSS.escape(section.id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  }

  async function send(action: "draft" | "publish" | "unpublish"): Promise<boolean> {
    if (savingRef.current || !sections) return false;
    const problems = action === "unpublish" ? [] : sections.flatMap((section, index) => linkProblems(config.componentInfo(section.type)?.fields ?? [], section.data, `${config.componentInfo(section.type)?.name ?? section.type} (position ${index + 1})`));
    if (problems.length) { setError(`Please correct ${problems.length} highlighted field${problems.length === 1 ? "" : "s"}.`); setErrorDetails(problems); notify("error", `Unable to save ${noun}. ${problems[0]}`); return false; }
    savingRef.current = true; setSaving(true); setError(""); setErrorDetails([]); setNotice("");
    try {
      const response = await fetch(config.apiPath, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, expectedVersion: version, ...(action === "unpublish" ? {} : { sections }) }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok) { setErrorDetails(Array.isArray(payload?.error?.fieldErrors) ? payload.error.fieldErrors : []); throw new Error(payload?.error?.message ?? `Unable to save the ${noun}`); }
      setVersion(payload.data.version);
      setStatus(payload.data.status);
      if (action !== "unpublish") { setSavedState(snapshot); setSource("saved"); }
      setHasUnpublishedChanges(action === "draft" && status === "published");
      setNotice({ draft: `Draft saved. The live ${noun} is unchanged.`, publish: `${Noun} published. Visitors now see this version.`, unpublish: `${Noun} unpublished. Visitors see the original ${noun} again.` }[action]);
      notify("success", { draft: `${Noun} draft saved successfully.`, publish: `${Noun} published successfully.`, unpublish: `${Noun} unpublished successfully.` }[action]);
      return true;
    } catch (cause) { const message = cause instanceof Error ? cause.message : `Unable to save the ${noun}`; setError(message); notify("error", message); return false; }
    finally { savingRef.current = false; setSaving(false); }
  }
  /** Shared footer: draft / publish / unpublish, independent of the page. */
  async function sendFooter(action: "draft" | "publish" | "unpublish"): Promise<boolean> {
    if (savingRef.current || !footer) return false;
    const problems = action === "unpublish" ? [] : linkProblems(FOOTER_COMPONENT.fields, footer.data, "Footer");
    if (problems.length) { setError(`Please correct ${problems.length} highlighted footer field${problems.length === 1 ? "" : "s"}.`); setErrorDetails(problems); notify("error", `Unable to save Footer. ${problems[0]}`); return false; }
    savingRef.current = true; setSaving(true); setError(""); setErrorDetails([]); setNotice("");
    const sent = footerSnapshot;
    try {
      const response = await fetch("/api/admin/footer", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, expectedVersion: footerVersion, ...(action === "unpublish" ? {} : { sections: [footer] }) }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok) { setErrorDetails(Array.isArray(payload?.error?.fieldErrors) ? payload.error.fieldErrors : []); throw new Error(payload?.error?.message ?? "Unable to save the footer"); }
      setFooterVersion(payload.data.version);
      setFooterStatus(payload.data.status);
      if (action !== "unpublish") setFooterBaseline(sent);
      setFooterUnpublished(action === "draft" && footerStatus === "published");
      setNotice({ draft: "Footer draft saved. The live footer is unchanged.", publish: "Footer published. Every public page now shows this footer.", unpublish: "Footer unpublished. Every public page shows the original footer again." }[action]);
      notify("success", { draft: "Footer draft saved successfully.", publish: "Footer published successfully.", unpublish: "Footer unpublished successfully." }[action]);
      return true;
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Unable to save the footer"; setError(message); notify("error", message); return false; }
    finally { savingRef.current = false; setSaving(false); }
  }
  /** Save Draft: the page (as before) and, when it changed, the footer draft. Nothing goes live. */
  async function saveDraft() {
    const pageNeeded = pageDirty || (!footerDirty && !sharedEvents?.dirty);
    if (pageNeeded && !(await send("draft"))) return;
    if (footerDirty && (await sendFooter("draft")) && pageNeeded) setNotice(`${Noun} and footer drafts saved. The live site is unchanged.`);
    if (sharedEvents?.dirty && await sharedEvents.save("draft")) setNotice("Page and shared event drafts saved. The live pages are unchanged.");
  }
  async function openPreview() {
    const url = `${config.editorPath}?preview=1`;
    const needsPage = pageDirty || status === "none";
    const needsShared = Boolean(sharedEvents && (sharedEvents.dirty || sharedEvents.status === "none"));
    const needsSave = needsPage || footerDirty || needsShared;
    const tab = window.open(needsSave ? "about:blank" : url, "_blank");
    if (!tab) { setError("Allow pop-ups to open the private preview."); return; }
    if (!needsSave) return;
    const saved = (!needsPage || await send("draft")) && (!footerDirty || await sendFooter("draft")) && (!needsShared || Boolean(sharedEvents && await sharedEvents.save("draft")));
    if (saved) tab.location.href = url; else tab.close();
  }
  async function openHistory() {
    setMoreOpen(false);
    try {
      const response = await fetch(`${config.apiPath}?versions=1`, { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to load versions");
      setHistory(payload.data);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load versions"); }
  }
  async function loadVersion(number: number) {
    if (pageDirty && !await confirm({ title: "Replace unsaved changes?", message: "Replace the unsaved changes in the editor with this version?", confirmLabel: "Load version", danger: true })) return;
    try {
      const response = await fetch(`${config.apiPath}?version=${number}`, { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to load the version");
      setSections(normalize(payload.data.sections));
      setHistory(null);
      setNotice(`Version ${number} loaded into the editor. Save Draft or Publish to keep it.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load the version"); }
  }

  if (loading) return <div className="grid min-h-dvh place-items-center bg-slate-100 text-sm text-slate-500" role="status">Loading the {noun} editor…</div>;
  if (!sections) return <div className="grid min-h-dvh place-items-center bg-slate-100 p-6"><div role="alert" className="max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">{error || `The ${noun} could not be loaded.`}<Link href="/admin/dashboard" className="mt-3 block font-semibold underline">Back to the dashboard</Link></div></div>;

  if (fullPreview) {
    const custom = config.renderFullPreview?.(sections, new URLSearchParams(searchParams.toString()));
    return <main className="min-h-screen bg-white">
      <header className="sticky top-0 z-[100] flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 shadow-sm sm:px-6"><div className="flex flex-wrap items-center gap-3"><Link href={config.editorPath} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700">Back to editor</Link><span className="text-sm font-semibold text-slate-500">Private draft preview · {config.noun === "homepage" ? "Homepage" : config.title}</span>{config.previewHeaderExtra?.(sections)}</div>{status === "none" && <span className="text-xs text-amber-700">Nothing saved yet — showing the original {noun}.</span>}</header>
      {custom ?? <Renderer sections={sections} />}
      {!custom && footerProps && <Footer {...footerProps} />}
    </main>;
  }

  const selected = sections.find((section) => section.id === selectedId) ?? null;
  const selectedComponent = selected ? config.componentInfo(selected.type) : null;
  const sharedType = selected ? config.sharedComponentType?.(selected.type) : undefined;
  const sharedSection = sharedType ? sharedEvents?.sections?.find((section) => section.type === sharedType) : null;
  const sharedComponent = sharedType ? config.componentInfo(sharedType) : undefined;
  const statusLabel = status === "published" ? (hasUnpublishedChanges ? "Published · draft changes" : "Published") : status === "draft" ? "Draft (not live)" : `Original ${noun}`;
  const saveState = saving || sharedEvents?.saving ? "Saving…" : pageDirty ? (source === "saved" ? "Unsaved changes" : "Not saved as a CMS draft yet") : footerDirty ? "Unsaved footer changes" : sharedEvents?.dirty ? "Unsaved shared event changes" : "All changes saved";
  const footerSelected = Boolean(footer) && selectedId === footer?.id;
  const footerStatusLabel = footerStatus === "published" ? (footerUnpublished ? "Published · draft changes" : "Published on all pages") : footerStatus === "draft" ? "Draft (not live)" : "Original footer";
  const units = unitsOf(sections);
  const unitOf = (index: number) => units.findIndex((unit) => unit.includes(sections[index]));
  const counts = { total: sections.length, visible: sections.filter((section) => section.visible).length };

  return <div className="fixed inset-0 z-40 flex flex-col bg-slate-100 text-slate-900">
    <datalist id="home-routes">{KNOWN_ROUTES.map((route) => <option key={route} value={route} />)}</datalist>
    <header className="relative z-[55] flex min-h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-2 py-2 sm:gap-3 sm:px-4">
      <Link href="/admin/dashboard" onClick={(event) => { if (!isDirty) return; event.preventDefault(); void confirm({ title: "Leave without saving?", message: `You have unsaved ${noun} changes. Leave without saving?`, confirmLabel: "Leave without saving", danger: true }).then((accepted) => { if (accepted) router.push("/admin/dashboard"); }); }} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={17} /><span className="hidden lg:inline">Overview</span><span className="sr-only lg:hidden">Overview</span></Link>
      <div className="min-w-0 flex-1 border-l border-slate-200 pl-3">
        <div className="flex min-w-0 items-center gap-2"><h1 className="truncate text-sm font-bold sm:text-base">{config.title}</h1><span data-testid="page-status" className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${status === "published" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{statusLabel}</span></div>
        <p className="truncate text-xs text-slate-500"><span className="hidden sm:inline">{Noun} “{config.publicPath}” · </span><span data-testid="save-state" className={isDirty ? "font-medium text-amber-700" : "font-medium text-emerald-700"}>{saveState}</span></p>
      </div>
      <button type="button" disabled={saving} onClick={() => void saveDraft()} aria-label="Save Draft" className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:px-3.5"><Save size={16} /><span className="hidden lg:inline">Save Draft</span></button>
      <button type="button" disabled={saving} onClick={() => void openPreview()} aria-label="Preview Page" className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-emerald-700 bg-white px-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50 sm:px-3.5"><Eye size={16} /><span className="hidden md:inline">Preview Page</span></button>
      <button type="button" disabled={saving} onClick={() => void confirm({ title: status === "published" ? `Update ${noun}?` : `Publish ${noun}?`, message: status === "published" ? `Update the live ${noun} with this version?` : `Publish this version as the live ${noun}?`, confirmLabel: status === "published" ? "Update" : "Publish" }).then((accepted) => { if (accepted) void send("publish"); })} aria-label={status === "published" ? "Update Published Page" : "Publish"} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-emerald-700 px-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 sm:px-3.5"><Globe size={16} /><span className="hidden sm:inline">{status === "published" ? "Update Published Page" : "Publish"}</span></button>
      <div className="relative shrink-0">
        <button type="button" onClick={() => setMoreOpen((open) => !open)} aria-expanded={moreOpen} aria-haspopup="menu" aria-label="More actions" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><Ellipsis size={17} /></button>
        {moreOpen && <><div className="fixed inset-0 z-[54]" onClick={() => setMoreOpen(false)} aria-hidden /><div role="menu" className="fixed right-2 top-14 z-[55] w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl sm:right-4">
          <Link role="menuitem" href={config.publicPath} target="_blank" onClick={() => setMoreOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"><ExternalLink size={15} />Open live {noun}</Link>
          <button type="button" role="menuitem" onClick={() => void openHistory()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><History size={15} />Version history</button>
          <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); void confirm({ title: `Restore original ${noun}?`, message: `Replace the editor content with the original ${noun} (content and order)? Nothing is saved until you choose Save Draft.`, confirmLabel: "Restore original", danger: true }).then((accepted) => { if (accepted) { const next = normalize(config.originalSections()); setSections(next); setSelectedId(next[0]?.id ?? null); notify("info", `Original ${noun} content loaded. Save Draft to keep it.`); } }); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><RotateCcw size={15} />Start from the original {noun}</button>
          {status === "published" && <button type="button" role="menuitem" disabled={saving} onClick={() => { setMoreOpen(false); void confirm({ title: `Unpublish ${noun}?`, message: `Unpublish the CMS ${noun}? Visitors will see the original built-in ${noun} again. Your content stays saved as a draft.`, confirmLabel: "Unpublish", danger: true }).then((accepted) => { if (accepted) void send("unpublish"); }); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50"><EyeOff size={15} />Unpublish</button>}
        </div></>}
      </div>
    </header>

    <div className="max-h-[30dvh] shrink-0 space-y-2 overflow-y-auto border-b border-slate-200 bg-white px-3 py-2 sm:px-4">
      <p data-testid="page-source" className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-950">{source === "original" ? `Loaded from the current ${noun} — its original components, content and order. Nothing is saved until you choose Save Draft.` : `Editing the saved ${noun} draft.`} {status === "published" ? `Visitors see the published CMS ${noun}.` : `Until you publish, visitors see the original ${noun}.`}</p>
      {config.pageNote && <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">{config.pageNote}</div>}
      {error && <div role="alert" className="flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"><div><p>{error}</p>{errorDetails.length > 0 && <ul data-testid="save-errors" className="mt-1 list-disc pl-5">{errorDetails.map((detail) => <li key={detail}>{detail}</li>)}</ul>}</div><button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X size={15} /></button></div>}
      {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"><p>{notice}</p><button type="button" onClick={() => setNotice("")} aria-label="Dismiss message"><X size={15} /></button></div>}
    </div>

    <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)_25rem]">
      <aside aria-label="Components" className={`min-h-0 flex-col overflow-y-auto border-slate-200 bg-white p-3 md:flex md:border-r ${mobileTab === "components" ? "flex" : "hidden"}`}>
        <div className="flex items-center justify-between gap-2 px-1 pb-1"><h2 className="font-bold">{Noun} components</h2><button type="button" onClick={() => setAddOpen(true)} aria-label="Add Component" className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"><Plus size={14} />Add</button></div>
        <p data-testid="component-counts" className="px-1 pb-2 text-xs text-slate-500"><b className="text-slate-900">{counts.total}</b> Total · <b className="text-slate-900">{counts.visible}</b> Visible · <b className="text-slate-900">{counts.total - counts.visible}</b> Hidden{footer ? " · + shared footer" : ""}</p>
        <ol className="space-y-1" aria-label={`${Noun} components`}>{sections.map((section, index) => {
          const component = config.componentInfo(section.type);
          const name = component?.name ?? section.type;
          const isSelected = section.id === selectedId;
          const note = config.listNote?.(section, index, sections) ?? null;
          const locked = Boolean(note?.locked);
          return <li key={section.id} data-section-id={section.id} data-component-type={section.type} className={`rounded-lg border ${isSelected ? "border-emerald-300 bg-emerald-50/70" : "border-transparent hover:bg-slate-50"}`}>
            <div className="flex items-center gap-1 px-1.5 py-1">
              <button type="button" aria-pressed={isSelected} onClick={() => selectFromList(section.id)} className="flex min-w-0 flex-1 items-center gap-2 py-0.5 text-left"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-600">{index + 1}</span><span className="min-w-0 flex-1"><span className={`block truncate text-sm font-semibold ${section.visible ? "text-slate-800" : "text-slate-400"}`}>{name}</span>{note && <span className="block text-[11px] text-slate-500">{note.text}</span>}</span></button>
              <button type="button" onClick={() => update(section.id, (current) => ({ ...current, visible: !current.visible }))} aria-label={`${section.visible ? "Hide" : "Show"} ${name}`} className={iconButton}>{section.visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
            </div>
            {isSelected && <div className="flex items-center gap-1 border-t border-emerald-100 px-2 py-1">
              <button type="button" aria-label="Move component up" title={locked ? note?.text : undefined} disabled={locked || unitOf(index) <= 0} onClick={() => move(index, -1)} className={iconButton}><ArrowUp size={15} /></button>
              <button type="button" aria-label="Move component down" title={locked ? note?.text : undefined} disabled={locked || unitOf(index) >= units.length - 1} onClick={() => move(index, 1)} className={iconButton}><ArrowDown size={15} /></button>
              <button type="button" aria-label={`Duplicate ${name}`} title={component?.duplicable ? "Duplicate" : "This component can appear only once"} disabled={!component?.duplicable} onClick={() => duplicate(section)} className={iconButton}><Copy size={15} /></button>
              <button type="button" aria-label={`Remove ${name}`} onClick={() => void remove(section)} className={`${iconButton} ml-auto text-rose-600 hover:bg-rose-50`}><Trash2 size={15} /></button>
            </div>}
          </li>;
        })}</ol>
        {footer && <ol aria-label="Shared site components" className="mt-2 space-y-1 border-t border-slate-200 pt-2">
          <li data-section-id={footer.id} data-component-type="footer" className={`rounded-lg border ${footerSelected ? "border-emerald-300 bg-emerald-50/70" : "border-transparent hover:bg-slate-50"}`}>
            <div className="flex items-center gap-1 px-1.5 py-1">
              <button type="button" aria-pressed={footerSelected} onClick={() => selectFromList(footer.id)} className="flex min-w-0 flex-1 items-center gap-2 py-0.5 text-left"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-600">{sections.length + 1}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{FOOTER_COMPONENT.name}</span><span data-testid="footer-list-status" className="block text-[11px] text-slate-500">{footerStatusLabel}</span></span></button>
              <span title="Shared across the website: it cannot be moved, duplicated, hidden or removed here." className="grid h-8 w-8 shrink-0 place-items-center text-slate-400"><Lock size={14} aria-label="Locked shared component" /></span>
            </div>
          </li>
        </ol>}
      </aside>

      <section aria-label="Live preview" className={`min-h-0 min-w-0 flex-col md:flex ${mobileTab === "preview" ? "flex" : "hidden"}`}>
        <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 py-2"><div className="flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Preview size">{([["desktop", Monitor], ["tablet", Tablet], ["mobile", Smartphone]] as const).map(([mode, Icon]) => <button key={mode} type="button" aria-label={`${mode} preview`} aria-pressed={device === mode} onClick={() => setDevice(mode)} className={`rounded-md p-1.5 ${device === mode ? "bg-white text-emerald-800 shadow-sm" : "text-slate-500"}`}><Icon size={15} /></button>)}</div><button type="button" onClick={() => void openPreview()} className="rounded-md px-2 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">Full page preview</button><span className="ml-auto text-xs text-slate-500">{Math.round(fitZoom * 100)}% · click a component to edit</span></div>
        <div ref={canvasRef} onClickCapture={(event) => { if (event.target instanceof Element && event.target.closest("a[href]")) event.preventDefault(); }} className="min-h-0 flex-1 overflow-auto p-3 sm:p-4">
          <div className="mx-auto overflow-hidden rounded-lg bg-white shadow-[0_8px_30px_rgba(15,23,42,0.12)] ring-1 ring-slate-200" style={{ width: DEVICE_WIDTHS[device], zoom: fitZoom }}>
            <Renderer sections={sections} mode="editor" selectedId={selectedId} onSelect={select} />
            {footer && footerProps && <div data-home-section={footer.id} data-home-type="footer" onClickCapture={() => select(footer.id)}
              className={`group/frame relative scroll-mt-3 ${footerSelected ? "z-[1] outline outline-[3px] -outline-offset-[3px] outline-emerald-500" : "hover:outline hover:outline-2 hover:-outline-offset-2 hover:outline-emerald-300"}`}>
              <button type="button" aria-label={`Edit ${FOOTER_COMPONENT.name}`} aria-pressed={footerSelected} onClick={() => select(footer.id)} className={`absolute left-3 top-3 z-30 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-base font-semibold text-white shadow-md focus-visible:opacity-100 ${footerSelected ? "opacity-100" : "opacity-0 group-hover/frame:opacity-100"}`}>{FOOTER_COMPONENT.name}</button>
              <Footer {...footerProps} />
            </div>}
          </div>
        </div>
      </section>

      <aside aria-label="Component settings" className={`min-h-0 flex-col overflow-y-auto border-slate-200 bg-white xl:flex xl:border-l ${mobileTab === "edit" ? "flex md:fixed md:inset-y-0 md:right-0 md:z-50 md:w-[min(26rem,100%)] md:shadow-2xl xl:static xl:w-auto xl:shadow-none" : "hidden"}`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2 xl:hidden"><p className="text-sm font-semibold text-slate-700">Edit component</p><button type="button" onClick={() => setMobileTab("preview")} aria-label="Close settings" className={iconButton}><X size={16} /></button></div>
        {footer && footerSelected ? <div data-testid="component-settings" data-section-id={footer.id} className="space-y-4 p-4">
          <div><p className="text-[11px] font-bold uppercase tracking-[.14em] text-emerald-700">Position {sections.length + 1} · last</p><h2 className="text-base font-bold">{FOOTER_COMPONENT.name}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{FOOTER_COMPONENT.description}</p><p className="mt-1 font-mono text-[10px] text-slate-400">{FOOTER_COMPONENT.file}</p></div>
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900"><p className="flex items-center gap-1.5 font-semibold"><Lock size={13} />Shared across website</p><p className="mt-1">This footer appears on every public page. Save Draft keeps footer changes private. Only “{footerStatus === "published" ? "Update published footer" : "Publish footer"}” changes the live footer, on all pages at once. Publishing the homepage does not publish the footer.</p></div>
          <div className="flex flex-wrap items-center gap-2"><span data-testid="footer-status" className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${footerStatus === "published" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{footerStatusLabel}</span>{footerDirty && <span className="text-[11px] font-medium text-amber-700">Unsaved footer changes</span>}</div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={saving} onClick={() => void confirm({ title: footerStatus === "published" ? "Update Footer?" : "Publish Footer?", message: footerStatus === "published" ? "Update the footer on every public page with this version?" : "Publish this footer? It replaces the footer on every public page.", confirmLabel: footerStatus === "published" ? "Update" : "Publish" }).then((accepted) => { if (accepted) void sendFooter("publish"); })} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"><Globe size={14} />{footerStatus === "published" ? "Update published footer" : "Publish footer"}</button>
            {footerStatus === "published" && <button type="button" disabled={saving} onClick={() => void confirm({ title: "Unpublish Footer?", message: "Unpublish the CMS footer? Every public page shows the original footer again. Your footer content stays saved as a draft.", confirmLabel: "Unpublish", danger: true }).then((accepted) => { if (accepted) void sendFooter("unpublish"); })} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><EyeOff size={14} />Unpublish footer</button>}
            <button type="button" onClick={() => void confirm({ title: "Restore original Footer?", message: "Replace the footer fields with the original footer content? Nothing is saved until you choose Save Draft.", confirmLabel: "Restore original", danger: true }).then((accepted) => { if (accepted) { setFooter((current) => current ? { ...current, data: originalFooter().data } : current); notify("info", "Original Footer content loaded. Save Draft to keep it."); } })} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"><RotateCcw size={14} />Original footer</button>
          </div>
          {FOOTER_COMPONENT.fields.map((field) => <FieldEditor key={field.key} field={field} value={footer.data[field.key]} original={(FOOTER_DEFAULTS as Record<string, unknown>)[field.key]} mediaFolder="/footer/" onChange={(value) => setFooter((current) => current ? { ...current, data: { ...current.data, [field.key]: value } } : current)} />)}
        </div> : selected && selectedComponent && sharedType ? <div data-testid="component-settings" data-section-id={selected.id} className="space-y-4 p-4">
          <div><p className="text-[11px] font-bold uppercase tracking-[.14em] text-emerald-700">Position {sections.indexOf(selected) + 1}</p><h2 className="text-base font-bold">{selectedComponent.name}</h2><p className="mt-1 text-xs leading-5 text-slate-500">The event content below is shared with Collections › Upcoming Events.</p></div>
          <label className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium">Show on Collections Overview<input type="checkbox" checked={selected.visible} onChange={(event) => update(selected.id, (current) => ({ ...current, visible: event.target.checked }))} className="h-4 w-4 accent-emerald-700" /></label>
          <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs leading-5 text-sky-950"><p className="font-semibold">Shared event content</p><p>Changes saved as a draft stay private on both pages. Publishing shared events updates both Upcoming Events and Collections Overview. This component’s visibility and position are saved with Collections Overview only.</p></div>
          <div className="flex flex-wrap items-center gap-2"><span data-testid="shared-events-status" className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${sharedEvents?.status === "published" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{sharedEvents?.status === "published" ? sharedEvents.savedStatus === "draft" ? "Published · shared draft changes" : "Published shared events" : sharedEvents?.status === "draft" ? "Shared draft (not live)" : "Original shared event content"}</span>{sharedEvents?.dirty && <span className="text-[11px] font-medium text-amber-700">Unsaved event changes</span>}</div>
          {sharedEvents?.error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs text-rose-800">{sharedEvents.error}{sharedEvents.error.includes("changed") && <button type="button" onClick={() => void sharedEvents.reload()} className="ml-2 font-semibold underline">Reload shared events</button>}</div>}
          {!sharedSection || !sharedComponent ? <p className="text-xs text-slate-500">Loading the shared event content…</p> : <>
            <div className="flex flex-wrap gap-2"><button type="button" disabled={sharedEvents?.saving || !sharedEvents?.dirty} onClick={() => void sharedEvents?.save("draft")} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50"><Save size={14} />Save shared event draft</button><button type="button" disabled={sharedEvents?.saving} onClick={() => void confirm({ title: "Publish shared Events?", message: "Publish these shared event changes to both Upcoming Events and Collections Overview? The page layout and visibility settings remain independent.", confirmLabel: "Publish events" }).then((accepted) => { if (accepted) void sharedEvents?.save("publish"); })} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"><Globe size={14} />{sharedEvents?.status === "published" ? "Publish shared event updates" : "Publish shared events"}</button><button type="button" disabled={sharedEvents?.saving} onClick={() => { if (!sharedEvents?.dirty) { void sharedEvents?.reload(); return; } void confirm({ title: "Discard unsaved event changes?", message: "Reload the latest shared event draft and discard your unsaved edits?", confirmLabel: "Discard and reload", danger: true }).then((accepted) => { if (accepted) void sharedEvents?.reload(); }); }} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 disabled:opacity-50">Reload</button></div>
            {sharedEvents?.status === "published" && <button type="button" disabled={sharedEvents.saving} onClick={() => void confirm({ title: "Unpublish shared Events?", message: "Unpublish shared events? Both public event sections will return to their original content; the saved event draft and its versions remain recoverable.", confirmLabel: "Unpublish events", danger: true }).then((accepted) => { if (accepted) void sharedEvents.save("unpublish"); })} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 disabled:opacity-50"><EyeOff size={14} />Unpublish shared events</button>}
            {sharedComponent.fields.map((field) => <FieldEditor key={field.key} field={field} value={sharedSection.data[field.key]} original={config.defaultsFor(sharedType)[field.key]} mediaFolder="/pages/upcoming-events/" onChange={(value) => sharedEvents?.setSections((current) => current?.map((section) => section.id === sharedSection.id ? { ...section, data: { ...section.data, [field.key]: value } } : section) ?? current)} />)}
          </>}
        </div> : selected && selectedComponent ? <div data-testid="component-settings" data-section-id={selected.id} className="space-y-4 p-4">
          <div><p className="text-[11px] font-bold uppercase tracking-[.14em] text-emerald-700">Position {sections.indexOf(selected) + 1}</p><h2 className="text-base font-bold">{selectedComponent.name}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{selectedComponent.description}</p><p className="mt-1 font-mono text-[10px] text-slate-400">{selectedComponent.file}</p></div>
          <label className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium">Show on {noun}<input type="checkbox" checked={selected.visible} onChange={(event) => update(selected.id, (current) => ({ ...current, visible: event.target.checked }))} className="h-4 w-4 accent-emerald-700" /></label>
          {config.settingsNote?.(selected, sections)}
          {selectedComponent.fields.length === 0 && <p className="text-xs text-slate-500">This component has no editable content; it can be shown, hidden, moved or removed.</p>}
          {selectedComponent.fields.filter((field) => field.kind !== "legacy").map((field) => <FieldEditor key={field.key} field={field} value={selected.data[field.key]} original={config.defaultsFor(selected.type)[field.key]} mediaFolder={config.mediaFolder} onChange={(value) => update(selected.id, (current) => ({ ...current, data: { ...current.data, [field.key]: value } }))} />)}
          {config.settingsExtra?.(selected)}
        </div> : <p className="p-8 text-center text-sm text-slate-500">Select a component in the list or in the preview to edit it.</p>}
      </aside>
    </div>

    <nav aria-label="Editor sections" className="grid shrink-0 grid-cols-3 border-t border-slate-200 bg-white md:hidden">
      {([["components", "Components"], ["preview", "Preview"], ["edit", "Edit"]] as const).map(([tab, label]) => <button key={tab} type="button" aria-pressed={mobileTab === tab} onClick={() => setMobileTab(tab)} className={`min-h-12 text-xs font-semibold ${mobileTab === tab ? "text-emerald-800" : "text-slate-500"}`}>{label}</button>)}
    </nav>

    {addOpen && <Modal title="Add Component" onClose={() => setAddOpen(false)}>
      <p className="text-sm text-slate-500">Add one of the existing {noun} designs. Components that can appear only once are unavailable while they are on the page.</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">{config.components.map((component) => {
        const present = sections.some((section) => section.type === component.type);
        const blocked = present && !component.duplicable;
        return <li key={component.type}><button type="button" disabled={blocked} onClick={() => addComponent(component.type)} aria-label={`Add ${component.name}`} className="w-full rounded-xl border border-slate-200 p-3 text-left hover:border-emerald-400 hover:bg-emerald-50/50 disabled:cursor-not-allowed disabled:opacity-50"><span className="block text-sm font-semibold">{component.name}</span><span className="mt-0.5 block text-xs text-slate-500">{blocked ? "Already on the page (single instance)" : present ? "Adds another copy with the original content" : component.description}</span></button></li>;
      })}</ul>
    </Modal>}
    {history && <Modal title="Version history" onClose={() => setHistory(null)}>
      <p className="text-sm text-slate-500">Every save and publish is kept. Load a version into the editor to recover removed components; nothing changes until you save or publish.</p>
      {history.length === 0 ? <p className="mt-3 text-sm text-slate-500">No saved versions yet.</p> : <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">{history.map((item) => <li key={item.version} className="flex items-center justify-between gap-3 px-3 py-2 text-sm"><span><b>Version {item.version}</b> · {item.status} · {item.components} components<span className="block text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</span></span><button type="button" onClick={() => void loadVersion(item.version)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50">Load into editor</button></li>)}</ul>}
    </Modal>}
  </div>;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose]);
  return <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/45 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl"><div className="flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2><button type="button" onClick={onClose} aria-label={`Close ${title}`} className={iconButton}><X size={17} /></button></div><div className="mt-2">{children}</div></div>
  </div>;
}
