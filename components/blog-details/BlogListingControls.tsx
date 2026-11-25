/**
 * Public Blog listing controls: search (GET form), category and tag filters, clear filters, result count,
 * empty state and crawlable pagination links (/collections/blog?page=2…). Plain links and a native form — they
 * work without JavaScript; the server applies the filters to published articles only.
 */
export type BlogListingInfo = {
  basePath: string; q: string; category: string; tag: string; page: number; totalPages: number; total: number;
  categories: string[]; tags: string[]; showFilters: boolean;
};

export function listingHref(info: Pick<BlogListingInfo, "basePath" | "q" | "category" | "tag">, change: Partial<{ q: string; category: string; tag: string; page: number }> = {}) {
  const next = { q: info.q, category: info.category, tag: info.tag, page: 1, ...change };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.category) params.set("category", next.category);
  if (next.tag) params.set("tag", next.tag);
  if (next.page > 1) params.set("page", String(next.page));
  const query = params.toString();
  return `${info.basePath}${query ? `?${query}` : ""}`;
}

const chip = (active: boolean) => `inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold transition ${active ? "border-[#00923f] bg-[#00923f] text-white" : "border-slate-200 bg-white text-slate-700 hover:border-[#00923f] hover:text-[#00923f]"}`;

export function BlogListingFilters({ info }: { info: BlogListingInfo }) {
  const filtered = Boolean(info.q || info.category || info.tag);
  if (!info.showFilters) return null;
  return <div className="mb-8 flex flex-col gap-4" data-blog-listing-filters>
    <form action={info.basePath} method="get" role="search" className="flex w-full max-w-xl gap-2">
      <label className="sr-only" htmlFor="blog-search">Search articles</label>
      <input id="blog-search" name="q" type="search" defaultValue={info.q} placeholder="Search articles" maxLength={120} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-[#00923f] focus:ring-2 focus:ring-emerald-100" />
      {info.category && <input type="hidden" name="category" value={info.category} />}
      {info.tag && <input type="hidden" name="tag" value={info.tag} />}
      <button type="submit" className="rounded-xl bg-[#00923f] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#007a35]">Search</button>
    </form>
    {info.categories.length > 0 && <nav aria-label="Blog categories" className="flex flex-wrap gap-2">
      <a href={listingHref(info, { category: "" })} className={chip(!info.category)} aria-current={!info.category ? "page" : undefined}>All</a>
      {info.categories.map((category) => <a key={category} href={listingHref(info, { category })} className={chip(info.category === category)} aria-current={info.category === category ? "page" : undefined}>{category}</a>)}
    </nav>}
    {info.tags.length > 0 && <nav aria-label="Blog tags" className="flex flex-wrap gap-1.5">
      {info.tags.map((tag) => <a key={tag} href={listingHref(info, { tag: info.tag === tag ? "" : tag })} className={`rounded-md px-2 py-1 text-[11px] font-medium ${info.tag === tag ? "bg-[#4b6bfb] text-white" : "bg-[#4b6bfb]/5 text-[#4b6bfb] hover:bg-[#4b6bfb]/10"}`} aria-current={info.tag === tag ? "page" : undefined}>#{tag}</a>)}
    </nav>}
    {filtered && <p className="text-sm text-slate-600" role="status">{info.total} {info.total === 1 ? "article" : "articles"}{info.q ? <> for “{info.q}”</> : null}{info.category ? <> in {info.category}</> : null}{info.tag ? <> tagged #{info.tag}</> : null} · <a href={listingHref({ ...info, q: "", category: "", tag: "" })} className="font-semibold text-[#00923f] underline">Clear filters</a></p>}
  </div>;
}

export function BlogListingEmpty({ info }: { info: BlogListingInfo }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center" data-blog-listing-empty>
    <p className="text-lg font-semibold text-slate-900">No articles found</p>
    <p className="mt-2 text-sm text-slate-600">Try another search term or category.</p>
    <a href={listingHref({ ...info, q: "", category: "", tag: "" })} className="mt-4 inline-flex rounded-xl bg-[#00923f] px-5 py-2.5 text-sm font-semibold text-white">Show all articles</a>
  </div>;
}

export function BlogListingPagination({ info }: { info: BlogListingInfo }) {
  if (info.totalPages <= 1) return null;
  const pages = Array.from({ length: info.totalPages }, (_, index) => index + 1).filter((page) => page === 1 || page === info.totalPages || Math.abs(page - info.page) <= 2);
  return <nav aria-label="Blog pages" className="mt-12 flex flex-wrap items-center justify-center gap-2" data-blog-listing-pagination>
    {info.page > 1 && <a rel="prev" href={listingHref(info, { page: info.page - 1 })} className={chip(false)}>← Previous</a>}
    {pages.map((page, index) => <span key={page} className="flex items-center gap-2">{index > 0 && page - pages[index - 1] > 1 && <span className="text-slate-400">…</span>}<a href={listingHref(info, { page })} aria-current={page === info.page ? "page" : undefined} className={chip(page === info.page)}>{page}</a></span>)}
    {info.page < info.totalPages && <a rel="next" href={listingHref(info, { page: info.page + 1 })} className={chip(false)}>Next →</a>}
  </nav>;
}
