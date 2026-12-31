"use client";

/**
 * Country landing page editor (All Countries -> Edit Page). Edits the components of the existing
 * country page design (CountryLandingPage); saves drafts as versions, publishes to /countries/[slug],
 * and can unpublish, archive and restore. A country with a built-in page starts from that page's
 * current content, a country listed in STARTERS (lib/cms/country-templates.ts) from its ready-to-publish page, and any
 * other country from the same design with no copied facts.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, Copy, Ellipsis, ExternalLink, Eye, EyeOff, Globe, Monitor, Plus, Save, Smartphone, Tablet, Trash2, X } from "lucide-react";
import CountryLandingPage from "@/components/countries/CountryLandingPage";
import MediaPicker from "@/components/cms/records/MediaPicker";
import { builtInCountryPage, hasBuiltInCountryPage } from "@/components/cms/records/countryBuiltInContent";
import { COUNTRY_PAGE_SECTIONS, blankCountryPage, countryPublishIssues, countrySectionHasContent, findOtherCountryMentions, missingCountrySeo, type CountryPageContent, type CountryPageSectionKey, type CountryPageSeo, type CountryReviewFlag } from "@/lib/cms/country-page-schema";
import { COUNTRY_SECTION_GUIDANCE, countryStarterPage, countryTemplatePage, findSamples, sampleIssues, type CountrySample } from "@/lib/cms/country-templates";
import type { PageOverrides } from "@/lib/cms/content";
import { size } from "@/lib/cms/image-guidance";
import CountryPageSeoPanel from "@/components/cms/records/seo/CountryPageSeoPanel";
import { isMbbsCountryPageSlug } from "@/lib/cms/country-page-seo";

type Country = { id: string; name: string; slug: string; isActive: boolean; shortDescription: string | null; description: string | null };
type PageStatus = "none" | "draft" | "published" | "archived";
type Selection = CountryPageSectionKey | "seo";
const input = "w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";
const smallButton = "rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40";
const MARKUP_HINT = "Formatting: **bold**, ==highlight==, ++lead-in++, [link text](/path). Enter adds a line break.";
const DEVICE_WIDTHS = { desktop: 1280, tablet: 768, mobile: 390 } as const;
const EMPTY_SEO: CountryPageSeo = { title: "", description: "", keywords: "" };

/* ---------- Russia Template samples ---------- */
/** Samples of the component being edited, so that each field can show its own mark. */
const SampleContext = createContext<{ countryName: string; samples: CountrySample[]; checked: string[]; setChecked: (ids: string[], checked: boolean) => void } | null>(null);
function SampleMark({ sample }: { sample: CountrySample }) {
  const { countryName, checked, setChecked } = useContext(SampleContext)!;
  const done = checked.includes(sample.id);
  return <span data-testid="sample-mark" data-checked={done} className={`mt-1 flex flex-wrap items-center justify-between gap-2 rounded-md px-2 py-1 text-[11px] ${done ? "bg-emerald-50 text-emerald-900" : "bg-amber-100 text-amber-950"}`}>
    <span>{done ? `Checked for ${countryName}` : sample.kind === "fact" ? "Sample: this is Russia's value. Replace it." : "Sample text. Replace it, or confirm it is true here."}</span>
    <button type="button" onClick={() => setChecked([sample.id], !done)} className="font-bold underline">{done ? "Undo" : `Correct for ${countryName}`}</button>
  </span>;
}

/* ---------- small field editors ---------- */
function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block text-xs font-semibold text-slate-600">{label}<div className="mt-1.5 font-normal">{children}</div>{hint && <span className="mt-1 block text-[11px] font-normal text-slate-400">{hint}</span>}</label>;
}
function TextInput({ label, value, onChange, multiline = false, hint, placeholder }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean; hint?: string; placeholder?: string }) {
  const samples = useContext(SampleContext);
  const sample = samples?.samples.find((item) => item.matches(value));
  const tone = sample && !samples!.checked.includes(sample.id) ? input.replace("border-slate-200 bg-white", "border-amber-400 bg-amber-50") : input;
  // The mark is outside the label: its button must not become part of the field's name.
  return <div><Field label={label} hint={hint}>{multiline ? <textarea rows={3} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className={`${tone} resize-y`} /> : <input value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className={tone} />}</Field>{sample && <SampleMark sample={sample} />}</div>;
}
const moved = <T,>(rows: T[], from: number, to: number) => { const next = [...rows]; [next[from], next[to]] = [next[to], next[from]]; return next; };
function RowTools({ index, count, onMove, onRemove }: { index: number; count: number; onMove: (from: number, to: number) => void; onRemove: () => void }) {
  return <div className="flex justify-end gap-1"><button type="button" disabled={index === 0} onClick={() => onMove(index, index - 1)} className={smallButton} aria-label="Move up"><ArrowUp size={13} /></button><button type="button" disabled={index === count - 1} onClick={() => onMove(index, index + 1)} className={smallButton} aria-label="Move down"><ArrowDown size={13} /></button><button type="button" onClick={onRemove} className={`${smallButton} text-rose-600 hover:bg-rose-50`} aria-label="Remove"><Trash2 size={13} /></button></div>;
}
/** A list of text entries (paragraphs, points, exam names…); each entry is its own field. */
function TextList({ label, items, onChange, itemLabel, multiline = true, hint }: { label: string; items: string[]; onChange: (items: string[]) => void; itemLabel: string; multiline?: boolean; hint?: string }) {
  return <fieldset className="space-y-2"><legend className="text-xs font-semibold text-slate-600">{label}</legend>{hint && <p className="text-[11px] text-slate-400">{hint}</p>}
    {items.map((item, index) => <div key={index} className="rounded-lg border border-slate-200 bg-slate-50/60 p-2"><RowTools index={index} count={items.length} onMove={(from, to) => onChange(moved(items, from, to))} onRemove={() => onChange(items.filter((_, current) => current !== index))} />
      <TextInput label={`${itemLabel} ${index + 1}`} value={item} multiline={multiline} onChange={(value) => onChange(items.map((entry, current) => current === index ? value : entry))} /></div>)}
    <button type="button" onClick={() => onChange([...items, ""])} className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-emerald-300 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"><Plus size={13} />Add {itemLabel.toLowerCase()}</button>
  </fieldset>;
}
type RowField<T> = { key: keyof T & string; label: string; kind?: "text" | "textarea" | "number" | "checkbox" | "tone"; hint?: string };
/** A list of structured rows (cards, steps, facts…). */
function RowList<T extends Record<string, unknown>>({ label, rows, onChange, fields, blank, itemLabel }: { label: string; rows: T[]; onChange: (rows: T[]) => void; fields: RowField<T>[]; blank: T; itemLabel: string }) {
  return <fieldset className="space-y-2"><legend className="text-xs font-semibold text-slate-600">{label}</legend>
    {rows.map((row, index) => {
      const patch = (key: keyof T, value: unknown) => onChange(rows.map((entry, current) => current === index ? { ...entry, [key]: value } : entry));
      return <div key={index} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2"><div className="flex items-center justify-between"><span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{itemLabel} {index + 1}</span><RowTools index={index} count={rows.length} onMove={(from, to) => onChange(moved(rows, from, to))} onRemove={() => onChange(rows.filter((_, current) => current !== index))} /></div>
        {fields.map((field) => field.kind === "checkbox"
          ? <label key={field.key} className="flex items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" checked={Boolean(row[field.key])} onChange={(event) => patch(field.key, event.target.checked)} className="accent-emerald-700" />{field.label}</label>
          : field.kind === "tone" ? <Field key={field.key} label={field.label}><select value={String(row[field.key] ?? "")} onChange={(event) => patch(field.key, event.target.value)} className={input}><option value="">Standard</option><option value="red">Red accent</option></select></Field>
          : field.kind === "number" ? <Field key={field.key} label={field.label}><input type="number" min={0} max={20} value={Number(row[field.key] ?? 0)} onChange={(event) => patch(field.key, Math.max(0, Math.min(20, Number(event.target.value) || 0)))} className={input} /></Field>
          : <TextInput key={field.key} label={field.label} hint={field.hint} multiline={field.kind === "textarea"} value={String(row[field.key] ?? "")} onChange={(value) => patch(field.key, value)} />)}
      </div>;
    })}
    <button type="button" onClick={() => onChange([...rows, { ...blank }])} className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-emerald-300 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"><Plus size={13} />Add {itemLabel.toLowerCase()}</button>
  </fieldset>;
}

/* ---------- per-component settings ---------- */
/** The stacked photos beside the document cards, top to bottom. */
const DOCUMENT_PHOTOS = [
  { label: "Top photo", recommended: size(766, 368) },
  { label: "Middle photo", recommended: size(1072, 496) },
  { label: "Bottom photo", recommended: size(708, 532) },
];
function SectionSettings({ selected, content, setContent, mediaFolder, countryName }: { selected: CountryPageSectionKey; content: CountryPageContent; setContent: (update: (current: CountryPageContent) => CountryPageContent) => void; mediaFolder: string; countryName: string }) {
  const patch = <K extends CountryPageSectionKey>(key: K, value: Partial<CountryPageContent[K]>) => setContent((current) => ({ ...current, [key]: { ...current[key], ...value } }));
  switch (selected) {
    case "hero": { const s = content.hero; return <>
      <TextInput label="Title" value={s.title} onChange={(title) => patch("hero", { title })} />
      <TextInput label="Subtitle" value={s.subtitle} multiline onChange={(subtitle) => patch("hero", { subtitle })} />
      <TextInput label="Languages spoken" value={s.languages} onChange={(languages) => patch("hero", { languages })} />
      <TextInput label="Currency" value={s.currency} onChange={(currency) => patch("hero", { currency })} />
      <MediaPicker label="Banner image" recommended={size(2560, 1028)} value={s.imageUrl} folder={mediaFolder} onChange={(imageUrl) => patch("hero", { imageUrl })} />
      {!s.imageUrl && <p className="text-[11px] text-slate-400">No image chosen: the banner keeps the design&apos;s default photo.</p>}
    </>; }
    case "intro": { const s = content.intro; return <>
      <TextInput label="Heading" value={s.heading} onChange={(heading) => patch("intro", { heading })} placeholder={`e.g. MBBS in ${countryName} for Indian Students`} />
      <TextList label="Paragraphs" itemLabel="Paragraph" hint={MARKUP_HINT} items={s.paragraphs} onChange={(paragraphs) => patch("intro", { paragraphs })} />
      <MediaPicker label="Photo" recommended={size(2048, 1778)} value={s.imageUrl} folder={mediaFolder} onChange={(imageUrl) => patch("intro", { imageUrl })} />
      <TextInput label="Photo description" value={s.imageAlt} onChange={(imageAlt) => patch("intro", { imageAlt })} />
      {!s.imageUrl && <p className="text-[11px] text-slate-400">No photo chosen: a neutral graduation photo is shown (never another country&apos;s photo).</p>}
    </>; }
    case "why": { const s = content.why; return <>
      <TextInput label="Heading" value={s.heading} onChange={(heading) => patch("why", { heading })} placeholder={`e.g. Why ${countryName} is a top destination for MBBS abroad?`} />
      <TextList label="Reasons" itemLabel="Paragraph" hint={MARKUP_HINT} items={s.points} onChange={(points) => patch("why", { points })} />
      <TextList label="Exam checklist" itemLabel="Exam" multiline={false} items={s.exams} onChange={(exams) => patch("why", { exams })} />
      <TextInput label="Label above benefit cards" value={s.additionalLabel} onChange={(additionalLabel) => patch("why", { additionalLabel })} />
      <TextList label="Benefit cards" itemLabel="Benefit" multiline={false} items={s.benefits} onChange={(benefits) => patch("why", { benefits })} />
      <TextInput label="Closing paragraph" value={s.outro} multiline hint={MARKUP_HINT} onChange={(outro) => patch("why", { outro })} />
      <MediaPicker label="Map image" recommended={size(1200)} value={s.mapImage} folder={mediaFolder} onChange={(mapImage) => patch("why", { mapImage })} />
      <TextInput label="Map description" value={s.mapAlt} onChange={(mapAlt) => patch("why", { mapAlt })} />
      {!s.mapImage && <p className="text-[11px] text-slate-400">No map chosen: a neutral world map is shown.</p>}
    </>; }
    case "eligibility": return <>
      <TextInput label="Heading" value={content.eligibility.heading} onChange={(heading) => patch("eligibility", { heading })} />
      <RowList label="Eligibility cards" itemLabel="Card" rows={content.eligibility.cards} onChange={(cards) => patch("eligibility", { cards })} blank={{ number: "", title: "", description: "" }} fields={[{ key: "number", label: "Number" }, { key: "title", label: "Title" }, { key: "description", label: "Description", kind: "textarea", hint: MARKUP_HINT }]} />
    </>;
    case "durations": { const s = content.durations; return <>
      <TextInput label="University or programme name" value={s.university} onChange={(university) => patch("durations", { university })} />
      <Field label="Total years" hint="Leave empty to add up the stages."><input type="number" min={0} max={20} value={s.totalYears ?? ""} onChange={(event) => patch("durations", { totalYears: event.target.value === "" ? null : Math.max(0, Math.min(20, Number(event.target.value) || 0)) })} className={input} /></Field>
      <RowList label="Stages" itemLabel="Stage" rows={s.stages} onChange={(stages) => patch("durations", { stages })} blank={{ badge: "", title: "", description: "", years: 0 }} fields={[{ key: "badge", label: "Badge (e.g. 5 YEARS)" }, { key: "title", label: "Title" }, { key: "description", label: "Description" }, { key: "years", label: "Years", kind: "number" }]} />
    </>; }
    case "documents": { const s = content.documents; return <>
      <TextInput label="Heading" value={s.heading} onChange={(heading) => patch("documents", { heading })} />
      <TextList label="Intro paragraphs" itemLabel="Paragraph" items={s.intro} onChange={(intro) => patch("documents", { intro })} />
      <RowList label="Document cards" itemLabel="Document" rows={s.items} onChange={(items) => patch("documents", { items })} blank={{ label: "", tone: "" as "" | "red", wide: false }} fields={[{ key: "label", label: "Label" }, { key: "tone", label: "Style", kind: "tone" }, { key: "wide", label: "Full-width card", kind: "checkbox" }]} />
      {DOCUMENT_PHOTOS.map(({ label, recommended }, index) => <MediaPicker key={label} label={label} recommended={recommended} value={s.images?.[index] ?? ""} folder={mediaFolder} onChange={(url) => patch("documents", { images: DOCUMENT_PHOTOS.map((_, current) => current === index ? url : s.images?.[current] ?? "") })} />)}
      <p className="text-[11px] text-slate-400">A photo left empty keeps the design&apos;s default photo.</p>
    </>; }
    case "admission": return <>
      <TextInput label="Heading" value={content.admission.heading} onChange={(heading) => patch("admission", { heading })} />
      <RowList label="Steps" itemLabel="Step" rows={content.admission.steps} onChange={(steps) => patch("admission", { steps })} blank={{ number: "", title: "", description: "" }} fields={[{ key: "number", label: "Number" }, { key: "title", label: "Title" }, { key: "description", label: "Description", kind: "textarea", hint: MARKUP_HINT }]} />
      <MediaPicker label="Photo" recommended={size(1612, 994)} value={content.admission.imageUrl ?? ""} folder={mediaFolder} onChange={(imageUrl) => patch("admission", { imageUrl })} />
      {!content.admission.imageUrl && <p className="text-[11px] text-slate-400">No photo chosen: the design&apos;s default photo is shown.</p>}
    </>;
    case "counselling": case "mbbsAbroad": return <p className="text-xs leading-5 text-slate-500">This is a shared site block with no page-specific content. You can show or hide it on this page.</p>;
    case "about": { const s = content.about; return <>
      <TextInput label="Banner heading" value={s.heading} onChange={(heading) => patch("about", { heading })} placeholder={`e.g. About ${countryName}`} />
      <TextInput label="Banner subtitle" value={s.subtitle} multiline onChange={(subtitle) => patch("about", { subtitle })} />
      <TextList label="Summary paragraphs" itemLabel="Paragraph" hint={MARKUP_HINT} items={s.paragraphs} onChange={(paragraphs) => patch("about", { paragraphs })} />
      <RowList label="Fact cards" itemLabel="Fact" rows={s.facts} onChange={(facts) => patch("about", { facts })} blank={{ label: "", value: "", wide: false }} fields={[{ key: "label", label: "Label" }, { key: "value", label: "Value" }, { key: "wide", label: "Full-width card", kind: "checkbox" }]} />
      <MediaPicker label="Banner image" recommended={size(2560, 1296)} value={s.imageUrl ?? ""} folder={mediaFolder} onChange={(imageUrl) => patch("about", { imageUrl })} />
      {!s.imageUrl && <p className="text-[11px] text-slate-400">No image chosen: the banner keeps the design&apos;s default photo.</p>}
    </>; }
    case "faq": return <>
      <TextInput label="Heading" value={content.faq.heading} onChange={(heading) => patch("faq", { heading })} />
      <RowList label="Questions" itemLabel="Question" rows={content.faq.items} onChange={(items) => patch("faq", { items })} blank={{ question: "", answer: "" }} fields={[{ key: "question", label: "Question" }, { key: "answer", label: "Answer", kind: "textarea" }]} />
    </>;
  }
}

export default function CountryPageEditorClient() {
  const { notify, confirm } = useAdminFeedback();
  const { countryId } = useParams<{ countryId: string }>();
  const router = useRouter();
  const fullPreview = useSearchParams().get("preview") === "1";
  const [country, setCountry] = useState<Country | null>(null);
  const [status, setStatus] = useState<PageStatus>("none");
  const [hasUnpublishedChanges, setHasUnpublishedChanges] = useState(false);
  const [version, setVersion] = useState(0);
  const [content, setContentState] = useState<CountryPageContent | null>(null);
  const [seo, setSeo] = useState<CountryPageSeo>(EMPTY_SEO);
  const [checkedSamples, setCheckedSamples] = useState<string[]>([]);
  const [savedState, setSavedState] = useState("");
  const [source, setSource] = useState<"saved" | "built-in" | "starter" | "template">("template");
  const [builtIn, setBuiltIn] = useState(false);
  const [countryNames, setCountryNames] = useState<string[]>([]);
  const [publicPath, setPublicPath] = useState("");
  const [selected, setSelected] = useState<Selection>("hero");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState("");
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [review, setReview] = useState<{ flags: CountryReviewFlag[]; confirmed: boolean } | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [device, setDevice] = useState<keyof typeof DEVICE_WIDTHS>(() => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop");
  const [mobileTab, setMobileTab] = useState<"components" | "preview" | "edit">("preview");
  const [fitZoom, setFitZoom] = useState(1);
  const canvasRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/admin/countries/${countryId}/page`, { cache: "no-store" });
      if (response.status === 401) { router.replace("/admin/login"); return; }
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to load the country page");
      const data = payload.data as { country: Country; page: { status: string } | null; version: number; saved: { content: CountryPageContent; seo: CountryPageSeo; checkedSamples?: string[] } | null; hasUnpublishedChanges: boolean; overrides: PageOverrides; countryNames: string[]; publicPath: string };
      const builtInContent = builtInCountryPage(data.country.slug, data.country, data.overrides);
      const starter = data.saved || builtInContent ? null : countryStarterPage(data.country.name);
      const nextContent = data.saved?.content ?? builtInContent ?? starter?.content ?? blankCountryPage(data.country.name);
      const nextSeo = data.saved?.seo ?? starter?.seo ?? EMPTY_SEO;
      setCountry(data.country);
      setStatus((data.page?.status as PageStatus | undefined) ?? "none");
      setHasUnpublishedChanges(data.hasUnpublishedChanges);
      setVersion(data.version);
      setContentState(nextContent);
      setSeo(nextSeo);
      setCheckedSamples(data.saved?.checkedSamples ?? []);
      setSavedState(data.saved ? JSON.stringify({ content: nextContent, seo: nextSeo, checkedSamples: data.saved.checkedSamples ?? [] }) : "");
      setSource(data.saved ? "saved" : builtInContent ? "built-in" : starter ? "starter" : "template");
      setBuiltIn(hasBuiltInCountryPage(data.country.slug));
      setCountryNames(data.countryNames);
      setPublicPath(data.publicPath);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load the country page"); }
    finally { setLoading(false); }
  }, [countryId, router]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  const setContent = useCallback((update: (current: CountryPageContent) => CountryPageContent) => setContentState((current) => current ? update(current) : current), []);
  const snapshot = useMemo(() => content ? JSON.stringify({ content, seo, checkedSamples }) : "", [content, seo, checkedSamples]);
  /** Unsaved: edits since the last save, or content that has never been saved as a CMS draft. */
  const isDirty = Boolean(content) && snapshot !== savedState;
  const flags = useMemo(() => content && country ? findOtherCountryMentions(content, country.name, countryNames, seo) : [], [content, country, countryNames, seo]);
  const samples = useMemo(() => content && country ? findSamples(content, country.name) : [], [content, country]);
  const openSamples = samples.filter((sample) => content?.[sample.section].visible && !checkedSamples.includes(sample.id));
  const setChecked = useCallback((ids: string[], checked: boolean) => setCheckedSamples((current) => [...current.filter((id) => !ids.includes(id)), ...(checked ? ids : [])]), []);
  useEffect(() => {
    if (!isDirty || fullPreview) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [fullPreview, isDirty]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const measure = () => setFitZoom(Math.min(1, Math.max(0.25, (canvas.clientWidth - 32) / DEVICE_WIDTHS[device])));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [device, loading, mobileTab]);

  async function send(action: "draft" | "publish" | "unpublish" | "archive" | "restore", reviewConfirmed = false): Promise<boolean> {
    if (savingRef.current || !content) return false;
    savingRef.current = true; setSaving(true); setError(""); setErrorDetails([]); setNotice("");
    try {
      const response = await fetch(`/api/admin/countries/${countryId}/page`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, expectedVersion: version, ...(action === "draft" || action === "publish" ? { content, seo, reviewConfirmed, checkedSamples } : {}) }) });
      const payload = await response.json().catch(() => null);
      if (response.status === 409 && payload?.error?.reviewRequired) { setReview({ flags: payload.error.flags ?? [], confirmed: false }); return false; }
      if (!response.ok) { setErrorDetails(Array.isArray(payload?.error?.fieldErrors) ? payload.error.fieldErrors : []); throw new Error(payload?.error?.message ?? "Unable to save the country page"); }
      setVersion(payload.data.version);
      setStatus(payload.data.status);
      if (action === "draft" || action === "publish") { setSavedState(snapshot); setSource("saved"); }
      setHasUnpublishedChanges(action === "draft" && (status === "published"));
      setNotice({ draft: "Draft saved. The public page is unchanged.", publish: "Country page published. The public page is live.", unpublish: "Country page unpublished. Visitors see the standard page again.", archive: "Country page archived. Visitors see the standard page; the content and history are kept.", restore: "Country page restored as a private draft." }[action]);
      notify("success", { draft: "Country page draft saved.", publish: "Country page published.", unpublish: "Country page unpublished.", archive: "Country page archived.", restore: "Country page restored." }[action]);
      return true;
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Unable to save the country page"; setError(message); notify("error", message); return false; }
    finally { savingRef.current = false; setSaving(false); }
  }
  function requestPublish() {
    // The server checks this too; here it avoids confirming a review only to be refused afterwards.
    const issues = content && country ? [...sampleIssues(content, country.name, checkedSamples), ...countryPublishIssues(content, seo, status === "published")] : [];
    if (issues.length) { setNotice(""); setError("Complete these items before publishing. Your draft can still be saved."); setErrorDetails(issues); return; }
    if (flags.length) setReview({ flags, confirmed: false }); else void send("publish");
  }
  /** Fills the editor only: nothing is saved, and the public page is unchanged, until Save Draft or Publish. */
  async function fillRussiaTemplate() {
    const starter = country ? countryStarterPage(country.name) : null;
    const template = starter ?? (country ? countryTemplatePage("russia", country.name) : null);
    if (!template || !await confirm({ title: "Fill with the Russia Template?", message: `This replaces the text and images currently in the editor with ${starter ? "this country's ready-made page" : "sample content from the Russia page"}. The SEO fields are kept. Nothing is saved until you choose Save Draft or Publish.`, confirmLabel: "Fill page", danger: true })) return;
    setContentState(template.content); setCheckedSamples([]); setError(""); setNotice(starter ? "Russia Template loaded." : "Russia Template loaded as sample content. Replace or check each marked field before publishing.");
  }
  async function openPreview() {
    const url = `/admin/dashboard/countries/${countryId}/edit-page?preview=1`;
    const needsSave = isDirty || status === "none";
    const tab = window.open(needsSave ? "about:blank" : url, "_blank");
    if (!tab) { setError("Allow pop-ups to open the private preview."); return; }
    if (!needsSave) return;
    if (await send("draft")) tab.location.href = url; else tab.close();
  }
  const fallbackText = builtIn ? `the original built-in ${country?.name ?? ""} page` : "the standard country directory page (country summary and its universities)";

  if (loading) return <div className="grid min-h-dvh place-items-center bg-slate-100 text-sm text-slate-500" role="status">Loading country page editor…</div>;
  if (!country || !content) return <div className="grid min-h-dvh place-items-center bg-slate-100 p-6"><div role="alert" className="max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">{error || "Country not found."}<Link href="/admin/dashboard/countries" className="mt-3 block font-semibold underline">Back to All Countries</Link></div></div>;

  if (fullPreview) return <main className="min-h-screen bg-white">
    <header className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 shadow-sm sm:px-6"><div className="flex items-center gap-3"><Link href={`/admin/dashboard/countries/${countryId}/edit-page`} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700">Back to editor</Link><span className="text-sm font-semibold text-slate-500">Private draft preview · {country.name}</span></div>{status === "none" && <span className="text-xs text-amber-700">Nothing saved yet — showing the unsaved starting content.</span>}</header>
    <CountryLandingPage content={content} countryName={country.name} />
  </main>;

  const statusLabel = status === "published" ? (hasUnpublishedChanges ? "Published · draft changes" : "Published") : status === "archived" ? "Archived" : status === "draft" ? "Draft" : "Not created";
  const statusTone = status === "published" ? "bg-emerald-100 text-emerald-800" : status === "archived" ? "bg-slate-200 text-slate-700" : "bg-amber-100 text-amber-800";
  const saveState = saving ? "Saving…" : isDirty ? (source === "saved" ? "Unsaved changes" : "Not saved as a CMS draft yet") : "All changes saved";
  /** Sample texts of this component that can be checked together; Russia's own values are always checked one by one. */
  const sectionText = openSamples.filter((sample) => sample.section === selected && sample.kind === "text");
  const selectedInfo = COUNTRY_PAGE_SECTIONS.find((section) => section.key === selected);

  return <div className="fixed inset-0 z-40 flex flex-col bg-slate-100 text-slate-900">
    <header className="relative z-[55] flex min-h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-2 py-2 sm:gap-3 sm:px-4">
      <Link href="/admin/dashboard/countries" onClick={(event) => { if (!isDirty) return; event.preventDefault(); void confirm({ title: "Leave without saving?", message: "You have unsaved changes on this country page. Leave without saving?", confirmLabel: "Leave without saving", danger: true }).then((accepted) => { if (accepted) router.push("/admin/dashboard/countries"); }); }} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={17} /><span className="hidden lg:inline">All Countries</span><span className="sr-only lg:hidden">All Countries</span></Link>
      <div className="min-w-0 flex-1 border-l border-slate-200 pl-3">
        <div className="flex min-w-0 items-center gap-2"><h1 className="truncate text-sm font-bold sm:text-base">{country.name} country page</h1><span data-testid="page-status" className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${statusTone}`}>{statusLabel}</span></div>
        <p className="truncate text-xs text-slate-500"><span className="hidden sm:inline">{publicPath} · </span><span data-testid="save-state" className={isDirty ? "font-medium text-amber-700" : "font-medium text-emerald-700"}>{saveState}</span></p>
      </div>
      <button type="button" disabled={saving} onClick={() => void send("draft")} aria-label="Save Draft" className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:px-3.5"><Save size={16} /><span className="hidden lg:inline">Save Draft</span></button>
      <button type="button" disabled={saving} onClick={() => void openPreview()} aria-label="Preview Page" className="hidden h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 md:inline-flex"><Eye size={16} /><span className="hidden xl:inline">Preview Page</span></button>
      <button type="button" disabled={saving || !country.isActive} onClick={requestPublish} aria-label={status === "published" ? "Update Published Page" : "Publish Page"} title={country.isActive ? undefined : "Activate this country before publishing"} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-emerald-700 px-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 sm:px-3.5"><Globe size={16} /><span className="hidden sm:inline">{status === "published" ? "Update Published Page" : "Publish Page"}</span></button>
      <div className="relative shrink-0">
        <button type="button" onClick={() => setMoreOpen((open) => !open)} aria-expanded={moreOpen} aria-haspopup="menu" aria-label="More actions" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><Ellipsis size={17} /></button>
        {moreOpen && <><div className="fixed inset-0 z-[54]" onClick={() => setMoreOpen(false)} aria-hidden /><div role="menu" className="fixed right-2 top-14 z-[55] w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl sm:right-4">
          <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); void openPreview(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 md:hidden"><Eye size={15} />Preview Page</button>
          <Link role="menuitem" href={publicPath} target="_blank" onClick={() => setMoreOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"><ExternalLink size={15} />Open public page</Link>
          {country.slug !== "mbbs-in-russia" && <button type="button" role="menuitem" disabled={saving} onClick={() => { setMoreOpen(false); void fillRussiaTemplate(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><Copy size={15} />Fill with Russia Template</button>}
          {status === "published" && <button type="button" role="menuitem" disabled={saving} onClick={() => { setMoreOpen(false); void confirm({ title: `Unpublish ${country.name} page?`, message: `Visitors will see ${fallbackText} again. The content is kept as a draft.`, confirmLabel: "Unpublish", danger: true }).then((accepted) => { if (accepted) void send("unpublish"); }); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><EyeOff size={15} />Unpublish</button>}
          {(status === "draft" || status === "published") && <button type="button" role="menuitem" disabled={saving} onClick={() => { setMoreOpen(false); void confirm({ title: `Archive ${country.name} page?`, message: `Visitors will see ${fallbackText}. The page content and its version history are kept and can be restored. The country record, its universities, country posts and media are not affected.`, confirmLabel: "Archive page", danger: true }).then((accepted) => { if (accepted) void send("archive"); }); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50"><Trash2 size={15} />Archive page</button>}
          {status === "archived" && <button type="button" role="menuitem" disabled={saving} onClick={() => { setMoreOpen(false); void send("restore"); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><Save size={15} />Restore as draft</button>}
        </div></>}
      </div>
    </header>

    <div className="max-h-[30dvh] shrink-0 space-y-2 overflow-y-auto border-b border-slate-200 bg-white px-3 py-2 sm:px-4">
      <p data-testid="page-source" className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-950">
        {source === "built-in" ? `Loaded from the existing ${country.name} page — its current content, unchanged. Nothing is saved until you choose Save Draft.`
          : source === "starter" ? `The ${country.name} page is ready. Publish it as it is, or edit any component first.`
          : source === "template" && samples.length > 0 ? "New page started from the Russia Template. The marked fields are samples that show what to write."
          : source === "template" ? `New page on the shared country design. No content from other countries was copied — only the country name is filled in. Empty components are not shown to visitors.`
          : `Editing the saved CMS page.`}
        {" "}{status === "published" ? "Visitors see the published CMS page." : `Until this page is published, visitors see ${fallbackText}.`}
        {!country.isActive && <b> This country is inactive: activate it in All Countries to publish this page.</b>}
      </p>
      {error && <div role="alert" className="flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"><div><p>{error}</p>{errorDetails.length > 0 && <ul data-testid="save-errors" className="mt-1 list-disc pl-5">{errorDetails.map((detail) => <li key={detail}>{detail}</li>)}</ul>}</div><button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X size={15} /></button></div>}
      {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"><p>{notice}</p><button type="button" onClick={() => setNotice("")} aria-label="Dismiss message"><X size={15} /></button></div>}
      {openSamples.length > 0 && <p data-testid="sample-review" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"><b>{openSamples.length} {openSamples.length === 1 ? "field still holds" : "fields still hold"} sample content</b> from the Russia page. Use it as a guide: replace each marked field, or mark it as correct for {country.name}. The page cannot be published until then.</p>}
      {status === "published" && missingCountrySeo(seo).length > 0 && <p data-testid="seo-warning" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"><b>This live page has no complete search preview.</b> You can still publish changes, but add a title and description under Search preview (SEO) when you can.</p>}
      {flags.length > 0 && <p data-testid="country-review" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"><b>{flags.length} {flags.length === 1 ? "item mentions" : "items mention"} another country</b> ({[...new Set(flags.map((flag) => flag.country))].join(", ")}). Check that they are correct for {country.name}; publishing asks you to confirm.</p>}
    </div>

    <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[16rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)_24rem]">
      <aside aria-label="Components" className={`min-h-0 flex-col overflow-y-auto border-slate-200 bg-white p-3 md:flex md:border-r ${mobileTab === "components" ? "flex" : "hidden"}`}>
        <h2 className="px-1 pb-2 font-bold">Page components</h2>
        <ol className="space-y-1" aria-label="Page components">{COUNTRY_PAGE_SECTIONS.map((section, index) => {
          const visible = content[section.key].visible;
          const empty = !countrySectionHasContent(section.key, content);
          const sampleCount = openSamples.filter((sample) => sample.section === section.key).length;
          return <li key={section.key} data-component={section.key} className={`flex items-center gap-1 rounded-lg border ${selected === section.key ? "border-emerald-300 bg-emerald-50/70" : "border-transparent hover:bg-slate-50"}`}>
            <button type="button" aria-pressed={selected === section.key} onClick={() => { setSelected(section.key); setMobileTab("edit"); canvasRef.current?.querySelector(`[data-country-section="${section.key}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-600">{index + 1}</span>
              <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${visible ? "text-slate-800" : "text-slate-400"}`}>{section.name}</span>
              {visible && empty && <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">Empty</span>}
              {sampleCount > 0 && <span title="Sample fields to replace or check" className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">{sampleCount} sample{sampleCount === 1 ? "" : "s"}</span>}
            </button>
            <button type="button" onClick={() => setContent((current) => ({ ...current, [section.key]: { ...current[section.key], visible: !visible } }))} aria-label={`${visible ? "Hide" : "Show"} ${section.name}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">{visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
          </li>;
        })}</ol>
        <button type="button" aria-pressed={selected === "seo"} onClick={() => { setSelected("seo"); setMobileTab("edit"); }} className={`mt-3 rounded-lg border px-3 py-2 text-left text-sm font-semibold ${selected === "seo" ? "border-emerald-300 bg-emerald-50/70" : "border-slate-200 hover:bg-slate-50"}`}>Search preview (SEO)</button>
        <p className="mt-3 px-1 text-[11px] leading-5 text-slate-400">The component order follows the existing country page design.</p>
      </aside>

      <section aria-label="Live preview" className={`min-h-0 min-w-0 flex-col md:flex ${mobileTab === "preview" ? "flex" : "hidden"}`}>
        <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 py-2"><div className="flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Preview size">{([["desktop", Monitor], ["tablet", Tablet], ["mobile", Smartphone]] as const).map(([mode, Icon]) => <button key={mode} type="button" aria-label={`${mode} preview`} aria-pressed={device === mode} onClick={() => setDevice(mode)} className={`rounded-md p-1.5 ${device === mode ? "bg-white text-emerald-800 shadow-sm" : "text-slate-500"}`}><Icon size={15} /></button>)}</div><span className="text-xs text-slate-500">{Math.round(fitZoom * 100)}% · click a component to edit it</span></div>
        <div ref={canvasRef} data-builder-canvas onClickCapture={(event) => { if (event.target instanceof Element && event.target.closest("a[href]")) event.preventDefault(); }} className="min-h-0 flex-1 overflow-auto p-3 sm:p-4">
          <div className="mx-auto overflow-hidden rounded-lg bg-white shadow-[0_8px_30px_rgba(15,23,42,0.12)] ring-1 ring-slate-200" style={{ width: DEVICE_WIDTHS[device], zoom: fitZoom }}>
            <CountryLandingPage content={content} countryName={country.name} mode="editor" selected={selected === "seo" ? null : selected} onSelect={(key) => { setSelected(key); setMobileTab("edit"); }} />
          </div>
        </div>
      </section>

      <aside aria-label="Component settings" className={`min-h-0 flex-col overflow-y-auto border-slate-200 bg-white xl:flex xl:border-l ${mobileTab === "edit" ? "flex md:fixed md:inset-y-0 md:right-0 md:z-50 md:w-[min(26rem,100%)] md:shadow-2xl xl:static xl:w-auto xl:shadow-none" : "hidden"}`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2 xl:hidden"><p className="text-sm font-semibold text-slate-700">Edit component</p><button type="button" onClick={() => setMobileTab("preview")} aria-label="Close settings" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X size={16} /></button></div>
        <div data-testid="component-settings" data-component={selected} className="space-y-4 p-4">
          {selected === "seo" && isMbbsCountryPageSlug(country.slug) ? <>
            <div><p className="text-[11px] font-bold uppercase tracking-[.14em] text-emerald-700">Page</p><h2 className="text-base font-bold">Search preview (SEO)</h2></div>
            <CountryPageSeoPanel seo={seo} onChange={setSeo} content={content} countryName={country.name} publicPath={publicPath || `/${country.slug}`} onSelectComponent={(key) => { if (COUNTRY_PAGE_SECTIONS.some((section) => section.key === key)) setSelected(key as CountryPageSectionKey); }} />
          </> : selected === "seo" ? <>
            <div><p className="text-[11px] font-bold uppercase tracking-[.14em] text-emerald-700">Page</p><h2 className="text-base font-bold">Search preview</h2></div>
            <TextInput label="Page title" value={seo.title} onChange={(title) => setSeo((current) => ({ ...current, title }))} placeholder={`${content.hero.title} | Study Palace Hub`} />
            <TextInput label="Page description" value={seo.description} multiline onChange={(description) => setSeo((current) => ({ ...current, description }))} />
            <TextInput label="Keywords" value={seo.keywords} onChange={(keywords) => setSeo((current) => ({ ...current, keywords }))} />
          </> : <>
            <div><p className="text-[11px] font-bold uppercase tracking-[.14em] text-emerald-700">{selectedInfo?.component}</p><h2 className="text-base font-bold">{selectedInfo?.name}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{selectedInfo?.description}</p></div>
            <label className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700">Show on page<input type="checkbox" checked={content[selected].visible} onChange={(event) => setContent((current) => ({ ...current, [selected]: { ...current[selected], visible: event.target.checked } }))} className="h-4 w-4 accent-emerald-700" /></label>
            {COUNTRY_SECTION_GUIDANCE[selected] && <p data-testid="section-guidance" className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs leading-5 text-sky-950"><b>What to write:</b> {COUNTRY_SECTION_GUIDANCE[selected]}</p>}
            {sectionText.length > 1 && <button type="button" onClick={() => setChecked(sectionText.map((sample) => sample.id), true)} className="w-full rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-50">I have read these {sectionText.length} sample texts: all are correct for {country.name}</button>}
            <SampleContext.Provider value={{ countryName: country.name, samples: samples.filter((sample) => sample.section === selected), checked: checkedSamples, setChecked }}>
            <SectionSettings selected={selected} content={content} setContent={setContent} mediaFolder={`/countries/${country.slug}/`} countryName={country.name} />
            </SampleContext.Provider>
          </>}
        </div>
      </aside>
    </div>

    <nav aria-label="Editor sections" className="grid shrink-0 grid-cols-3 border-t border-slate-200 bg-white md:hidden">
      {([["components", "Components"], ["preview", "Live Preview"], ["edit", "Edit Component"]] as const).map(([tab, label]) => <button key={tab} type="button" aria-pressed={mobileTab === tab} onClick={() => setMobileTab(tab)} className={`min-h-12 text-xs font-semibold ${mobileTab === tab ? "text-emerald-800" : "text-slate-500"}`}>{label}</button>)}
    </nav>

    {review && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-4" role="dialog" aria-modal="true" aria-labelledby="country-review-title">
      <div className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl">
        <h2 id="country-review-title" className="font-bold">Review before publishing</h2>
        <p className="mt-1 text-sm text-slate-600">These items mention another country. Make sure each one is correct for {country.name}.</p>
        <ul className="mt-3 max-h-64 space-y-1.5 overflow-auto rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">{review.flags.map((flag, index) => <li key={index}><b>{flag.section}</b>{flag.field ? ` · ${flag.field}` : ""} — mentions {flag.country}: <q className="italic">{flag.excerpt}</q></li>)}</ul>
        <label className="mt-4 flex items-start gap-2 text-sm"><input type="checkbox" checked={review.confirmed} onChange={(event) => setReview({ ...review, confirmed: event.target.checked })} className="mt-1 accent-emerald-700" /><span>I have reviewed these items and confirm the page is accurate for {country.name}.</span></label>
        <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setReview(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold">Cancel</button><button type="button" disabled={!review.confirmed || saving} onClick={() => { setReview(null); void send("publish", true); }} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Confirm and publish</button></div>
      </div>
    </div>}
  </div>;
}
