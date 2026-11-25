/**
 * Idempotent import of the original Blog articles (the built-in registry, or the published Website-Pages Blog list
 * when that page is published) into Blog CMS records. Each record keeps its title, slug/URL, summary, category,
 * author name and image, displayed date, tags, featured placement, order and current body:
 *   - articles with their own CMS body (Website-Pages sections) get those sections as blocks;
 *   - articles that render the shared original body get that body as editable approved-design components
 *     (lib/cms/blogs/approved-template.ts, same text, images, introduction and contents as rendered today) and are
 *     flagged for content review (`legacySource` = original slug) — no new article text is invented.
 * Re-running never duplicates or overwrites: posts whose legacy key or slug already exists are skipped.
 */
import { randomUUID } from "node:crypto";
import { eq, or, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsBlogCategories, cmsBlogPostTags, cmsBlogPosts, cmsBlogTags, cmsBlogVersions } from "@/drizzle/schema";
import { BUILT_IN_BLOG_POSTS, blogPostsFromRows, type BlogPostRecord } from "@/lib/cms/site-pages/blog";
import { getPublishedComponentData } from "@/lib/cms/site-pages/page";
import { readDeletionMarkers } from "@/lib/cms/blogs/store";
import { rootSlugProblem } from "@/lib/cms/blogs/api";
import { BLOG_BLOCK_TYPES } from "@/lib/cms/blogs/validation";
import { recordEvent } from "@/lib/cms/blogs/workflow";
import { DEFAULT_PAGE_SETTINGS, type BlogArticle } from "@/lib/cms/blogs/public";
import { APPROVED_TOC, approvedBodyBlocks } from "@/lib/cms/blogs/approved-template";
import { ARTICLE_INTRO } from "@/lib/blogPosts";

export type ImportPlanItem = { slug: string; title: string; action: "import" | "skip"; reason?: string; status: "published" | "archived"; legacyBody: boolean; featured: boolean };

const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 150) || "untitled";
/** Static-import image URLs (/_next/static/media/center.<hash>.jpg) → the same file's public path. */
const publicImage = (value: string) => /^\/_next\/static\/media\/center\.[^/]+\.jpg$/.test(value) ? "/blog/center.jpg" : value.startsWith("/_next/") ? "" : value;

async function sourcePosts(): Promise<BlogPostRecord[]> {
  const listing = await getPublishedComponentData("blog", "blogs-grid");
  return listing ? blogPostsFromRows(listing.posts).filter((post) => post.slug) : BUILT_IN_BLOG_POSTS;
}

function toArticle(post: BlogPostRecord, order: number): { article: BlogArticle; legacyBody: boolean } {
  const known = new Set<string>(BLOG_BLOCK_TYPES);
  const components: BlogArticle["components"] = post.body.map((block) => ({
    id: randomUUID(), type: known.has(block.type ?? "") ? String(block.type) : "rich-text",
    content: { heading: block.heading ?? "", text: block.text ?? "", image: publicImage(block.image ?? ""), imageAlt: block.imageAlt ?? "", caption: "", items: block.items ?? [], rows: block.rows ?? [], buttonText: block.buttonText ?? "", buttonUrl: block.buttonUrl ?? "", videoUrl: block.videoUrl ?? "", anchor: block.anchor ?? "" },
    style: {}, responsive: block.responsive ? { ...block.responsive } : {}, visible: true,
  }));
  // Shared original body (BlogContent) → the approved components with the exact current text and images.
  const legacyBody = components.length === 0;
  if (legacyBody) components.push(...approvedBodyBlocks(true));
  return {
    legacyBody,
    article: {
      title: post.title, slug: post.slug, subtitle: post.subtitle, category: post.category, author: post.author,
      authorImage: publicImage(post.authorImg ?? ""), publishDate: post.date, readTime: post.readTime, tags: post.tags,
      featuredImage: publicImage(post.coverImg ?? ""), featuredImageAlt: post.featuredImageAlt ?? "", featuredImageCaption: post.featuredImageCaption ?? "",
      seo: { title: post.seoTitle, description: post.seoDescription, canonical: "", robotsIndex: true, robotsFollow: true, ogTitle: "", ogDescription: "", ogImage: "", schemaType: "BlogPosting" },
      components, featured: post.featured === true, featuredOrder: post.featured ? 0 : order,
      authorId: "", categoryId: "", countryId: "", tagIds: [], primaryKeyword: "", secondaryKeywords: [], introduction: legacyBody ? ARTICLE_INTRO : "",
      toc: legacyBody ? { enabled: true, mode: "manual", items: APPROVED_TOC } : { enabled: true, mode: "auto", items: [] }, legacySource: legacyBody ? post.slug : "",
      page: { ...DEFAULT_PAGE_SETTINGS },
    },
  };
}

/** Displayed date ("July 15, 2023") minus the registry position in seconds: keeps the original listing order. */
const publishedAtOf = (post: BlogPostRecord, index: number) => {
  const parsed = Date.parse(post.date);
  return new Date((Number.isFinite(parsed) ? parsed : Date.UTC(2023, 0, 1)) - index * 1000);
};

export async function legacyImportPlan(readMarkers: () => Promise<Set<string>> = readDeletionMarkers): Promise<ImportPlanItem[]> {
  const posts = await sourcePosts();
  // Markers first: an unverifiable deletion status is reported as such, before any other read.
  const deleted = await readMarkers();
  const existing = await getDb().select({ slug: cmsBlogPosts.slug, legacyKey: cmsBlogPosts.legacyKey }).from(cmsBlogPosts);
  const taken = new Set(existing.flatMap((row) => [row.slug, row.legacyKey ?? ""]));
  const reasonFor = (slug: string) => deleted.has(slug) ? "Permanently deleted from the Blog CMS (never re-imported)" : taken.has(slug) ? "Already in the Blog CMS (never overwritten)" : undefined;
  return posts.map((post) => ({
    slug: post.slug, title: post.title, action: taken.has(post.slug) || deleted.has(post.slug) ? "skip" : "import", reason: reasonFor(post.slug),
    status: post.archived ? "archived" : "published", legacyBody: post.body.length === 0, featured: post.featured === true,
  }));
}

async function taxonomyId(tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0], table: typeof cmsBlogCategories | typeof cmsBlogTags, name: string) {
  const slug = slugify(name);
  const [found] = await tx.select({ id: table.id }).from(table).where(or(eq(table.slug, slug), eq(table.name, name))).limit(1);
  if (found) return found.id;
  const [created] = await tx.insert(table).values({ name, slug } as never).onConflictDoNothing().returning({ id: table.id });
  if (created) return created.id;
  const [again] = await tx.select({ id: table.id }).from(table).where(eq(table.slug, slug)).limit(1);
  return again.id;
}

export async function importLegacyBlogs(adminId: string, readMarkers: () => Promise<Set<string>> = readDeletionMarkers): Promise<ImportPlanItem[]> {
  const posts = await sourcePosts();
  // Read before any write: if the markers cannot be verified, nothing is imported (DeletionMarkersUnavailableError).
  const deleted = await readMarkers();
  const results: ImportPlanItem[] = [];
  for (const [index, post] of posts.entries()) {
    if (deleted.has(post.slug)) { results.push({ slug: post.slug, title: post.title, action: "skip", reason: "Permanently deleted from the Blog CMS (never re-imported)", status: post.archived ? "archived" : "published", legacyBody: post.body.length === 0, featured: post.featured === true }); continue; }
    const { article, legacyBody } = toArticle(post, index + 1);
    const status = post.archived ? "archived" as const : "published" as const;
    const outcome = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_blog_legacy_import'), 1)`);
      const [exists] = await tx.select({ id: cmsBlogPosts.id }).from(cmsBlogPosts).where(or(eq(cmsBlogPosts.legacyKey, post.slug), eq(cmsBlogPosts.slug, post.slug))).limit(1);
      if (exists) return "skip" as const;
      // The imported article takes over the original's root-level URL; another content type must not own it.
      if (await rootSlugProblem(tx, article.slug, null)) return "conflict" as const;
      const categoryId = article.category.trim() ? await taxonomyId(tx, cmsBlogCategories, article.category.trim()) : null;
      const tagIds = [];
      for (const tag of article.tags) if (tag.trim()) tagIds.push(await taxonomyId(tx, cmsBlogTags, tag.trim()));
      article.categoryId = categoryId ?? ""; article.tagIds = [...new Set(tagIds)];
      const [row] = await tx.insert(cmsBlogPosts).values({
        title: article.title, slug: article.slug, subtitle: article.subtitle, category: article.category, author: article.author,
        featuredImage: article.featuredImage, seo: article.seo, draft: article as unknown as Record<string, unknown>,
        status, published: status === "published" ? article as unknown as Record<string, unknown> : null, draftVersion: 1, publishedVersion: status === "published" ? 1 : null,
        publishedAt: status === "published" ? publishedAtOf(post, index) : null, featured: status === "published" && article.featured === true, featuredOrder: article.featuredOrder ?? 0,
        workflowStatus: "approved", categoryId, legacyKey: post.slug, createdBy: adminId, updatedBy: adminId,
        reviewNotes: legacyBody ? "Imported original article: its body is the shared original article text (identical for several articles). Content team review needed before relying on it; author name and images are the original placeholders." : "Imported original article.",
      }).returning();
      if (article.tagIds?.length) await tx.insert(cmsBlogPostTags).values(article.tagIds.map((tagId) => ({ postId: row.id, tagId })));
      await tx.insert(cmsBlogVersions).values({ postId: row.id, version: 1, snapshot: article as unknown as Record<string, unknown>, createdBy: adminId });
      await tx.insert(cmsAuditLogs).values({ adminId, action: "blog.legacy_imported", entityType: "blog", entityId: row.id, newValues: { slug: row.slug, status, legacyBody } });
      await recordEvent(tx, row.id, adminId, "imported", null, "approved", 1, legacyBody ? "Shared original body — needs content review" : "");
      return "import" as const;
    });
    results.push({ slug: post.slug, title: post.title, action: outcome === "conflict" ? "skip" : outcome, ...(outcome === "skip" ? { reason: "Already in the Blog CMS (never overwritten)" } : outcome === "conflict" ? { reason: `The URL /${post.slug} is used by another page; not imported` } : {}), status, legacyBody, featured: article.featured === true });
  }
  return results;
}
