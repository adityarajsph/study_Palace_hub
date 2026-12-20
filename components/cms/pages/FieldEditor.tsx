"use client";

/**
 * Field editors generated from a component's field spec (lib/cms/homepage-fields.ts). Shared by every
 * CMS page editor (Main Page and the Website Pages). Pure UI: values in, values out.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Copy, ExternalLink, FileText, RotateCcw, Trash2, Upload } from "lucide-react";
import MediaPicker from "@/components/cms/records/MediaPicker";
import { uploadCmsMedia } from "@/components/cms/media/uploadMedia";
import BlogListingArticles from "@/components/cms/records/blog/BlogListingArticles";
import { cardsFromCatalogue, type CatalogueCountry } from "@/components/homepage/MBBSAbroad";
import { editableFromDefaults, isSafeDocumentUrl, isSafeHomeLink, isSlug, linkRule, previewSrc } from "@/lib/cms/homepage/content";
import type { HomeField, HomeLinkKind } from "@/lib/cms/homepage-fields";
import { parseYouTube, youTubeWatchUrl } from "@/lib/cms/youtube";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import dynamic from "next/dynamic";
import type { JSONContent } from "@tiptap/react";

// The rich text editor (Tiptap) is loaded only by editors that have a rich text field.
const RichContentEditor = dynamic(() => import("@/components/cms/records/RichContentEditor"), { ssr: false, loading: () => <p className="p-4 text-xs text-slate-400">Loading editor…</p> });

export const input = "w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";
export const iconButton = "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30";

/** Existing public routes (app/(site)); dynamic segments are matched by prefix. */
export const KNOWN_ROUTES = ["/", "/about-us", "/about-us/career", "/about-us/partner-with-us", "/about-us/services", "/collections", "/collections/blog", "/collections/brochures", "/collections/upcoming-event", "/contact-us", "/countries", "/gallery", "/gallery/images", "/gallery/videos", "/mbbs-abroad", "/posts", "/privacy-policy", "/refund-policy", "/social-awareness", "/universities", "/web-stories"];
const DYNAMIC_PREFIXES = ["/countries/", "/universities/", "/posts/", "/mbbs-abroad/", "/collections/blog/", "/gallery/images/"];
export const YOUTUBE_RULE = "Not a YouTube video link. Use youtube.com/watch?v=…, youtu.be/…, /embed/… or /shorts/….";
const SLUG_RULE = "Use lowercase letters, numbers and hyphens (e.g. study-mbbs-in-russia).";
const FILE_RULE = "Upload a PDF, or use a site path to a .pdf or an https:// link.";

export function linkWarning(value: string, allow?: HomeLinkKind[]): string {
  if (!value) return "";
  if (!isSafeHomeLink(value, allow)) return `Not allowed: ${linkRule(allow).replace(/^Use/, "use")}.`;
  if (value.startsWith("/")) {
    const path = value.split(/[?#]/)[0].replace(/\/$/, "") || "/";
    if (!KNOWN_ROUTES.includes(path) && !DYNAMIC_PREFIXES.some((prefix) => path.startsWith(prefix) && path.length > prefix.length)) return "This page does not exist on the site. Choose an existing page.";
  }
  return "";
}

/** Problems that must be fixed before saving (links, videos, slugs, files), with a readable location. */
export function linkProblems(fields: HomeField[], data: Record<string, unknown>, where: string): string[] {
  const problems: string[] = [];
  for (const field of fields) {
    const value = data[field.key];
    if (field.kind === "url" && typeof value === "string" && linkWarning(value, field.allow)) problems.push(`${where} › ${field.label}: ${linkWarning(value, field.allow)}`);
    if (field.kind === "youtube" && typeof value === "string" && value.trim() && !parseYouTube(value)) problems.push(`${where} › ${field.label}: ${YOUTUBE_RULE}`);
    if (field.kind === "slug" && typeof value === "string" && value && !isSlug(value)) problems.push(`${where} › ${field.label}: ${SLUG_RULE}`);
    if (field.kind === "file" && typeof value === "string" && !isSafeDocumentUrl(value.trim())) problems.push(`${where} › ${field.label}: ${FILE_RULE}`);
    if (field.kind === "rows" && Array.isArray(value)) {
      const rows = value as Array<Record<string, unknown>>;
      for (const child of field.fields.filter((item) => item.kind === "slug")) {
        const seen = new Set<string>();
        rows.forEach((row, index) => { const slug = row?.[child.key]; if (typeof slug === "string" && slug) { if (seen.has(slug)) problems.push(`${where} › ${field.itemLabel} ${index + 1} › ${child.label}: “${slug}” is already used`); seen.add(slug); } });
      }
      rows.forEach((row, index) => problems.push(...linkProblems(field.fields, (row ?? {}) as Record<string, unknown>, `${where} › ${field.itemLabel} ${index + 1}`)));
    }
  }
  return problems;
}

/** The public Countries catalogue (same source the homepage cards use). */
export async function fetchCatalogue(): Promise<CatalogueCountry[]> {
  const response = await fetch("/api/content/countries", { cache: "no-store" });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(payload?.data)) throw new Error("The Countries list could not be loaded.");
  return payload.data as CatalogueCountry[];
}

/** Adds a card for an existing country (name, flag, photo and its public page), or reloads them all. */
function CountryCardPicker({ rows, onChange }: { rows: Array<Record<string, unknown>> | null; onChange: (rows: Array<Record<string, unknown>>) => void }) {
  const { confirm, notify } = useAdminFeedback();
  const [catalogue, setCatalogue] = useState<CatalogueCountry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [choice, setChoice] = useState("");
  useEffect(() => {
    let cancelled = false;
    fetchCatalogue().then((data) => { if (!cancelled) setCatalogue(data); }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, []);
  if (failed) return <p role="alert" className="text-[11px] text-rose-700">The Countries list could not be loaded, so cards cannot be added from it right now. You can still add and edit cards by hand.</p>;
  if (!catalogue) return <p className="text-[11px] text-slate-400">Loading the Countries list…</p>;
  const cards = cardsFromCatalogue(catalogue);
  async function reloadCards() {
    if (rows !== null && !await confirm({ title: "Replace country cards?", message: "Replace the cards below with the current Countries list (names, flags and photos)? Your card edits are discarded; nothing is saved until you choose Save Draft.", confirmLabel: "Replace cards", danger: true })) return;
    onChange(cards.map((card) => ({ ...card })));
    notify("info", "Country cards reloaded. Save Draft to keep these changes.");
  }
  return <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/40 p-2">
    {rows === null && <p className="text-[11px] text-slate-600">The homepage currently shows these cards automatically from the Countries list.</p>}
    <div className="flex gap-1"><select aria-label="Country to add" value={choice} onChange={(event) => setChoice(event.target.value)} className={input}><option value="">Add a country from the Countries list…</option>{catalogue.map((country) => <option key={country.id} value={country.id}>{country.title}</option>)}</select>
      <button type="button" disabled={!choice} onClick={() => { const index = catalogue.findIndex((country) => country.id === choice); if (index < 0) return; onChange([...(rows ?? []), { ...cards[index], href: `/countries/${catalogue[index].slug}` }]); setChoice(""); }} className="shrink-0 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white disabled:opacity-40">Add</button></div>
    <button type="button" onClick={() => void reloadCards()} className="text-[11px] font-semibold text-emerald-800 hover:underline">{rows === null ? "Load these cards to edit them" : "Reload all cards from the Countries list"}</button>
  </div>;
}

type MediaDocument = { id: string; fileUrl: string; originalName: string | null; fileName: string };

/** PDF / download link: upload a PDF to the Media Library, pick an existing one, or type a link. */
function DocumentPicker({ label, value, folder, hint, onChange }: { label: string; value: string; folder: string; hint?: string; onChange: (value: string) => void }) {
  const { notify } = useAdminFeedback();
  const [documents, setDocuments] = useState<MediaDocument[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const invalid = !isSafeDocumentUrl(value.trim());
  async function showLibrary() {
    setProblem("");
    try {
      const response = await fetch("/api/admin/media?type=documents&pageSize=100", { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to load documents");
      setDocuments(payload.data as MediaDocument[]);
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Unable to load documents"); }
  }
  async function upload(file: File) {
    setBusy(true); setProblem("");
    try {
      const form = new FormData();
      form.set("file", file); form.set("folder", folder); form.set("altText", file.name.slice(0, 200)); form.set("caption", "");
      // Shared upload path: direct to Cloudinary when that driver is active, otherwise the server (lib/cms/media-service.ts).
      const result = await uploadCmsMedia(form);
      onChange(result.data.fileUrl);
      setDocuments(null);
      notify("success", "PDF uploaded successfully.");
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Unable to upload the document"; setProblem(message); notify("error", message); }
    finally { setBusy(false); }
  }
  return <div className="space-y-1.5" data-document-field>
    <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-slate-600">{label}</span>
      <span className="flex gap-1">
        <label className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 ${busy ? "pointer-events-none opacity-50" : ""}`}><Upload size={12} />{busy ? "Uploading…" : "Upload PDF"}<input type="file" accept="application/pdf" aria-label={`Upload PDF for ${label}`} className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ""; }} /></label>
        <button type="button" onClick={() => void showLibrary()} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"><FileText size={12} />Library</button>
      </span>
    </div>
    <input aria-label={label} value={value} placeholder="/uploads/cms/….pdf or https://" onChange={(event) => onChange(event.target.value)} className={`${input} ${invalid ? "border-rose-300" : ""}`} />
    {invalid ? <span role="alert" className="block text-[11px] text-rose-700">{FILE_RULE}</span>
      : value ? <a href={value} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 underline"><ExternalLink size={11} />Open file</a>
        : <span data-missing-link className="block text-[11px] text-amber-700">No file: the download button does not link anywhere.</span>}
    {problem && <span role="alert" className="block text-[11px] text-rose-700">{problem}</span>}
    {documents && <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-1.5">
      {documents.length === 0 ? <p className="p-1 text-[11px] text-slate-500">No PDF documents in the Media Library yet.</p>
        : documents.map((document) => <button key={document.id} type="button" onClick={() => { onChange(document.fileUrl); setDocuments(null); }} className="block w-full truncate rounded px-2 py-1 text-left text-[11px] hover:bg-emerald-50">{document.originalName ?? document.fileName}</button>)}
    </div>}
    {hint && <span className="block text-[11px] text-slate-400">{hint}</span>}
  </div>;
}

/** Textarea item with auto-resize based on content. */
function StringItem({ label, value, onChange, onRemove }: { label: string; value: string; onChange: (value: string) => void; onRemove: () => void }) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const resizeTextarea = () => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      textarea.style.height = `${Math.max(textarea.scrollHeight, 48)}px`;
    }
  };

  useEffect(() => {
    resizeTextarea();
  }, [value]);

  const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(event.target.value);
    setTimeout(resizeTextarea, 0);
  };

  return (
    <div key={label} className="flex gap-1">
      <textarea
        ref={textareaRef}
        aria-label={label}
        value={value}
        onChange={handleChange}
        className={`${input} resize-none min-h-12 flex-1 whitespace-pre-wrap break-words overflow-wrap-anywhere`}
        style={{
          overflowWrap: "break-word",
          wordBreak: "break-word",
          whiteSpace: "pre-wrap",
        }}
      />
      <button
        type="button"
        aria-label={`Remove ${label}`}
        onClick={onRemove}
        className={`${iconButton} shrink-0 text-rose-600`}
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}

export function FieldEditor({ field, value, original, onChange, mediaFolder, confirmMessage }: { field: HomeField; value: unknown; original: unknown; onChange: (value: unknown) => void; mediaFolder: string; confirmMessage?: string }) {
  const { confirm } = useAdminFeedback();
  const [expandedRows, setExpandedRows] = useState<Set<string> | null>(null);
  const label = <span className="text-xs font-semibold text-slate-600">{field.label}</span>;
  // Historical data is kept by the save schema but has no input (see HomeField "legacy").
  if (field.kind === "legacy") return null;
  switch (field.kind) {
    case "blog-articles": return <BlogListingArticles value={value} onChange={onChange} />;
    case "text": case "textarea": {
      const text = typeof value === "string" ? value : "";
      return <label className="block">{label}{field.kind === "textarea" ? <textarea rows={3} value={text} onChange={(event) => onChange(event.target.value)} className={`${input} mt-1.5 resize-y`} /> : <input value={text} onChange={(event) => onChange(event.target.value)} className={`${input} mt-1.5`} />}{field.hint && <span className="mt-1 block text-[11px] text-slate-400">{field.hint}</span>}</label>;
    }
    case "slug": {
      const text = typeof value === "string" ? value : "";
      const invalid = text !== "" && !isSlug(text);
      return <label className="block">{label}<input value={text} placeholder="my-page-address" onChange={(event) => onChange(event.target.value.toLowerCase())} className={`${input} mt-1.5 font-mono ${invalid ? "border-rose-300" : ""}`} />{invalid ? <span role="alert" className="mt-1 block text-[11px] text-rose-700">{SLUG_RULE}</span> : !text ? <span data-missing-link className="mt-1 block text-[11px] text-amber-700">No address: this item is not linked.</span> : null}{field.hint && <span className="mt-1 block text-[11px] text-slate-400">{field.hint}</span>}</label>;
    }
    case "file": {
      const text = typeof value === "string" ? value : "";
      return <DocumentPicker label={field.label} value={text} folder={mediaFolder} hint={field.hint} onChange={onChange} />;
    }
    case "url": {
      const text = typeof value === "string" ? value : "";
      const warning = linkWarning(text, field.allow);
      const httpsOnly = field.allow?.length === 1 && field.allow[0] === "https";
      return <label className="block">{label}<input value={text} list={httpsOnly ? undefined : "home-routes"} placeholder={httpsOnly ? "https://" : "/contact-us"} onChange={(event) => onChange(event.target.value)} className={`${input} mt-1.5 ${warning ? "border-rose-300" : ""}`} />{warning ? <span role="alert" className="mt-1 block text-[11px] text-rose-700">{warning}</span> : !text ? <span data-missing-link className="mt-1 block text-[11px] text-amber-700">No destination: shown without a link.</span> : null}{field.hint && <span className="mt-1 block text-[11px] text-slate-400">{field.hint}</span>}</label>;
    }
    case "youtube": {
      const text = typeof value === "string" ? value : "";
      const video = parseYouTube(text);
      const invalid = text.trim() !== "" && !video;
      const watch = youTubeWatchUrl(text);
      return <label className="block">{label}<input value={text} placeholder="https://www.youtube.com/watch?v=…" onChange={(event) => onChange(event.target.value)} className={`${input} mt-1.5 ${invalid ? "border-rose-300" : ""}`} />
        {invalid ? <span role="alert" className="mt-1 block text-[11px] text-rose-700">{YOUTUBE_RULE}</span>
          : video && watch ? <span data-youtube-id={video.id} className="mt-1 block text-[11px] text-emerald-800">YouTube video {video.id}{video.privacy ? " · privacy-enhanced" : ""} · <a href={watch} target="_blank" rel="noopener noreferrer" className="font-semibold underline">Open on YouTube</a></span>
          : <span className="mt-1 block text-[11px] text-amber-700">No video: visitors see “Video unavailable”.</span>}
        {field.hint && <span className="mt-1 block text-[11px] text-slate-400">{field.hint}</span>}</label>;
    }
    case "image": {
      const text = typeof value === "string" ? value : "";
      const originalSrc = previewSrc(original);
      return <div className="space-y-2"><MediaPicker label={field.label} value={text} folder={mediaFolder} recommended={field.size} usage={field.usage} onChange={(next) => onChange(next)} />
        {/* eslint-disable-next-line @next/next/no-img-element -- small editor-only preview of the original image */}
        {!text && originalSrc && <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2"><img src={originalSrc} alt="" className="h-12 w-16 rounded object-cover" /><span className="text-[11px] text-slate-500">Original image in use. Choose an image to replace it.</span></div>}
        {text && originalSrc && <button type="button" onClick={() => onChange("")} className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:underline"><RotateCcw size={12} />Use the original image</button>}
        {field.hint && <span className="block text-[11px] text-slate-400">{field.hint}</span>}
      </div>;
    }
    case "number": return <label className="block">{label}<input type="number" step="any" value={typeof value === "number" ? value : 0} onChange={(event) => onChange(Number(event.target.value) || 0)} className={`${input} mt-1.5`} />{field.hint && <span className="mt-1 block text-[11px] text-slate-400">{field.hint}</span>}</label>;
    case "richtext": return <div className="space-y-1.5" data-field={field.key}>{label}<div className="overflow-hidden rounded-lg border border-slate-200 bg-white"><RichContentEditor value={value && typeof value === "object" ? value as JSONContent : null} onChange={onChange} /></div>{field.hint && <span className="block text-[11px] text-slate-400">{field.hint}</span>}</div>;
    case "select": return <label className="block">{label}<select value={typeof value === "string" ? value : field.options[0]?.value ?? ""} onChange={(event) => onChange(event.target.value)} className={`${input} mt-1.5`}>{field.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{field.hint && <span className="mt-1 block text-[11px] text-slate-400">{field.hint}</span>}</label>;
    case "boolean": return <label className="flex items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" checked={Boolean(value)} onChange={(event) => { const next = event.target.checked; if (!confirmMessage) onChange(next); else void confirm({ title: "Change event visibility?", message: confirmMessage, confirmLabel: "Change visibility", danger: true }).then((accepted) => { if (accepted) onChange(next); }); }} className="accent-emerald-700" />{field.label}</label>;
    case "strings": {
      const items = Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
      return <fieldset data-field={field.key} className="min-w-0 max-w-full space-y-2"><legend className="text-xs font-semibold text-slate-600">{field.label}</legend>
        {items.map((item, index) => <StringItem key={index} label={`${field.itemLabel} ${index + 1}`} value={item} onChange={(newValue) => onChange(items.map((entry, current) => current === index ? newValue : entry))} onRemove={() => onChange(items.filter((_, current) => current !== index))} />)}
        {field.hint && <p className="text-[11px] text-slate-400">{field.hint}</p>}
        {(field.maxItems === undefined || items.length < field.maxItems) && <button type="button" onClick={() => onChange([...items, ""])} className="w-full rounded-lg border border-dashed border-emerald-300 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">Add {field.itemLabel.toLowerCase()}</button>}</fieldset>;
    }
    case "rows": {
      const rows = Array.isArray(value) ? value as Array<Record<string, unknown>> : [];
      const catalogueBacked = field.source === "countries";
      const originals = Array.isArray(original) ? original as Array<Record<string, unknown>> : [];
      const swap = (from: number, to: number) => { const next = [...rows]; [next[from], next[to]] = [next[to], next[from]]; onChange(next); };
      return <fieldset data-field={field.key} className="min-w-0 max-w-full space-y-2"><legend className="text-xs font-semibold text-slate-600">{field.label}</legend>
        {rows.map((row, index) => {
          const origin = typeof row._origin === "number" ? originals[row._origin] ?? {} : {};
          const archived = row.archived === true;
          const rowKey = typeof row._id === "string" ? row._id : `row-${index}`;
          const expanded = !field.collapsible || (expandedRows === null ? index === 0 : expandedRows.has(rowKey));
          const title = field.titleKey && typeof row[field.titleKey] === "string" ? String(row[field.titleKey]).trim() : "";
          return <div key={typeof row._id === "string" ? row._id : index} data-row={index} className={`min-w-0 max-w-full rounded-lg border p-2 ${archived ? "border-dashed border-slate-300 bg-slate-100/80" : "border-slate-200 bg-slate-50/60"}`}>
            <div className="flex items-center justify-between gap-1"><button type="button" aria-expanded={expanded} disabled={!field.collapsible} onClick={() => setExpandedRows((current) => { const next = current ? new Set(current) : new Set(rows.map((entry, rowIndex) => rowIndex === 0 ? (typeof entry._id === "string" ? entry._id : `row-${rowIndex}`) : "" ).filter(Boolean)); if (next.has(rowKey)) next.delete(rowKey); else next.add(rowKey); return next; })} className="flex min-w-0 flex-1 items-center gap-1.5 text-left"><span className="min-w-0 truncate text-[11px] font-bold uppercase tracking-wider text-slate-400">{field.itemLabel} {index + 1}{title ? <span className="normal-case tracking-normal text-slate-600"> · {title}</span> : null}{archived && <span className="ml-1 rounded bg-slate-200 px-1 normal-case tracking-normal text-slate-600">archived</span>}</span>{field.collapsible && <ChevronDown size={14} className={`shrink-0 text-slate-400 transition-transform ${expanded ? "rotate-180" : ""}`} />}</button><div className="flex shrink-0"><button type="button" aria-label={`Move ${field.itemLabel} up`} disabled={index === 0} onClick={() => swap(index, index - 1)} className={iconButton}><ArrowUp size={13} /></button><button type="button" aria-label={`Move ${field.itemLabel} down`} disabled={index === rows.length - 1} onClick={() => swap(index, index + 1)} className={iconButton}><ArrowDown size={13} /></button><button type="button" aria-label={`Duplicate ${field.itemLabel} ${index + 1}`} onClick={() => { const copy = structuredClone(row); const refresh = (item: Record<string, unknown>, specs: HomeField[], label: string) => { if (label.toLowerCase() === "event") item._id = crypto.randomUUID(); for (const spec of specs) if (spec.kind === "rows" && Array.isArray(item[spec.key])) (item[spec.key] as Array<Record<string, unknown>>).forEach((nested) => refresh(nested, spec.fields, spec.itemLabel)); }; refresh(copy, field.fields, field.itemLabel); onChange([...rows.slice(0, index + 1), copy, ...rows.slice(index + 1)]); }} className={iconButton}><Copy size={13} /></button><button type="button" aria-label={`Remove ${field.itemLabel} ${index + 1}`} onClick={() => { const sharedEvent = field.itemLabel.toLowerCase() === "event"; const message = sharedEvent ? `Remove this shared event from its list? After shared events are published, it will be removed from both Upcoming Events and Collections Overview. Existing saved versions keep it recoverable.` : `Remove ${field.itemLabel.toLowerCase()} ${index + 1}? Nothing changes on the live site until you publish, and saved versions keep it recoverable.`; void confirm({ title: `Remove ${field.itemLabel.replace(/s$/, "")} ${index + 1}?`, message, confirmLabel: "Remove", danger: true }).then((accepted) => { if (accepted) onChange(rows.filter((_, current) => current !== index)); }); }} className={`${iconButton} text-rose-600`}><Trash2 size={13} /></button></div></div>
            {expanded && <div className="mt-2 space-y-2">{field.fields.map((child) => <FieldEditor key={child.key} field={child} value={row[child.key]} original={origin[child.key]} mediaFolder={mediaFolder} confirmMessage={field.itemLabel.toLowerCase() === "event" && child.key === "archived" ? "Hide this shared event from visitors? After the shared event draft is published, it will be hidden on both Upcoming Events and Collections Overview. The event remains in saved versions and can be shown again." : undefined} onChange={(next) => onChange(rows.map((entry, current) => current === index ? { ...entry, [child.key]: next } : entry))} />)}</div>}
          </div>;
        })}
        {field.hint && <p className="text-[11px] text-slate-400">{field.hint}</p>}
        {catalogueBacked && <CountryCardPicker rows={Array.isArray(value) ? rows : null} onChange={onChange} />}
        {(field.maxItems === undefined || rows.length < field.maxItems) && (!catalogueBacked || Array.isArray(value)) && <button type="button" onClick={() => { const row = editableFromDefaults(field.fields, {}); if (field.itemLabel.toLowerCase() === "event") row._id = crypto.randomUUID(); const rowKey = typeof row._id === "string" ? row._id : `row-${rows.length}`; onChange([...rows, row]); setExpandedRows((current) => new Set([...(current ?? (rows.length ? [typeof rows[0]._id === "string" ? rows[0]._id : "row-0"] : [])), rowKey])); }} className="w-full rounded-lg border border-dashed border-emerald-300 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">Add {field.itemLabel.toLowerCase()}</button>}
      </fieldset>;
    }
  }
}
