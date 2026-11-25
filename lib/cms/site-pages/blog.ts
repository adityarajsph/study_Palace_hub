/**
 * Blog posts managed in the CMS (Website Pages › Blog › "Blog posts", component `blogs-grid`).
 * Pure helpers shared by the public article route (server) and the admin draft preview (client).
 * Until the Blog page is published, the built-in registry (lib/blogPosts.ts) is used unchanged.
 */
import { BLOG_POSTS, tagsForPost, type BlogPost } from "@/lib/blogPosts";

export type BlogBodyBlock = { caption?: string; divider?: boolean; layout?: string; decorative?: boolean; grid?: Record<string, unknown>; images?: Array<{ image: string; alt: string; caption: string; decorative?: boolean }>; panels?: Array<{ heading: string; text: string }>; fileUrl?: string; columns?: number; children?: BlogBodyBlock[]; size?: number; id?: string; anchor?: string; type?: string; heading: string; text: string; image: string; imageAlt?: string; items?: string[]; rows?: string[]; headerRow?: boolean; buttonText?: string; buttonUrl?: string; videoUrl?: string; videos?: Array<{ url: string; title: string; description: string }>; videoOptions?: { aspect: string; align: "left" | "center" | "right"; size: string; autoplay: boolean; mute: boolean; loop: boolean; controls: boolean; fullscreen: boolean }; alignment?: "left" | "center" | "right"; borderRadius?: number; style?: Record<string, unknown>; responsive?: { hiddenMobile?: boolean; hiddenTablet?: boolean; hiddenDesktop?: boolean } };
export type BlogPostRecord = BlogPost & { tags: string[]; seoTitle: string; seoDescription: string; archived: boolean; customArticle?: boolean; featuredImageAlt?: string; featuredImageCaption?: string; body: BlogBodyBlock[];
  /** Blog CMS articles only (lib/cms/blogs): introduction, TOC settings, genuine author profile, last update, featured order. */
  introduction?: string; toc?: { enabled: boolean; mode: "auto" | "manual"; items: Array<{ label: string; anchor: string }> };
  authorProfile?: { name: string; slug: string; designation: string; bio: string; photo: string } | null; updatedDate?: string; featuredOrder?: number;
  /** Approved-design page settings (banner, visible page sections) and whether the article was imported from the original registry. */
  page?: import("@/lib/cms/blogs/public").BlogPageSettings; legacyArticle?: boolean };

const text = (value: unknown, fallback = "") => typeof value === "string" ? value : fallback;
const num = (value: unknown, fallback = 0) => typeof value === "number" && Number.isFinite(value) ? value : fallback;

/** A built-in post as a record (its original tags, no SEO overrides, the original article). */
export const blogRecord = (post: BlogPost): BlogPostRecord => ({ ...post, tags: tagsForPost(post), seoTitle: "", seoDescription: "", archived: false, body: [] });
export const BUILT_IN_BLOG_POSTS: BlogPostRecord[] = BLOG_POSTS.map(blogRecord);

/** CMS post rows -> records; empty images resolve to the original post's images (`_origin`). */
export function blogPostsFromRows(rows: unknown): BlogPostRecord[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((value) => {
    const row = (value ?? {}) as Record<string, unknown>;
    const origin = typeof row._origin === "number" ? BLOG_POSTS[row._origin] : undefined;
    const base: BlogPost = origin ?? { slug: "", title: "", subtitle: "", category: "", author: "", authorImg: "", date: "", readTime: 0, views: 0, coverImg: "" };
    const record: BlogPostRecord = {
      slug: text(row.slug, base.slug).trim(),
      title: text(row.title, base.title),
      subtitle: text(row.subtitle, base.subtitle),
      category: text(row.category, base.category),
      author: text(row.author, base.author),
      authorImg: text(row.authorImg).trim() || base.authorImg,
      date: text(row.date, base.date),
      readTime: num(row.readTime, base.readTime),
      views: num(row.views, base.views),
      coverImg: text(row.coverImg).trim() || base.coverImg,
      featuredImageAlt: text(row.featuredImageAlt),
      featuredImageCaption: text(row.featuredImageCaption),
      // Older snapshots can omit this field. Preserve the original post's featured slot when
      // its `_origin` is still present; an explicit false remains an intentional CMS edit.
      featured: typeof row.featured === "boolean" ? row.featured : base.featured === true,
      tags: Array.isArray(row.tags) ? row.tags.filter((tag): tag is string => typeof tag === "string" && tag.trim() !== "") : origin ? tagsForPost(origin) : [],
      seoTitle: text(row.seoTitle),
      seoDescription: text(row.seoDescription),
      archived: row.archived === true,
      body: Array.isArray(row.body) ? (row.body as Array<Record<string, unknown>>).map((block) => ({
        id: text(block?.id), anchor: text(block?.anchor), type: text(block?.type, "text"), heading: text(block?.heading), text: text(block?.text),
        image: text(block?.image).trim(), imageAlt: text(block?.imageAlt),
        items: Array.isArray(block?.items) ? block.items.filter((item): item is string => typeof item === "string") : [],
        rows: Array.isArray(block?.rows) ? block.rows.filter((item): item is string => typeof item === "string") : [],
        headerRow: block?.headerRow !== false,
        buttonText: text(block?.buttonText), buttonUrl: text(block?.buttonUrl), videoUrl: text(block?.videoUrl),
        style: block?.style && typeof block.style === "object" ? block.style as Record<string, unknown> : {},
        alignment: ["left", "center", "right"].includes(String((block?.style as Record<string, unknown> | undefined)?.alignment)) ? String((block?.style as Record<string, unknown>).alignment) as "left" | "center" | "right" : undefined,
        borderRadius: typeof (block?.style as Record<string, unknown> | undefined)?.borderRadius === "number" ? (block?.style as Record<string, number>).borderRadius : undefined,
        responsive: block?.responsive && typeof block.responsive === "object" ? {
          hiddenMobile: (block.responsive as Record<string, unknown>).hiddenMobile === true,
          hiddenTablet: (block.responsive as Record<string, unknown>).hiddenTablet === true,
          hiddenDesktop: (block.responsive as Record<string, unknown>).hiddenDesktop === true,
        } : undefined,
      })) : [],
    };
    return record;
  });
}

/** "You May Also Like": same category first, then the rest (same rule as lib/blogPosts relatedPosts). */
export function relatedRecords(posts: BlogPostRecord[], slug: string, count = 4): BlogPostRecord[] {
  const post = posts.find((item) => item.slug === slug);
  const others = posts.filter((item) => item.slug !== slug && item.slug);
  const sameCategory = post ? others.filter((item) => item.category === post.category) : [];
  return sameCategory.concat(others.filter((item) => !sameCategory.includes(item))).slice(0, count);
}

/** Anchor id for an article section heading (table of contents). */
export const blogSectionId = (heading: string, index: number) => `section-${index + 1}-${heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}`;
