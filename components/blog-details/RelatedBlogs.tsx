import Link from "next/link";
import OptionalImage from "@/components/ui/OptionalImage";
import { relatedPosts, blogPostHref, type BlogPost } from "@/lib/blogPosts";

/**
 * RelatedBlogs — "You May Also Like" section below the article.
 *
 * Compact cards: 3 per row on desktop, 2 on tablet, 1 on mobile (maximum card width 380px, 16:9 image, two-line
 * title, small author and date). The whole card is one link. A single related article is centred at card width,
 * not stretched. Posts come from the shared registry (`@/lib/blogPosts`) unless `posts` is given, so every card links
 * to a real `/collections/blog/[slug]` page. Pass `slug` to exclude the current post.
 *
 * Props
 * ─────────────────────────────────────────────────────────────
 * @param {string} [slug]     – slug of the post being read (excluded from the list)
 * @param {Array}  [posts]    – explicit post list override (registry otherwise)
 * @param {string} [heading]  – section heading text
 */
export default function RelatedBlogs({
  slug,
  posts,
  heading = "You May Also Like",
}: {
  slug?: string;
  posts?: BlogPost[];
  heading?: string;
}) {
  const related = (posts ?? (slug ? relatedPosts(slug, 4) : relatedPosts("", 4)))
    .map((post: BlogPost, i: number) => ({
      id: i + 1,
      category: post.category,
      title: post.title,
      author: post.author,
      authorImg: post.authorImg,
      date: post.date,
      coverImg: post.coverImg,
      href: blogPostHref(post.slug),
    }));

  if (related.length === 0) return null;
  return (
    <section aria-labelledby="related-articles-heading" className="mx-auto w-full max-w-[1200px]">
      <h2 id="related-articles-heading" className="mb-8 text-center text-[20px] font-bold uppercase leading-tight text-[#121416] sm:text-3xl" style={{ fontFamily: "'Inter', sans-serif" }}>
        {heading}
      </h2>
      <ul className="flex flex-wrap justify-center gap-6">
        {related.map((post) => (
          <li key={post.id} className="w-full sm:w-[calc(50%-12px)] lg:w-[calc(33.333%-16px)]">
            <RelatedCard {...post} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function RelatedCard({ title, category, author, authorImg, date, coverImg, href }: { title: string; category: string; author: string; authorImg?: string; date: string; coverImg: string; href: string }) {
  return (
    <article className="mx-auto h-full max-w-[380px]">
      <Link href={href} aria-label={`Read: ${title}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition duration-300 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-emerald-600 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-100">
          <OptionalImage src={coverImg} alt="" fill className="object-cover transition duration-500 group-hover:scale-[1.03] motion-reduce:transition-none" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 380px" />
        </div>
        <div className="flex flex-1 flex-col gap-3 p-5">
          <span className="w-fit rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-800">{category}</span>
          {/* Two-line title; the minimum height keeps every card the same height. */}
          <h3 className="line-clamp-2 min-h-[2.8em] text-base font-semibold leading-snug text-slate-900">{title}</h3>
          <div className="mt-auto flex items-center gap-2.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
            {authorImg && <div className="relative size-7 flex-none overflow-hidden rounded-full bg-slate-200"><OptionalImage src={authorImg} alt="" fill className="object-cover" sizes="28px" /></div>}
            <span className="min-w-0 flex-1 truncate font-medium text-slate-700">{author}</span>
            <time dateTime={date} className="shrink-0 whitespace-nowrap">{date}</time>
          </div>
        </div>
      </Link>
    </article>
  );
}
