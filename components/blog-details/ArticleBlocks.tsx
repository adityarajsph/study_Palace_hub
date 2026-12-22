/**
 * Professional Blog article presentation shared by the public article page and the Blog Page Builder preview.
 * One renderer for every saved component (all Blog block types are kept for compatibility). Typography, spacing and
 * colours follow the StudyPalaceHub palette (brand green, royal blue, slate text). Editor hooks are optional and
 * absent on public pages, so the public output carries no editor markup.
 */
import { Fragment, type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, Info, Plus, Trash2, ArrowUp, ArrowDown, Copy } from "lucide-react";
import OptionalImage from "@/components/ui/OptionalImage";
import { ImageGrid, gridConfig } from "@/components/blog-details/ArticleImageGrid";
import YouTubeEmbed from "@/components/blog-details/YouTubeEmbed";
import { parseYouTubeId, videoOptionsOf, watchUrlFor } from "@/lib/cms/blogs/youtube";
import BlogEnquiryForm from "@/components/blog-details/BlogEnquiryForm";
import RichText, { RichInline } from "@/components/blog-details/RichText";
import RichContentInline from "@/components/blog-details/RichContentInline";
import { BLOCK_LABELS, LAYOUT_BLOCK_TYPES } from "@/lib/cms/blogs/blocks";
import { splitTableRow } from "@/lib/cms/blogs/table";
import { blogPostHref } from "@/lib/blogPosts";
import { blogSectionId, type BlogPostRecord } from "@/lib/cms/site-pages/blog";

export type EditorSelection = {
  selectedId: string | null; onSelect: (id: string) => void;
  onSelectSection?: (key: string) => void;
  onAction?: (id: string, action: "up" | "down" | "duplicate" | "delete" | "insert") => void;
  onInlineEdit?: (id: string, key: "heading" | "text", value: string) => void;
  /** Editor: an empty image slot of an image grid was clicked (opens the Media Library for that slot). */
  onChooseSlot?: (blockId: string, index: number) => void;
};
export type Body = BlogPostRecord["body"][number];
export type ArticleContext = { editor?: EditorSelection; related: BlogPostRecord[]; toc: Array<{ id: string; label: string }>; post: BlogPostRecord };

// ── Design tokens (one place for the article typography) ───────────────────────────────────────────────
export const T = {
  h2: "scroll-mt-28 text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-3xl",
  h3: "text-xl font-semibold leading-snug text-slate-900 sm:text-2xl",
  body: "text-[17px] leading-8 text-slate-700",
  lead: "text-xl leading-9 text-slate-600 sm:text-[22px]",
  media: "relative aspect-[16/9] w-full overflow-hidden rounded-2xl bg-slate-100",
  card: "rounded-2xl border border-slate-200 bg-white",
  placeholder: "rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500",
};

const ANCHORED = new Set(["heading", "article-heading", "paragraph", "rich-text", "image-text", "text", ""]);
/** Site path or HTTPS URL, otherwise "" (never javascript:, data: or protocol-relative URLs). */
export const safeHref = (url: string) => url.startsWith("/") && !url.startsWith("//") && !url.includes("\\") ? url : /^https:\/\/[^\s]+$/i.test(url) ? url : "";

/** Table-of-contents entries with the same ids the renderer assigns (index-based). */
export function tocItems(post: BlogPostRecord): Array<{ id: string; label: string }> {
  const available = post.body.map((block, index) => ANCHORED.has(block.type ?? "") && block.heading ? { id: block.anchor || blogSectionId(block.heading, index), label: block.heading } : null)
    .filter((item): item is { id: string; label: string } => item !== null);
  if (post.toc?.mode === "manual") {
    const ids = new Set(available.map((item) => item.id));
    return post.toc.items.filter((item) => ids.has(item.anchor)).map((item) => ({ id: item.anchor, label: item.label }));
  }
  return available;
}

/** Saved style values (kept for compatibility; only validated values apply). */
function blockStyle(block: Body, selected = false): CSSProperties {
  const saved = block.style ?? {};
  const number = (key: string, min: number, max: number) => typeof saved[key] === "number" && Number(saved[key]) >= min && Number(saved[key]) <= max ? Number(saved[key]) : undefined;
  const string = (key: string) => typeof saved[key] === "string" ? String(saved[key]) : undefined;
  const shadow = ({ small: "0 2px 8px rgba(15,23,42,.08)", medium: "0 8px 24px rgba(15,23,42,.12)", large: "0 18px 44px rgba(15,23,42,.18)" } as Record<string, string>)[string("shadow") ?? ""];
  const width = number("width", 25, 1200);
  const borderWidth = number("borderWidth", 0, 16);
  return {
    textAlign: (string("alignment") ?? block.alignment) as CSSProperties["textAlign"],
    fontFamily: string("fontFamily"), fontSize: number("fontSize", 10, 72), fontWeight: number("fontWeight", 300, 900),
    lineHeight: number("lineHeight", 1, 2.5), letterSpacing: number("letterSpacing", -2, 12),
    color: string("color"), backgroundColor: string("backgroundColor") || undefined,
    width: width ? `min(${width}px, 100%)` : undefined, maxWidth: number("maxWidth", 200, 1200),
    padding: number("padding", 0, 160), marginBottom: number("margin", 0, 160),
    borderColor: string("borderColor"), borderWidth, borderStyle: borderWidth ? "solid" : undefined,
    borderRadius: number("borderRadius", 0, 48) ?? block.borderRadius, boxShadow: shadow,
    columnGap: number("columnGap", 0, 80), rowGap: number("rowGap", 0, 80),
    outline: selected ? "2px solid #059669" : undefined, outlineOffset: selected ? 3 : undefined, cursor: selected ? "pointer" : undefined,
  };
}

/** Editor-only: selection attributes for a block (absent on public pages). */
function selectable(block: Body, index: number, ctx: ArticleContext) {
  const editor = ctx.editor; if (!editor) return {};
  const id = block.id || `block-${index}`;
  return {
    "data-blog-block-id": id, "data-blog-block-selected": String(editor.selectedId === id), tabIndex: 0, role: "button",
    "aria-label": `Select ${BLOCK_LABELS[block.type] ?? block.type ?? "article"} component`,
    onClick: (event: MouseEvent<HTMLElement>) => { event.preventDefault(); event.stopPropagation(); editor.onSelect(id); },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => { if ((event.target as HTMLElement).isContentEditable) return; if (event.key === "Enter" || event.key === " ") { event.preventDefault(); editor.onSelect(id); } },
  };
}

/** Editor-only: inline text editing for the selected block (committed on blur). */
function inline(block: Body, index: number, ctx: ArticleContext, key: "heading" | "text") {
  const editor = ctx.editor; const id = block.id || `block-${index}`;
  if (!editor?.onInlineEdit || editor.selectedId !== id) return {};
  return {
    contentEditable: true, suppressContentEditableWarning: true, "data-inline-edit": key,
    // Commit only when the visible text actually changed since focus, so focusing and leaving a formatted (rich-text)
    // field does not replace its saved formatting with plain text.
    onFocus: (event: FocusEvent<HTMLElement>) => { event.currentTarget.dataset.inlineStart = event.currentTarget.innerText; },
    onBlur: (event: FocusEvent<HTMLElement>) => { const element = event.currentTarget; const start = element.dataset.inlineStart; delete element.dataset.inlineStart; if (start !== undefined && element.innerText === start) return; const value = element.innerText.replace(/ /g, " ").trim(); if (value !== (key === "heading" ? block.heading : block.text)) editor.onInlineEdit?.(id, key, value); },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => { event.stopPropagation(); if (key === "heading" && event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } if (event.key === "Escape") event.currentTarget.blur(); },
    className: "rounded outline-none focus:ring-2 focus:ring-emerald-300",
  };
}

/** Alt text of a single image: empty when decorative, otherwise the saved alt text (falling back to its caption or heading). */
const altOf = (block: Body) => block.decorative ? "" : block.imageAlt || block.caption || block.heading || "";

const paragraphsOf = (text: string) => text.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean);
const hiddenClass = (block: Body) => `${block.responsive?.hiddenMobile ? "max-sm:hidden " : ""}${block.responsive?.hiddenTablet ? "sm:max-lg:hidden " : ""}${block.responsive?.hiddenDesktop ? "lg:hidden " : ""}`.trim();

function Placeholder({ children }: { children: ReactNode }) {
  return <div className={`${T.placeholder} my-8`}>{children}</div>;
}

/** Article body: every saved component in order (layout components render their children one level deep). */
export function ArticleBlocks({ blocks, ctx, nested = false }: { blocks: Body[]; ctx: ArticleContext; nested?: boolean }) {
  return <>{blocks.map((block, index) => <BlockFrame key={block.id || index} block={block} index={index} ctx={ctx} nested={nested} />)}</>;
}

/** Editor frame: toolbar for the selected component and "add below" (public pages render the block alone). */
function BlockFrame({ block, index, ctx, nested }: { block: Body; index: number; ctx: ArticleContext; nested: boolean }) {
  const element = renderBlock(block, index, ctx, nested);
  const editor = ctx.editor;
  if (!editor?.onAction || element === null) return element;
  const id = block.id || `block-${index}`;
  const selected = editor.selectedId === id;
  const act = (action: "up" | "down" | "duplicate" | "delete" | "insert") => (event: MouseEvent<HTMLButtonElement>) => { event.preventDefault(); event.stopPropagation(); editor.onAction?.(id, action); };
  const tool = "grid size-7 place-items-center rounded-md text-slate-600 hover:bg-emerald-50 hover:text-emerald-800";
  // Inline editing makes the element contentEditable, so the browser rewrites its child nodes while typing. React must
  // not reconcile those children afterwards (it would try to remove nodes the browser already replaced and throw
  // "removeChild … not a child of this node"): the block is remounted when it is selected/deselected or its text changes.
  const editKey = `${selected ? "edit" : "view"}:${block.heading ?? ""}\u0000${block.text ?? ""}`;
  return <div className="group/blk relative" data-editor-frame={id}>
    {selected && <div role="toolbar" aria-label="Component toolbar" className="absolute -top-4 right-2 z-20 flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5 shadow-lg">
      <span className="px-2 text-[11px] font-semibold text-emerald-800">{BLOCK_LABELS[block.type] ?? "Component"}</span>
      <button type="button" title="Move up" aria-label="Move this component up" onClick={act("up")} className={tool}><ArrowUp size={14} /></button>
      <button type="button" title="Move down" aria-label="Move this component down" onClick={act("down")} className={tool}><ArrowDown size={14} /></button>
      <button type="button" title="Duplicate" aria-label="Duplicate this component" onClick={act("duplicate")} className={tool}><Copy size={14} /></button>
      <button type="button" title="Delete" aria-label="Delete this component" onClick={act("delete")} className={`${tool} hover:bg-rose-50 hover:text-rose-700`}><Trash2 size={14} /></button>
    </div>}
    <Fragment key={editKey}>{element}</Fragment>
    <div className="relative h-0"><button type="button" title="Add component below" aria-label="Add component below" onClick={act("insert")} className="absolute left-1/2 top-0 z-10 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-emerald-700 text-white opacity-0 shadow transition focus:opacity-100 group-hover/blk:opacity-100"><Plus size={14} /></button></div>
  </div>;
}

function renderBlock(block: Body, index: number, ctx: ArticleContext, nested: boolean): ReactNode {
  const hidden = hiddenClass(block);
  const style = { ...blockStyle(block, Boolean(ctx.editor && ctx.editor.selectedId === (block.id || `block-${index}`))), ...(block.alignment ? { textAlign: block.alignment } : {}) };
  const sel = selectable(block, index, ctx);
  const id = block.anchor || (block.heading ? blogSectionId(block.heading, index) : undefined);
  const editing = Boolean(ctx.editor);
  const items = block.items ?? [];
  const key = `b${index}`;
  const empty = (label: string) => editing ? <Placeholder>{label}</Placeholder> : null;
  const outer = `${hidden} ${nested ? "" : "my-10"}`;

  // ── Approved Blog design components ────────────────────────────────────────────────────────────────────
  if (block.type === "article-lead") return block.text || editing ? <p key={key} {...sel} {...inline(block, index, ctx, "text")} className={`${outer} ${T.lead} ${block.text ? "" : "text-slate-400"}`} style={style}>{block.text ? <RichContentInline content={block.text} /> : "Write the lead paragraph…"}</p> : null;
  if (block.type === "article-heading") {
    if (!block.heading && !editing) return null;
    return <section key={key} {...sel} id={id} className={`${hidden} ${block.divider ? "mt-16 border-t border-slate-200 pt-12" : "mt-14"}`} style={style}><h2 {...inline(block, index, ctx, "heading")} className={T.h2}>{block.heading || "Section heading"}</h2></section>;
  }
  if (block.type === "article-text" || block.type === "paragraph" || block.type === "text") {
    const paragraphs = paragraphsOf(block.text ?? "");
    if (!paragraphs.length && !editing) return null;
    return <div key={key} {...sel} {...inline(block, index, ctx, "text")} className={`${outer} space-y-6 ${T.body} ${paragraphs.length ? "" : "text-slate-400"}`} style={style}>{paragraphs.length ? paragraphs.map((paragraph, n) => <p key={n}><RichContentInline content={paragraph} /></p>) : <p>Write the paragraphs of this section…</p>}</div>;
  }
  if (block.type === "article-highlight") {
    if (!block.text && !editing) return null;
    const captionLines = (block.caption ?? "").split("\n").map(line => line.trim()).filter(Boolean);
    return <figure key={key} {...sel} className={`${outer} ${block.divider ? "border-t border-slate-200 pt-12" : ""}`} style={style}>
      <blockquote className="relative rounded-2xl bg-emerald-50/70 px-6 py-7 sm:px-10"><span className="absolute inset-y-6 left-0 w-1 rounded-full bg-emerald-600" aria-hidden /><p {...inline(block, index, ctx, "text")} className="text-xl font-semibold leading-9 text-slate-900 sm:text-2xl">{block.text ? <RichContentInline content={block.text} /> : "Highlight quotation"}</p>{(captionLines.length > 0 || editing) && <figcaption className={`mt-4 flex flex-col gap-2 text-sm font-semibold ${block.caption ? "text-emerald-800" : "text-slate-400"}`}>{captionLines.length ? captionLines.map((line, n) => <div key={n} className="flex items-center gap-2"><CheckCircle2 size={16} aria-hidden /><RichContentInline content={line} /></div>) : <div className="flex items-center gap-2"><CheckCircle2 size={16} aria-hidden />Caption</div>}</figcaption>}</blockquote>
    </figure>;
  }
  if (block.type === "article-gallery") {
    const blockKey = block.id || `block-${index}`;
    return <ImageGrid cfg={gridConfig(block.grid, block.layout)} images={(block.images ?? []).map((item) => ({ image: item.image, alt: item.alt, caption: item.caption, decorative: item.decorative === true }))} blockId={blockKey} editing={editing} onChooseSlot={(slot) => ctx.editor?.onChooseSlot?.(blockKey, slot)} outerClass={outer} style={style} selectable={sel} />;
  }
  if (block.type === "article-checklist") {
    if (!items.length && !editing) return null;
    return <ul key={key} {...sel} aria-label={block.heading || "Key points"} className={`${outer} grid gap-3 rounded-2xl bg-slate-50 p-6 sm:p-8`} style={style}>{(items.length ? items : ["Checklist item", "Checklist item", "Checklist item"]).map((item, n) => <li key={n} className="flex items-start gap-3"><CheckCircle2 className="mt-1 size-5 flex-none text-emerald-700" aria-hidden /><span className={`text-base font-semibold leading-7 ${items.length ? "text-slate-900" : "text-slate-400"}`}>{items.length ? <RichContentInline content={item} /> : item}</span></li>)}</ul>;
  }
  if (block.type === "article-figure") {
    if (!block.image && !editing) return null;
    return <figure key={key} {...sel} className={`${outer}`} style={style}><div className={`${T.media} ${block.image ? "" : "grid place-items-center border-2 border-dashed border-slate-300 text-sm text-slate-500"}`}>{block.image ? <OptionalImage src={block.image} alt={altOf(block)} fill className="object-cover" sizes="(max-width: 1024px) 100vw, 760px" loading="lazy" /> : "Choose a large image"}</div>{(block.caption || editing) && <figcaption className={`mt-3 text-center text-sm ${block.caption ? "text-slate-500" : "text-slate-400"}`}>{block.caption ? <RichContentInline content={block.caption} /> : "Image caption"}</figcaption>}</figure>;
  }

  // ── Basic and article components (same data, one design system) ────────────────────────────────────────
  if (block.type === "divider") return <hr key={key} {...sel} className={`${outer} border-slate-200`} style={style} />;
  if (block.type === "heading") return <h2 key={key} {...sel} {...inline(block, index, ctx, "heading")} id={id} className={`${outer} ${T.h2}`} style={style}>{block.heading || block.text || (editing ? "Add a heading" : null)}</h2>;
  if (block.type === "rich-text") return block.text ? <div key={key} {...sel} className={`${outer} ${T.body}`} style={style}>{block.heading && <h2 id={id} className={`${T.h2} mb-5`}>{block.heading}</h2>}<RichText text={block.text} /></div> : empty("Write rich text in the settings panel…");
  if (block.type === "quote") return <blockquote key={key} {...sel} className={`${outer} border-l-4 border-emerald-600 pl-6 text-xl italic leading-9 text-slate-700`} style={style}><span {...inline(block, index, ctx, "text")}>{block.text ? <RichContentInline content={block.text} /> : (editing ? "Add a quotation" : null)}</span></blockquote>;
  if (block.type === "image") return block.image ? <figure key={key} {...sel} className={`${outer}`} style={style}><div className={T.media}><OptionalImage src={block.image} alt={altOf(block)} fill className="object-cover" sizes="(max-width: 1024px) 100vw, 760px" loading="lazy" /></div>{block.text && <figcaption className="mt-3 text-center text-sm text-slate-500"><RichContentInline content={block.text} /></figcaption>}</figure> : empty("Image — choose it in the settings panel");
  if (block.type === "image-text") return <section key={key} {...sel} id={id} className={`${outer} grid items-center gap-8 md:grid-cols-2`} style={style}>{block.image && <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-100"><OptionalImage src={block.image} alt={altOf(block)} fill className="object-cover" sizes="(max-width: 768px) 100vw, 400px" loading="lazy" /></div>}<div>{block.heading && <h2 className={`${T.h2} mb-4`}>{block.heading}</h2>}<p className={T.body}>{block.text ? <RichContentInline content={block.text} /> : ""}</p></div></section>;
  if (block.type === "introduction") { const intro = block.text || ctx.post.introduction || ""; return intro || editing ? <p key={key} {...sel} {...inline(block, index, ctx, "text")} className={`${outer} ${T.lead}`} style={style}>{intro ? <RichContentInline content={intro} /> : "Write the introduction…"}</p> : null; }
  if (block.type === "video") {
    // YouTube Video Embed: every valid video of the component, in order. Invalid or empty links are never published.
    const items = (block.videos ?? []).flatMap((video) => { const id = parseYouTubeId(video.url); return id ? [{ ...video, id }] : []; });
    if (!items.length) return empty("YouTube Video Embed — paste a YouTube link in the settings panel");
    const options = block.videoOptions ?? videoOptionsOf({});
    const alignment = options.align === "left" ? "mr-auto" : options.align === "right" ? "ml-auto" : "mx-auto";
    // Video size: maximum player width (small 420, medium 640 default, large 800, full = the article column).
    const width = options.size === "small" ? "sm:max-w-[420px]" : options.size === "large" ? "sm:max-w-[800px]" : options.size === "full" ? "" : "sm:max-w-[640px]";
    return <section key={key} {...sel} className={`${outer} space-y-8`} style={style}>{items.map((video, n) => <figure key={`${video.id}-${n}`} className={`w-full ${width} ${alignment}`}>
      <YouTubeEmbed id={video.id} title={video.title} watchUrl={watchUrlFor(video.id)} options={options} preview={editing} />
      {video.title && <figcaption className="mt-3 text-sm font-semibold leading-6 text-slate-900">{video.title}</figcaption>}
      {video.description && <p className="mt-1 text-[13px] leading-6 text-slate-600"><RichContentInline content={video.description} /></p>}
    </figure>)}</section>;
  }
  if (block.type === "gallery" || block.type === "carousel") {
    const images = (block.images ?? []).filter((item) => item.image);
    if (!images.length) return empty(`${block.type === "gallery" ? "Gallery" : "Carousel"} — add images in the settings panel`);
    if (block.type === "gallery") return <div key={key} {...sel} className={`${outer} grid grid-cols-2 gap-4 md:grid-cols-3`} style={style}>{images.map((item, n) => <figure key={n}><div className="relative aspect-square overflow-hidden rounded-xl bg-slate-100"><OptionalImage src={item.image} alt={item.decorative ? "" : item.alt} fill className="object-cover" sizes="(max-width: 768px) 50vw, 300px" loading="lazy" /></div>{item.caption && <figcaption className="mt-1.5 text-xs text-slate-500"><RichContentInline content={item.caption} /></figcaption>}</figure>)}</div>;
    return <section key={key} {...sel} aria-roledescription="carousel" aria-label={block.heading || "Image carousel"} className={`${outer} flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3`} style={style} tabIndex={0}>{images.map((item, n) => <figure key={n} aria-roledescription="slide" className="w-[85%] shrink-0 snap-center sm:w-[70%]"><div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-slate-100"><OptionalImage src={item.image} alt={item.decorative ? "" : item.alt} fill className="object-cover" sizes="(max-width: 768px) 85vw, 560px" loading={n ? "lazy" : undefined} /></div>{item.caption && <figcaption className="mt-2 text-sm text-slate-500"><RichContentInline content={item.caption} /></figcaption>}</figure>)}</section>;
  }
  if (block.type === "infographic") return block.image ? <figure key={key} {...sel} className={`${outer}`} style={style}>{block.heading && <h3 className={`${T.h3} mb-4`}>{block.heading}</h3>}<OptionalImage src={block.image} alt={altOf(block)} width={1200} height={1600} sizes="(max-width: 1024px) 100vw, 760px" className="h-auto w-full rounded-2xl" loading="lazy" />{block.text && <figcaption className="mt-3 text-center text-sm text-slate-500">{block.text}</figcaption>}</figure> : empty("Infographic — choose an image in the settings panel");
  if (block.type === "download") { const file = block.fileUrl ?? ""; const href = safeHref(file); return href || editing ? <aside key={key} {...sel} className={`${outer} flex flex-col gap-4 ${T.card} p-6 sm:flex-row sm:items-center sm:justify-between`} style={style}><div className="min-w-0"><p className="font-bold text-slate-900">{block.heading || "Download"}</p>{block.text && <p className="mt-1 text-sm text-slate-600"><RichContentInline content={block.text} /></p>}</div>{href ? <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">{block.buttonText || "Download PDF"}</a> : <span className="rounded-xl bg-slate-200 px-5 py-2.5 text-sm text-slate-600">Choose a PDF</span>}</aside> : null; }
  if (block.type === "spacer") return <div key={key} {...sel} aria-hidden={editing ? undefined : true} className={hidden} style={{ ...style, height: Math.min(240, Math.max(8, block.size || 48)) }} />;
  if (block.type === "button") { const href = safeHref(block.buttonUrl ?? ""); if (!href && !editing) return null; return <div key={key} {...sel} className={`${outer}`} style={style}>{href ? <a href={href} className="inline-flex rounded-xl bg-emerald-700 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-800">{block.buttonText || block.heading || "Learn more"}</a> : <span className="inline-flex rounded-xl bg-slate-300 px-6 py-3 text-sm font-semibold text-slate-700">{block.buttonText || "Button"}</span>}</div>; }
  if (block.type === "blog-hero") return <section key={key} {...sel} className={`${outer} relative overflow-hidden rounded-3xl bg-emerald-950 text-white`} style={style}>{(block.image || ctx.post.coverImg) && <OptionalImage src={block.image || ctx.post.coverImg} alt={altOf(block)} fill className="object-cover opacity-40" sizes="(max-width: 1024px) 100vw, 900px" />}<div className="relative px-6 py-14 sm:px-12"><h2 {...inline(block, index, ctx, "heading")} className="text-3xl font-extrabold leading-tight sm:text-4xl">{block.heading || ctx.post.title}</h2>{(block.text || ctx.post.subtitle) && <p className="mt-4 max-w-2xl text-lg leading-8 text-white/85">{block.text ? <RichContentInline content={block.text} /> : ctx.post.subtitle}</p>}</div></section>;
  if (block.type === "author-box") { const profile = ctx.post.authorProfile; const name = profile?.name || ctx.post.author; const photo = profile?.photo || ctx.post.authorImg; return <aside key={key} {...sel} className={`${outer} flex items-center gap-4 rounded-2xl bg-slate-50 p-5`} style={style}>{photo && <div className="relative size-14 shrink-0 overflow-hidden rounded-full bg-slate-200"><OptionalImage src={photo} alt={name} fill className="object-cover" sizes="56px" /></div>}<div className="min-w-0"><p className="font-bold text-slate-900">{profile ? <a href={`/collections/blog/author/${profile.slug}`} className="hover:underline">{name}</a> : name}</p>{profile?.designation && <p className="text-sm text-slate-600">{profile.designation}</p>}</div></aside>; }
  if (block.type === "toc") { const entries = ctx.toc; return entries.length ? <nav key={key} {...sel} aria-label={block.heading || "Table of contents"} className={`${outer} ${T.card} p-6`} style={style}><p className="mb-3 font-bold text-slate-900">{block.heading || "Contents"}</p><ol className="grid gap-2 text-[15px] sm:grid-cols-2">{entries.map((entry) => <li key={entry.id}><a href={`#${entry.id}`} className="text-emerald-800 hover:underline">{entry.label}</a></li>)}</ol></nav> : null; }
  if (block.type === "bullet-list" || block.type === "numbered-list") { const ordered = block.type === "numbered-list"; if (!items.length && !editing) return null; const Tag = ordered ? "ol" : "ul"; return <Tag key={key} {...sel} className={`${outer} ${ordered ? "list-decimal" : "list-disc"} space-y-3 pl-6 ${T.body} marker:text-emerald-700`} style={style}>{items.map((item, n) => <li key={n}><RichContentInline content={item} /></li>)}</Tag>; }
  if (block.type === "table" || block.type === "comparison-table") {
    const rows = (block.rows ?? []).map((row) => splitTableRow(row));
    if (!rows.length) return empty("Table — add rows in the settings panel");
    const highlight = block.type === "comparison-table" ? Math.max(0, Math.min(12, block.size || 0)) : 0;
    const headerOn = block.headerRow !== false;
    const head = headerOn ? rows[0] : null;
    const bodyRows = headerOn ? rows.slice(1) : rows;
    return <div key={key} {...sel} className={`${outer} overflow-x-auto ${T.card}`} style={style}><table className="w-full min-w-[480px] border-collapse text-left text-[15px]">{head && <thead><tr className="bg-slate-50">{head.map((cell, n) => <th key={n} scope="col" className={`border-b border-slate-200 px-4 py-3 font-semibold text-slate-900 ${highlight && n === highlight ? "bg-emerald-50 text-emerald-900" : ""}`}><RichContentInline content={cell} /></th>)}</tr></thead>}<tbody>{bodyRows.map((row, r) => <tr key={r} className="border-t border-slate-100 even:bg-slate-50/60">{row.map((cell, n) => n === 0 ? <th key={n} scope="row" className="whitespace-nowrap px-4 py-3 text-left font-semibold text-slate-800"><RichContentInline content={cell} /></th> : <td key={n} className={`px-4 py-3 text-slate-700 ${highlight && n === highlight ? "bg-emerald-50/60 font-semibold" : ""}`}><RichContentInline content={cell} /></td>)}</tr>)}</tbody></table></div>;
  }
  if (block.type === "callout" || block.type === "warning") {
    const warning = block.type === "warning";
    return <aside key={key} {...sel} className={`${outer} flex gap-4 rounded-2xl border p-6 ${warning ? "border-amber-200 bg-amber-50" : "border-sky-200 bg-sky-50/70"}`} style={style}><span className={`mt-0.5 grid size-9 flex-none place-items-center rounded-full ${warning ? "bg-amber-100 text-amber-700" : "bg-sky-100 text-sky-700"}`} aria-hidden>{warning ? <AlertTriangle size={18} /> : <Info size={18} />}</span><div className="min-w-0"><h3 className="font-bold text-slate-900">{block.heading}</h3><p className="mt-2 leading-7 text-slate-700">{block.text ? <RichContentInline content={block.text} /> : ""}</p></div></aside>;
  }
  if (block.type === "faq") return <details key={key} {...sel} className={`group ${outer} ${T.card} px-5 py-4 open:shadow-sm`} style={style}><summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900">{block.heading || "Question"}<ChevronDown size={18} className="flex-none text-emerald-700 transition group-open:rotate-180" aria-hidden /></summary><p className="mt-3 leading-7 text-slate-700">{block.text ? <RichContentInline content={block.text} /> : ""}</p></details>;
  if (block.type === "accordion") { const panels = block.panels ?? []; return panels.length ? <div key={key} {...sel} className={`${outer} space-y-3`} style={style}>{block.heading && <h3 className={T.h3}>{block.heading}</h3>}{panels.map((panel, n) => <details key={n} className={`group ${T.card} px-5 py-4`}><summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900">{panel.heading}<ChevronDown size={18} className="flex-none text-emerald-700 transition group-open:rotate-180" aria-hidden /></summary><p className="mt-3 leading-7 text-slate-700">{panel.text ? <RichContentInline content={panel.text} /> : ""}</p></details>)}</div> : empty("Accordion — add panels in the settings panel"); }
  if (block.type === "cta") { const url = safeHref(block.buttonUrl ?? ""); return <section key={key} {...sel} className={`${outer} rounded-2xl bg-emerald-900 p-8 text-white sm:p-10`} style={style}><h2 className="text-2xl font-bold leading-tight sm:text-3xl">{block.heading}</h2><p className="mt-3 max-w-2xl leading-7 text-white/85">{block.text ? <RichContentInline content={block.text} /> : ""}</p>{url && <a href={url} className="mt-6 inline-flex rounded-xl bg-white px-6 py-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">{block.buttonText || "Learn more"}</a>}</section>; }
  if (block.type === "related") { if (!ctx.related.length) return null; return <section key={key} {...sel} className={`${outer}`} style={style}><h2 className={`${T.h3} mb-5`}>{block.heading || "Related articles"}</h2><ul className="grid gap-4 sm:grid-cols-2">{ctx.related.slice(0, Math.min(6, Math.max(1, block.size || 4))).map((item) => <li key={item.slug}><a href={blogPostHref(item.slug)} className={`block ${T.card} p-5 transition hover:border-emerald-400 hover:shadow-sm`}><span className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{item.category}</span><span className="mt-2 block font-semibold leading-snug text-slate-900">{item.title}</span></a></li>)}</ul></section>; }
  if (block.type === "enquiry") return <section key={key} {...sel} className={`${outer} rounded-2xl border border-emerald-100 bg-emerald-50/60 p-6 sm:p-8`} style={style}><BlogEnquiryForm heading={block.heading} text={block.text} buttonText={block.buttonText ?? ""} preview={editing} /></section>;
  if (block.type === "references") { const refs = items.map((item) => { const parts = item.split("|"); const href = safeHref(parts.at(-1)?.trim() ?? ""); return { label: (parts.length > 1 ? parts.slice(0, -1).join("|") : item).trim(), href }; }); return <section key={key} {...sel} className={`${outer}`} style={style}><h2 className={`${T.h3} mb-4`}>{block.heading || "References and sources"}</h2><ol className="list-decimal space-y-2 pl-6 text-[15px] leading-7 text-slate-700 marker:text-slate-400">{refs.map((ref, n) => <li key={n}>{ref.href ? <a href={ref.href} rel="noopener noreferrer" target="_blank" className="text-emerald-800 underline underline-offset-2"><RichContentInline content={ref.label} /></a> : <RichContentInline content={ref.label} />}</li>)}</ol></section>; }
  if (LAYOUT_BLOCK_TYPES.has(block.type)) {
    const children = block.children ?? [];
    const grid = block.type === "two-columns" ? "grid gap-8 md:grid-cols-2" : block.type === "three-columns" ? "grid gap-8 md:grid-cols-3" : block.type === "grid" ? `grid gap-6 sm:grid-cols-2 ${block.columns && block.columns >= 3 ? "lg:grid-cols-3" : ""}` : "space-y-6";
    const frame = block.type === "section" ? "rounded-3xl bg-slate-50 px-6 py-10 sm:px-10" : block.type === "container" ? "mx-auto max-w-3xl" : "";
    return <section key={key} {...sel} id={block.anchor || undefined} className={`${outer} ${frame}`} style={style}>{block.heading && <h2 className={`${T.h2} mb-6`}>{block.heading}</h2>}{children.length ? <div className={grid}>{children.map((child, n) => <div key={child.id || n} className="min-w-0"><ArticleBlocks blocks={[child]} ctx={ctx} nested /></div>)}</div> : empty("Add components inside this layout in the Page Builder")}</section>;
  }
  // Fallback for any saved block type without a dedicated design: its text, never an empty box.
  if (!block.heading && !block.text && !block.image) return editing ? <Placeholder>{BLOCK_LABELS[block.type] ?? block.type}</Placeholder> : null;
  return <section key={key} {...sel} id={id} className={`${outer}`} style={style}>{block.heading && <h2 className={`${T.h2} mb-5`}>{block.heading}</h2>}{paragraphsOf(block.text ?? "").map((paragraph, n) => <p key={n} className={`${T.body} mb-6`}><RichContentInline content={paragraph} /></p>)}{block.image && <div className={`${T.media} mb-6`}><OptionalImage src={block.image} alt={altOf(block)} fill className="object-cover" sizes="(max-width: 1024px) 100vw, 760px" loading="lazy" /></div>}</section>;
}

/** Plain-text inline rich text (used by the lead of the approved reference article). */
export const InlineText = RichInline;
