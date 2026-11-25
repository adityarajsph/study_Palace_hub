"use client";

/**
 * Listing Page Designer › Blog posts › "Blog posts (from All Blog Posts)": the canonical, independently published
 * Blog articles. Articles are never copied into the listing — publishing an article is enough for it to appear.
 * This field stores listing presentation only: pinned order (used when "Article order" is manual) and an optional
 * featured-card override. Article content is edited in the Visual Blog Designer.
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ExternalLink, PenSquare, Pin, PinOff, RefreshCw, Search, Star } from "lucide-react";
import OptionalImage from "@/components/ui/OptionalImage";
import { listingArticlesValue, type ListingArticlesValue } from "@/lib/cms/blogs/listing";

type Article = { id: string; slug: string; title: string; category: string; author: string; coverImg: string; featured: boolean; publishedAt: string | null };
const small = "grid size-7 place-items-center rounded-md border border-slate-200 bg-white text-slate-600 hover:border-emerald-400 disabled:opacity-40";

export default function BlogListingArticles({ value, onChange }: { value: unknown; onChange: (value: ListingArticlesValue) => void }) {
  const current = listingArticlesValue(value);
  const [articles, setArticles] = useState<Article[] | null>(null);
  const [legacyRemaining, setLegacyRemaining] = useState(0);
  const [problem, setProblem] = useState("");
  const [q, setQ] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/blogs/listing", { cache: "no-store" }).then(async (response) => {
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? `Could not load articles (${response.status})`);
      if (alive) { setArticles(payload.data.articles); setLegacyRemaining(payload.data.legacyRemaining ?? 0); setProblem(""); }
    }).catch((error) => alive && setProblem(error instanceof Error ? error.message : "Could not load articles"));
    return () => { alive = false; };
  }, [reload]);
  const bySlug = useMemo(() => new Map((articles ?? []).map((article) => [article.slug, article])), [articles]);
  const pinned = current.order.filter((slug) => bySlug.has(slug));
  const shown = (articles ?? []).filter((article) => !q || `${article.title} ${article.category} ${article.author}`.toLowerCase().includes(q.toLowerCase()));
  const set = (change: Partial<ListingArticlesValue>) => onChange({ ...current, ...change });
  const togglePin = (slug: string) => set({ order: current.order.includes(slug) ? current.order.filter((item) => item !== slug) : [...current.order, slug] });
  const move = (slug: string, delta: number) => { const order = [...current.order]; const index = order.indexOf(slug); const target = index + delta; if (index < 0 || target < 0 || target >= order.length) return; [order[index], order[target]] = [order[target], order[index]]; set({ order }); };
  const featuredLabel = current.featuredSlug ? bySlug.get(current.featuredSlug)?.title ?? current.featuredSlug : "";

  return <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3" data-blog-listing-articles>
    <div className="flex items-start justify-between gap-2">
      <div><p className="text-xs font-bold text-slate-800">Blog posts (from All Blog Posts)</p><p className="mt-0.5 text-[11px] text-slate-600">Published articles appear here and on /collections/blog automatically, newest first. Edit article content in the Visual Blog Designer.</p></div>
      <button type="button" onClick={() => setReload((value) => value + 1)} aria-label="Reload published articles" title="Reload" className={small}><RefreshCw size={13} /></button>
    </div>
    <div className="flex flex-wrap gap-2 text-[11px]"><Link href="/admin/dashboard/blogs/new" target="_blank" className="rounded-lg bg-emerald-700 px-2.5 py-1.5 font-semibold text-white">Create Blog Post</Link><Link href="/admin/dashboard/blogs" target="_blank" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700">All Blog Posts</Link>{legacyRemaining > 0 && <Link href="/admin/dashboard/blogs/import" target="_blank" className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-900">{legacyRemaining} original article(s) not yet imported</Link>}</div>
    <p className="rounded-lg bg-white px-3 py-2 text-[11px] text-slate-600">Featured card: <strong>{featuredLabel || "article setting (Page Settings › Featured)"}</strong>{current.featuredSlug && <button type="button" onClick={() => set({ featuredSlug: "" })} className="ml-2 font-semibold text-emerald-800 underline">Use article setting</button>}</p>
    {pinned.length > 0 && <div className="space-y-1"><p className="text-[11px] font-semibold text-slate-700">Pinned order (used when “Article order” is set to pinned first)</p>{pinned.map((slug, index) => <div key={slug} className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 text-xs"><span className="w-5 text-slate-400">{index + 1}.</span><span className="min-w-0 flex-1 truncate font-semibold">{bySlug.get(slug)?.title}</span><button type="button" aria-label={`Move ${bySlug.get(slug)?.title} up`} disabled={!index} onClick={() => move(slug, -1)} className={small}><ArrowUp size={12} /></button><button type="button" aria-label={`Move ${bySlug.get(slug)?.title} down`} disabled={index === pinned.length - 1} onClick={() => move(slug, 1)} className={small}><ArrowDown size={12} /></button></div>)}</div>}
    <label className="relative block"><span className="sr-only">Search published articles</span><Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" /><input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search published articles" className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2 text-xs outline-none focus:border-emerald-600" /></label>
    {problem && <p role="alert" className="text-[11px] text-rose-700">{problem}</p>}
    {!articles && !problem && <p className="text-[11px] text-slate-500">Loading published articles…</p>}
    {articles && articles.length === 0 && <p className="rounded-lg bg-white p-3 text-[11px] text-slate-600">No published Blog articles yet. Publish an article and it appears here automatically.</p>}
    <ul className="max-h-80 space-y-1.5 overflow-y-auto">{shown.map((article) => { const isPinned = current.order.includes(article.slug); const isFeatured = current.featuredSlug ? current.featuredSlug === article.slug : article.featured; return <li key={article.id} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1.5">
      <div className="relative size-9 shrink-0 overflow-hidden rounded-md bg-slate-100">{article.coverImg && <OptionalImage src={article.coverImg} alt="" fill sizes="36px" className="object-cover" />}</div>
      <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-slate-900">{article.title}</p><p className="truncate text-[10px] text-slate-500">{[article.category, article.author, article.publishedAt ? new Date(article.publishedAt).toLocaleDateString() : ""].filter(Boolean).join(" · ")}</p></div>
      <button type="button" aria-pressed={isFeatured} aria-label={`Feature ${article.title} on the listing`} title="Featured card" onClick={() => set({ featuredSlug: current.featuredSlug === article.slug ? "" : article.slug })} className={`${small} ${isFeatured ? "border-amber-300 text-amber-500" : ""}`}><Star size={13} className={isFeatured ? "fill-amber-400" : ""} /></button>
      <button type="button" aria-pressed={isPinned} aria-label={`${isPinned ? "Unpin" : "Pin"} ${article.title}`} title={isPinned ? "Unpin" : "Pin to the listing order"} onClick={() => togglePin(article.slug)} className={small}>{isPinned ? <PinOff size={13} /> : <Pin size={13} />}</button>
      <Link href={`/admin/dashboard/blogs/${article.id}`} target="_blank" aria-label={`Open ${article.title} in the Visual Blog Designer`} title="Open in Visual Blog Designer" className={small}><PenSquare size={13} /></Link>
      <a href={`/collections/blog/${article.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`View ${article.title}`} title="View article" className={small}><ExternalLink size={13} /></a>
    </li>; })}</ul>
  </div>;
}
