/**
 * Public Blog listing composition, shared by /collections/blog and the Listing Page Designer preview:
 *   1. published Blog CMS articles (newest publication first) + original articles not taken over by a CMS record
 *      (an imported article is shown only from its record, so no card appears twice);
 *   2. listing presentation from the Listing Page Designer (manual pin order, featured override);
 *   3. visitor search / category / tag filters and crawlable pagination.
 * Article content always comes from the article records; the listing only decides presentation.
 */
import type { BlogPostRecord } from "@/lib/cms/site-pages/blog";
import { orderFeatured } from "@/lib/cms/blogs/public";

export type ListingSettings = { ordering?: unknown; articles?: unknown; pageSize?: unknown; hideFilters?: unknown };
export type ListingArticlesValue = { order: string[]; featuredSlug: string };
export const DEFAULT_PAGE_SIZE = 24;

export function listingArticlesValue(value: unknown): ListingArticlesValue {
  const record = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return {
    order: Array.isArray(record.order) ? record.order.filter((slug): slug is string => typeof slug === "string").slice(0, 200) : [],
    featuredSlug: typeof record.featuredSlug === "string" ? record.featuredSlug : "",
  };
}

export function composeListing(base: BlogPostRecord[], dedicated: BlogPostRecord[], suppressed: Iterable<string>, settings: ListingSettings = {}): BlogPostRecord[] {
  const hidden = new Set([...dedicated.map((post) => post.slug), ...suppressed]);
  let posts = [...dedicated, ...base.filter((post) => !hidden.has(post.slug))];
  const { order, featuredSlug } = listingArticlesValue(settings.articles);
  if (settings.ordering === "manual" && order.length) {
    const rank = new Map(order.map((slug, index) => [slug, index]));
    posts = posts.map((post, index) => ({ post, index })).sort((a, b) => (rank.get(a.post.slug) ?? 1e6 + a.index) - (rank.get(b.post.slug) ?? 1e6 + b.index)).map(({ post }) => post);
  }
  if (featuredSlug && posts.some((post) => post.slug === featuredSlug && !post.archived)) return posts.map((post) => ({ ...post, featured: post.slug === featuredSlug }));
  return orderFeatured(posts);
}

export type ListingQuery = { q?: string; category?: string; tag?: string; page?: string | number };
const norm = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

/** Visitor filters + pagination over the composed listing (archived rows never count). */
export function applyListingQuery(all: BlogPostRecord[], query: ListingQuery, settings: ListingSettings = {}) {
  const visible = all.filter((post) => !post.archived);
  const q = String(query.q ?? "").trim().slice(0, 120); const category = String(query.category ?? "").trim().slice(0, 120); const tag = String(query.tag ?? "").trim().slice(0, 80);
  const terms = norm(q).split(/\s+/).filter(Boolean);
  const filtered = visible.filter((post) => {
    if (category && post.category !== category) return false;
    if (tag && !post.tags.includes(tag)) return false;
    if (!terms.length) return true;
    const haystack = norm([post.title, post.subtitle, post.category, post.author, ...post.tags].join(" "));
    return terms.every((term) => haystack.includes(term));
  });
  const size = typeof settings.pageSize === "number" && settings.pageSize >= 4 && settings.pageSize <= 96 ? Math.round(settings.pageSize) : DEFAULT_PAGE_SIZE;
  // The featured card leads page 1 in addition to the page size (so the card grid keeps full rows); it is not repeated later.
  const featured = filtered.find((post) => post.featured);
  const lead = featured ? 1 : 0;
  const totalPages = Math.max(1, Math.ceil((filtered.length - lead) / size));
  const page = Math.min(totalPages, Math.max(1, Number.parseInt(String(query.page ?? "1"), 10) || 1));
  const ordered = featured ? [featured, ...filtered.filter((post) => post !== featured)] : filtered;
  const posts = ordered.slice(page === 1 ? 0 : (page - 1) * size + lead, page * size + lead).map((post) => page > 1 && post.featured ? { ...post, featured: false } : post);
  const categories = [...new Set(visible.map((post) => post.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const counts = new Map<string, number>(); for (const post of visible) for (const item of post.tags) counts.set(item, (counts.get(item) ?? 0) + 1);
  const tags = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 15).map(([name]) => name);
  return { posts, info: { q, category, tag, page, totalPages, total: filtered.length, categories, tags, showFilters: settings.hideFilters !== true } };
}
