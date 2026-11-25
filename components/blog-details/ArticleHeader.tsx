/**
 * Frame parts of the professional Blog article page: compact banner, article header (breadcrumb, category, title,
 * summary, author and date metadata, featured image), table of contents, author profile card and consultation CTA.
 * Presentation only; every value comes from the article record or its page settings.
 */
import OptionalImage from "@/components/ui/OptionalImage";
import { CalendarDays, ChevronRight, Clock, RefreshCw, UserRound } from "lucide-react";
import { Fragment } from "react";
import { T } from "@/components/blog-details/ArticleBlocks";
import { formatPublicDate } from "@/lib/cms/blogs/dates";

/** The banner is full-bleed on the public page (100vw). In the Page Builder it sits in the centre preview, which is narrower. */
export const EDITOR_BANNER_SIZES = "(min-width: 1280px) 60vw, 100vw";

export function ArticleBanner({ title, subtitle, image, sizes = "100vw" }: { title: string; subtitle: string; image: string; sizes?: string }) {
  return <section className="relative overflow-hidden bg-emerald-950 text-white" aria-label="Page banner">
    {image && <OptionalImage src={image} alt="" fill className="object-cover opacity-30" sizes={sizes} priority />}
    {/* Top padding clears the fixed global navigation, which overlays the top of the page. */}
  <div className="relative mx-auto max-w-[1280px] px-4 pb-12 pt-28 sm:px-8 sm:pb-14 sm:pt-32 lg:px-10">
      <p className="text-sm font-semibold uppercase tracking-[.18em] text-emerald-200">{title}</p>
      {subtitle && <p className="mt-2 text-lg text-white/85">{subtitle}</p>}
    </div>
  </section>;
}

export type Crumb = { label: string; href?: string };

/** ISO dates (YYYY-MM-DD) read as "15 November 2026"; other text is shown as entered. */
export const formatArticleDate = (value: string) => formatPublicDate(value);

export function ArticleHeader({ title, subtitle, category, author, designation, date, updated, readTime, coverImage, coverAlt, caption, crumbs }: {
  title: string; subtitle: string; category: string; author: string; designation: string; date: string; updated: string; readTime: number;
  coverImage: string; coverAlt: string; caption: string; crumbs: Crumb[];
}) {
  return <header className="mx-auto max-w-[1280px] px-4 pt-8 sm:px-8 lg:px-10">
    {crumbs.length > 0 && <nav aria-label="Breadcrumb" className="text-sm text-slate-500"><ol className="flex flex-wrap items-center gap-1.5">{crumbs.map((crumb, n) => <li key={n} className="flex items-center gap-1.5">{n > 0 && <ChevronRight size={14} aria-hidden className="text-slate-400" />}{crumb.href ? <a href={crumb.href} className="hover:text-emerald-800 hover:underline">{crumb.label}</a> : <span aria-current="page" className="line-clamp-1 text-slate-700">{crumb.label}</span>}</li>)}</ol></nav>}
    <div className="mt-8 max-w-3xl">
      {category && <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-800">{category}</span>}
      <h1 className="mt-4 text-[1.75rem] font-bold leading-[1.15] tracking-tight text-slate-900 sm:text-4xl lg:text-[2.5rem]">{title}</h1>
      {subtitle && <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">{subtitle}</p>}
      {/* Metadata: each item has an icon and a separator, so the values never run together. */}
      <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-200 pt-5 text-sm text-slate-600">
        {[
          author && <span key="author" className="inline-flex items-center gap-2 font-semibold text-slate-900"><UserRound size={15} aria-hidden className="text-slate-400" />{author}{designation && <span className="font-normal text-slate-500">, {designation}</span>}</span>,
          date && <span key="date" className="inline-flex items-center gap-1.5"><CalendarDays size={15} aria-hidden className="text-slate-400" /><time>{date}</time></span>,
          readTime > 0 && <span key="read" className="inline-flex items-center gap-1.5"><Clock size={15} aria-hidden className="text-slate-400" />{readTime} min read</span>,
          updated && <span key="updated" className="inline-flex items-center gap-1.5 text-slate-500"><RefreshCw size={14} aria-hidden className="text-slate-400" />Updated <time dateTime={updated}>{formatArticleDate(updated)}</time></span>,
        ].filter(Boolean).map((item, n) => <Fragment key={n}>{n > 0 && <span aria-hidden className="text-slate-300">•</span>}{item}</Fragment>)}
      </div>
    </div>
    {coverImage && <figure className="mx-auto mt-10 max-w-[960px]">
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl bg-slate-100 sm:aspect-[21/9]"><OptionalImage src={coverImage} alt={coverAlt || title} fill className="object-cover" sizes="(max-width: 640px) calc(100vw - 32px), (max-width: 1024px) calc(100vw - 64px), 960px" loading="eager" /></div>
      {caption && <figcaption className="mt-3 text-center text-sm text-slate-500">{caption}</figcaption>}
    </figure>}
  </header>;
}

/** Table of contents: one element. Collapsible on small screens, always open in the sidebar on large screens. */
export function ArticleToc({ items, title = "In this article" }: { items: Array<{ id: string; label: string }>; title?: string }) {
  if (!items.length) return null;
  return <details open className="group text-sm">
    <summary className="flex cursor-pointer list-none items-center justify-between pb-3 text-xs font-bold uppercase tracking-[.14em] text-slate-500 lg:pointer-events-none lg:cursor-default">{title}<ChevronRight size={16} aria-hidden className="text-emerald-700 transition group-open:rotate-90 lg:hidden" /></summary>
    <nav aria-label="Table of contents"><ol className="space-y-2.5 border-l border-slate-200">{items.map((item) => <li key={item.id}><a href={`#${item.id}`} className="-ml-px block border-l-2 border-transparent py-0.5 pl-4 leading-snug text-slate-600 transition hover:border-emerald-600 hover:text-emerald-800">{item.label}</a></li>)}</ol></nav>
  </details>;
}

export function ArticleAuthor({ name, designation, bio, photo, slug }: { name: string; designation: string; bio: string; photo: string; slug?: string }) {
  if (!name) return null;
  return <aside aria-label="About the author" className={`${T.card} flex gap-5 p-6`}>
    {photo && <div className="relative size-16 shrink-0 overflow-hidden rounded-full bg-slate-200"><OptionalImage src={photo} alt={name} fill className="object-cover" sizes="64px" /></div>}
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Written by</p>
      <p className="mt-1 font-bold text-slate-900">{slug ? <a href={`/collections/blog/author/${slug}`} className="hover:underline">{name}</a> : name}</p>
      {designation && <p className="text-sm text-emerald-800">{designation}</p>}
      {bio && <p className="mt-2 text-sm leading-6 text-slate-600">{bio}</p>}
    </div>
  </aside>;
}

/** Consultation CTA (page section): generic counselling wording; the title, text, button and link are editable. */
export function ConsultationCta({ title, text, button, url }: { title: string; text: string; button: string; url: string }) {
  return <section aria-label="Consultation" className="rounded-2xl bg-emerald-900 p-8 text-white sm:p-10">
    <h2 className="text-2xl font-bold leading-tight sm:text-3xl">{title}</h2>
    {text && <p className="mt-3 max-w-2xl leading-7 text-white/85">{text}</p>}
    {button && url && <a href={url} className="mt-6 inline-flex rounded-xl bg-white px-6 py-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">{button}</a>}
  </section>;
}
