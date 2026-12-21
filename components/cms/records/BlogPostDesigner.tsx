"use client";

/**
 * Blog Page Builder (Create / Edit Blog Post). Uses the same layout, header, component list, preview and settings
 * pattern as the University Page Builder (components/cms/records/UniversityPageBuilderClient.tsx). New posts open
 * with the approved Blog design already loaded (no template choice). Page sections of the approved design and the
 * article components form one numbered list; Blog details and Search preview (SEO) open in the settings panel.
 *
 * Working state is never blocked by validation: components render immediately even for an untitled, unsaved article.
 * Draft saving needs a title/slug; publishing additionally needs category and author (BlogManagementClient).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown, ArrowLeft, ArrowUp, CalendarClock, ChevronDown, Columns2, Columns3, Copy, Download, Ellipsis, Eye, EyeOff,
  ExternalLink, FileText, Globe, GripVertical, Grid3x3, Heading, Image as ImageIcon, Images, Info, LayoutTemplate, List,
  ListOrdered, Maximize2, Minimize2, Monitor, MoveUpRight, PanelLeftClose, PanelLeftOpen, PanelsTopLeft, Plus, Quote, Video,
  Redo2, Rows3, Save, Search, Settings2, Smartphone, Square, Table, Tablet, Trash2, TriangleAlert, Type, Undo2, X,
  ZoomIn, ZoomOut,
} from "lucide-react";
import BlogPostView from "@/components/blog-details/BlogPostView";
import MediaPicker from "@/components/cms/records/MediaPicker";
import { articleToBlogPost, type BlogArticle, type BlogArticleBlock } from "@/lib/cms/blogs/public";
import { BLOCK_CATEGORIES, BLOCK_LABELS, LAYOUT_BLOCK_TYPES, makeBlock } from "@/lib/cms/blogs/blocks";
import { duplicateBlock as duplicateInTree, flatten, insertBlock, locate, moveBlock as moveInTree, removeBlock as removeFromTree, reorderBlock, updateBlock, type TreeBlock } from "@/lib/cms/blogs/block-tree";
import BlogSettingsFields from "@/components/cms/records/blog/BlogSettingsFields";
import TagsTextField from "@/components/cms/records/blog/TagsTextField";
import BlogSeoPanel from "@/components/cms/records/blog/BlogSeoPanel";
import BlogPublishPanel, { type BlogPostMeta } from "@/components/cms/records/blog/BlogPublishPanel";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import BlockContentFields, { TextField } from "@/components/cms/records/blog/BlockContentFields";
import PublishDateField from "@/components/cms/records/blog/PublishDateField";
import type { BlogPostRecord } from "@/lib/cms/site-pages/blog";
import { PAGE_SECTIONS, PageSectionEditor, PageSectionRow, sectionVisible, toggleSectionPatch, type PageSectionKey } from "@/components/cms/records/blog/PageSections";
import RootUrlPanel from "@/components/cms/RootUrlPanel";
import { size } from "@/lib/cms/image-guidance";

type Block = BlogArticleBlock;
type StoredPost = { status: string; updatedAt?: string; published: BlogArticle | null; publishedVersion: number | null; versions?: Array<{ id: string; version: number; createdAt: string; snapshot: BlogArticle }> };
type Props = {
  article: BlogArticle; post: StoredPost | null; isNew: boolean; busy: boolean; dirty: boolean;
  message: string; messageType: "success" | "error" | "info"; errors: Record<string, string>;
  onChange: (next: BlogArticle) => void; onUndo: () => void; onRedo: () => void; canUndo: boolean; canRedo: boolean;
  onSave: () => void; onPublish: () => void; onUnpublish: () => void; onDuplicate: () => void;
  onArchive: () => void; onDelete: () => void;
  onRestoreVersion: (article: BlogArticle) => void;
  /** Stored post (workflow, schedule, revisions, activity) for the Publish dialog; null for an unsaved article. */
  postMeta?: BlogPostMeta | null; onReload?: () => Promise<void>;
};
/** Article-level panels shown in the settings area instead of a component. */
type PagePanel = "general" | "seo" | null;

// Same tokens as the University Page Builder.
const input = "w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";
const iconButton = "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-30";
const headerButton = "inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:px-3.5";
const panelHeading = "text-[11px] font-bold uppercase tracking-[.14em] text-slate-500";
const DEVICE_WIDTHS = { desktop: 1280, tablet: 768, mobile: 390 } as const;
const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.9, 1] as const;
/** The approved Blog design components (listed first in Add component). */
const APPROVED_TYPES = ["article-lead", "article-heading", "article-text", "article-highlight", "article-gallery", "article-checklist", "article-figure"] as const;
/** Media components shown directly in Add component (the YouTube Video Embed is the existing "video" block). */
const MEDIA_TYPES = ["video"] as const;
const BLOCK_ICONS: Record<string, typeof Type> = {
  heading: Heading, paragraph: FileText, "rich-text": Type, quote: Quote, divider: MoveUpRight, spacer: Rows3, button: Square,
  image: ImageIcon, gallery: Images, carousel: PanelsTopLeft, video: Video, infographic: ImageIcon, download: Download,
  section: Rows3, container: Square, "two-columns": Columns2, "three-columns": Columns3, grid: Grid3x3, "image-text": ImageIcon,
  "blog-hero": LayoutTemplate, "author-box": Type, introduction: FileText, toc: ListOrdered, "bullet-list": List, "numbered-list": ListOrdered,
  table: Table, "comparison-table": Table, callout: Info, warning: TriangleAlert, accordion: Rows3, faq: FileText, cta: MoveUpRight,
  related: List, enquiry: FileText, references: List,
  "article-lead": Type, "article-heading": Heading, "article-text": FileText, "article-highlight": Quote, "article-gallery": Images,
  "article-checklist": List, "article-figure": ImageIcon,
};
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120);
const blockTitle = (block: Block) => String(block.content.heading || BLOCK_LABELS[block.type] || block.type);
const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
/** Empty = no text, image, list items or nested components (shown as "Empty" in the list). */
const isEmptyBlock = (block: Block) => !block.content.heading && !block.content.text && !block.content.image && !(Array.isArray(block.content.items) && block.content.items.length) && !(Array.isArray(block.content.images) && block.content.images.length) && !(Array.isArray(block.content.panels) && block.content.panels.length) && !(Array.isArray(block.content.videos) && block.content.videos.length) && !block.content.videoUrl && !block.children?.length;

const PRE_SECTIONS: PageSectionKey[] = ["banner", "title", "intro", "toc"];
const POST_SECTIONS: PageSectionKey[] = ["share", "author", "tags", "related", "cta", "sidebar", "newsletter"];

type Row = { kind: "section"; key: PageSectionKey } | { kind: "block"; block: Block; depth: number; index: number; count: number };

/** One numbered component card (University Page Builder ComponentRow styling). */
function BlockRow({ block, number, depth, index, count, selected, dragging, onSelect, onToggle, onMove, onDuplicate, onRemove, onDragStart, onDrop, onDragEnd }: {
  block: Block; number: number; depth: number; index: number; count: number; selected: boolean; dragging: boolean;
  onSelect: () => void; onToggle: () => void; onMove: (direction: -1 | 1) => void; onDuplicate: () => void; onRemove: () => void;
  onDragStart: () => void; onDrop: (event: DragEvent<HTMLElement>) => void; onDragEnd: () => void;
}) {
  const Icon = BLOCK_ICONS[block.type] ?? FileText;
  const name = BLOCK_LABELS[block.type] ?? block.type;
  const label = block.content.heading ? String(block.content.heading) : "";
  const empty = isEmptyBlock(block);
  return <li draggable data-component-name={name} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragOver={(event) => event.preventDefault()} onDrop={onDrop} style={{ marginLeft: depth * 14 }}
    className={`rounded-lg border transition ${selected ? "border-emerald-300 bg-emerald-50/70 shadow-sm" : "border-transparent hover:bg-slate-50"} ${dragging ? "opacity-40" : ""}`}>
    <div className="flex items-center gap-1.5 px-1.5 py-1.5">
      <span className="cursor-grab text-slate-300 active:cursor-grabbing" aria-hidden><GripVertical size={15} /></span>
      <button type="button" onClick={onSelect} aria-pressed={selected} aria-label={`${number}. ${name}${label ? ` (${label})` : ""}${block.visible ? "" : ", hidden"}${empty ? ", no content yet" : ""}`} className="flex min-w-0 flex-1 items-center gap-2 rounded-md py-0.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-600">{number}</span>
        <Icon size={15} className={block.visible ? "shrink-0 text-emerald-700" : "shrink-0 text-slate-300"} />
        <span className="min-w-0 flex-1"><span className={`block truncate text-sm font-semibold ${block.visible ? "text-slate-800" : "text-slate-400"}`}>{name}</span>{label && <span className="block truncate text-[11px] text-slate-500">{label}</span>}</span>
        {empty && <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">Empty</span>}
      </button>
      <button type="button" onClick={onToggle} aria-label={`${block.visible ? "Hide" : "Show"} ${name}`} title={block.visible ? "Hide from visitors" : "Show to visitors"} className={iconButton}>{block.visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
    </div>
    {selected && <div className="flex items-center gap-1 border-t border-emerald-100 px-2 py-1.5">
      <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Move component up" title="Move up" className={iconButton}><ArrowUp size={15} /></button>
      <button type="button" onClick={() => onMove(1)} disabled={index === count - 1} aria-label="Move component down" title="Move down" className={iconButton}><ArrowDown size={15} /></button>
      <button type="button" onClick={onDuplicate} aria-label={`Duplicate ${name}`} title="Duplicate" className={iconButton}><Copy size={15} /></button>
      <button type="button" onClick={onRemove} aria-label={`Delete ${name} component`} title="Remove" className={`${iconButton} ml-auto text-rose-600 hover:bg-rose-50 hover:text-rose-700`}><Trash2 size={15} /></button>
    </div>}
  </li>;
}

export default function BlogPostDesigner(props: Props) {
  const { confirm } = useAdminFeedback();
  const router = useRouter();
  const {
    article, post, isNew, busy, dirty, message, messageType, errors,
    onChange, onUndo, onRedo, canUndo, canRedo, onSave, onPublish, onUnpublish,
    onDuplicate, onArchive, onDelete, onRestoreVersion, postMeta, onReload,
  } = props;
  const [pagePanel, setPagePanel] = useState<PagePanel>(null);
  const [pageSection, setPageSection] = useState<PageSectionKey | null>(null);
  const [viewMode, setViewMode] = useState<"editor" | "public">("editor");
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [fitZoom, setFitZoom] = useState(0.7);
  const [query, setQuery] = useState("");
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"components" | "preview" | "edit">("components");
  const [leftOpen, setLeftOpen] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [insertAfter, setInsertAfter] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [dragging, setDragging] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(article.components[0]?.id ?? null);
  const [canvasEl, setCanvasEl] = useState<HTMLDivElement | null>(null);
  /** Published articles, so the preview lists the same related blogs as the public page. */
  const [publishedCards, setPublishedCards] = useState<BlogPostRecord[] | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/blogs/listing", { cache: "no-store" }).then((response) => response.ok ? response.json() : null)
      .then((payload) => { if (alive && payload?.data?.cards) setPublishedCards(payload.data.cards); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const tree = article.components as TreeBlock[];
  const found = locate(tree, selectedId) ?? null;
  const selected = (found?.block ?? null) as Block | null;
  const activeSelectedId = selected?.id ?? null;
  const publicUrl = article.slug ? `/${article.slug}` : "";
  const previewPost = useMemo(() => articleToBlogPost(article), [article]);

  /** One list: page sections before the article body, the body (flattened), then the page sections after it. */
  const rows: Row[] = useMemo(() => [
    ...PRE_SECTIONS.map((key): Row => ({ kind: "section", key })),
    ...flatten(tree).map(({ block, depth, index, count }): Row => ({ kind: "block", block: block as Block, depth, index, count })),
    ...POST_SECTIONS.map((key): Row => ({ kind: "section", key })),
  ], [tree]);
  const numbers = useMemo(() => new Map(rows.map((row, i) => [row.kind === "section" ? `section:${row.key}` : row.block.id, i + 1])), [rows]);
  const visibleRows = rows.filter((row) => row.kind === "section" ? sectionVisible(article, row.key) : row.block.visible).length;
  const emptyRows = rows.filter((row) => row.kind === "block" && isEmptyBlock(row.block)).length;

  // Deep links from the dashboard: ?panel=publish opens the Publish dialog, ?panel=seo opens Search preview (SEO).
  useEffect(() => {
    const panel = new URLSearchParams(window.location.search).get("panel");
    if (panel !== "publish" && panel !== "seo") return;
    const timer = window.setTimeout(() => { if (panel === "publish") setPublishOpen(true); else setPagePanel("seo"); }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  // Validation can ask for Blog details (slug, category, author live there).
  useEffect(() => { const open = () => { setPageSection(null); setSelectedId(null); setPagePanel("general"); }; window.addEventListener("blog-designer:open-settings", open); return () => window.removeEventListener("blog-designer:open-settings", open); }, []);
  // Leaving browser fullscreen (Esc) also leaves focus mode.
  useEffect(() => { const sync = () => { setFocusMode(Boolean(document.fullscreenElement)); }; document.addEventListener("fullscreenchange", sync); return () => document.removeEventListener("fullscreenchange", sync); }, []);
  // Fit-to-width scale of the preview, measured from the canvas width (University Page Builder rule).
  useEffect(() => {
    if (!canvasEl) return;
    const measure = () => setFitZoom(Math.min(1, Math.max(0.3, (canvasEl.clientWidth - 32) / DEVICE_WIDTHS[device])));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvasEl);
    return () => observer.disconnect();
  }, [canvasEl, device, mobileTab, leftOpen]);
  const effectiveZoom = zoom === "fit" ? fitZoom : zoom;
  const zoomBy = (direction: 1 | -1) => {
    const next = direction > 0 ? ZOOM_STEPS.find((step) => step > effectiveZoom + 0.001) : [...ZOOM_STEPS].reverse().find((step) => step < effectiveZoom - 0.001);
    setZoom(next ?? (direction > 0 ? 1 : ZOOM_STEPS[0]));
  };

  const setComponents = useCallback((components: TreeBlock[]) => onChange({ ...article, components: components as Block[] }), [article, onChange]);
  function updateArticle(change: Partial<BlogArticle>) { onChange({ ...article, ...change }); }
  function patchSelected(change: (block: TreeBlock) => TreeBlock) { if (activeSelectedId) setComponents(updateBlock(tree, activeSelectedId, change)); }
  const patchContent = (key: string, value: unknown) => patchSelected((block) => ({ ...block, content: { ...block.content, [key]: value } }));
  const errorBase = found ? (found.parentId ? `components.${tree.findIndex((block) => block.id === found.parentId)}.children.${found.index}` : `components.${found.index}`) : "";

  function scrollToBlock(id: string) { window.requestAnimationFrame(() => canvasEl?.querySelector(`[data-blog-block-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" })); }
  const toMobileEdit = () => { if (window.matchMedia("(max-width: 1279px)").matches) setMobileTab("edit"); };
  function select(id: string) { setSelectedId(id); setPageSection(null); setPagePanel(null); toMobileEdit(); scrollToBlock(id); }
  function selectPageSection(key: PageSectionKey) { setPageSection(key); setPagePanel(null); toMobileEdit(); }
  function openPagePanel(panel: Exclude<PagePanel, null>) { setPagePanel(panel); setPageSection(null); toMobileEdit(); }
  function addBlock(type: string) {
    const block = makeBlock(type) as TreeBlock;
    const target = insertAfter ? { afterId: insertAfter } : selected && LAYOUT_BLOCK_TYPES.has(selected.type) && !LAYOUT_BLOCK_TYPES.has(type) ? { intoId: selected.id } : { afterId: activeSelectedId };
    setComponents(insertBlock(tree, block, target));
    setInsertAfter(null); setSelectedId(block.id); setPageSection(null); setPagePanel(null); setLibraryOpen(false);
    scrollToBlock(block.id);
  }
  function moveBlock(id: string, direction: -1 | 1) { setComponents(moveInTree(tree, id, direction)); scrollToBlock(id); }
  function duplicateBlock(id: string) { const result = duplicateInTree(tree, id); if (result.copyId) { setComponents(result.blocks); setSelectedId(result.copyId); } }
  async function removeBlock(id: string) {
    const target = locate(tree, id); if (!target) return;
    if (!await confirm({ title: "Remove component?", message: `Remove ${BLOCK_LABELS[target.block.type] ?? "this component"}${target.block.children?.length ? " and the components inside it" : ""} from the article?`, confirmLabel: "Remove", danger: true })) return;
    const next = removeFromTree(tree, id); setComponents(next);
    setSelectedId(target.siblings[target.index - 1]?.id ?? target.parentId ?? next[0]?.id ?? null);
  }
  function focusValidationIssue(path: string) {
    const parts = path.split(".");
    const labels: Record<string, string> = { title: "Blog title", slug: "URL slug", publishDate: "Publication date", authorId: "authorId", categoryId: "categoryId", featuredImage: "Featured image" };
    if (parts[0] === "components") {
      let block = article.components[Number(parts[1])] as Block | undefined;
      for (let index = 2; block && index < parts.length - 1; index++) if (parts[index] === "children") block = block.children?.[Number(parts[index + 1])] as Block | undefined;
      if (block) { select(block.id); const fieldLabel = parts.at(-1)!.replace(/([A-Z])/g, " $1").replace(/^./, (value) => value.toUpperCase()); window.setTimeout(() => document.querySelector<HTMLElement>(`[aria-label="${CSS.escape(fieldLabel)}"]`)?.focus(), 80); return; }
    }
    if (["title", "slug", "publishDate"].includes(parts[0])) openPagePanel("general");
    window.setTimeout(() => {
      const target = labels[parts[0]] ?? parts.at(-1)!.replace(/([A-Z])/g, " $1").replace(/^./, (value) => value.toUpperCase());
      const selector = `[data-blog-general] [aria-label="${CSS.escape(target)}"]`;
      const element = document.querySelector<HTMLElement>(selector) ?? Array.from(document.querySelectorAll<HTMLElement>("[data-blog-general] label")).find((label) => (label.textContent ?? "").trim().startsWith(target))?.querySelector<HTMLElement>("input,textarea,select,button");
      element?.focus();
    }, 80);
  }
  function validationLabel(path: string) {
    const parts = path.split(".");
    if (parts[0] === "components") {
      const block = article.components[Number(parts[1])] as Block | undefined;
      const position = numbers.get(block?.id ?? "") ?? Number(parts[1]) + 1;
      const field = parts.at(-1)!.replace(/([A-Z])/g, " $1").replace(/^./, (value) => value.toUpperCase());
      return `Position ${position} → ${BLOCK_LABELS[block?.type ?? ""] ?? "Blog component"} → ${field}`;
    }
    const labels: Record<string, string> = { title: "Article title", slug: "URL slug", publishDate: "Publication date", authorId: "Author profile", categoryId: "Category profile", category: "Category", author: "Author", featuredImage: "Featured image" };
    return labels[parts[0]] ?? parts.at(-1)!.replace(/([A-Z])/g, " $1").replace(/^./, (value) => value.toUpperCase());
  }
  function dropBlock(event: DragEvent<HTMLElement>, targetId: string) { event.preventDefault(); if (dragging && dragging !== targetId) setComponents(reorderBlock(tree, dragging, targetId)); setDragging(null); }
  function openSettingsField(target: string) {
    // Suggestions that point at one component select it in the builder (for example an image without ALT text).
    if (target.startsWith("component:")) { select(target.slice("component:".length)); return; }
    if (target === "components") { setPagePanel(null); return; }
    setPagePanel("general");
    // Details fields are labelled by their visible text; aria-labels are used by the settings selects.
    const LABELS: Record<string, string> = { title: "Blog title", slug: "URL slug", subtitle: "Subtitle", introduction: "Subtitle", featuredImage: "Featured image", featuredImageAlt: "Featured image alt text", author: "Author", category: "Category" };
    window.setTimeout(() => {
      const byAria = document.querySelector<HTMLElement>(`[data-blog-general] [aria-label="${CSS.escape(target)}"]`);
      if (byAria) { byAria.focus(); return; }
      const text = LABELS[target];
      const labelElement = text ? Array.from(document.querySelectorAll<HTMLLabelElement>("[data-blog-general] label")).find((element) => (element.textContent ?? "").trim().startsWith(text)) : undefined;
      (labelElement?.querySelector<HTMLElement>("input, textarea, select, button") ?? labelElement)?.focus();
    }, 50);
  }
  async function toggleFocus() {
    if (document.fullscreenElement) { await document.exitFullscreen().catch(() => {}); setFocusMode(false); return; }
    await document.documentElement.requestFullscreen?.().catch(() => {}); setFocusMode(true);
  }
  const setArticleTitle = (title: string) => updateArticle({ title, ...(!slugTouched ? { slug: slugify(title) } : {}) });
  const setSlug = (slug: string) => { setSlugTouched(true); updateArticle({ slug: slugify(slug) }); };

  // Keyboard shortcuts. Text fields keep their native undo; block shortcuts never fire while typing.
  // The handler reads the latest functions through a ref updated after each render.
  const shortcuts = useRef({ onSave, onUndo, onRedo, canUndo, canRedo, activeSelectedId, focusMode, duplicateBlock, removeBlock, moveBlock, toggleFocus });
  useEffect(() => { shortcuts.current = { onSave, onUndo, onRedo, canUndo, canRedo, activeSelectedId, focusMode, duplicateBlock, removeBlock, moveBlock, toggleFocus }; });
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const s = shortcuts.current; const mod = event.ctrlKey || event.metaKey; const key = event.key.toLowerCase();
      if (mod && key === "s") { event.preventDefault(); s.onSave(); return; }
      if (event.key === "Escape" && s.focusMode && !document.fullscreenElement) { void s.toggleFocus(); return; }
      if (isTyping(event.target)) return;
      if (mod && key === "z" && !event.shiftKey) { if (s.canUndo) { event.preventDefault(); s.onUndo(); } return; }
      if (mod && (key === "y" || (key === "z" && event.shiftKey))) { if (s.canRedo) { event.preventDefault(); s.onRedo(); } return; }
      if (!s.activeSelectedId) return;
      if (mod && key === "d") { event.preventDefault(); s.duplicateBlock(s.activeSelectedId); return; }
      if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); s.removeBlock(s.activeSelectedId); return; }
      if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) { event.preventDefault(); s.moveBlock(s.activeSelectedId, event.key === "ArrowUp" ? -1 : 1); }
    }
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, []);

  const status = postMeta?.scheduledFor ? { label: "Scheduled", className: "bg-violet-100 text-violet-800" }
    : post?.status === "published" ? { label: "Published", className: "bg-emerald-100 text-emerald-800" }
      : post?.status === "archived" ? { label: "Archived", className: "bg-slate-200 text-slate-700" }
        : postMeta?.workflowStatus === "in_review" ? { label: "In review", className: "bg-blue-100 text-blue-800" }
          : post ? { label: "Draft", className: "bg-amber-100 text-amber-800" } : { label: "Unsaved", className: "bg-slate-100 text-slate-600" };
  const isPublished = post?.status === "published";
  const savedLabel = dirty ? "Unsaved changes" : isNew || !post ? "Not saved yet" : `All changes saved${post.updatedAt ? ` · ${new Date(post.updatedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}` : ""}`;

  // ── Preview ───────────────────────────────────────────────────────────────────────────────────────────
  const editor = {
    selectedId: activeSelectedId,
    onSelect: (id: string) => { if (id !== activeSelectedId) select(id); },
    onSelectSection: (key: string) => selectPageSection(key as PageSectionKey),
    onAction: (id: string, action: "up" | "down" | "duplicate" | "delete" | "insert") => {
      if (action === "up" || action === "down") moveBlock(id, action === "up" ? -1 : 1);
      else if (action === "duplicate") duplicateBlock(id);
      else if (action === "delete") removeBlock(id);
      else { setInsertAfter(id); setSelectedId(id); setLibraryOpen(true); }
    },
    onChooseSlot: (blockId: string, slot: number) => { select(blockId); window.setTimeout(() => document.querySelector<HTMLElement>(`[data-grid-slot="${slot}"] button`)?.click(), 150); },
    onInlineEdit: (id: string, key: "heading" | "text", value: string) => setComponents(updateBlock(tree, id, (block) => ({ ...block, content: { ...block.content, [key]: value } }))),
  };
  const preview = viewMode === "public" ? <BlogPostView post={previewPost} posts={publishedCards} /> : <BlogPostView post={previewPost} posts={publishedCards} editor={editor} />;
  const stage = <div data-blog-stage className="mx-auto overflow-hidden rounded-lg bg-white shadow-[0_8px_30px_rgba(15,23,42,0.12)] ring-1 ring-slate-200" style={{ width: DEVICE_WIDTHS[device], zoom: effectiveZoom }}>{preview}</div>;

  // ── Settings panel ────────────────────────────────────────────────────────────────────────────────────
  const detailsPanel = <div className="space-y-4 p-4" data-blog-general>
    <p className={panelHeading}>Blog details</p>
    <TextField label="Blog title *" value={article.title} onChange={setArticleTitle} error={errors.title} />
    <TextField label="URL slug *" value={article.slug} onChange={setSlug} error={errors.slug} />
    <p className="break-all text-[11px] leading-5 text-slate-500">Article path: <code className="rounded bg-slate-100 px-1">{publicUrl || "/your-article"}</code>. Generated from the title until you edit the slug; duplicate or reserved slugs, and URLs used by any other page, are refused on save.</p>
    <RootUrlPanel type="blog" id={postMeta?.id ?? null} slug={article.slug} savedSlug={post?.published?.slug ?? null} published={post?.status === "published"} />
    <TextField label="Subtitle" value={article.subtitle} onChange={(value) => updateArticle({ subtitle: value })} error={errors.subtitle} multiline />
    <BlogSettingsFields article={article} onChange={onChange} errors={errors} />
    <div className="grid gap-4">
      <TextField label="Category (name shown on the article)" value={article.category} onChange={(value) => updateArticle({ category: value })} error={errors.category} />
      <TextField label="Author (name shown on the article)" value={article.author} onChange={(value) => updateArticle({ author: value })} error={errors.author} />
      <div className="grid grid-cols-2 gap-3"><PublishDateField value={article.publishDate} onChange={(value) => updateArticle({ publishDate: value })} error={errors.publishDate} /><TextField label="Reading time (minutes)" value={String(article.readTime)} onChange={(value) => updateArticle({ readTime: Math.max(0, Number(value) || 0) })} /></div>
      <TagsTextField label="Tags (comma separated)" tags={article.tags} onChange={(tags) => updateArticle({ tags })} />
      <MediaPicker label="Featured image" recommended={size(1536, 1024)} value={article.featuredImage} onChange={(value) => updateArticle({ featuredImage: value })} folder="/blog/articles/" usage="hero" />
      <div className="space-y-2"><TextField label="Featured image alt text" value={article.featuredImageAlt} onChange={(value) => updateArticle({ featuredImageAlt: value })} />{article.featuredImage && !article.featuredImageAlt.trim() && <p role="status" className="rounded-md bg-amber-50 px-2.5 py-1.5 text-[11px] leading-4 text-amber-900">Add alt text describing the featured image (used by search engines and screen readers).</p>}</div>
      <TextField label="Image caption" value={article.featuredImageCaption} onChange={(value) => updateArticle({ featuredImageCaption: value })} />
      <MediaPicker label="Author photo" recommended={size(128, 128)} value={article.authorImage} onChange={(value) => updateArticle({ authorImage: value })} folder="/blog/authors/" usage="thumbnail" />
    </div>
    {publicUrl && <div className="flex flex-wrap gap-3 text-xs font-semibold"><button type="button" onClick={() => void navigator.clipboard?.writeText(`${window.location.origin}${publicUrl}`)} className="text-emerald-800 underline">Copy URL</button>{isPublished && <a href={publicUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-800 underline">Open public article</a>}</div>}
  </div>;

  const seoPanel = <div className="p-4"><p className={`${panelHeading} mb-3`}>Search preview (SEO)</p><BlogSeoPanel article={article} onChange={onChange} errors={errors} onOpenSettings={openSettingsField} publishedSlug={post?.published?.slug ?? null} /></div>;

  const blockPanel = selected ? <>
    <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3">
      <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900">{BLOCK_LABELS[selected.type] ?? selected.type}</p><p className="truncate text-[11px] text-slate-500">{found?.parentId ? "Inside a layout component" : "Component"} {numbers.get(selected.id)} of {rows.length} · {selected.visible ? "Visible" : "Hidden"}</p></div>
      <div className="flex shrink-0 items-center gap-0.5">
        <button type="button" onClick={() => patchSelected((block) => ({ ...block, visible: !block.visible }))} aria-label={selected.visible ? "Hide component" : "Show component"} title={selected.visible ? "Hide from visitors" : "Show to visitors"} className={iconButton}>{selected.visible ? <Eye size={16} /> : <EyeOff size={16} />}</button>
        <button type="button" onClick={() => duplicateBlock(selected.id)} aria-label="Duplicate component" title="Duplicate" className={iconButton}><Copy size={16} /></button>
        <button type="button" onClick={() => removeBlock(selected.id)} aria-label="Delete component" title="Remove" className={`${iconButton} text-rose-600 hover:bg-rose-50 hover:text-rose-700`}><Trash2 size={16} /></button>
      </div>
    </div>
    <div className="p-4"><BlockContentFields key={selected.id} block={selected} errorBase={errorBase} errors={errors} onContent={patchContent} onUndo={onUndo} onRedo={onRedo} /></div>
  </> : <div className="p-8 text-center text-sm text-slate-500">Select a component in the list or in the preview to edit it.</div>;

  const pageSectionPanel = pageSection ? <>
    <div className="border-b border-slate-200 px-4 py-3"><p className="text-sm font-bold text-slate-900">{PAGE_SECTIONS.find((item) => item.key === pageSection)?.label}</p><p className="text-[11px] text-slate-500">Page section · fixed position</p></div>
    <div className="p-4"><PageSectionEditor sectionKey={pageSection} article={article} onChange={onChange} onOpenDetails={() => openPagePanel("general")} /></div>
  </> : null;

  const settingsTitle = pageSection ? PAGE_SECTIONS.find((item) => item.key === pageSection)?.label ?? "Page section"
    : pagePanel === "general" ? "Blog details" : pagePanel === "seo" ? "Search preview (SEO)" : selected ? (BLOCK_LABELS[selected.type] ?? "Component") : "Component settings";
  const settingsBody = pageSectionPanel ?? (pagePanel === "general" ? detailsPanel : pagePanel === "seo" ? seoPanel : blockPanel);

  // ── Left panel ────────────────────────────────────────────────────────────────────────────────────────
  const insertHint = insertAfter ? <div className="mb-3 flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-[11px] text-emerald-900"><span>Adding below “{(() => { const target = locate(tree, insertAfter)?.block; return target ? blockTitle(target as Block) : "component"; })()}”</span><button type="button" onClick={() => setInsertAfter(null)} className="font-semibold underline">Cancel</button></div> : null;
  const q = query.toLowerCase();
  const listedRows = rows.filter((row) => !q || (row.kind === "section" ? (PAGE_SECTIONS.find((item) => item.key === row.key)?.label ?? "").toLowerCase().includes(q) : (BLOCK_LABELS[row.block.type] ?? "").toLowerCase().includes(q) || blockTitle(row.block).toLowerCase().includes(q)));
  const componentPanel = <>
    <div className="border-b border-slate-200 p-4">
      <div className="flex items-center justify-between gap-2"><h2 className="font-bold text-slate-900">Page components</h2><button type="button" onClick={() => setLibraryOpen(true)} aria-label="Add component" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"><Plus size={14} />Add</button></div>
      <p data-testid="component-counts" className="mt-2 flex flex-wrap gap-x-2 text-xs font-medium text-slate-500" aria-label={`${rows.length} components in total, ${visibleRows} visible, ${rows.length - visibleRows} hidden, ${emptyRows} without content`}>
        <span><b className="text-slate-900">{rows.length}</b> Total</span><span aria-hidden>|</span><span><b className="text-slate-900">{visibleRows}</b> Visible</span><span aria-hidden>|</span><span><b className="text-slate-900">{rows.length - visibleRows}</b> Hidden</span>{emptyRows > 0 && <><span aria-hidden>|</span><span className="text-amber-700"><b>{emptyRows}</b> Empty</span></>}
      </p>
      <label className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 focus-within:border-emerald-600 focus-within:bg-white"><Search size={14} className="text-slate-400" /><span className="sr-only">Search components</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search components" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
      <p className={`${panelHeading} px-1 pb-2`}>Page</p>
      {([["general", "Blog details", Settings2], ["seo", "Search preview (SEO)", Globe]] as const).map(([key, label, Icon]) => {
        const PageIcon = Icon;
        return <button key={key} type="button" onClick={() => openPagePanel(key)} aria-pressed={pagePanel === key} className={`mb-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium ${pagePanel === key ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200" : "text-slate-700 hover:bg-slate-50"}`}><PageIcon size={16} className="text-slate-400" />{label}</button>;
      })}
      <p className={`${panelHeading} px-1 pb-2 pt-4`}>Components on this page</p>
      {insertHint}
      {rows.length === 0 && <button type="button" onClick={() => setLibraryOpen(true)} className="w-full rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500 hover:border-emerald-500">No components yet. Add the first one.</button>}
      <ol className="space-y-1" aria-label="Page components">
        {listedRows.map((row) => row.kind === "section"
          ? <PageSectionRow key={`section-${row.key}`} number={numbers.get(`section:${row.key}`) ?? 0} section={PAGE_SECTIONS.find((item) => item.key === row.key)!} article={article}
            selected={pageSection === row.key} onSelect={() => selectPageSection(row.key)} onToggle={() => onChange({ ...article, ...toggleSectionPatch(article, row.key) })} />
          : <BlockRow key={row.block.id} block={row.block} number={numbers.get(row.block.id) ?? 0} depth={row.depth} index={row.index} count={row.count}
            selected={activeSelectedId === row.block.id} dragging={dragging === row.block.id}
            onSelect={() => select(row.block.id)} onToggle={() => setComponents(updateBlock(tree, row.block.id, (item) => ({ ...item, visible: !item.visible })))}
            onMove={(direction) => moveBlock(row.block.id, direction)} onDuplicate={() => duplicateBlock(row.block.id)} onRemove={() => removeBlock(row.block.id)}
            onDragStart={() => setDragging(row.block.id)} onDrop={(event) => dropBlock(event, row.block.id)} onDragEnd={() => setDragging(null)} />)}
      </ol>
      {query && listedRows.length === 0 && <p className="px-1 py-3 text-sm text-slate-500">No components match “{query}”.</p>}
    </div>
  </>;

  // ── Add component dialog: the approved Blog components first, the other components collapsed ─────────
  const otherTypes = BLOCK_CATEGORIES.flatMap((category) => category.types).filter((type) => !(APPROVED_TYPES as readonly string[]).includes(type) && !(MEDIA_TYPES as readonly string[]).includes(type));
  const matches = (type: string) => !q || (BLOCK_LABELS[type] ?? type).toLowerCase().includes(q);
  const componentButton = (type: string) => { const Icon = BLOCK_ICONS[type] ?? FileText; return <button key={type} type="button" aria-label={`+ ${type}`} onClick={() => addBlock(type)} className="flex min-h-16 flex-col items-start justify-between rounded-xl border border-slate-200 bg-white p-2.5 text-left transition hover:border-emerald-500 hover:bg-emerald-50"><Icon size={16} className="text-emerald-800" /><span className="text-[11px] font-semibold text-slate-700">{BLOCK_LABELS[type]}</span></button>; };
  const library = <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-4" role="dialog" aria-modal="true" aria-labelledby="library-title">
    <div className="flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-5"><div><h2 id="library-title" className="font-bold">Add component</h2><p className="mt-1 text-xs text-slate-500">Adds a component after the selected one (or inside a selected layout). Edit its content in the settings panel.</p></div><button type="button" onClick={() => { setLibraryOpen(false); setInsertAfter(null); }} aria-label="Close component library" className={iconButton}><X size={17} /></button></div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        <label className="relative block"><Search size={15} className="absolute left-3 top-2.5 text-slate-400" /><input aria-label="Search components" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search components" className={`${input} pl-9`} /></label>
        <section><h3 className={`${panelHeading} mb-2`}>Approved Blog components</h3><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{APPROVED_TYPES.filter(matches).map(componentButton)}</div></section>
        {MEDIA_TYPES.some(matches) && <section><h3 className={`${panelHeading} mb-2`}>Media</h3><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{MEDIA_TYPES.filter(matches).map(componentButton)}</div></section>}
        <details className="rounded-xl border border-slate-200 p-3"><summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-700">More components<ChevronDown size={15} /></summary><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{otherTypes.filter(matches).map(componentButton)}</div></details>
      </div>
    </div>
  </div>;

  const publishDialog = <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-4" role="dialog" aria-modal="true" aria-labelledby="publish-title">
    <div className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-5"><div><h2 id="publish-title" className="font-bold">Publish, schedule and revisions</h2><p className="mt-1 text-xs text-slate-500">Review status, schedule publication, assign owners and restore earlier revisions. Publishing updates /collections/blog automatically.</p></div><button type="button" onClick={() => setPublishOpen(false)} aria-label="Close publish dialog" className={iconButton}><X size={17} /></button></div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {post?.versions?.length ? <label className="mb-4 block text-xs font-semibold text-slate-700">Restore an earlier revision as a new draft<select aria-label="Version history" defaultValue="" onChange={(event) => { const version = post.versions?.find((item) => String(item.version) === event.target.value); if (version?.snapshot) onRestoreVersion(version.snapshot); }} className={`${input} mt-1.5`}><option value="">Choose a revision…</option>{post.versions.map((version) => <option key={version.id} value={version.version}>Version {version.version} · {new Date(version.createdAt).toLocaleString()}</option>)}</select></label> : null}
        {postMeta && onReload ? <BlogPublishPanel post={postMeta} dirty={dirty} onReload={onReload} onOpenRevision={onRestoreVersion} /> : <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Save the draft first to use review, scheduling and revision history.</p>}
      </div>
    </div>
  </div>;

  const moreItems: Array<{ label: string; icon: typeof Eye; show: boolean; run: () => void; disabled?: boolean; danger?: boolean; className?: string }> = [
    { label: "Preview Page", icon: Eye, show: true, run: () => setViewMode("public"), className: "md:hidden" },
    { label: "Undo", icon: Undo2, show: true, run: onUndo, disabled: !canUndo || busy },
    { label: "Redo", icon: Redo2, show: true, run: onRedo, disabled: !canRedo || busy },
    { label: "Publish, schedule & revisions", icon: CalendarClock, show: true, run: () => setPublishOpen(true) },
    { label: "Fullscreen focus mode", icon: Maximize2, show: true, run: () => void toggleFocus() },
    { label: "Open public article", icon: ExternalLink, show: isPublished && Boolean(publicUrl), run: () => window.open(publicUrl, "_blank", "noopener,noreferrer") },
    { label: "Duplicate article", icon: Copy, show: Boolean(post), run: onDuplicate },
    { label: "Unpublish", icon: EyeOff, show: isPublished, run: async () => { if (await confirm({ title: "Unpublish article?", message: "This article will be removed from the public Blog while its draft remains available.", confirmLabel: "Unpublish", danger: true })) onUnpublish(); }, danger: true },
    { label: "Archive article", icon: Trash2, show: Boolean(post) && post?.status !== "archived", run: async () => { if (await confirm({ title: "Archive article?", message: "This article will be removed from public listings and kept in the archive.", confirmLabel: "Archive article", danger: true })) onArchive(); }, danger: true },
    { label: "Delete draft", icon: Trash2, show: Boolean(post) && !post?.published, run: onDelete, danger: true },
  ];
  const mobileNav = [["components", "Components", Rows3], ["preview", "Full Page Preview", Monitor], ["edit", "Edit Component", Settings2]] as const;

  return <div className="fixed inset-0 z-40 flex flex-col bg-slate-100 text-slate-900" data-blog-workspace data-focus-mode={focusMode || undefined}>
    {/* ---------- top header (University Page Builder layout) ---------- */}
    <header className="relative z-[55] flex min-h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-2 py-2 sm:gap-3 sm:px-4">
      <Link href="/admin/dashboard/blogs" onClick={(event) => { if (!dirty) return; event.preventDefault(); void confirm({ title: "Discard unsaved changes?", message: "You have unsaved Blog changes. Leave without saving?", confirmLabel: "Leave without saving", danger: true }).then((accepted) => { if (accepted) router.push("/admin/dashboard/blogs"); }); }} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-emerald-800" title="Back to All Blog Posts" aria-label="Back to All Blog Posts"><ArrowLeft size={17} /><span className="hidden xl:inline">All Blog Posts</span></Link>
      <div className="min-w-0 flex-1 border-l border-slate-200 pl-2 sm:pl-3">
        <div className="flex min-w-0 items-center gap-2">
          <input aria-label="Article title" value={article.title} onChange={(event) => setArticleTitle(event.target.value)} placeholder="Untitled article" title={article.title || "Untitled article"} className={`min-w-0 flex-1 truncate bg-transparent text-sm font-bold text-slate-900 outline-none placeholder:text-slate-400 hover:bg-slate-50 focus:bg-white focus:ring-2 focus:ring-emerald-600/20 sm:text-base ${errors.title ? "text-rose-800" : ""}`} />
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${status.className}`}>{status.label}</span>
        </div>
        <p className="flex min-w-0 items-center gap-1.5 truncate text-xs text-slate-500"><span className="hidden sm:inline">Blog Page Builder ·</span><span className={`inline-block h-2 w-2 shrink-0 rounded-full ${dirty ? "bg-amber-500" : "bg-emerald-500"}`} aria-hidden /><span role="status" aria-live="polite" className={`truncate font-medium ${dirty ? "text-amber-700" : "text-emerald-700"}`}>{savedLabel}</span></p>
      </div>
      <button type="button" disabled={busy} onClick={onSave} aria-label="Save Draft" className={headerButton}><Save size={16} /><span className="hidden lg:inline">{busy ? "Saving…" : "Save Draft"}</span></button>
      <button type="button" onClick={() => setViewMode("public")} aria-pressed={viewMode === "public"} aria-label="Preview Page" className={`${headerButton} hidden md:inline-flex`}><Eye size={16} /><span className="hidden xl:inline">Preview Page</span></button>
      {post?.status !== "archived" && <button type="button" disabled={busy} onClick={onPublish} aria-label={isPublished ? "Update Published Article" : "Publish"} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-emerald-700 px-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 sm:px-3.5"><Globe size={16} /><span className="hidden sm:inline xl:hidden">{isPublished ? "Update" : "Publish"}</span><span className="hidden xl:inline">{isPublished ? "Update Published Article" : "Publish"}</span></button>}
      <div className="relative shrink-0">
        <button type="button" onClick={() => setMoreOpen((open) => !open)} aria-expanded={moreOpen} aria-haspopup="menu" aria-label="More actions" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><Ellipsis size={17} /></button>
        {moreOpen && <>
          <div className="fixed inset-0 z-[54]" onClick={() => setMoreOpen(false)} aria-hidden />
          <div role="menu" className="fixed right-2 top-14 z-[55] w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl sm:right-4">
            <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); setLibraryOpen(true); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><Plus size={15} />Add component</button>
            {moreItems.filter((item) => item.show).map((item) => {
              const Icon = item.icon;
              return <button key={item.label} type="button" role="menuitem" disabled={item.disabled} onClick={() => { setMoreOpen(false); item.run(); }} className={`${item.className ?? "flex"} w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm disabled:opacity-40 ${item.danger ? "font-semibold text-rose-700 hover:bg-rose-50" : "text-slate-700 hover:bg-slate-50"}`}><Icon size={15} />{item.label}</button>;
            })}
            {!post && <p className="px-3 py-2 text-xs text-slate-500">Save the draft to unlock publishing and history.</p>}
          </div>
        </>}
      </div>
    </header>

    {message && <div role={messageType === "error" ? "alert" : "status"} className={`shrink-0 border-b px-3 py-2 text-sm sm:px-4 ${messageType === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : messageType === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-sky-200 bg-sky-50 text-sky-800"}`}>
      <p>{message}</p>
      {messageType === "error" && Object.keys(errors).length > 0 && <div className="mt-2 rounded-lg border border-rose-200 bg-white/70 p-2.5">
        <p className="mb-1 font-semibold">{Object.keys(errors).length} validation {Object.keys(errors).length === 1 ? "error" : "errors"} found. Select an item to open its field.</p>
        <ul className="space-y-1">{Object.entries(errors).map(([path, error]) => <li key={path}><button type="button" onClick={() => focusValidationIssue(path)} className="text-left underline decoration-rose-300 underline-offset-2 hover:text-rose-950">{validationLabel(path)} — {error}</button></li>)}</ul>
      </div>}
    </div>}

    {/* ---------- three panels (University Page Builder proportions) ---------- */}
    <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[auto_minmax(0,1fr)] xl:grid-cols-[auto_minmax(0,1fr)_22rem] 2xl:grid-cols-[auto_minmax(0,1fr)_26rem]">
      <aside aria-label="Page components" className={`min-h-0 min-w-0 flex-col overflow-hidden border-slate-200 bg-white md:w-72 md:border-r xl:w-80 ${mobileTab === "components" ? "flex" : "hidden"} ${leftOpen ? "md:flex" : "md:hidden"}`}>{componentPanel}</aside>

      <section aria-label="Full page preview" className={`min-h-0 min-w-0 flex-col bg-slate-100 ${mobileTab === "preview" ? "flex" : "hidden"} md:flex`}>
        <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-slate-200 bg-white px-2 py-2 sm:px-3">
          <button type="button" onClick={() => setLeftOpen((open) => !open)} aria-label={leftOpen ? "Hide components panel" : "Show components panel"} aria-pressed={leftOpen} className={`hidden md:grid ${iconButton}`}>{leftOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}</button>
          <h2 className="shrink-0 text-sm font-bold text-slate-800">Full Page Preview</h2>
          <div className="flex shrink-0 rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Preview view">
            {([["editor", "Editor view"], ["public", "Public view"]] as const).map(([mode, label]) => <button key={mode} type="button" aria-pressed={viewMode === mode} onClick={() => setViewMode(mode)} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${viewMode === mode ? "bg-white text-emerald-800 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>{label}</button>)}
          </div>
          <div className="flex shrink-0 rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Preview size">{([["desktop", Monitor, "Desktop preview"], ["tablet", Tablet, "Tablet preview"], ["mobile", Smartphone, "Mobile preview"]] as const).map(([mode, Icon, label]) => <button key={mode} type="button" aria-label={label} title={label} aria-pressed={device === mode} onClick={() => setDevice(mode)} className={`rounded-md p-1.5 ${device === mode ? "bg-white text-emerald-800 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}><Icon size={15} /></button>)}</div>
          <div className="flex shrink-0 items-center rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Zoom">
            <button type="button" onClick={() => zoomBy(-1)} aria-label="Zoom out" className="rounded-md p-1.5 text-slate-500 hover:text-slate-800"><ZoomOut size={15} /></button>
            <span className="w-11 text-center text-xs font-semibold tabular-nums text-slate-600" aria-live="polite">{Math.round(effectiveZoom * 100)}%</span>
            <button type="button" onClick={() => zoomBy(1)} aria-label="Zoom in" className="rounded-md p-1.5 text-slate-500 hover:text-slate-800"><ZoomIn size={15} /></button>
            <button type="button" onClick={() => setZoom("fit")} aria-pressed={zoom === "fit"} className={`rounded-md px-2 py-1 text-xs font-semibold ${zoom === "fit" ? "bg-white text-emerald-800 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>Fit</button>
          </div>
          <button type="button" onClick={() => void toggleFocus()} aria-label={focusMode ? "Exit full screen" : "Full screen preview"} title={focusMode ? "Exit full screen (Esc)" : "Full screen"} className={iconButton}>{focusMode ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>
          <span className="ml-auto hidden shrink-0 text-xs font-medium text-slate-500 2xl:inline" aria-hidden>{rows.length} Total · {visibleRows} Visible · {rows.length - visibleRows} Hidden</span>
        </div>
        <div ref={setCanvasEl} data-builder-canvas className="relative min-h-0 flex-1 overflow-auto overscroll-contain p-3 sm:p-4">{stage}</div>
      </section>

      <aside aria-label="Settings" className={`min-h-0 min-w-0 flex-col overflow-hidden border-slate-200 bg-white ${mobileTab === "edit" ? "flex md:fixed md:inset-y-0 md:right-0 md:z-50 md:w-[min(26rem,100%)] md:border-l md:shadow-2xl" : "hidden"} xl:static xl:z-auto xl:flex xl:w-auto xl:border-l xl:shadow-none`}>
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-2 xl:hidden"><p className="text-sm font-semibold text-slate-700">{settingsTitle}</p><button type="button" onClick={() => setMobileTab("preview")} aria-label="Close settings" className={iconButton}><X size={16} /></button></div>
        <div className="hidden shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 xl:flex"><p className="min-w-0 truncate text-sm font-bold text-slate-900">{settingsTitle}</p>{(pageSection || pagePanel) && <button type="button" onClick={() => { setPageSection(null); setPagePanel(null); }} className="shrink-0 text-xs font-semibold text-emerald-800 underline">Back to component</button>}</div>
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain break-words">{settingsBody}</div>
      </aside>
    </div>

    {/* ---------- mobile tabs ---------- */}
    <nav aria-label="Builder sections" className="grid shrink-0 grid-cols-3 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
      {mobileNav.map(([tab, label, Icon]) => <button key={tab} type="button" aria-pressed={mobileTab === tab} onClick={() => setMobileTab(tab)} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${mobileTab === tab ? "text-emerald-800" : "text-slate-500"}`}><Icon size={18} />{label}</button>)}
    </nav>

    {libraryOpen && library}
    {publishOpen && publishDialog}
    {mobileTab === "edit" && <div className="fixed inset-0 z-40 hidden bg-slate-950/30 md:block xl:hidden" onClick={() => setMobileTab("preview")} aria-hidden />}
  </div>;
}
