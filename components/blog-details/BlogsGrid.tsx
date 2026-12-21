"use client";

import type { HTMLAttributes } from "react";
import { useEffect, useRef, useState } from "react";
import OptionalImage from "@/components/ui/OptionalImage";
import { Button } from "@/components/ui/Button";
import { BLOG_POSTS, blogPostHref, tagsForPost, type BlogPost } from "@/lib/blogPosts";
import { BlogListingEmpty, BlogListingFilters, BlogListingPagination, type BlogListingInfo } from "@/components/blog-details/BlogListingControls";

// ── Blog data ─────────────────────────────────────────────────────────────────
// Every post is one row of `posts` (CMS-editable; the default rows are BLOG_POSTS from
// @/lib/blogPosts). The listing derives its cards from the rows exactly as before:
//   • featured hero card = the first non-archived post with `featured: true`
//   • grid cards        = every other non-archived post, in order
//   • each card links to /collections/blog/{slug}; an empty slug renders the card without a link.
// The extra row fields (tags, seoTitle, seoDescription, body) are read by the article page.
// The legacy <BlogsGrid blogs={…} featuredBlog={…} /> props still override the derived cards.

/** One article section on the post page. `text` paragraphs are separated by a blank line. */
export type BlogPostSection = { heading: string; text: string; image: string };

/** One editable blog post (BlogPost fields + tags, SEO overrides, archive flag and article body). */
export type BlogPostRow = Omit<BlogPost, "featured"> & {
  featured: boolean;
  /** Sidebar tag pills (default: tagsForPost(post)). */
  tags: string[];
  /** "" = use the post title / subtitle. */
  seoTitle: string;
  seoDescription: string;
  /** Archived posts are hidden from the listing (and their article page returns 404). */
  archived: boolean;
  /** Independent articles use no sample card-image fallbacks. */
  customArticle?: boolean;
  /** [] = the original built-in article. */
  body: BlogPostSection[];
};

export const DEFAULT_CONTENT = {
  posts: BLOG_POSTS.map(
    (post): BlogPostRow => ({
      slug: post.slug,
      title: post.title,
      subtitle: post.subtitle,
      category: post.category,
      author: post.author,
      authorImg: post.authorImg,
      date: post.date,
      readTime: post.readTime,
      views: post.views,
      coverImg: post.coverImg,
      featured: post.featured ?? false,
      tags: tagsForPost(post),
      seoTitle: "",
      seoDescription: "",
      archived: false,
      body: [],
    }),
  ),
  heading: "Our Latest",
  headingAccent: "Blogs",
  description:
    "Together, we strengthen international connections and expand opportunities by combining global expertise with local insights.",
  /** Cards shown before "More Articles" is clicked. */
  desktopInitialCount: 8,
  mobileInitialCount: 4,
  moreArticlesLabel: "More Articles",
  showLessLabel: "Show Less",
};

// ── Easing tokens ─────────────────────────────────────────────────────────────
const SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)"; // slight overshoot → premium feel
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";  // smooth deceleration

interface BlogCardItem {
  id: number;
  category: string;
  title: string;
  author: string;
  authorImg: string;
  date: string;
  coverImg: string;
  /** "" = card without a link. */
  href: string;
  /** Original design images (by row index), used when coverImg / authorImg is empty or invalid. */
  coverFallback?: string;
  authorImgFallback?: string;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** `<a href>` when there is a destination, otherwise the same element as a `<div>` (no navigation). */
function CardShell({ href, ...props }: { href: string } & HTMLAttributes<HTMLElement>) {
  return href ? <a href={href} {...props} /> : <div {...props} />;
}

type FeaturedCard = Omit<BlogCardItem, "id">;

/** Featured card + grid cards derived from the post rows (archived rows skipped). */
type CardDisplay = { hideCategory?: boolean; hideAuthor?: boolean; hideDate?: boolean };
function cardsFromPosts(posts: BlogPostRow[], display: CardDisplay = {}): { featured: FeaturedCard | null; cards: BlogCardItem[] } {
  const visible = (Array.isArray(posts) ? posts : [])
    .map((post, index) => ({ post, index }))
    .filter(({ post }) => post && !post.archived);
  const toCard = ({ post, index }: { post: BlogPostRow; index: number }): FeaturedCard => {
    const slug = text(post.slug).trim();
    return {
      href: slug ? blogPostHref(slug) : "",
      category: display.hideCategory ? "" : text(post.category),
      title: text(post.title),
      author: display.hideAuthor ? "" : text(post.author),
      authorImg: post.authorImg,
      date: display.hideDate ? "" : text(post.date),
      coverImg: post.coverImg,
      coverFallback: post.customArticle ? undefined : BLOG_POSTS[index]?.coverImg,
      authorImgFallback: post.customArticle ? undefined : BLOG_POSTS[index]?.authorImg,
    };
  };
  const featuredEntry = visible.find(({ post }) => post.featured === true);
  return {
    featured: featuredEntry ? toCard(featuredEntry) : null,
    cards: visible.filter((entry) => entry !== featuredEntry).map((entry, i) => ({ id: i + 1, ...toCard(entry) })),
  };
}

interface BlogCardProps {
  blog: BlogCardItem;
  index: number;
  visible: boolean;
}

// ── BlogCard (grid) ───────────────────────────────────────────────────────────
function BlogCard({ blog, index, visible }: BlogCardProps) {
  const [hovered, setHovered] = useState(false);
  const enterDelay = (index % 4) * 60;

  // All transforms live in one place — no CSS/inline conflict
  const cardTransform = !visible
    ? "translateY(24px)"
    : hovered
    ? "translateY(-8px)"
    : "translateY(0px)";

  const cardTransition = !visible
    ? `opacity 0.55s ease ${enterDelay}ms, transform 0.55s ${EASE_OUT} ${enterDelay}ms`
    : hovered
    ? `transform 0.45s ${SPRING}, box-shadow 0.45s ${EASE_OUT}, border-color 0.3s ease`
    : `transform 0.5s ${EASE_OUT}, box-shadow 0.5s ${EASE_OUT}, border-color 0.3s ease`;

  return (
    <CardShell
      href={blog.href}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    
      className="bg-white rounded-xl p-3 flex flex-col gap-0 
      overflow-hidden cursor-pointer"
      style={{
        opacity: visible ? 1 : 0,
        transform: cardTransform,
        transition: cardTransition,
        willChange: "transform, box-shadow",
        border: hovered ? "1.5px solid rgba(75,107,251,0.2)" : "1.5px solid #e8e8ea",
        boxShadow: hovered
          ? "0 24px 56px -8px rgba(75,107,251,0.2), 0 8px 24px -4px rgba(0,0,0,0.07)"
          : "0 1px 4px rgba(0,0,0,0.04)",
      }}
    >
      {/* Cover image wrapper — zooms on hover */}
      <div className="relative w-full aspect-[3/2] rounded-sm overflow-hidden shrink-0">
        <OptionalImage
          src={blog.coverImg}
          fallback={blog.coverFallback}
          alt={blog.title}
          fill
          className="object-cover"
          style={{
            transform: hovered ? "scale(1.07)" : "scale(1)",
            transition: `transform 0.65s ${EASE_OUT}`,
          }}
          sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 25vw"
        />
        {/* Blue gradient shimmer on hover */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(to top, rgba(75,107,251,0.14), transparent)",
            opacity: hovered ? 1 : 0,
            transition: `opacity 0.4s ${EASE_OUT}`,
            borderRadius: "11px 11px 0 0",
          }}
        />
      </div>

      {/* Content */}
      <div className="flex flex-col gap-2 p-2.5">
        {/* Heading block */}
        <div className="flex flex-col gap-2">
          {/* Badge */}
          {blog.category && (
          <span
            className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md w-fit"
            style={{
              backgroundColor: hovered ? "rgba(75,107,251,0.1)" : "rgba(75,107,251,0.05)",
              transition: `background-color 0.3s ease`,
            }}
          >
            <span
              className="text-[#4b6bfb] text-[11px] font-medium leading-3 whitespace-nowrap"
            >
              {blog.category}
            </span>
          </span>
          )}

          {/* Title */}
          <h3
            className="text-[15px] font-semibold leading-tight m-0"
            style={{
              fontFamily: "'Inter', sans-serif",
              fontSize: "16px",
              fontWeight: 700,
              lineHeight: 1.3,
              letterSpacing: "-0.3px",
              color: hovered ? "#4b6bfb" : "#000000",
              transition: `color 0.3s ease`,
            }}
          >
            {blog.title}
          </h3>
        </div>

        {/* Divider */}
        <div
          style={{
            height: "1px",
            backgroundColor: hovered ? "rgba(75,107,251,0.15)" : "#f0f0f2",
            transition: `background-color 0.3s ease`,
          }}
        />

        {/* Short Info */}
        <div className="flex items-center gap-2">
          {blog.author && (
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <div
              className="relative w-5 h-5 rounded-full overflow-hidden shrink-0"
              style={{
                outline: hovered ? "2px solid rgba(75,107,251,0.25)" : "2px solid transparent",
                outlineOffset: "1px",
                transition: `outline-color 0.3s ease`,
              }}
            >
              <OptionalImage src={blog.authorImg} fallback={blog.authorImgFallback} alt={blog.author} fill className="object-cover" sizes="36px" />
            </div>
            <span
              className="text-[#97989f] text-[9px] max-sm:text-[11px] max-sm:leading-4 font-medium leading-3 truncate"
            >
              {blog.author}
            </span>
          </div>
          )}
          {blog.date && (
          <span
            className="text-[#b0b1b8] text-[8px] font-normal leading-3 whitespace-nowrap shrink-0"
            style={{ fontFamily: "'Work Sans', sans-serif" }}
          >
            {blog.date}
          </span>
          )}
        </div>
      </div>
    </CardShell>
  );
}

// ── BlogCardMobile (stacked, full-width) ──────────────────────────────────────
function BlogCardMobile({ blog, index, visible }: BlogCardProps) {
  const [hovered, setHovered] = useState(false);
  const enterDelay = index * 60;

  const cardTransform = !visible
    ? "translateY(24px)"
    : hovered
    ? "translateY(-5px)"
    : "translateY(0px)";

  const cardTransition = !visible
    ? `opacity 0.55s ease ${enterDelay}ms, transform 0.55s ${EASE_OUT} ${enterDelay}ms`
    : hovered
    ? `transform 0.45s ${SPRING}, box-shadow 0.45s ${EASE_OUT}`
    : `transform 0.5s ${EASE_OUT}, box-shadow 0.5s ${EASE_OUT}`;

  return (
    <CardShell
      href={blog.href}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="rounded-xl flex flex-col gap-0 overflow-hidden cursor-pointer"
      style={{
        opacity: visible ? 1 : 0,
        transform: cardTransform,
        transition: cardTransition,
        willChange: "transform, box-shadow",
        backgroundColor: "white",
        boxShadow: hovered
          ? "0 16px 44px -8px rgba(75,107,251,0.18), 0 4px 16px -4px rgba(0,0,0,0.06)"
          : "0 1px 4px rgba(0,0,0,0.04)",
      }}
    >
      {/* Cover image */}
      <div className="relative w-full aspect-[3/2] overflow-hidden shrink-0" style={{ borderRadius: "11px 11px 0 0" }}>
        <OptionalImage
          src={blog.coverImg}
          fallback={blog.coverFallback}
          alt={blog.title}
          fill
          className="object-cover"
          style={{
            transform: hovered ? "scale(1.06)" : "scale(1)",
            transition: `transform 0.65s ${EASE_OUT}`,
          }}
          sizes="(max-width: 767px) calc(100vw - 40px), 100vw"
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(to top, rgba(75,107,251,0.12), transparent)",
            opacity: hovered ? 1 : 0,
            transition: `opacity 0.4s ${EASE_OUT}`,
          }}
        />
      </div>

      {/* Content */}
      <div className="flex flex-col gap-3 p-4">
        {blog.category && (
        <span
          className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md w-fit"
          style={{
            backgroundColor: hovered ? "rgba(75,107,251,0.1)" : "rgba(75,107,251,0.05)",
            transition: `background-color 0.3s ease`,
          }}
        >
          <span
            className="text-[#4b6bfb] text-[9px] max-sm:text-[11px] max-sm:leading-4 font-medium leading-3 whitespace-nowrap"
            style={{ fontFamily: "'Work Sans', sans-serif" }}
          >
            {blog.category}
          </span>
        </span>
        )}

        <h3
          className="text-[20px] font-semibold leading-7 m-0"
          style={{
            fontFamily: "'Work Sans', sans-serif",
            color: hovered ? "#4b6bfb" : "#181a2a",
            transition: `color 0.3s ease`,
          }}
        >
          {blog.title}
        </h3>

        <div
          style={{
            height: "1px",
            backgroundColor: hovered ? "rgba(75,107,251,0.15)" : "#f0f0f2",
            transition: `background-color 0.3s ease`,
          }}
        />

        <div className="flex items-center justify-between">
          {blog.author && (
          <div className="flex items-center gap-3">
            <div
              className="relative w-9 h-9 rounded-full overflow-hidden shrink-0"
              style={{
                outline: hovered ? "2px solid rgba(75,107,251,0.25)" : "2px solid transparent",
                outlineOffset: "1px",
                transition: `outline-color 0.3s ease`,
              }}
            >
              <OptionalImage src={blog.authorImg} fallback={blog.authorImgFallback} alt={blog.author} fill className="object-cover" sizes="36px" />
            </div>
            <span
              className="text-[#97989f] text-[14px] font-medium leading-6 whitespace-nowrap"
              style={{ fontFamily: "'Work Sans', sans-serif" }}
            >
              {blog.author}
            </span>
          </div>
          )}
          {blog.date && (
          <span
            className="text-[#b0b1b8] text-[12px] font-medium leading-4 whitespace-nowrap"
            style={{ fontFamily: "'Work Sans', sans-serif" }}
          >
            {blog.date}
          </span>
          )}
        </div>
      </div>
    </CardShell>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
interface BlogsGridProps {
  posts?: BlogPostRow[];
  /** Legacy override of the cards derived from `posts`. */
  blogs?: BlogCardItem[];
  /** Legacy override of the featured card derived from `posts`. */
  featuredBlog?: FeaturedCard;
  heading?: string;
  headingAccent?: string;
  description?: string;
  desktopInitialCount?: number;
  mobileInitialCount?: number;
  moreArticlesLabel?: string;
  showLessLabel?: string;
  /** Listing Page Designer card settings (hidden metadata, desktop columns). */
  hideCategory?: boolean;
  hideAuthor?: boolean;
  hideDate?: boolean;
  cardColumns?: string;
  /** Public listing: search, filters, result count and crawlable pagination (set by the listing route). */
  listing?: BlogListingInfo;
}

/** Desktop rows: 4 + 4 + 3 cards (original layout), then further rows of 4 for extra posts. */
function desktopRows<T>(list: T[], columns = "4"): { items: T[]; className: string }[] {
  const rows: { items: T[]; className: string }[] = [];
  const base = columns === "2" ? "grid grid-cols-1 sm:grid-cols-2" : columns === "3" ? "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3" : "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4";
  if (columns === "2" || columns === "3") {
    const size = Number(columns) * 2;
    for (let start = 0; start < list.length; start += size) rows.push({ items: list.slice(start, start + size), className: `${base} gap-5` });
    return rows;
  }
  rows.push({ items: list.slice(0, 4), className: `${base} gap-4` });
  rows.push({ items: list.slice(4, 8), className: `${base} gap-4` });
  if (list.length > 8) rows.push({ items: list.slice(8, 11), className: `${base} gap-5` });
  for (let start = 11; start < list.length; start += 4) {
    rows.push({ items: list.slice(start, start + 4), className: `${base} gap-5` });
  }
  return rows;
}

export default function BlogsGrid({
  posts = DEFAULT_CONTENT.posts,
  blogs: blogsProp,
  featuredBlog: featuredBlogProp,
  heading = DEFAULT_CONTENT.heading,
  headingAccent = DEFAULT_CONTENT.headingAccent,
  description = DEFAULT_CONTENT.description,
  desktopInitialCount = DEFAULT_CONTENT.desktopInitialCount,
  mobileInitialCount = DEFAULT_CONTENT.mobileInitialCount,
  moreArticlesLabel = DEFAULT_CONTENT.moreArticlesLabel,
  showLessLabel = DEFAULT_CONTENT.showLessLabel,
  hideCategory = false,
  hideAuthor = false,
  hideDate = false,
  cardColumns = "4",
  listing,
}: BlogsGridProps = {}) {
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const derived = cardsFromPosts(posts, { hideCategory, hideAuthor, hideDate });
  const blogs = blogsProp ?? derived.cards;
  const featuredBlog = featuredBlogProp ?? derived.featured;
  const desktopCount = Number.isFinite(desktopInitialCount) ? Math.max(0, desktopInitialCount) : DEFAULT_CONTENT.desktopInitialCount;
  const mobileCount = Number.isFinite(mobileInitialCount) ? Math.max(0, mobileInitialCount) : DEFAULT_CONTENT.mobileInitialCount;

  // Scroll-in observer
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -60px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Keep the initial grid compact, then reveal the remaining cards on demand.
  const desktopLimitedBlogs = showAll ? blogs : blogs.slice(0, desktopCount);
  const mobileLimitedBlogs = showAll ? blogs : blogs.slice(0, mobileCount);

  return (
    <section
      ref={sectionRef}
      className="w-full bg-brand-sky/20 px-5 md:px-10 lg:px-20 py-12 md:py-16 lg:py-20"
    >
      {/* ── Section heading ──────────────────────────────────────────── */}
      <div
        className="flex flex-col gap-2 mb-8 md:mb-10"
        style={{
          opacity: visible ? 1 : 0,
          transform: visible ? "translateY(0)" : "translateY(20px)",
        transition: "opacity 0.6s ease 0.05s, transform 0.6s cubic-bezier(0.22,1,0.36,1) 0.05s",
        }}
      >
        <h2
          className="text-4xl  md:text-[48px] font-extrabold leading-none m-0 not-italic"
          style={{ fontFamily: "'Inter', sans-serif", color: "#1e1e1e" }}
        >
          {heading}{" "}
          <span style={{ color: "#00923f" }}>{headingAccent}</span>
        </h2>
        <p
          className="text-[14px] md:text-[16px] font-normal leading-normal m-0"
          style={{
            fontFamily: "'DM Sans', sans-serif",
            color: "rgba(11,11,11,0.6)",
            letterSpacing: "-0.2px",
          }}
        >
          {description}
        </p>
      </div>

      {listing && <BlogListingFilters info={listing} />}
      {listing && !featuredBlog && blogs.length === 0 && <BlogListingEmpty info={listing} />}

      {/* ── DESKTOP layout (md+) ──────────────────────────────────────── */}
      <div className="hidden md:flex flex-col gap-11">
        {/* Featured hero card */}
        {featuredBlog && (
        <CardShell
          href={featuredBlog.href}
          className="group relative w-full h-[640px] rounded-xl overflow-hidden flex
           flex-col justify-end p-10 cursor-pointer
                     hover:-translate-y-1 hover:shadow-[0_32px_72px_-12px_rgba(20,22,36,0.35)]"
          style={{
            opacity: visible ? 1 : 0,
            transform: visible ? "translateY(0)" : "translateY(24px)",
            transition: `opacity 0.6s ease 0.1s,
                         transform 0.6s cubic-bezier(0.22,1,0.36,1) 0.1s,
                         box-shadow 0.4s cubic-bezier(0.22,1,0.36,1)`,
            willChange: "transform, box-shadow",
          }}
        >
          {/* Background image — zooms on hover */}
          <OptionalImage
            src={featuredBlog.coverImg}
            fallback={featuredBlog.coverFallback}
            alt={featuredBlog.title}
            fill
            className="object-cover transition-transform duration-700 
            ease-[cubic-bezier(0.22,1,0.36,1)]
                       group-hover:scale-[1.04]"
            sizes="(max-width: 767px) calc(100vw - 40px), (max-width: 1023px) calc(100vw - 80px), calc(100vw - 160px)"
          />
          {/* Base overlay */}
          <div className="absolute inset-0 bg-[rgba(20,22,36,0.4)] rounded-xl
                         group-hover:bg-[rgba(20,22,36,0.5)] transition-colors 
                         duration-500" />
          {/* Bottom gradient — always present, deepens on hover */}
          <div className="absolute inset-0 bg-linear-to-t from-[rgba(10,12,24,0.75)]
           via-transparent to-transparent
            opacity-80 group-hover:opacity-100 transition-opacity
            duration-500 rounded-xl" />

          {/* Content */}
          <div className="relative flex flex-col gap-6 w-full">
            {/* Heading block */}
            <div className="flex flex-col gap-4">
              {/* Badge */}
              {featuredBlog.category && (
              <span className="inline-flex items-center justify-center px-2.5 py-1
               rounded-md bg-[#4b6bfb] w-fit">
                <span
                  className="text-white text-[14px] font-medium leading-5 whitespace-nowrap"
                  style={{ fontFamily: "'Work Sans', sans-serif" }}
                >
                  {featuredBlog.category}
                </span>
              </span>
              )}

              {/* Title */}
              <h2
                className="text-white text-[36px] font-semibold leading-10 m-0 
                max-w-180"
                style={{ fontFamily: "'Work Sans', sans-serif" }}
              >
                {featuredBlog.title}
              </h2>
            </div>

            {/* Short info */}
            <div className="flex items-center gap-5">
              {featuredBlog.author && (
              <div className="flex items-center gap-3">
                <div className="relative w-9 h-9 rounded-full overflow-hidden shrink-0">
                  <OptionalImage
                    src={featuredBlog.authorImg}
                    fallback={featuredBlog.authorImgFallback}
                    alt={featuredBlog.author}
                    fill
                    className="object-cover"
                    sizes="36px"
                  />
                </div>
                <span
                  className="text-white text-[16px] font-medium leading-6 whitespace-nowrap"
                  style={{ fontFamily: "'Work Sans', sans-serif" }}
                >
                  {featuredBlog.author}
                </span>
              </div>
              )}
              {featuredBlog.date && (
              <span
                className="text-white text-[16px] font-normal leading-6 whitespace-nowrap"
                style={{ fontFamily: "'Work Sans', sans-serif" }}
              >
                {featuredBlog.date}
              </span>
              )}
            </div>
          </div>
        </CardShell>
        )}

        {/* Blog card rows — 4 per row */}
        <div className="flex flex-col gap-5">
          {/* Rows: blogs 0–3, 4–7, 8–10 (3 cards, last column empty), then rows of 4 for any extra posts */}
          {desktopRows(desktopLimitedBlogs, cardColumns).map((row, rowIndex) => (
            <div key={rowIndex} className={row.className}>
              {row.items.map((blog, i) => (
                <BlogCard key={blog.id} blog={blog} index={i} visible={visible} />
              ))}
            </div>
          ))}
        </div>

        {/* More Articles button */}
        {blogs.length > desktopCount && (
          <div
            className="flex justify-center"
            style={{
              opacity: visible ? 1 : 0,
              transition: "opacity 0.6s ease 0.5s",
            }}
          >
            <Button
              onClick={() => setShowAll((value) => !value)}
              variant="outline"
              size="bare"
              shape="lg"
              className="gap-3 border border-[rgba(105,106,117,0.3)] px-6 py-3 text-base leading-6
                text-[#696a75] hover:border-[#4b6bfb] hover:bg-[rgba(75,107,251,0.04)]
                hover:text-[#4b6bfb] hover:shadow-[0_4px_16px_rgba(75,107,251,0.1)]
                active:scale-[0.98]"
              style={{ fontFamily: "'Work Sans', sans-serif" }}
            >
              {showAll ? showLessLabel : moreArticlesLabel}
            </Button>
          </div>
        )}
      </div>

      {/* ── MOBILE layout (< md) ──────────────────────────────────────── */}
      <div className="flex flex-col gap-6 md:hidden">
        {/* Mobile featured card */}
        {featuredBlog && (
        <CardShell
          href={featuredBlog.href}
          className="group relative w-full h-[460px] rounded-2xl 
          overflow-hidden flex flex-col justify-end p-5 cursor-pointer
         active:scale-[0.99] hover:shadow-[0_20px_48px_-8px_rgba(20,22,36,0.3)]"
          style={{
            opacity: visible ? 1 : 0,
            transform: visible ? "translateY(0)" : "translateY(24px)",
            transition: `opacity 0.6s ease 0.1s,
                         transform 0.6s cubic-bezier(0.22,1,0.36,1) 0.1s,
                         box-shadow 0.4s cubic-bezier(0.22,1,0.36,1)`,
            willChange: "transform, box-shadow",
          }}
        >
          {/* Background image — zooms on hover */}
          <OptionalImage
            src={featuredBlog.coverImg}
            fallback={featuredBlog.coverFallback}
            alt={featuredBlog.title}
            fill
            className="object-cover transition-transform duration-700
             ease-[cubic-bezier(0.22,1,0.36,1)]
                       group-hover:scale-[1.04]"
            sizes="(max-width: 767px) calc(100vw - 40px), (max-width: 1023px) calc(100vw - 80px), calc(100vw - 160px)"
          />
          {/* Base overlay */}
          <div className="absolute inset-0 bg-[rgba(20,22,36,0.4)] rounded-2xl
                         group-hover:bg-[rgba(20,22,36,0.5)] transition-colors duration-500" />
          {/* Bottom gradient */}
          <div className="absolute inset-0 bg-linear-to-t from-[rgba(10,12,24,0.75)] via-transparent to-transparent
                         opacity-80 group-hover:opacity-100 transition-opacity duration-500 rounded-2xl" />

          {/* Content */}
          <div className="relative flex flex-col gap-3">
            {/* Badge */}
            {featuredBlog.category && (
            <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md
             bg-[#4b6bfb] w-fit">
              <span
                className="text-white text-[14px] font-medium leading-5 whitespace-nowrap"
                style={{ fontFamily: "'Work Sans', sans-serif" }}
              >
                {featuredBlog.category}
              </span>
            </span>
            )}

            {/* Title */}
            <h2
              className="text-white text-[28px] font-semibold leading-[1.15] m-0"
              style={{ fontFamily: "'Work Sans', sans-serif" }}
            >
              {featuredBlog.title}
            </h2>

            {/* Short info */}
            <div className="flex items-center gap-4">
              {featuredBlog.author && (
              <div className="flex items-center gap-3">
                <div className="relative w-9 h-9 rounded-full overflow-hidden shrink-0">
                  <OptionalImage
                    src={featuredBlog.authorImg}
                    fallback={featuredBlog.authorImgFallback}
                    alt={featuredBlog.author}
                    fill
                    className="object-cover"
                    sizes="36px"
                  />
                </div>
                <span
                  className="text-white text-[14px] font-medium leading-6 whitespace-nowrap"
                  style={{ fontFamily: "'Work Sans', sans-serif" }}
                >
                  {featuredBlog.author}
                </span>
              </div>
              )}
              {featuredBlog.date && (
              <span
                className="text-white text-[12px] font-medium leading-4 whitespace-nowrap"
                style={{ fontFamily: "'Work Sans', sans-serif" }}
              >
                {featuredBlog.date}
              </span>
              )}
            </div>
          </div>
        </CardShell>
        )}

        {/* Mobile blog card list */}
        {mobileLimitedBlogs.map((blog, i) => (
          <BlogCardMobile key={blog.id} blog={blog} index={i} visible={visible} />
        ))}

        {/* More Articles button */}
        {blogs.length > mobileCount && (
          <div className="flex justify-center mt-2">
            <Button
              onClick={() => setShowAll((value) => !value)}
              variant="outline"
              size="bare"
              shape="lg"
              className="gap-3 border border-[rgba(105,106,117,0.3)] px-6 py-3 text-base leading-6
                text-[#696a75] hover:border-[#4b6bfb] hover:bg-[rgba(75,107,251,0.04)]
                hover:text-[#4b6bfb] hover:shadow-[0_4px_16px_rgba(75,107,251,0.1)]
                active:scale-[0.98]"
              style={{ fontFamily: "'Work Sans', sans-serif" }}
            >
              {showAll ? showLessLabel : moreArticlesLabel}
            </Button>
          </div>
        )}
      </div>
      {listing && <BlogListingPagination info={listing} />}
    </section>
  );
}
