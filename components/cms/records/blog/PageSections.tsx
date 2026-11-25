"use client";

/**
 * Page sections of the approved Blog design (banner, title, introduction, contents, share bar, author card, tags,
 * related blogs, sidebar, newsletter). They appear in the same numbered "Components on this page" list as the article
 * components. Each one has a show/hide setting and its own editor; sections keep their fixed position on the page,
 * so they cannot be moved, duplicated or removed. Content that lives in canonical records (title, author profile,
 * tags, related articles) is edited in Blog details, never copied into a section.
 */
import MediaPicker from "@/components/cms/records/MediaPicker";
import { DEFAULT_PAGE_SETTINGS, type BlogArticle, type BlogPageSettings } from "@/lib/cms/blogs/public";
import { TextField } from "@/components/cms/records/blog/BlockContentFields";
import { tocItems } from "@/components/blog-details/ArticleBlocks";
import { articleToBlogPost } from "@/lib/cms/blogs/public";
import { Eye, EyeOff } from "lucide-react";

type Flag = keyof Pick<BlogPageSettings, "showBanner" | "showShareBar" | "showAuthorCard" | "showTags" | "showRelated" | "showSidebar" | "showNewsletter" | "showCta">;
export type PageSectionKey = "banner" | "title" | "intro" | "toc" | "share" | "author" | "tags" | "related" | "cta" | "sidebar" | "newsletter";
export const PAGE_SECTIONS: Array<{ key: PageSectionKey; label: string; flag?: Flag; note: string }> = [
  { key: "banner", label: "Page banner", flag: "showBanner", note: "The banner at the top of the article page: title, subtitle and background image." },
  { key: "title", label: "Title and metadata", note: "Title, category, author, date, reading time and featured image come from Blog details." },
  { key: "intro", label: "Introduction", note: "The introduction paragraph under the title." },
  { key: "toc", label: "Table of contents", note: "Lists the article's section headings automatically." },
  { key: "share", label: "Share bar", flag: "showShareBar", note: "Social sharing links for this article's address." },
  { key: "author", label: "Author card", flag: "showAuthorCard", note: "Shows the author profile chosen in Blog details (Author)." },
  { key: "tags", label: "Tags", flag: "showTags", note: "The tags entered in Blog details." },
  { key: "related", label: "Related blogs", flag: "showRelated", note: "Published articles from the same category, chosen automatically." },
  { key: "cta", label: "Consultation CTA", flag: "showCta", note: "The counselling call-to-action after the article body. Its title, text, button and link are editable below." },
  { key: "sidebar", label: "Sidebar", flag: "showSidebar", note: "Desktop sidebar with the author card, tags and related blogs." },
  { key: "newsletter", label: "Newsletter", flag: "showNewsletter", note: "The newsletter sign-up at the end of the page (shared site block)." },
];

export const pageOf = (article: BlogArticle): BlogPageSettings => ({ ...DEFAULT_PAGE_SETTINGS, ...(article.page ?? {}) });

/** Whether a section is shown on the public page (sections without a switch are always shown). */
export function sectionVisible(article: BlogArticle, key: PageSectionKey): boolean {
  if (key === "toc") return article.toc?.enabled !== false;
  const section = PAGE_SECTIONS.find((item) => item.key === key);
  return section?.flag ? pageOf(article)[section.flag] : true;
}

/** Article patch that shows or hides a section. */
export function toggleSectionPatch(article: BlogArticle, key: PageSectionKey): Partial<BlogArticle> {
  const visible = sectionVisible(article, key);
  if (key === "toc") return { toc: { enabled: !visible, mode: article.toc?.mode ?? "auto", items: article.toc?.items ?? [] } };
  const section = PAGE_SECTIONS.find((item) => item.key === key);
  return section?.flag ? { page: { ...pageOf(article), [section.flag]: !visible } } : {};
}

/** One numbered card in the "Components on this page" list (fixed position; show/hide only). */
export function PageSectionRow({ number, section, article, selected, onSelect, onToggle }: { number: number; section: (typeof PAGE_SECTIONS)[number]; article: BlogArticle; selected: boolean; onSelect: () => void; onToggle: () => void }) {
  const visible = sectionVisible(article, section.key);
  return <li data-page-section={section.key} data-component-name={section.label} className={`rounded-lg border transition ${selected ? "border-emerald-300 bg-emerald-50/70 shadow-sm" : "border-transparent hover:bg-slate-50"}`}>
    <div className="flex items-center gap-1.5 px-1.5 py-1.5">
      <span className="w-[15px]" aria-hidden />
      <button type="button" onClick={onSelect} aria-pressed={selected} aria-label={`${number}. ${section.label}${visible ? "" : ", hidden"}`} className="flex min-w-0 flex-1 items-center gap-2 rounded-md py-0.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-600">{number}</span>
        <span className="min-w-0 flex-1"><span className={`block truncate text-sm font-semibold ${visible ? "text-slate-800" : "text-slate-400"}`}>{section.label}</span><span className="block truncate text-[11px] text-slate-500">Page section · fixed position</span></span>
      </button>
      <button type="button" onClick={onToggle} aria-label={`${visible ? "Hide" : "Show"} ${section.label}`} title={visible ? "Hide from visitors" : "Show to visitors"} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800">{visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
    </div>
  </li>;
}

const SWITCH = "flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700";

/** Contents: automatic from the headings, or a manual list whose entries link to existing headings. */
function TocEditor({ article, onChange }: { article: BlogArticle; onChange: (next: BlogArticle) => void }) {
  const toc = article.toc ?? { enabled: true, mode: "auto" as const, items: [] };
  const anchors = tocItems(articleToBlogPost({ ...article, toc: { ...toc, mode: "auto" } }));
  const set = (next: Partial<typeof toc>) => onChange({ ...article, toc: { ...toc, ...next } });
  const field = "min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-emerald-600";
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700">
      <label className="flex items-center gap-2"><input type="radio" name="toc-mode" checked={toc.mode === "auto"} onChange={() => set({ mode: "auto" })} />Automatic (from headings)</label>
      <label className="flex items-center gap-2"><input type="radio" name="toc-mode" checked={toc.mode === "manual"} onChange={() => set({ mode: "manual", items: toc.items.length ? toc.items : anchors.map((entry) => ({ label: entry.label, anchor: entry.id })) })} />Manual list</label>
    </div>
    {toc.mode === "manual" && <div className="space-y-2">
      {toc.items.map((item, index) => <div key={index} className="flex flex-wrap gap-2">
        <input aria-label={`TOC label ${index + 1}`} value={item.label} onChange={(event) => set({ items: toc.items.map((entry, i) => i === index ? { ...entry, label: event.target.value } : entry) })} className={`${field} flex-1`} />
        <select aria-label={`TOC anchor ${index + 1}`} value={item.anchor} onChange={(event) => set({ items: toc.items.map((entry, i) => i === index ? { ...entry, anchor: event.target.value } : entry) })} className={`${field} w-full sm:w-56`}>
          {!anchors.some((entry) => entry.id === item.anchor) && <option value={item.anchor}>Missing heading: choose another</option>}
          {anchors.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select>
        <button type="button" onClick={() => set({ items: toc.items.filter((_, i) => i !== index) })} aria-label={`Remove TOC entry ${index + 1}`} className="rounded-lg border border-rose-200 px-2 text-xs text-rose-700">Remove</button>
      </div>)}
      <button type="button" disabled={!anchors.length || toc.items.length >= 40} onClick={() => set({ items: [...toc.items, { label: anchors[0].label, anchor: anchors[0].id }] })} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold disabled:opacity-40">Add entry</button>
      {!anchors.length && <p className="text-[11px] text-slate-500">Add section headings to the article to link them here.</p>}
    </div>}
  </div>;
}

/** Editor for the selected page section (right panel). Only fields that change the public page are offered. */
export function PageSectionEditor({ sectionKey, article, onChange, onOpenDetails }: { sectionKey: PageSectionKey; article: BlogArticle; onChange: (next: BlogArticle) => void; onOpenDetails: () => void }) {
  const section = PAGE_SECTIONS.find((item) => item.key === sectionKey); if (!section) return null;
  const page = pageOf(article);
  const setPage = (change: Partial<BlogPageSettings>) => onChange({ ...article, page: { ...page, ...change } });
  const visible = sectionVisible(article, sectionKey);
  return <div className="space-y-4" data-page-section-editor={sectionKey}>
    <p className="text-xs leading-5 text-slate-500">{section.note}</p>
    <label className={SWITCH}><span>Show on the article page</span><input aria-label={`Show ${section.label}`} type="checkbox" checked={visible} onChange={() => onChange({ ...article, ...toggleSectionPatch(article, sectionKey) })} className="size-4 accent-emerald-700" /></label>
    {sectionKey === "banner" && <>
      <TextField label="Banner title" value={page.bannerTitle} onChange={(bannerTitle) => setPage({ bannerTitle })} />
      <TextField label="Banner subtitle" value={page.bannerSubtitle} onChange={(bannerSubtitle) => setPage({ bannerSubtitle })} />
      <MediaPicker label="Banner image" value={page.bannerImage} onChange={(bannerImage) => setPage({ bannerImage })} folder="/blog/articles/" usage="hero" />
      <p className="text-[11px] text-slate-500">Leave the image empty to keep the approved default banner image.</p>
    </>}
    {sectionKey === "intro" && <label className="block text-xs font-semibold text-slate-700">Introduction text<textarea aria-label="Introduction text" value={article.introduction ?? ""} onChange={(event) => onChange({ ...article, introduction: event.target.value })} rows={5} maxLength={3000} className="mt-1.5 w-full min-w-0 resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" /></label>}
    {sectionKey === "toc" && <TocEditor article={article} onChange={onChange} />}
    {sectionKey === "cta" && <>
      <TextField label="Title" value={page.ctaTitle} onChange={(ctaTitle) => setPage({ ctaTitle })} />
      <label className="block text-xs font-semibold text-slate-700">Text<textarea aria-label="CTA text" value={page.ctaText} onChange={(event) => setPage({ ctaText: event.target.value })} rows={3} maxLength={400} className="mt-1.5 w-full min-w-0 resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" /></label>
      <TextField label="Button label" value={page.ctaButton} onChange={(ctaButton) => setPage({ ctaButton })} />
      <TextField label="Button link (site path or https://)" value={page.ctaUrl} onChange={(ctaUrl) => setPage({ ctaUrl })} />
    </>}
    {sectionKey === "title" && <button type="button" onClick={onOpenDetails} className="w-full rounded-lg bg-emerald-700 py-2 text-xs font-bold text-white">Open Blog details</button>}
    {(sectionKey === "author" || sectionKey === "tags") && <button type="button" onClick={onOpenDetails} className="w-full rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700">Edit in Blog details</button>}
  </div>;
}
