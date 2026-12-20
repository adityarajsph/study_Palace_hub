# Directory: lib/cms/blogs

Purpose: Server-side Blog validation and public data adaptation for the independent, versioned Collections Blog store. These helpers do not alter Country Posts API behavior. Use `BUILT_IN_BLOG_POSTS` as the original listing fallback; map stored Website Pages rows with `blogPostsFromRows` only when that CMS section is published so the built-in featured placement stays intact.

- `validation.ts`: Zod schemas for article blocks, safe image/link/video/style/responsive values, bounded JSON content, and legacy Blog slug collision checks.
- `public.ts`: maps published article JSONB blocks to the existing public Blog renderer model and merges independent cards with legacy listing data while preferring the independent post for duplicate slugs.
- `store.ts`: reads published Blog snapshots only. It never returns drafts to anonymous rendering; database failures fall back to existing static Blog sources.

Permissions/Auth: API routes enforce `authorizeAdmin` on every operation. Public store readers only select `status='published'` and published JSONB snapshots.

## Blog CMS server modules (hand-written)

- `api.ts`: `slugProblem` (reserved, other article, legacy slug of another import, built-in route, Website-Pages listing) and `isUuid`.
- `workflow.ts`: review transitions, `syncArticleRelations` (validates author/category/country/tag ids; display names come from the records), `publishRevision` (single publish path incl. slug-change redirect), event recording.
- `scheduler.ts`: `runDueBlogSchedules` — `FOR UPDATE SKIP LOCKED`, publishes the exact scheduled version, idempotent; called by `/api/internal/blog-scheduler` (Bearer `BLOG_SCHEDULER_SECRET`, ≥32 chars, else 404).
- `seo.ts`: canonical/robots/OG metadata, JSON-LD (BlogPosting/Article/NewsArticle, BreadcrumbList, FAQPage only with ≥2 FAQs), reading time, advisory SEO checklist.
- `starter-templates.ts`: nine built-in layouts with structural headings only (no business facts).
- `taxonomy.ts`: route factory for authors/categories/tags (usage-checked delete, audit).
- `legacy.ts`: dry-run plan and idempotent import of the original static articles (keyed by `legacy_key`; never overwrites).

- `blocks.ts`: the 35-block catalogue (types, categories, labels, defaults, `makeBlock`) and the layout container set (one nesting level, max 24 children).
- `block-tree.ts`: id-based immutable tree helpers (locate, insert/after/into, move, reorder, duplicate with new ids, remove, flatten) used by the designer.
- `rich-text.ts`: Blog rich-text format (Markdown subset + whitelisted [[color/mark/font/size/weight]] and [[align/indent]] tokens) parser, link/style validation, reference extraction and inline image collection for media checks. Never HTML.
- `listing.ts`: public listing composition shared by /collections/blog and the Listing Page Designer preview (CMS articles + non-suppressed originals, pinned order, featured override, search/category/tag filters, pagination).

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 23 source file(s) in `lib/cms/blogs/`. Paths are repo-relative; `(type)` = `import type` only.

### `api.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/schema.ts`, `lib/blogPosts.ts`, `lib/cms/blogs/seo.ts`, `lib/cms/blogs/workflow.ts` (type), `lib/cms/root-slugs/registry.ts`, `lib/cms/site-pages/page.ts`
- Packages: `drizzle-orm`
- Consumers (13): `app/api/admin/blog-redirects/route.ts`, `app/api/admin/blog-templates/[id]/route.ts`, `app/api/admin/blogs/[id]/archive/route.ts`, `app/api/admin/blogs/[id]/duplicate/route.ts`, `app/api/admin/blogs/[id]/publish/route.ts`, `app/api/admin/blogs/[id]/route.ts`, `app/api/admin/blogs/[id]/unpublish/route.ts`, `app/api/admin/blogs/[id]/workflow/route.ts`, `app/api/admin/blogs/permanent-delete/route.ts`, `app/api/admin/blogs/route.ts`, `lib/cms/blogs/legacy.ts`, `lib/cms/blogs/scheduler.ts`, `lib/cms/blogs/taxonomy.ts`

### `approved-template.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/blogs/public.ts` (type)
- Consumers (4): `components/blog-details/BlogPostView.tsx`, `components/cms/records/BlogManagementClient.tsx`, `lib/cms/blogs/legacy.ts`, `lib/cms/blogs/starter-templates.ts`
- Assets: `/countries/russia/chhattisgarh.webp`, `/countries/russia/delhi.webp`

### `block-tree.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/blogs/blocks.ts`
- Consumers (2): `components/cms/records/BlogManagementClient.tsx`, `components/cms/records/BlogPostDesigner.tsx`

### `blocks.ts`
- Runtime: shared · Kind: module
- Consumers (9): `components/blog-details/ArticleBlocks.tsx`, `components/cms/events/EventPageBuilder.tsx`, `components/cms/records/BlogManagementClient.tsx`, `components/cms/records/BlogPostDesigner.tsx`, `components/cms/records/blog/BlockContentFields.tsx`, `lib/cms/blogs/block-tree.ts`, `lib/cms/blogs/validation.ts`, `lib/cms/events/blocks.ts`, `lib/cms/events/validation.ts`

### `dates.ts` _(not described above)_
- Runtime: shared · Kind: module
- Consumers (6): `components/blog-details/ArticleHeader.tsx`, `components/cms/records/BlogManagementClient.tsx`, `components/cms/records/blog/PublishDateField.tsx`, `lib/cms/blogs/public.ts`, `lib/cms/blogs/validation.ts`, `lib/cms/blogs/workflow.ts`

### `internal-link-search.ts` _(not described above)_
- Runtime: shared · Kind: module
- Consumers (2): `components/cms/records/blog/InternalLinkPickerModal.tsx`, `components/cms/records/blog/InternalLinkSearchInput.tsx`
- Fetches: `POST /api/admin/internal-link-search` -> `app/api/admin/internal-link-search/route.ts`

### `latest.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/blogPosts.ts`, `lib/cms/blogs/store.ts`
- Consumers (4): `app/(site)/page.tsx`, `components/homepage/ClassicHomePage.tsx` (type), `components/homepage/HomePageRenderer.tsx` (type), `components/homepage/LatestBlogs.tsx` (type)

### `legacy.ts`
- Runtime: server · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/blogPosts.ts`, `lib/cms/blogs/api.ts`, `lib/cms/blogs/approved-template.ts`, `lib/cms/blogs/public.ts`, `lib/cms/blogs/store.ts`, `lib/cms/blogs/validation.ts`, `lib/cms/blogs/workflow.ts`, `lib/cms/site-pages/blog.ts`, `lib/cms/site-pages/page.ts`
- Packages: `drizzle-orm`, `node:crypto`
- Consumers (2): `app/api/admin/blogs/import-legacy/route.ts`, `scripts/test-blog-deletion-marker-failure.mjs`
- Assets: `/blog/center.jpg`

### `listing.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/blogs/public.ts`, `lib/cms/site-pages/blog.ts` (type)
- Consumers (3): `app/(site)/collections/blog/page.tsx`, `components/cms/records/blog/BlogListingArticles.tsx`, `components/cms/records/blog/BlogListingPreview.tsx`

### `live.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/blogs/public.ts`, `lib/cms/blogs/store.ts`, `lib/cms/site-pages/blog.ts`, `lib/cms/site-pages/page.ts`
- Consumers (3): `components/blog-details/BlogArticleRoute.tsx`, `lib/cms/root-slugs/check.ts`, `lib/cms/root-slugs/registry.ts`

### `public.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/blogs/dates.ts`, `lib/cms/blogs/youtube.ts`, `lib/cms/site-pages/blog.ts` (type)
- Consumers (28): `app/(site)/collections/blog/page.tsx`, `app/api/admin/blogs/[id]/duplicate/route.ts` (type), `app/api/admin/blogs/[id]/publish/route.ts` (type), `app/api/admin/blogs/[id]/route.ts` (type), `app/api/admin/blogs/[id]/workflow/route.ts` (type), `app/api/admin/blogs/listing/route.ts`, `app/api/admin/blogs/route.ts` (type), `components/blog-details/BlogArticleRoute.tsx`, `components/blog-details/BlogPostView.tsx`, `components/cms/records/BlogManagementClient.tsx` (type), `components/cms/records/BlogPostDesigner.tsx`, `components/cms/records/blog/BlockContentFields.tsx` (type), `components/cms/records/blog/BlogDashboard.tsx` (type), `components/cms/records/blog/BlogPublishPanel.tsx` (type), `components/cms/records/blog/BlogSeoPanel.tsx` (type), `components/cms/records/blog/BlogSettingsFields.tsx` (type), `components/cms/records/blog/PageSections.tsx`, `components/events/EventDetails.tsx`, `lib/cms/blogs/approved-template.ts` (type), `lib/cms/blogs/legacy.ts`, ... (+8 more; `npm run graph -- --file lib/cms/blogs/public.ts`)

### `rich-text-json.ts` _(not described above)_
- Runtime: shared · Kind: module
- Packages: `@tiptap/react`
- Consumers (3): `components/blog-details/RichContentInline.tsx`, `components/blog-details/RichContentRenderer.tsx`, `components/cms/records/blog/RichTextEditorV2.tsx`

### `rich-text.ts`
- Runtime: shared · Kind: module
- Consumers (10): `app/api/admin/blog-templates/[id]/route.ts`, `app/api/admin/blog-templates/route.ts`, `app/api/admin/blogs/[id]/publish/route.ts`, `app/api/admin/blogs/[id]/route.ts`, `app/api/admin/blogs/route.ts`, `components/blog-details/RichText.tsx`, `components/cms/records/blog/RichTextToolbar.tsx`, `components/cms/records/blog/pasteToRichText.ts`, `lib/cms/blogs/validation.ts`, `lib/cms/events/validation.ts`
- Hazards: missing-asset (line 8): `/image.jpg` is not in public/

### `scheduler.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/blogs/api.ts`, `lib/cms/blogs/public.ts` (type), `lib/cms/blogs/seo.ts`, `lib/cms/blogs/validation.ts`, `lib/cms/blogs/workflow.ts`
- Packages: `drizzle-orm`, `next/cache`
- Consumers (1): `app/api/internal/blog-scheduler/route.ts`

### `seo.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/blogs/public.ts` (type), `lib/seo/jsonld.ts`
- Consumers (23): `app/(site)/collections/blog/[slug]/page.tsx`, `app/(site)/collections/blog/author/[slug]/page.tsx`, `app/(site)/collections/blog/page.tsx`, `app/(site)/collections/blog/sitemap.ts`, `app/(site)/collections/events/sitemap.ts`, `app/(site)/gallery/images/sitemap.ts`, `app/api/admin/blogs/[id]/archive/route.ts`, `app/api/admin/blogs/[id]/publish/route.ts`, `app/api/admin/blogs/[id]/unpublish/route.ts`, `app/api/admin/blogs/permanent-delete/route.ts`, `app/layout.tsx`, `app/robots.ts`, `components/blog-details/BlogArticleRoute.tsx`, `components/cms/records/blog/BlogDashboard.tsx`, `components/cms/records/blog/BlogSeoPanel.tsx`, `components/cms/records/seo/SeoPanel.tsx` (type), `components/events/EventRoute.tsx`, `lib/cms/blogs/api.ts`, `lib/cms/blogs/scheduler.ts`, `lib/cms/blogs/workflow.ts`, ... (+3 more; `npm run graph -- --file lib/cms/blogs/seo.ts`)

### `starter-templates.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/blogs/approved-template.ts`, `lib/cms/blogs/public.ts` (type)
- Consumers (1): `app/api/admin/blog-templates/route.ts`

### `store.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/blogPosts.ts`, `lib/cms/blogs/public.ts` (type), `lib/cms/public-data.ts`
- Packages: `drizzle-orm`
- Consumers (11): `app/(site)/collections/blog/[slug]/page.tsx`, `app/(site)/collections/blog/author/[slug]/page.tsx`, `app/(site)/collections/blog/page.tsx`, `app/(site)/collections/blog/sitemap.ts`, `app/api/admin/blogs/import-legacy/route.ts`, `app/api/admin/blogs/listing/route.ts`, `components/blog-details/BlogArticleRoute.tsx`, `lib/cms/blogs/latest.ts`, `lib/cms/blogs/legacy.ts`, `lib/cms/blogs/live.ts`, `scripts/test-blog-deletion-marker-failure.mjs`

### `table.ts` _(not described above)_
- Runtime: shared · Kind: module
- Consumers (3): `components/blog-details/ArticleBlocks.tsx`, `components/cms/records/blog/TableEditor.tsx`, `lib/cms/blogs/validation.ts`

### `taxonomy.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/blogs/api.ts`, `lib/cms/media.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers (6): `app/api/admin/blog-authors/[id]/route.ts`, `app/api/admin/blog-authors/route.ts`, `app/api/admin/blog-categories/[id]/route.ts`, `app/api/admin/blog-categories/route.ts`, `app/api/admin/blog-tags/[id]/route.ts`, `app/api/admin/blog-tags/route.ts`

### `tiptap-serializer.ts` _(not described above)_
- Runtime: shared · Kind: module
- Packages: `@tiptap/react`
- Consumers: none (orphan)

### `validation.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/blogPosts.ts`, `lib/cms/blogs/blocks.ts`, `lib/cms/blogs/dates.ts`, `lib/cms/blogs/rich-text.ts`, `lib/cms/blogs/table.ts`, `lib/cms/blogs/youtube.ts`, `lib/cms/homepage/content.ts`, `lib/cms/media.ts`, `lib/cms/site-pages/page.ts`, `lib/cms/validation.ts`
- Packages: `zod`
- Consumers (9): `app/api/admin/blog-templates/[id]/route.ts`, `app/api/admin/blog-templates/route.ts`, `app/api/admin/blogs/[id]/publish/route.ts`, `app/api/admin/blogs/[id]/route.ts`, `app/api/admin/blogs/[id]/workflow/route.ts`, `app/api/admin/blogs/route.ts`, `lib/cms/blogs/legacy.ts`, `lib/cms/blogs/scheduler.ts`, `lib/openapi/spec.ts`

### `workflow.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts` (type), `drizzle/schema.ts`, `lib/cms/blogs/dates.ts`, `lib/cms/blogs/public.ts` (type), `lib/cms/blogs/seo.ts`, `lib/cms/root-slugs/registry.ts`
- Packages: `drizzle-orm`
- Consumers (10): `app/api/admin/blogs/[id]/archive/route.ts`, `app/api/admin/blogs/[id]/duplicate/route.ts`, `app/api/admin/blogs/[id]/publish/route.ts`, `app/api/admin/blogs/[id]/route.ts`, `app/api/admin/blogs/[id]/unpublish/route.ts`, `app/api/admin/blogs/[id]/workflow/route.ts`, `app/api/admin/blogs/route.ts`, `lib/cms/blogs/api.ts` (type), `lib/cms/blogs/legacy.ts`, `lib/cms/blogs/scheduler.ts`

### `youtube.ts` _(not described above)_
- Runtime: shared · Kind: module
- Consumers (12): `components/blog-details/ArticleBlocks.tsx`, `components/blog-details/YouTubeEmbed.tsx`, `components/cms/gallery/GalleryAlbumBuilder.tsx`, `components/cms/gallery/GalleryComponentSettings.tsx`, `components/cms/records/blog/YouTubeVideoFields.tsx`, `components/gallery/AlbumRenderer.tsx`, `components/universities/benefits.tsx`, `components/universities/fmgeClasses.tsx`, `lib/cms/blogs/public.ts`, `lib/cms/blogs/validation.ts`, `lib/cms/events/validation.ts`, `lib/cms/gallery/model.ts`

<!-- graph:generated:end -->
