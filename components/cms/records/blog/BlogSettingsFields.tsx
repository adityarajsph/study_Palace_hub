"use client";

/**
 * Article Settings additions: author profile, category, country, tags (real records), featured placement,
 * keywords, introduction and table-of-contents settings. Names shown on the article come from the selected
 * records on save (the server fills them), so an article cannot claim a different author name.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import type { BlogArticle } from "@/lib/cms/blogs/public";
import { blogApi, BlogRequestError, type Option } from "@/components/cms/records/blog/blogApi";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";

const field = "mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";
const label = "block text-xs font-semibold text-slate-700";

export default function BlogSettingsFields({ article, onChange, errors }: { article: BlogArticle; onChange: (next: BlogArticle) => void; errors: Record<string, string> }) {
  const [authors, setAuthors] = useState<Option[]>([]);
  const [tags, setTags] = useState<Option[]>([]);
  const [countries, setCountries] = useState<Array<{ id: string; title: string }>>([]);
  const [problem, setProblem] = useState("");
  const [authorLoading, setAuthorLoading] = useState(true);
  const [authorProblem, setAuthorProblem] = useState("");
  const { notify } = useAdminFeedback();
  const loadAuthors = useCallback(async (announce = false) => {
    if (announce) setAuthorLoading(true);
    try {
      const response = await blogApi<{ data: Option[] }>("/api/admin/blog-authors");
      setAuthors(response.data);
      setAuthorProblem("");
      if (announce) notify("success", "Author profiles refreshed.");
    } catch (error) {
      const message = error instanceof BlogRequestError && error.status === 401
        ? "Your admin session has expired. Sign in again to load author profiles."
        : error instanceof BlogRequestError && error.status === 403
          ? "You do not have permission to view Blog author profiles."
          : error instanceof TypeError
            ? "Unable to connect to the server. Please try again."
            : "Unable to load Blog author profiles. Please try again.";
      setAuthorProblem(message);
      if (announce) notify("error", message);
    } finally { setAuthorLoading(false); }
  }, [notify]);
  useEffect(() => {
    let alive = true;
    const authorsTimer = window.setTimeout(() => { if (alive) void loadAuthors(); }, 0);
    Promise.all([
      blogApi<{ data: Option[] }>("/api/admin/blog-tags"), blogApi<{ data: Array<{ id: string; title; string }> }>("/api/content/countries"),
    ]).then(([t, k]) => { if (!alive) return; setTags(t.data); setCountries(k.data); })
      .catch((error) => alive && setProblem(error instanceof Error ? error.message : "Could not load Blog categories, tags and countries"));
    return () => { alive = false; window.clearTimeout(authorsTimer); };
  }, [loadAuthors]);
  const set = (change: Partial<BlogArticle>) => onChange({ ...article, ...change });
  const tagIds = article.tagIds ?? [];
  const active = <T extends Option>(list: T[], current: string | undefined) => list.filter((item) => item.status === "active" || item.id === current);

  return <div className="mb-5 space-y-4 rounded-xl border border-emerald-100 bg-emerald-50/40 p-4" data-blog-settings>
    <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Author, taxonomy and placement</p>
    {problem && <p role="alert" className="rounded-lg bg-rose-50 p-2 text-xs text-rose-800">{problem}</p>}
    <div className="grid gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <div className="flex min-h-4 items-center justify-between gap-2 flex-wrap">
          <label htmlFor="blog-author-profile" className={`${label} min-w-0`}>Author profile</label>
          <div className="flex shrink-0 items-center gap-2 flex-shrink-0">
            <button type="button" onClick={() => void loadAuthors(true)} disabled={authorLoading} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-emerald-800 disabled:opacity-50" aria-label="Refresh author profiles"><RefreshCw size={13} className={authorLoading ? "animate-spin" : ""} />Refresh</button>
            <Link href="/admin/dashboard/blogs/authors" target="_blank" rel="noreferrer" className="rounded-md border border-emerald-200 bg-white px-2 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">+ Add Author</Link>
          </div>
        </div>
        <select id="blog-author-profile" aria-label="authorId" aria-invalid={Boolean(errors.authorId)} aria-describedby={errors.authorId ? "blog-author-profile-error" : undefined} value={article.authorId ?? ""} onChange={(event) => set({ authorId: event.target.value })} className={`${field} ${errors.authorId ? "!border-rose-500" : ""}`}>
          <option value="">No profile (free-text author below)</option>
          {active(authors, article.authorId).map((author) => <option key={author.id} value={author.id}>{author.name}{author.status !== "active" ? " (archived)" : ""}</option>)}
        </select>
        {authorLoading ? <p className="mt-1 text-[11px] text-slate-500">Loading author profiles…</p> : authorProblem ? <p role="alert" className="mt-1 text-[11px] text-rose-700">{authorProblem}</p> : active(authors, article.authorId).length === 0 ? <p className="mt-1 text-[11px] text-slate-500">No author profiles available. Create an author to assign a profile to this article.</p> : null}
        {errors.authorId && <p id="blog-author-profile-error" className="mt-1 text-[11px] text-rose-700">{errors.authorId}</p>}
      </div>
      <label className={label}>Associated country
        <select aria-label="countryId" value={article.countryId ?? ""} onChange={(event) => set({ countryId: event.target.value })} className={field}>
          <option value="">None</option>
          {countries.map((country) => <option key={country.id} value={country.id}>{country.title}</option>)}
        </select>
      </label>
      <div className="flex items-end gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" aria-label="featured" checked={article.featured === true} onChange={(event) => set({ featured: event.target.checked })} className="size-4 accent-emerald-700" />Featured article</label>
        <label className={`${label} w-28`}>Featured order<input aria-label="featuredOrder" type="number" min={0} max={999} value={article.featuredOrder ?? 0} onChange={(event) => set({ featuredOrder: Math.max(0, Math.min(999, Number(event.target.value) || 0)) })} className={field} /></label>
      </div>
      <p className="-mt-2 text-[11px] text-slate-500 md:col-span-2">One article is shown as the featured card: the featured article with the lowest order (newest first among equals). Changes apply when the article is published.</p>
      <fieldset className="md:col-span-2"><legend className={label}>Tags</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">{active(tags, undefined).concat(tags.filter((tag) => tag.status !== "active" && tagIds.includes(tag.id))).map((tag) => {
          const on = tagIds.includes(tag.id);
          return <button key={tag.id} type="button" aria-pressed={on} onClick={() => set({ tagIds: on ? tagIds.filter((id) => id !== tag.id) : [...tagIds, tag.id] })} className={`rounded-full border px-3 py-1 text-xs font-semibold ${on ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-emerald-400"}`}>{tag.name}</button>;
        })}{!tags.length && <span className="text-xs text-slate-500">No tags yet — create them under Blog › Tags.</span>}</div>
      </fieldset>
    </div>
  </div>;
}
