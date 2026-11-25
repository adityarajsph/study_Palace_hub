/**
 * Blog article page (public route and the Blog Page Builder preview share this one renderer). Professional layout:
 * compact banner, article header, a readable main column with the saved components, and a compact sidebar with the
 * sticky table of contents, author, tags and related articles. Articles still in the original built-in form render
 * their original text through the same components, so every article uses one design.
 *
 * Editor-only hooks (selection, page-section selection) are added only when an `editor` prop is passed.
 */
import type { ReactNode } from "react";
import TagsList from "@/components/blog-details/TagsList";
import ShareBar from "@/components/blog-details/ShareBar";
import RelatedBlogs from "@/components/blog-details/RelatedBlogs";
import NewsletterCTA from "@/components/blog-details/NewsletterCTA";
import { ArticleBlocks, tocItems, type ArticleContext, type EditorSelection } from "@/components/blog-details/ArticleBlocks";
import { ArticleAuthor, ArticleBanner, ArticleHeader, ArticleToc, ConsultationCta, EDITOR_BANNER_SIZES, type Crumb } from "@/components/blog-details/ArticleHeader";
import { ARTICLE_INTRO, DEFAULT_AUTHOR_BIO, DEFAULT_DESIGNATION, DEFAULT_TOTAL_SHARES, blogPostHref } from "@/lib/blogPosts";
import { blogPostsFromRows, relatedRecords, type BlogPostRecord } from "@/lib/cms/site-pages/blog";
import { DEFAULT_PAGE_SETTINGS, bodyOf } from "@/lib/cms/blogs/public";
import { APPROVED_TOC, approvedBodyBlocks } from "@/lib/cms/blogs/approved-template";
import type { HomeSection } from "@/lib/cms/homepage/content";

export { tocItems };
export type { EditorSelection };

const SITE_URL = "https://studypalacehub.com";
/** The approved reference body as article records (used for articles still in their original built-in form). */
const ORIGINAL_BODY = bodyOf(approvedBodyBlocks(true, (index) => `original-${index}`));

/** Editor-only selection wrapper for a page section (no element and no layout in the public page). */
function wrapSection(editor: EditorSelection | undefined, id: string, node: ReactNode) {
  if (!editor) return node;
  return <div key={id} className="contents" data-page-section={id} onClick={(event) => { event.preventDefault(); event.stopPropagation(); editor.onSelectSection?.(id); }}>{node}</div>;
}

/** Blog posts from the Blog page's CMS sections (the "Blog posts" component). */
export function blogPostsFromSections(sections: HomeSection[]): BlogPostRecord[] {
  return blogPostsFromRows(sections.find((section) => section.type === "blogs-grid")?.data.posts);
}

type Props = { post: BlogPostRecord; posts?: BlogPostRecord[]; editor?: EditorSelection; breadcrumbs?: Crumb[] };

export default function BlogPostView({ post, posts, editor, breadcrumbs }: Props) {
  const custom = post.customArticle === true || post.body.length > 0;
  // Articles in their original built-in form use the approved reference text through the same components.
  const view: BlogPostRecord = custom ? post : { ...post, customArticle: true, body: ORIGINAL_BODY, introduction: ARTICLE_INTRO, toc: { enabled: true, mode: "manual", items: APPROVED_TOC } };
  const related = posts ? relatedRecords(posts.filter((item) => !item.archived), post.slug) : undefined;
  const toc = view.toc?.enabled === false ? [] : tocItems(view).map((item) => ({ id: item.id, label: item.label }));
  // A linked author profile supplies the genuine designation and bio; CMS articles without one show none.
  const designation = post.authorProfile?.designation || (custom && !post.legacyArticle ? "" : DEFAULT_DESIGNATION);
  const authorBio = post.authorProfile?.bio || (custom && !post.legacyArticle ? "" : DEFAULT_AUTHOR_BIO);
  const page = { ...DEFAULT_PAGE_SETTINGS, ...(post.page ?? {}) };
  const ctx: ArticleContext = { editor, related: related ?? [], toc, post: view };
  const crumbs: Crumb[] = breadcrumbs ?? [{ label: "Home", href: "/" }, { label: "Blog", href: "/collections/blog" }, { label: post.title }];
  const updated = custom && !post.legacyArticle && post.updatedDate ? post.updatedDate : "";
  const shareUrl = `${SITE_URL}${blogPostHref(post.slug)}`;
  /** The sidebar is rendered only when it has content (no empty column). */
  const sidebarHasContent = toc.length > 0 || (page.showAuthorCard && Boolean(post.author)) || (page.showTags && post.tags.length > 0);
  const author = (
    <ArticleAuthor name={post.author} designation={designation} bio={authorBio} photo={post.authorImg || ""} slug={post.authorProfile?.slug} />
  );

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {wrapSection(editor, "banner", page.showBanner && <ArticleBanner title={page.bannerTitle || "Blog"} subtitle={page.bannerSubtitle} image={page.bannerImage || "/bg-doctor.jpg"} sizes={editor ? EDITOR_BANNER_SIZES : "100vw"} />)}
      {wrapSection(editor, "title", <ArticleHeader
        title={post.title} subtitle={post.subtitle} category={post.category} author={post.author} designation={designation}
        date={post.date} updated={updated} readTime={post.readTime} coverImage={post.coverImg} coverAlt={post.featuredImageAlt || post.title}
        caption={post.featuredImageCaption || ""} crumbs={crumbs} />)}

      <div className="mx-auto grid max-w-[1280px] gap-12 px-4 py-12 sm:px-8 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-12 lg:px-10" style={{ overflowWrap: "anywhere" }}>
        {/* Reading column: about 850px wide; centred when the article has no sidebar. */}
        <main id="main-content" className={`min-w-0 w-full max-w-[850px] ${sidebarHasContent ? "" : "mx-auto"}`}>
          {wrapSection(editor, "intro", view.introduction
            ? <p className="mb-12 whitespace-pre-line text-xl leading-9 text-slate-600 sm:text-[22px]">{view.introduction}</p>
            : (editor ? <p className="mb-12 text-xl leading-9 text-slate-400">Add the introduction in the Introduction section.</p> : null))}
          <ArticleBlocks blocks={view.body} ctx={ctx} />

          {page.showShareBar && wrapSection(editor, "share", <div className="mt-14 border-y border-slate-200 py-6"><ShareBar totalShares={DEFAULT_TOTAL_SHARES} views={post.views} shareUrl={shareUrl} /></div>)}
          {page.showCta && wrapSection(editor, "cta", <div className="mt-14"><ConsultationCta title={page.ctaTitle} text={page.ctaText} button={page.ctaButton} url={page.ctaUrl} /></div>)}
        </main>

        {wrapSection(editor, "sidebar", page.showSidebar && sidebarHasContent && <aside aria-label="Article sidebar" className="min-w-0 space-y-10 border-t border-slate-200 pt-10 lg:sticky lg:top-24 lg:self-start lg:border-t-0 lg:pt-0">
          {toc.length > 0 && wrapSection(editor, "toc", <ArticleToc items={toc} />)}
          {page.showAuthorCard && wrapSection(editor, "author", author)}
          {page.showTags && wrapSection(editor, "tags", <TagsList tags={post.tags} />)}
        </aside>)}
      </div>

      {/* "You May Also Like" spans the centred container below the article (not the sidebar column). */}
      {page.showRelated && (!related || related.length > 0) && wrapSection(editor, "related", <div className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-8 lg:px-10"><RelatedBlogs slug={post.slug} posts={related} /></div>)}
      {page.showNewsletter && wrapSection(editor, "newsletter", <NewsletterCTA />)}
    </div>
  );
}
