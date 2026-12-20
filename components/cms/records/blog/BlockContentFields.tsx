"use client";

/**
 * Content fields for the selected Blog block (all 35 block types). Used by the inspector's Content tab and the
 * split-view quick editor. Only fields the block actually renders are shown; empty optional fields fall back to
 * article data where the renderer says so (hero, introduction) and are never published as placeholders.
 */
import { AltText } from "@/components/cms/records/blog/AltText";
import ImageGridFields from "@/components/cms/records/blog/ImageGridFields";
import YouTubeVideoFields from "@/components/cms/records/blog/YouTubeVideoFields";
import LinkableTextEditor from "@/components/cms/records/blog/LinkableTextEditor";
import LinkableListEditor from "@/components/cms/records/blog/LinkableListEditor";
import TableEditor from "@/components/cms/records/blog/TableEditor";
import { useId, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, FileText, Plus, Trash2 } from "lucide-react";
import MediaPicker from "@/components/cms/records/MediaPicker";
import RichTextToolbar from "@/components/cms/records/blog/RichTextToolbar";
import { LAYOUT_BLOCK_TYPES, MAX_CHILD_BLOCKS } from "@/lib/cms/blogs/blocks";
import type { BlogArticleBlock } from "@/lib/cms/blogs/public";
import { size, type ImageSizeGuide } from "@/lib/cms/image-guidance";

const field = "mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";
export function TextField({ label, value, onChange, error, multiline = false, placeholder = "", ariaLabel }: { label: string; value: string; onChange: (value: string) => void; error?: string; multiline?: boolean; placeholder?: string; ariaLabel?: string }) {
  const errorId = useId();
  const className = `${field} ${error ? "!border-rose-500 focus:!border-rose-600 focus:ring-rose-100" : ""}`;
  const required = label.endsWith(" *"); const visibleLabel = required ? label.slice(0, -2) : label;
  return <label className="block min-w-0 text-xs font-semibold text-slate-700">{visibleLabel}{required && <span className="ml-1 text-rose-600">*</span>}{multiline ? <textarea aria-label={ariaLabel ?? visibleLabel} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} rows={4} className={`${className} resize-y`} /> : <input aria-label={ariaLabel ?? visibleLabel} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={className} />}{error && <span id={errorId} className="mt-1 block font-normal text-rose-700">{error}</span>}</label>;
}
const small = "grid size-7 place-items-center rounded-md border border-slate-200 bg-white text-slate-600 hover:border-emerald-400 disabled:opacity-40";

const HEADING_TYPES = new Set(["article-heading", "heading", "paragraph", "rich-text", "quote", "faq", "callout", "warning", "cta", "image-text", "toc", "author-box", "enquiry", "related", "references", "video", "gallery", "carousel", "infographic", "download", "blog-hero", "comparison-table", "accordion", "section", "container", "two-columns", "three-columns", "grid"]);
const TEXT_TYPES = new Set(["article-lead", "article-text", "article-highlight", "paragraph", "quote", "faq", "callout", "warning", "cta", "image-text", "author-box", "enquiry", "download", "blog-hero", "introduction"]);
/** Recommended upload size per image block (docs/cms-image-dimensions.md); blog-hero height follows its text. */
const BLOCK_IMAGE_SIZE: Record<string, ImageSizeGuide> = { "article-figure": size(1700, 956), image: size(1700, 956), "image-text": size(1406, 1054), infographic: size(1700) };
const IMAGE_TYPES = new Set(["article-figure", "image", "image-text", "infographic", "blog-hero"]);
const HEADING_LABEL: Record<string, string> = { "article-heading": "Section heading", faq: "Question", "blog-hero": "Hero title (empty = article title)", toc: "Title", related: "Title", references: "Title" };
const TEXT_LABEL: Record<string, string> = { "article-lead": "Lead paragraph", "article-text": "Paragraphs (leave a blank line between paragraphs)", "article-highlight": "Highlight quote", faq: "Answer", quote: "Quotation", "blog-hero": "Hero text (empty = article subtitle)", introduction: "Introduction (empty = Page Settings introduction)", download: "Description" };

type Props = {
  block: BlogArticleBlock; errorBase: string; errors: Record<string, string>; compact?: boolean;
  onContent: (key: string, value: unknown) => void; onUndo: () => void; onRedo: () => void;
};

function ImageList({ images, onChange, errorBase, errors, recommended }: { recommended?: ImageSizeGuide; images: Array<{ image: string; alt: string; caption: string; decorative?: boolean }>; onChange: (images: Array<{ image: string; alt: string; caption: string; decorative?: boolean }>) => void; errorBase: string; errors: Record<string, string> }) {
  const move = (index: number, delta: number) => { const next = [...images]; const target = index + delta; if (target < 0 || target >= next.length) return; [next[index], next[target]] = [next[target], next[index]]; onChange(next); };
  return <div className="space-y-3">
    {images.map((item, index) => <div key={index} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-600"><span>Image {index + 1}</span><span className="flex gap-1"><button type="button" aria-label={`Move image ${index + 1} up`} disabled={!index} onClick={() => move(index, -1)} className={small}><ArrowUp size={13} /></button><button type="button" aria-label={`Move image ${index + 1} down`} disabled={index === images.length - 1} onClick={() => move(index, 1)} className={small}><ArrowDown size={13} /></button><button type="button" aria-label={`Remove image ${index + 1}`} onClick={() => onChange(images.filter((_, i) => i !== index))} className={`${small} text-rose-700`}><Trash2 size={13} /></button></span></div>
      <MediaPicker label={`Image ${index + 1}`} value={item.image} onChange={(image) => onChange(images.map((entry, i) => i === index ? { ...entry, image } : entry))} folder="/blog/articles/" usage="gallery" recommended={recommended} validationError={errors[`${errorBase}.content.images.${index}.image`]} />
      <AltText label={`Image ${index + 1} alternative text`} alt={item.alt} decorative={item.decorative === true} hasImage={Boolean(item.image)} onAlt={(alt) => onChange(images.map((entry, i) => i === index ? { ...entry, alt } : entry))} onDecorative={(decorative) => onChange(images.map((entry, i) => i === index ? { ...entry, decorative } : entry))} />
      <TextField label="Caption" ariaLabel={`Image ${index + 1} caption`} value={item.caption} onChange={(caption) => onChange(images.map((entry, i) => i === index ? { ...entry, caption } : entry))} />
    </div>)}
    <button type="button" disabled={images.length >= 24} onClick={() => onChange([...images, { image: "", alt: "", caption: "" }])} className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-emerald-300 py-2 text-xs font-semibold text-emerald-800 disabled:opacity-40"><Plus size={14} />Add image</button>
  </div>;
}

function PanelList({ panels, onChange }: { panels: Array<{ heading: string; text: string }>; onChange: (panels: Array<{ heading: string; text: string }>) => void }) {
  return <div className="space-y-3">
    {panels.map((panel, index) => <div key={index} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-600"><span>Panel {index + 1}</span><button type="button" aria-label={`Remove panel ${index + 1}`} onClick={() => onChange(panels.filter((_, i) => i !== index))} className={`${small} text-rose-700`}><Trash2 size={13} /></button></div>
      <TextField label="Panel title" ariaLabel={`Panel ${index + 1} title`} value={panel.heading} onChange={(heading) => onChange(panels.map((entry, i) => i === index ? { ...entry, heading } : entry))} />
      <LinkableTextEditor label={`Panel ${index + 1} text`} value={panel.text} onChange={(text) => onChange(panels.map((entry, i) => i === index ? { ...entry, text } : entry))} multiline rows={4} />
    </div>)}
    <button type="button" disabled={panels.length >= 30} onClick={() => onChange([...panels, { heading: "", text: "" }])} className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-emerald-300 py-2 text-xs font-semibold text-emerald-800 disabled:opacity-40"><Plus size={14} />Add panel</button>
  </div>;
}


/** PDF from the Media Library (documents) or an HTTPS document URL. */
function DocumentPicker({ value, onChange, error }: { value: string; onChange: (value: string) => void; error?: string }) {
  const [docs, setDocs] = useState<Array<{ id: string; fileUrl: string; originalName?: string; fileName?: string }> | null>(null);
  const [problem, setProblem] = useState("");
  async function browse() {
    setProblem("");
    try { const response = await fetch("/api/admin/media?type=documents&pageSize=100", { cache: "no-store" }); const payload = await response.json().catch(() => null); if (!response.ok) throw new Error(payload?.error?.message ?? "Could not load documents"); setDocs(payload.data); }
    catch (cause) { setProblem(cause instanceof Error ? cause.message : "Could not load documents"); }
  }
  return <div className="space-y-1.5">
    <TextField label="File (PDF)" value={value} onChange={onChange} error={error} placeholder="/uploads/cms/….pdf or https://" />
    <button type="button" onClick={() => void browse()} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"><FileText size={12} />Choose from Media Library</button>
    {problem && <p role="alert" className="text-[11px] text-rose-700">{problem}</p>}
    {docs && <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-1.5">{docs.length ? docs.map((doc) => <button key={doc.id} type="button" onClick={() => { onChange(doc.fileUrl); setDocs(null); }} className="block w-full truncate rounded px-2 py-1 text-left text-[11px] hover:bg-emerald-50">{doc.originalName || doc.fileName || doc.fileUrl}</button>) : <p className="p-1 text-[11px] text-slate-500">No PDF documents in the Media Library yet — upload one in Media.</p>}</div>}
  </div>;
}

export default function BlockContentFields({ block, errorBase, errors, compact = false, onContent, onUndo, onRedo }: Props) {
  const c = block.content;
  const text = (key: string) => typeof c[key] === "string" ? String(c[key]) : "";
  const list = (key: string) => Array.isArray(c[key]) ? (c[key] as unknown[]).filter((item): item is string => typeof item === "string") : [];
  const error = (key: string) => errors[`${errorBase}.content.${key}`];
  const type = block.type;
  const parts: ReactNode[] = [];
  if (HEADING_TYPES.has(type)) parts.push(<TextField key="heading" label={HEADING_LABEL[type] ?? "Heading"} ariaLabel={compact ? `${type} heading` : HEADING_LABEL[type] ?? "Heading"} value={text("heading")} onChange={(value) => onContent("heading", value)} />);
  if (type === "rich-text") parts.push(<RichTextToolbar key="rt" label={`${type} text`} value={text("text")} onChange={(value) => onContent("text", value)} onUndo={onUndo} onRedo={onRedo} error={error("text")} />);
  if (TEXT_TYPES.has(type)) parts.push(<LinkableTextEditor key="text" label={TEXT_LABEL[type] ?? "Text"} value={text("text")} onChange={(value) => onContent("text", value)} multiline rows={type === "introduction" ? 4 : 6} placeholder="Write your article content…" />);
  if (IMAGE_TYPES.has(type)) parts.push(<div key="image" className="space-y-3"><MediaPicker label={type === "article-figure" ? "Large image" : "Image"} recommended={BLOCK_IMAGE_SIZE[type]} value={text("image")} onChange={(value) => onContent("image", value)} folder="/blog/articles/" usage={type === "blog-hero" ? "hero" : "general"} validationError={error("image")} /><AltText alt={text("imageAlt")} decorative={c.decorative === true} hasImage={Boolean(text("image"))} onAlt={(value) => onContent("imageAlt", value)} onDecorative={(value) => onContent("decorative", value)} />{type !== "blog-hero" && <TextField label="Caption" value={text("caption")} onChange={(value) => onContent("caption", value)} />}</div>);
  if (type === "article-highlight") parts.push(<LinkableTextEditor key="caption" label="Caption under the quote" value={text("caption")} onChange={(value) => onContent("caption", value)} multiline rows={3} />);
  if (type === "article-heading" || type === "article-highlight") parts.push(<label key="divider" className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700"><span>Divider line above</span><input aria-label="Divider line above" type="checkbox" checked={c.divider === true} onChange={(event) => onContent("divider", event.target.checked)} className="size-4 accent-emerald-700" /></label>);
  if (type === "article-checklist") parts.push(<LinkableListEditor key="checklist" label="Checklist items (one per line)" items={list("items")} onChange={(items) => onContent("items", items)} />);
  if (type === "article-gallery") parts.push(<ImageGridFields key="grid" content={c} onContent={onContent} errors={errors} errorBase={errorBase} />);
  if (type === "gallery" || type === "carousel") parts.push(<ImageList key="images" recommended={type === "gallery" ? size(686, 686) : size(1190, 670)} errorBase={errorBase} errors={errors} images={(Array.isArray(c.images) ? c.images as Array<Record<string, unknown>> : []).map((item) => ({ image: String(item?.image ?? ""), alt: String(item?.alt ?? ""), caption: String(item?.caption ?? ""), decorative: item?.decorative === true }))} onChange={(images) => onContent("images", images)} />);
  if (type === "accordion") parts.push(<PanelList key="panels" panels={(Array.isArray(c.panels) ? c.panels as Array<Record<string, unknown>> : []).map((item) => ({ heading: String(item?.heading ?? ""), text: String(item?.text ?? "") }))} onChange={(panels) => onContent("panels", panels)} />);
  if (type === "video") parts.push(<YouTubeVideoFields key="video" content={c} onContent={onContent} errors={errors} errorBase={errorBase} />);
  if (type === "download") parts.push(<DocumentPicker key="file" value={text("fileUrl")} onChange={(value) => onContent("fileUrl", value)} error={error("fileUrl")} />);
  if (["bullet-list", "numbered-list", "references"].includes(type)) parts.push(<LinkableListEditor key="items" label={type === "references" ? "Sources" : "List items"} items={list("items")} onChange={(items) => onContent("items", items)} hint={type === "references" ? "One per line: Label | https://url (or use link picker for internal pages)" : "One item per line"} />);
  if (type === "table" || type === "comparison-table") parts.push(<TableEditor key="rows" rows={list("rows")} headerRow={c.headerRow !== false} onRows={(items) => onContent("rows", items)} onHeaderRow={(value) => onContent("headerRow", value)} errorBase={errorBase} errors={errors} />);
  if (type === "comparison-table") parts.push(<TextField key="highlight" label="Highlighted column (0 = none)" value={String(c.size ?? 0)} onChange={(value) => onContent("size", Math.max(0, Math.min(12, Number(value) || 0)))} />);
  if (type === "spacer" || type === "related") parts.push(<TextField key="size" label={type === "spacer" ? "Height (px, 8–240)" : "Number of articles (1–6)"} value={String(c.size ?? "")} onChange={(value) => onContent("size", type === "spacer" ? Math.max(0, Math.min(240, Number(value) || 0)) : Math.max(1, Math.min(6, Number(value) || 1)))} />);
  if (["cta", "button", "enquiry", "download"].includes(type)) parts.push(<TextField key="btn" label="Button label" value={text("buttonText")} onChange={(value) => onContent("buttonText", value)} />);
  if (["cta", "button"].includes(type)) parts.push(<TextField key="url" label="Button URL" value={text("buttonUrl")} onChange={(value) => onContent("buttonUrl", value)} error={error("buttonUrl")} />);
  if (type === "grid") parts.push(<label key="cols" className="block text-xs font-semibold text-slate-700">Grid columns<select aria-label="Grid columns" value={String(c.columns ?? 3)} onChange={(event) => onContent("columns", Number(event.target.value))} className={field}>{[2, 3, 4].map((n) => <option key={n} value={n}>{n} columns</option>)}</select></label>);
  if (LAYOUT_BLOCK_TYPES.has(type)) parts.push(<p key="layout" className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-900">{(block.children?.length ?? 0)} of {MAX_CHILD_BLOCKS} blocks inside. While this layout block is selected, blocks added from the library go inside it.</p>);
  if (type === "divider") parts.push(<p key="divider" className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">A divider separates sections. Adjust its colour and spacing in Style and Layout.</p>);
  if (type === "toc") parts.push(<p key="toc" className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Entries come from the article headings (Page Settings › Table of contents for manual entries).</p>);
  if (type === "author-box") parts.push(<p key="author" className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Shows the author profile selected in Page Settings.</p>);
  return <div className="space-y-4">{parts}</div>;
}
