"use client";

/**
 * Search Preview (SEO) inspector of the Blog builder. Basic, always-visible controls: Content Readiness, Focus Keyword,
 * SEO Title, SEO Description, an approximate search preview and short suggestions. Collapsed: Advanced SEO Settings
 * (supporting keywords, preferred URL, search visibility, link following, redirect information, article data type)
 * and Social Sharing. Every value is either automatic (derived from the article) or a clearly marked manual override
 * with "Reset to automatic". Readiness is an internal editorial checklist, never a ranking score, and never blocks
 * publishing except for the real problems the server also rejects.
 */
import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Monitor, RotateCcw, Smartphone, XCircle } from "lucide-react";
import MediaPicker from "@/components/cms/records/MediaPicker";
import type { BlogArticle } from "@/lib/cms/blogs/public";
import { autoSeoDescription, autoSeoTitle, blogPath, contentReadiness, type SeoStatus } from "@/lib/cms/blogs/seo";

const field = "mt-1 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";
const label = "block text-xs font-semibold text-slate-700";
const help = "mt-1 block text-[11px] font-normal leading-4 text-slate-500";
const SITE_HOST = (() => { try { return new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://studypalacehub.com").host; } catch { return "studypalacehub.com"; } })();
const ICON: Record<SeoStatus, { Icon: typeof CheckCircle2; className: string; text: string }> = {
  good: { Icon: CheckCircle2, className: "text-emerald-700", text: "Good" },
  improve: { Icon: AlertTriangle, className: "text-amber-600", text: "Improve" },
  fix: { Icon: XCircle, className: "text-rose-600", text: "Fix required" },
};

/** Small pill showing whether a value is automatic or a manual override, with a reset action. */
function SourcePill({ manual, onReset, resetLabel }: { manual: boolean; onReset: () => void; resetLabel: string }) {
  return manual
    ? <button type="button" onClick={onReset} title={resetLabel} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-200"><RotateCcw size={10} aria-hidden />Custom · {resetLabel}</button>
    : <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">Automatic</span>;
}

export default function BlogSeoPanel({ article, onChange, errors, onOpenSettings, publishedSlug = null }: {
  article: BlogArticle; onChange: (next: BlogArticle) => void; errors: Record<string, string>; onOpenSettings: (field: string) => void;
  /** Slug of the currently published revision (null when never published), for the redirect explanation. */
  publishedSlug?: string | null;
}) {
  const seo = article.seo as Record<string, unknown>;
  const text = (key: string) => typeof seo[key] === "string" ? String(seo[key]) : "";
  const setSeo = (key: string, value: unknown) => onChange({ ...article, seo: { ...seo, [key]: value } });
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const advancedRef = useRef<HTMLDetailsElement>(null);
  const socialRef = useRef<HTMLDetailsElement>(null);

  const readiness = contentReadiness(article);
  const suggestions = readiness.checks.filter((check) => check.status !== "good").sort((a, b) => (a.status === "fix" ? 0 : 1) - (b.status === "fix" ? 0 : 1));
  const passed = readiness.checks.filter((check) => check.status === "good");
  const autoTitle = autoSeoTitle(article);
  const autoDescription = autoSeoDescription(article);
  const customTitle = text("title");
  const customDescription = text("description");
  const shownTitle = customTitle || `${autoTitle || "Article title"} | Study Palace Hub Blog`;
  const shownDescription = customDescription || autoDescription || "Add a summary so search engines have a description.";
  const path = blogPath(article.slug || "your-article");
  const tone = readiness.critical ? "rose" : readiness.score >= 80 ? "emerald" : "amber";
  const headline = readiness.critical ? "Fix the items marked in red before publishing" : readiness.score >= 80 ? "Looking good!" : readiness.score >= 50 ? "Getting there" : "A few improvements will help";

  function focus(target: string) {
    if (target === "seo.canonical" || target === "seo.robotsIndex" || target === "secondaryKeywords") advancedRef.current?.setAttribute("open", "");
    if (target === "seo.ogImage") socialRef.current?.setAttribute("open", "");
    if (target.startsWith("seo.") || target === "primaryKeyword" || target === "secondaryKeywords") {
      window.setTimeout(() => document.querySelector<HTMLElement>(`[data-seo-field="${target}"]`)?.focus(), 30);
      return;
    }
    onOpenSettings(target);
  }

  return <div className="min-w-0 space-y-5 break-words" data-blog-seo-panel>
    {/* A. Content Readiness */}
    <section aria-label="Content readiness" className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-bold text-slate-800">Content Readiness</p>
        <p className="text-sm font-bold tabular-nums text-slate-900">{readiness.score}<span className="text-xs font-semibold text-slate-500">/100</span></p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={readiness.score} aria-label="Content readiness">
        <div className={`h-full rounded-full ${tone === "rose" ? "bg-rose-500" : tone === "emerald" ? "bg-emerald-600" : "bg-amber-500"}`} style={{ width: `${readiness.score}%` }} />
      </div>
      <p className={`mt-2 text-xs font-semibold ${tone === "rose" ? "text-rose-700" : tone === "emerald" ? "text-emerald-800" : "text-amber-800"}`}>{headline}</p>
      <p className="text-[11px] text-slate-500">{readiness.passed} passed · {readiness.improvements} suggestion{readiness.improvements === 1 ? "" : "s"}{readiness.critical ? ` · ${readiness.critical} to fix` : ""}</p>
      <p className="mt-1 text-[10px] leading-4 text-slate-400">Internal editorial checklist. It is not a Google ranking score.</p>
    </section>

    {/* B. Focus keyword */}
    <label className={label}>Focus Keyword
      <input data-seo-field="primaryKeyword" aria-label="Focus keyword" value={article.primaryKeyword ?? ""} maxLength={120} onChange={(event) => onChange({ ...article, primaryKeyword: event.target.value })} placeholder="e.g. MBBS in Russia" className={field} />
      <span className={help}>The main topic of your article. Use it naturally; repeating it does not help.</span>
    </label>

    {/* C. SEO title */}
    <div>
      <div className="flex items-center justify-between gap-2"><span className={label}>SEO Title</span><SourcePill manual={Boolean(customTitle)} onReset={() => setSeo("title", "")} resetLabel="Use Blog Title" /></div>
      {errors["seo.title"] && <p className="mt-1 text-[11px] text-rose-700">{errors["seo.title"]}</p>}
      <input data-seo-field="seo.title" aria-label="SEO title" value={customTitle} maxLength={200} onChange={(event) => setSeo("title", event.target.value)} placeholder={autoTitle || "Uses the Blog title"} className={field} />
      <span className={help}>The title people may see on Google. {shownTitle.length} characters; about 50–60 usually show in full.</span>
    </div>

    {/* D. SEO description */}
    <div>
      <div className="flex items-center justify-between gap-2"><span className={label}>SEO Description</span><SourcePill manual={Boolean(customDescription)} onReset={() => setSeo("description", "")} resetLabel="Use Blog Summary" /></div>
      {errors["seo.description"] && <p className="mt-1 text-[11px] text-rose-700">{errors["seo.description"]}</p>}
      <textarea data-seo-field="seo.description" aria-label="SEO description" value={customDescription} maxLength={400} rows={3} onChange={(event) => setSeo("description", event.target.value)} placeholder={autoDescription || "Uses the Blog summary"} className={field} />
      <span className={help}>A short summary of your article for search results. {(customDescription || autoDescription).length} characters; about 120–160 usually show.</span>
    </div>

    {/* E. Search preview */}
    <section aria-label="Search preview" className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Search preview</p>
        <div className="flex rounded-md bg-slate-100 p-0.5" role="group" aria-label="Preview size">
          {(["desktop", "mobile"] as const).map((mode) => { const Icon = mode === "desktop" ? Monitor : Smartphone; return (
            <button key={mode} type="button" onClick={() => setDevice(mode)} aria-pressed={device === mode} aria-label={`${mode} search preview`} className={`grid h-6 w-6 place-items-center rounded ${device === mode ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}><Icon size={13} /></button>
          ); })}
        </div>
      </div>
      <div className={`mt-2 ${device === "mobile" ? "max-w-[300px]" : ""}`}>
        <p className="text-[12px] text-slate-700">Study Palace Hub</p>
        <p className="truncate text-[11px] text-slate-500">{SITE_HOST} › {path.split("/").filter(Boolean).join(" › ")}</p>
        <p className={`mt-0.5 text-[#1a0dab] ${device === "mobile" ? "line-clamp-2 text-[15px] leading-5" : "line-clamp-1 text-[17px] leading-6"}`}>{shownTitle}</p>
        <p className={`text-xs leading-5 text-slate-600 ${device === "mobile" ? "line-clamp-3" : "line-clamp-2"}`}>{shownDescription}</p>
      </div>
      <p className="mt-2 text-[10px] leading-4 text-slate-400">Approximate. Search engines may show a different title or description.</p>
    </section>

    {/* F. Suggestions (actionable; passed checks collapsed) */}
    <section aria-label="Suggestions">
      <p className="mb-1.5 text-xs font-bold text-slate-800">Suggestions</p>
      {suggestions.length === 0 && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">Everything on the checklist looks good.</p>}
      <ul className="space-y-1">{suggestions.map((check) => { const { Icon, className, text: status } = ICON[check.status]; return <li key={check.id}>
        <button type="button" onClick={() => focus(check.field)} className="flex w-full items-start gap-2 rounded-lg p-2 text-left hover:bg-slate-50">
          <Icon size={15} className={`mt-0.5 shrink-0 ${className}`} aria-label={status} />
          <span className="min-w-0"><span className="block text-xs font-semibold text-slate-800">{check.label}</span><span className="block text-[11px] leading-4 text-slate-500">{check.detail}</span></span>
        </button></li>; })}</ul>
      {passed.length > 0 && <details className="mt-1"><summary className="cursor-pointer px-2 text-[11px] font-semibold text-slate-500">Passed checks ({passed.length})</summary>
        <ul className="mt-1 space-y-0.5">{passed.map((check) => <li key={check.id} className="flex items-start gap-2 px-2 py-1 text-[11px] text-slate-600"><CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden />{check.detail}</li>)}</ul>
      </details>}
    </section>

    {/* Advanced SEO Settings (collapsed by default) */}
    <details ref={advancedRef} className="rounded-xl border border-slate-200 p-3">
      <summary className="cursor-pointer text-xs font-semibold text-slate-700">Advanced SEO Settings</summary>
      <div className="mt-3 space-y-4">
        <label className={label}>Supporting keywords <span className="font-normal text-slate-500">(optional, comma separated)</span>
          <input data-seo-field="secondaryKeywords" aria-label="Secondary keywords" value={(article.secondaryKeywords ?? []).join(", ")} onChange={(event) => onChange({ ...article, secondaryKeywords: event.target.value.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 20) })} className={field} />
          <span className={help}>Related topics you also cover. Used for planning only; not added to the page.</span>
        </label>
        <div>
          <p className={label}>Web address</p>
          <p className="mt-1 break-all rounded-md bg-slate-50 px-2 py-1.5 text-[11px] text-slate-700">{path}</p>
          <button type="button" onClick={() => onOpenSettings("slug")} className="mt-1 text-[11px] font-semibold text-emerald-800 underline">Edit in Blog Details</button>
          {publishedSlug && article.slug && publishedSlug !== article.slug && (
            <p className="mt-1 rounded-md bg-amber-50 px-2 py-1.5 text-[11px] leading-4 text-amber-900">When you publish, the old address {blogPath(publishedSlug)} will permanently redirect to {blogPath(article.slug)}.</p>
          )}
          {publishedSlug && publishedSlug === article.slug && <span className={help}>If you change a published address, the old address redirects to the new one automatically when you publish.</span>}
        </div>
        <div>
          <div className="flex items-center justify-between gap-2"><span className={label}>Preferred URL (canonical)</span><SourcePill manual={Boolean(text("canonical"))} onReset={() => setSeo("canonical", "")} resetLabel="Reset to automatic" /></div>
          {errors["seo.canonical"] && <p className="mt-1 text-[11px] text-rose-700">{errors["seo.canonical"]}</p>}
          <input data-seo-field="seo.canonical" aria-label="Canonical URL" value={text("canonical")} maxLength={500} onChange={(event) => setSeo("canonical", event.target.value)} placeholder={path} className={field} />
          <span className={help}>Leave automatic unless your SEO specialist requests a different preferred URL. An article that points elsewhere is left out of the sitemap.</span>
        </div>
        <fieldset>
          <legend className={label}>Search visibility</legend>
          <label className="mt-1.5 flex items-center gap-2 text-xs text-slate-700"><input data-seo-field="seo.robotsIndex" type="radio" name="blog-search-visibility" checked={seo.robotsIndex !== false} onChange={() => setSeo("robotsIndex", true)} className="accent-emerald-700" />Show this page in search results</label>
          <label className="mt-1 flex items-center gap-2 text-xs text-slate-700"><input type="radio" name="blog-search-visibility" checked={seo.robotsIndex === false} onChange={() => setSeo("robotsIndex", false)} className="accent-emerald-700" />Hide this page from search results</label>
          <span className={help}>Choose whether this published page should appear in search results. Hidden pages stay public; this is not a privacy setting.</span>
        </fieldset>
        <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={seo.robotsFollow !== false} onChange={(event) => setSeo("robotsFollow", event.target.checked)} className="size-4 accent-emerald-700" />Let search engines follow the links in this article</label>
        <label className={label}>Article type for search engines
          <select aria-label="Structured data type" value={text("schemaType") || "BlogPosting"} onChange={(event) => setSeo("schemaType", event.target.value)} className={field}>
            <option value="BlogPosting">Blog post (recommended)</option><option value="Article">Article</option><option value="NewsArticle">News article</option>
          </select>
          <span className={help}>Article details (headline, author, dates, image, breadcrumbs) are generated automatically from the published article.</span>
        </label>
      </div>
    </details>

    {/* Social Sharing (collapsed by default) */}
    <details ref={socialRef} className="rounded-xl border border-slate-200 p-3">
      <summary className="cursor-pointer text-xs font-semibold text-slate-700">Social Sharing</summary>
      <div className="mt-3 space-y-3">
        <div>
          <div className="flex items-center justify-between gap-2"><span className={label}>Social title</span><SourcePill manual={Boolean(text("ogTitle"))} onReset={() => setSeo("ogTitle", "")} resetLabel="Use SEO Title" /></div>
          <input aria-label="Social title" value={text("ogTitle")} maxLength={200} onChange={(event) => setSeo("ogTitle", event.target.value)} placeholder={shownTitle} className={field} />
        </div>
        <div>
          <div className="flex items-center justify-between gap-2"><span className={label}>Social description</span><SourcePill manual={Boolean(text("ogDescription"))} onReset={() => setSeo("ogDescription", "")} resetLabel="Use SEO Description" /></div>
          <textarea aria-label="Social description" value={text("ogDescription")} maxLength={400} rows={2} onChange={(event) => setSeo("ogDescription", event.target.value)} placeholder={customDescription || autoDescription} className={field} />
        </div>
        <div data-seo-field="seo.ogImage" tabIndex={-1}>
          <MediaPicker label="Social image" value={text("ogImage")} onChange={(value) => setSeo("ogImage", value)} folder="/blog/articles/" usage="hero" />
          <span className={help}>{text("ogImage") ? "A separate social image is set." : article.featuredImage ? "Uses the featured image automatically." : "Add a featured image or a social image."}</span>
        </div>
        <div className="overflow-hidden rounded-lg border border-slate-200" aria-label="Social preview">
          {(text("ogImage") || article.featuredImage)
            // eslint-disable-next-line @next/next/no-img-element -- Media Library image in the editor preview only
            ? <img src={text("ogImage") || article.featuredImage} alt="" className="aspect-[1.91/1] w-full object-cover" />
            : <div className="grid aspect-[1.91/1] place-items-center bg-slate-100 text-[11px] text-slate-500">No image</div>}
          <div className="bg-slate-50 px-3 py-2">
            <p className="text-[10px] uppercase text-slate-500">{SITE_HOST}</p>
            <p className="line-clamp-1 text-xs font-semibold text-slate-900">{text("ogTitle") || shownTitle}</p>
            <p className="line-clamp-2 text-[11px] text-slate-600">{text("ogDescription") || customDescription || autoDescription}</p>
          </div>
        </div>
        <span className={help}>Used when the article is shared on social networks and messaging apps (large image card).</span>
      </div>
    </details>
  </div>;
}
