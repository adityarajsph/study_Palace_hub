# Directory: components/cms/records

`BlogManagementClient.tsx`: independent Collections Blog authoring UI backed only by `/api/admin/blogs` and `/api/admin/blog-templates`; supports article metadata, component ordering/visibility, Media Library image selection, responsive preview, draft save, publish/unpublish, archive, duplicate and version restoration.

`BlogPostDesigner.tsx`: Gutenberg-style Blog editor used by `BlogManagementClient`; its block library/layers, real-time `BlogPostView` canvas, content/style/layout/responsive inspectors, image picker, template browser, history controls, device previews, split view, Page Settings, and save/publish actions operate on the same validated article JSON sent to the Blog APIs. Layer selection opens the settings drawer only on mobile widths.

Client-side authoring interfaces for country posts and their associated
universities. Components call `/api/admin/posts`, `/api/admin/universities`,
and `/api/admin/media`; authorization is enforced by each route.

- Country/university listing effects schedule loading and cancel obsolete fetches so old searches cannot overwrite newer results. University builder unpublishing preserves the unsaved-change baseline because it changes visibility without saving current form edits.

- `UniversityPageBuilderClient.tsx` is the country-scoped University Page Builder: a full-screen editor (the route no longer uses the workspace shell) with a header (back link, university, country, status, unsaved-changes indicator, Save Draft, Preview Page, Publish/Update, More actions: component library, open public page, Unpublish), a left component manager (search, numbering, icons, visibility toggle, hidden/empty badges, review markers, drag-and-drop plus up/down, duplicate (never for Hero), remove with confirmation when the component has content, University details and Search preview entries, and coverage of the 16 standard types with per-type Add), a center canvas (`UnivLayoutPreview` in Editor view — every stored instance, editor-only hidden/empty placeholders, click-to-select — or Public view; desktop 1280 / tablet 768 / mobile 390 canvas, zoom and Fit, full screen, counts calculated from data) and a right settings panel (`UniversitySectionSettings`). Layout: three columns from 1280px; 768–1279px collapsible component panel plus settings drawer; below 768px Components / Live Preview / Edit Component tabs. Performance: memoised list rows, panels and preview sections; the preview defers updates (`useDeferredValue` inside `PreviewDocument`) and the content-accuracy scan runs 250 ms after typing pauses (publishing re-scans the current content). One page GET and one template GET per load; saving logic, review gate, optimistic concurrency, inherited-content hydration, templates and Back/link/close guards are unchanged (canvas links never navigate and are ignored by the link guard).
- `UniversitySectionSettings.tsx`: settings panel for ONE selected university component, grouped into Content (schema text/list fields, Hero button/languages/currency, items with per-item photos/symbol/links, FAQ, testimonials, fee tables or legacy fee rows), Media (the component's image slot with description, Hero background, gallery images) and Settings (label, Show on page, duplicate, save as approved template, remove). Field labels match the previous editor; memoised. Exports `ComponentTemplate`.
- `UniversityComponentLibrary.tsx`: modal (bottom sheet on phones) library of university component types and approved templates, with categories and search; Hero is offered only when the page has none.
- Creating a university now initializes the ordered 16-section university template in the same database transaction as its page record. Since 2026-12-28 they start pre-filled from `lib/cms/university-master-template.ts` (also saved as draft version 1); only Testimonials starts empty. Unedited template facts are listed as "needs verification" and must be confirmed to publish.
- `MediaPicker.tsx` is shared by university and post editors. University component images are selected through the protected Media Library; replacing a reference does not delete the old media.

- `postsClient.tsx`: searchable, filterable, sortable and paginated Posts table with database counts and create/status/duplicate/delete actions.
- `PostWorkspace.tsx`: eight-tab editor for post overview, content, universities, page builder, media, SEO, settings, and responsive preview. Its async loader keeps fetch logic separate from state updates; all saves use the post APIs and display server validation field errors.
- `RichContentEditor.tsx`: Tiptap editor that persists structured JSON and selects images from the protected Media Library. Stored content is rendered by `StructuredContent`, not inserted as raw HTML.
- `StructuredContent.tsx`: safe allowlisted renderer for headings, paragraphs, marks, lists, links, images, tables, and approved video embeds.
- `PostSectionBuilder.tsx`: controlled component editor for registered section types. It supports add, duplicate, remove, visibility, up/down ordering, structured fields, university selection, and media picking.

Post section types are validated server-side in `lib/cms/validation.ts`; do not
add arbitrary component imports or executable content here. This directory has
no direct database access.
- Browser Back is guarded while dirty with one same-URL history entry (`spBuilderGuard`; Next.js copies its router state into it). Back asks once; staying re-arms the guard, leaving steps back past the page; saving removes the entry; confirmed link navigation replaces it, so no duplicate entries remain.
- The builder shows live content-accuracy warnings (summary panel + inline per component, same rules as the server) and opens a "Review before publishing" dialog for inherited or flagged pages; publishing requires ticking the confirmation. A server 409 review response opens the same dialog.
- Saving (2026-11-12 fix): `prepareSectionsForSave` drops rows added via Add detail/question/fee row that were never filled in, and reports partly filled rows missing their required field (title/question/name) without sending a request. A `savingRef` guard allows one save at a time (double clicks, Preview). Server field errors (`error.fieldErrors`) are listed under the alert; editor content is never cleared on failure and nothing is retried automatically.
- Saving (image fields): `prepareSectionsForSave` stores whitespace-only or `null` image fields (`imageUrl`, `image`, `url`) and missing testimonial photos as `""` (no image), which the API accepts; malformed URLs are still rejected by the server with a field message.
- `CountryPageEditorClient.tsx`: country landing page editor (All Countries -> Edit Page, route `/admin/dashboard/countries/[countryId]/edit-page`). Left: the 11 components of the existing design (fixed order) with show/hide and Empty badges, plus Search preview; center: `CountryLandingPage` in editor mode (desktop/tablet/mobile, fit zoom, click to select); right: fields per component (text, markup paragraphs, lists, cards/steps/facts/stages/documents/FAQ rows, Media Library images). Save Draft, Preview Page (`?preview=1`, saves pending edits first), Publish/Update (review dialog when text mentions another country), More: open public page, Unpublish, Archive page (reversible), Restore as draft. Countries with a built-in page start from that page's current content (`countryBuiltInContent.ts`); others start from `blankCountryPage` (only the country name). Unsaved edits are guarded on tab close and the back link.
- `countryBuiltInContent.ts`: converts a built-in country page (lib/constants COUNTRY_CONTENT with cms_page_overrides and the country record's descriptions, exactly as the public route renders it) to editable content; JSX highlights become markup via `nodeToMarkup`. Russia keeps its photo and map; other built-in pages (Kyrgyzstan) start with neutral images because they showed Russia's only through component defaults.
- `UniversityCountriesClient.tsx` (All Countries): each row now has Open (unchanged, university workspace) and Edit Page (`/admin/dashboard/countries/[id]/edit-page`). With `cms.countries.write` it also has up/down arrows (`PATCH { move }`) that set the public Countries menu order; they are disabled while searching.

## Blog CMS admin components (`blog/`)

Permissions/Auth: every call goes to `/api/admin/blog*`; the server enforces `cms.blog.write` (authoring) and `cms.blog.publish` (publish, schedule, approve, taxonomy, redirects, import). Buttons never grant access.

- `blog/blogApi.ts`: same-origin JSON fetch helper (`blogApi`, `BlogRequestError` carrying zod issues), `Option` type, status labels and date formatting.
- `blog/BlogDashboard.tsx`: All Blog Posts dashboard — summary cards from real counts, search/status/category/author/country/tag filters, sort, pagination, row actions (edit, open, copy URL, publish, schedule cancel, duplicate, unpublish, archive, restore, delete never-published draft) and confirmed bulk unpublish/archive; separate loading / empty / error+Retry states.
- `blog/BlogSectionTabs.tsx`: secondary Blog navigation (status views, Authors, Categories, Tags, Redirects, Legacy import); server component, links only.
- `blog/BlogTaxonomyManager.tsx`: authors / categories / tags list with usage counts, create, edit, archive/restore and safe delete (disabled while used).
- `blog/BlogRedirectsManager.tsx`: Blog 301 redirects list, add (local paths only; loop/chain/conflict refused by the API) and delete.
- `blog/BlogLegacyImport.tsx`: dry-run table of the 12 original static articles and an explicit, idempotent import (publishers only).
- `blog/BlogSettingsFields.tsx`: Page Settings additions — author profile, category, country, tags, featured placement/order, keywords, introduction, table of contents (auto/manual).
- `blog/BlogSeoPanel.tsx`: SEO inspector tab — snippet preview, title/description/canonical/robots/schema type/Open Graph fields and an advisory checklist that focuses the field to fix.
- `blog/BlogPublishPanel.tsx`: Publish inspector tab — status, review workflow, schedule (date/time/timezone → exact UTC; exact saved revision), writer/editor/reviewer assignment, revision history (open / restore as new draft), activity log.

- `blog/BlockContentFields.tsx`: Content-tab fields for all 35 block types (gallery/carousel images, accordion panels, download PDF picker, grid columns, comparison highlight).
- `blog/RichTextToolbar.tsx`: rich-text formatting toolbar + textarea (headings, emphasis, font/size/weight/colour/highlight, alignment, lists, indentation, links, quote, image with ALT/caption, table insert and row/column management, clear formatting, undo/redo) with safe paste.
- `blog/pasteToRichText.ts`: browser-only Word/HTML → Blog rich-text converter (drops scripts, styles, base64 images and unsafe links).
- `blog/BlogListingArticles.tsx`: Listing Page Designer field (kind `blog-articles`) listing the published Blog articles; stores pinned order + featured override only.
- `blog/BlogListingPreview.tsx`: merges the published Blog articles into the Listing Page Designer preview at render time (`__runtime`).

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 49 source file(s) in `components/cms/records/` and its subfolders that have no AGENT_CONTEXT.md of their own. Paths are repo-relative; `(type)` = `import type` only.

### `BlogManagementClient.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/records/BlogPostDesigner.tsx`, `components/cms/records/blog/BlogDashboard.tsx`, `components/cms/records/blog/BlogPublishPanel.tsx` (type), `lib/cms/blogs/approved-template.ts`, `lib/cms/blogs/block-tree.ts`, `lib/cms/blogs/blocks.ts`, `lib/cms/blogs/dates.ts`, `lib/cms/blogs/public.ts` (type)
- Packages: `next/navigation`, `react`
- Consumers (3): `app/admin/dashboard/blogs/[id]/page.tsx`, `app/admin/dashboard/blogs/new/page.tsx`, `app/admin/dashboard/blogs/page.tsx`
- Fetches: `GET /api/admin/blogs/:param` -> `app/api/admin/blogs/[id]/route.ts`; `PUT /api/admin/blogs/:param` -> `app/api/admin/blogs/[id]/route.ts`; `POST /api/admin/blogs` -> `app/api/admin/blogs/route.ts`; `POST /api/admin/blogs/:param/:param` -> `app/api/admin/blogs/[id]/archive/route.ts`; `DELETE /api/admin/blogs/:param` -> `app/api/admin/blogs/[id]/route.ts`

### `BlogPostDesigner.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/blog-details/BlogPostView.tsx`, `components/cms/AdminFeedbackProvider.tsx`, `components/cms/RootUrlPanel.tsx`, `components/cms/records/MediaPicker.tsx`, `components/cms/records/blog/BlockContentFields.tsx`, `components/cms/records/blog/BlogPublishPanel.tsx`, `components/cms/records/blog/BlogSeoPanel.tsx`, `components/cms/records/blog/BlogSettingsFields.tsx`, `components/cms/records/blog/PageSections.tsx`, `components/cms/records/blog/PublishDateField.tsx`, `components/cms/records/blog/TagsTextField.tsx`, `lib/cms/blogs/block-tree.ts`, `lib/cms/blogs/blocks.ts`, `lib/cms/blogs/public.ts`, `lib/cms/image-guidance.ts`, `lib/cms/site-pages/blog.ts` (type)
- Packages: `lucide-react`, `next/link`, `next/navigation`, `react`
- Consumers (1): `components/cms/records/BlogManagementClient.tsx`
- Fetches: `GET /api/admin/blogs/listing` -> `app/api/admin/blogs/listing/route.ts`

### `CountryPageEditorClient.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/records/MediaPicker.tsx`, `components/cms/records/countryBuiltInContent.ts`, `components/cms/records/seo/CountryPageSeoPanel.tsx`, `components/countries/CountryLandingPage.tsx`, `lib/cms/content.ts` (type), `lib/cms/country-page-schema.ts`, `lib/cms/country-page-seo.ts`, `lib/cms/image-guidance.ts`
- Packages: `lucide-react`, `next/link`, `next/navigation`, `react`
- Consumers (1): `app/admin/dashboard/countries/[countryId]/edit-page/page.tsx`
- Fetches: `GET /api/admin/countries/:param/page` -> `app/api/admin/countries/[id]/page/route.ts`; `PUT /api/admin/countries/:param/page` -> `app/api/admin/countries/[id]/page/route.ts`

### `CountryUniversitiesClient.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/records/MediaPicker.tsx`, `lib/cms/image-guidance.ts`
- Packages: `lucide-react`, `next/link`, `next/navigation`, `react`
- Consumers (1): `app/admin/dashboard/countries/[countryId]/page.tsx`
- Fetches: `POST /api/admin/universities` -> `app/api/admin/universities/route.ts`; `DELETE /api/admin/universities/:param` -> `app/api/admin/universities/[id]/route.ts`

### `MediaPicker.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/media/ImageSizeHint.tsx`, `components/cms/media/uploadMedia.ts`, `components/ui/OptionalImage.tsx`, `lib/cms/image-guidance.ts` (type)
- Packages: `lucide-react`, `next/image`, `next/link`, `react`
- Consumers (14): `components/cms/events/EventFieldEditor.tsx`, `components/cms/pages/CardImageEditors.tsx`, `components/cms/pages/FieldEditor.tsx`, `components/cms/records/BlogPostDesigner.tsx`, `components/cms/records/CountryPageEditorClient.tsx`, `components/cms/records/CountryUniversitiesClient.tsx`, `components/cms/records/UniversityPageBuilderClient.tsx`, `components/cms/records/UniversitySectionSettings.tsx`, `components/cms/records/blog/BlockContentFields.tsx`, `components/cms/records/blog/BlogTaxonomyManager.tsx`, `components/cms/records/blog/ImageGridFields.tsx`, `components/cms/records/blog/PageSections.tsx`, `components/cms/records/blog/RichTextToolbar.tsx`, `components/cms/records/seo/SeoPanel.tsx`
- Fetches: `GET /api/admin/media` -> `app/api/admin/media/route.ts`

### `PostSectionBuilder.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/sectionOptions.ts`
- Packages: `next/image`, `react`
- Consumers (1): `components/cms/records/PostWorkspace.tsx`
- Fetches: `GET /api/admin/media` -> `app/api/admin/media/route.ts`

### `PostWorkspace.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/RootUrlPanel.tsx`, `components/cms/records/PostSectionBuilder.tsx`, `components/cms/records/RichContentEditor.tsx`, `components/cms/records/StructuredContent.tsx`
- Packages: `@tiptap/core`, `next/image`, `next/link`, `next/navigation`, `react`
- Consumers (1): `app/admin/dashboard/posts/[id]/page.tsx`
- Fetches: `GET /api/admin/posts/:param` -> `app/api/admin/posts/[id]/route.ts`; `GET /api/admin/posts/:param/universities` -> `app/api/admin/posts/[id]/universities/route.ts`; `GET /api/admin/countries` -> `app/api/admin/countries/route.ts`; `GET /api/admin/universities` -> `app/api/admin/universities/route.ts`; `PATCH /api/admin/posts/:param` -> `app/api/admin/posts/[id]/route.ts`; `POST /api/admin/posts/:param/universities` -> `app/api/admin/posts/[id]/universities/route.ts`; `DELETE /api/admin/posts/:param/universities/:param` -> `app/api/admin/posts/[id]/universities/[universityId]/route.ts`; `PATCH /api/admin/posts/:param/universities` -> `app/api/admin/posts/[id]/universities/route.ts`; `GET /api/admin/universities/:param` -> `app/api/admin/universities/[id]/route.ts`; `PATCH /api/admin/universities/:param` -> `app/api/admin/universities/[id]/route.ts`; `DELETE /api/admin/posts/:param` -> `app/api/admin/posts/[id]/route.ts`

### `RichContentEditor.tsx`
- Runtime: client · Kind: module
- Packages: `@tiptap/extension-image`, `@tiptap/extension-table`, `@tiptap/extension-text-align`, `@tiptap/extension-text-style`, `@tiptap/extension-youtube`, `@tiptap/react`, `@tiptap/starter-kit`, `next/image`, `react`
- Consumers (2): `components/cms/pages/FieldEditor.tsx`, `components/cms/records/PostWorkspace.tsx`
- Fetches: `GET /api/admin/media` -> `app/api/admin/media/route.ts`

### `StructuredContent.tsx`
- Runtime: shared · Kind: module
- Dependencies: `components/ui/CoordinatedVideoFrame.tsx`, `lib/cms/cloudinary-url.ts`
- Packages: `@tiptap/core`, `next/image`, `react`
- Consumers (3): `app/(site)/posts/[slug]/page.tsx`, `components/cms/records/PostWorkspace.tsx`, `components/site-pages/PolicyContent.tsx`

### `UniversityComponentLibrary.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/UniversitySectionSettings.tsx` (type), `components/cms/sectionOptions.ts`, `components/cms/universitySectionRegistry.tsx`
- Packages: `lucide-react`, `react`
- Consumers (1): `components/cms/records/UniversityPageBuilderClient.tsx`

### `UniversityCountriesClient.tsx`
- Runtime: client · Kind: module
- Packages: `lucide-react`, `next/link`, `react`
- Consumers (1): `app/admin/dashboard/countries/page.tsx`
- Fetches: `GET /api/admin/university-workspace/countries` -> `app/api/admin/university-workspace/countries/route.ts`

### `UniversityPageBuilderClient.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/RootUrlPanel.tsx`, `components/cms/records/MediaPicker.tsx`, `components/cms/records/UniversityComponentLibrary.tsx`, `components/cms/records/UniversitySectionSettings.tsx`, `components/cms/sectionFieldSchemas.ts`, `components/cms/sectionOptions.ts`, `components/cms/univLayoutPreview.tsx`, `components/ui/Faq.tsx`, `components/universities/advancedTraining.tsx`, `components/universities/studentTestimonials.tsx`, `components/universities/univNav.tsx`, `components/universities/universityName.ts`, `lib/cms/content-accuracy.ts` (type), `lib/cms/image-guidance.ts`, `lib/cms/root-slugs/rules.ts`, `lib/cms/section-content.ts`, `lib/cms/university-template.ts`, `lib/cms/university-verification-core.ts`, `lib/cms/university-verification.ts`, `lib/cms/validation.ts` (type), `lib/constants.tsx`, `types/types.ts` (type)
- Packages: `lucide-react`, `next/link`, `next/navigation`, `react`
- Consumers (1): `app/admin/dashboard/universities/[id]/builder/page.tsx`
- Fetches: `GET /api/admin/universities/:param/page` -> `app/api/admin/universities/[id]/page/route.ts`; `GET /api/admin/component-templates` -> `app/api/admin/component-templates/route.ts`; `PUT /api/admin/universities/:param/page` -> `app/api/admin/universities/[id]/page/route.ts`; `POST /api/admin/component-templates` -> `app/api/admin/component-templates/route.ts`; `DELETE /api/admin/component-templates/:param` -> `app/api/admin/component-templates/[id]/route.ts`

### `UniversitySectionSettings.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/MediaPicker.tsx`, `components/cms/sectionFieldSchemas.ts`, `components/cms/sectionOptions.ts`, `lib/cms/image-guidance.ts`, `lib/cms/section-content.ts`, `lib/cms/university-verification-core.ts`, `lib/cms/university-verification.ts`, `types/types.ts` (type)
- Packages: `lucide-react`, `react`
- Consumers (2): `components/cms/records/UniversityComponentLibrary.tsx` (type), `components/cms/records/UniversityPageBuilderClient.tsx`

### `UniversityWorkspaceShell.tsx` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `components/cms/AdminPageHeader.tsx`, `components/cms/AdminSidebar.tsx`
- Packages: `react`
- Consumers (16): `app/admin/dashboard/blogs/authors/page.tsx`, `app/admin/dashboard/blogs/categories/page.tsx`, `app/admin/dashboard/blogs/import/page.tsx`, `app/admin/dashboard/blogs/page.tsx`, `app/admin/dashboard/blogs/redirects/page.tsx`, `app/admin/dashboard/blogs/tags/page.tsx`, `app/admin/dashboard/countries/[countryId]/page.tsx`, `app/admin/dashboard/countries/page.tsx`, `app/admin/dashboard/events/page.tsx`, `app/admin/dashboard/events/registrations/page.tsx`, `app/admin/dashboard/gallery/categories/page.tsx`, `app/admin/dashboard/gallery/page.tsx`, `app/admin/dashboard/global/footer/page.tsx`, `app/admin/dashboard/global/navbar/page.tsx`, `app/admin/dashboard/leads/page.tsx`, `app/admin/dashboard/media/page.tsx`

### `ValidationErrorSummary.tsx` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/validation/editorErrors.ts`
- Consumers: none (orphan)

### `blog/AltText.tsx` _(not described above)_
- Runtime: client · Kind: module
- Consumers (2): `components/cms/records/blog/BlockContentFields.tsx`, `components/cms/records/blog/ImageGridFields.tsx`

### `blog/BlockContentFields.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/MediaPicker.tsx`, `components/cms/records/blog/AltText.tsx`, `components/cms/records/blog/ImageGridFields.tsx`, `components/cms/records/blog/LinkableListEditor.tsx`, `components/cms/records/blog/LinkableTextEditor.tsx`, `components/cms/records/blog/RichTextToolbar.tsx`, `components/cms/records/blog/TableEditor.tsx`, `components/cms/records/blog/YouTubeVideoFields.tsx`, `lib/cms/blogs/blocks.ts`, `lib/cms/blogs/public.ts` (type), `lib/cms/image-guidance.ts`
- Packages: `lucide-react`, `react`
- Consumers (2): `components/cms/records/BlogPostDesigner.tsx`, `components/cms/records/blog/PageSections.tsx`
- Fetches: `GET /api/admin/media` -> `app/api/admin/media/route.ts`

### `blog/BlogDashboard.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/records/blog/blogApi.ts`, `components/ui/OptionalImage.tsx`, `lib/cms/blogs/public.ts` (type), `lib/cms/blogs/seo.ts`
- Packages: `lucide-react`, `next/link`, `next/navigation`, `react`
- Consumers (1): `components/cms/records/BlogManagementClient.tsx`
- Fetches: `GET /api/admin/me` -> `app/api/admin/me/route.ts`

### `blog/BlogLegacyImport.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/records/blog/blogApi.ts`
- Packages: `lucide-react`, `react`
- Consumers (1): `app/admin/dashboard/blogs/import/page.tsx`

### `blog/BlogListingArticles.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/OptionalImage.tsx`, `lib/cms/blogs/listing.ts`
- Packages: `lucide-react`, `next/link`, `react`
- Consumers (1): `components/cms/pages/FieldEditor.tsx`
- Fetches: `GET /api/admin/blogs/listing` -> `app/api/admin/blogs/listing/route.ts`

### `blog/BlogListingPreview.tsx`
- Runtime: client · Kind: module
- Dependencies: `lib/cms/blogs/listing.ts`, `lib/cms/homepage/content.ts` (type), `lib/cms/site-pages/blog.ts`
- Packages: `react`
- Consumers (1): `components/cms/pages/SitePageEditorClient.tsx`
- Fetches: `GET /api/admin/blogs/listing` -> `app/api/admin/blogs/listing/route.ts`

### `blog/BlogPublishPanel.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/blog/blogApi.ts`, `lib/cms/blogs/public.ts` (type)
- Packages: `react`
- Consumers (2): `components/cms/records/BlogManagementClient.tsx` (type), `components/cms/records/BlogPostDesigner.tsx`

### `blog/BlogRedirectsManager.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/records/blog/blogApi.ts`
- Packages: `lucide-react`, `react`
- Consumers (1): `app/admin/dashboard/blogs/redirects/page.tsx`

### `blog/BlogSectionTabs.tsx`
- Runtime: shared · Kind: module
- Packages: `next/link`
- Consumers (6): `app/admin/dashboard/blogs/authors/page.tsx`, `app/admin/dashboard/blogs/categories/page.tsx`, `app/admin/dashboard/blogs/import/page.tsx`, `app/admin/dashboard/blogs/page.tsx`, `app/admin/dashboard/blogs/redirects/page.tsx`, `app/admin/dashboard/blogs/tags/page.tsx`

### `blog/BlogSeoPanel.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/seo/SeoPanel.tsx`, `lib/cms/blogs/public.ts` (type), `lib/cms/blogs/seo.ts`
- Consumers (1): `components/cms/records/BlogPostDesigner.tsx`

### `blog/BlogSettingsFields.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/records/blog/blogApi.ts`, `lib/cms/blogs/public.ts` (type)
- Packages: `lucide-react`, `next/link`, `react`
- Consumers (1): `components/cms/records/BlogPostDesigner.tsx`

### `blog/BlogTaxonomyManager.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/records/MediaPicker.tsx`, `components/cms/records/blog/blogApi.ts`, `lib/cms/image-guidance.ts`
- Packages: `lucide-react`, `react`
- Consumers (3): `app/admin/dashboard/blogs/authors/page.tsx`, `app/admin/dashboard/blogs/categories/page.tsx`, `app/admin/dashboard/blogs/tags/page.tsx`

### `blog/HyperlinkModal.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/blog/InternalLinkSearchInput.tsx`
- Packages: `lucide-react`, `react`
- Consumers (1): `components/cms/records/blog/RichTextEditorV2.tsx`

### `blog/ImageGridFields.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/blog-details/ArticleImageGrid.tsx`, `components/cms/records/MediaPicker.tsx`, `components/cms/records/blog/AltText.tsx`, `components/ui/OptionalImage.tsx`
- Packages: `lucide-react`
- Consumers (2): `components/cms/events/EventFieldEditor.tsx`, `components/cms/records/blog/BlockContentFields.tsx`

### `blog/InternalLinkPickerModal.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `lib/cms/blogs/internal-link-search.ts`
- Packages: `lucide-react`, `react`
- Consumers (3): `components/cms/records/blog/LinkableListEditor.tsx`, `components/cms/records/blog/RichTextToolbar.tsx`, `components/cms/records/blog/TableEditor.tsx`

### `blog/InternalLinkSearchInput.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `lib/cms/blogs/internal-link-search.ts`
- Packages: `lucide-react`, `react`
- Consumers (1): `components/cms/records/blog/HyperlinkModal.tsx`

### `blog/LinkableListEditor.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/blog/InternalLinkPickerModal.tsx`
- Packages: `lucide-react`, `react`
- Consumers (1): `components/cms/records/blog/BlockContentFields.tsx`

### `blog/LinkableTextEditor.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/blog/RichTextEditorV2.tsx`
- Consumers (1): `components/cms/records/blog/BlockContentFields.tsx`

### `blog/PageSections.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/blog-details/ArticleBlocks.tsx`, `components/cms/records/MediaPicker.tsx`, `components/cms/records/blog/BlockContentFields.tsx`, `lib/cms/blogs/public.ts`
- Packages: `lucide-react`
- Consumers (1): `components/cms/records/BlogPostDesigner.tsx`

### `blog/PublishDateField.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `lib/cms/blogs/dates.ts`
- Consumers (1): `components/cms/records/BlogPostDesigner.tsx`

### `blog/RichTextEditorV2.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/blog/HyperlinkModal.tsx`, `lib/cms/blogs/rich-text-json.ts`
- Packages: `@tiptap/core`, `@tiptap/extension-link`, `@tiptap/extension-text-style`, `@tiptap/react`, `@tiptap/starter-kit`, `lucide-react`, `react`
- Consumers (1): `components/cms/records/blog/LinkableTextEditor.tsx`

### `blog/RichTextToolbar.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/records/MediaPicker.tsx`, `components/cms/records/blog/InternalLinkPickerModal.tsx`, `components/cms/records/blog/pasteToRichText.ts`, `lib/cms/blogs/rich-text.ts`, `lib/cms/image-guidance.ts`
- Packages: `lucide-react`, `react`
- Consumers (1): `components/cms/records/blog/BlockContentFields.tsx`

### `blog/TableEditor.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/records/blog/InternalLinkPickerModal.tsx`, `lib/cms/blogs/table.ts`
- Packages: `lucide-react`, `react`
- Consumers (1): `components/cms/records/blog/BlockContentFields.tsx`

### `blog/TagsTextField.tsx` _(not described above)_
- Runtime: client · Kind: module
- Packages: `react`
- Consumers (3): `components/cms/records/BlogPostDesigner.tsx`, `components/cms/records/seo/SeoPanel.tsx`, `components/cms/records/seo/TagChipsInput.tsx`

### `blog/YouTubeVideoFields.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `lib/cms/blogs/youtube.ts`
- Packages: `lucide-react`
- Consumers (2): `components/cms/events/EventFieldEditor.tsx`, `components/cms/records/blog/BlockContentFields.tsx`

### `blog/blogApi.ts`
- Runtime: shared · Kind: module
- Consumers (6): `components/cms/records/blog/BlogDashboard.tsx`, `components/cms/records/blog/BlogLegacyImport.tsx`, `components/cms/records/blog/BlogPublishPanel.tsx`, `components/cms/records/blog/BlogRedirectsManager.tsx`, `components/cms/records/blog/BlogSettingsFields.tsx`, `components/cms/records/blog/BlogTaxonomyManager.tsx`

### `blog/pasteToRichText.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/blogs/rich-text.ts`
- Consumers (1): `components/cms/records/blog/RichTextToolbar.tsx`

### `countryBuiltInContent.ts`
- Runtime: shared · Kind: module
- Dependencies: `components/ui/Faq.tsx`, `lib/cms/content.ts` (type), `lib/cms/country-page-schema.ts` (type), `lib/cms/overrides.ts`, `lib/constants.tsx`
- Packages: `react`
- Consumers (1): `components/cms/records/CountryPageEditorClient.tsx`
- Assets: `/countries/russia/russia-map.svg`, `/home/mbbs-abroad-russia.jpg`

### `countryRecordsClient.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/RootUrlPanel.tsx`
- Packages: `next/link`, `react`
- Consumers: none (orphan)
- Fetches: `GET /api/admin/countries` -> `app/api/admin/countries/route.ts`; `DELETE /api/admin/countries/:param` -> `app/api/admin/countries/[id]/route.ts`
- Hazards: missing-asset (line 118): `/countries/russia/hero.webp` is not in public/

### `postsClient.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`
- Packages: `next/image`, `next/link`, `next/navigation`, `react`
- Consumers (1): `app/admin/dashboard/posts/page.tsx`
- Fetches: `GET /api/admin/posts` -> `app/api/admin/posts/route.ts`; `GET /api/admin/universities` -> `app/api/admin/universities/route.ts`; `GET /api/admin/posts/:param` -> `app/api/admin/posts/[id]/route.ts`; `PATCH /api/admin/posts/:param/status` -> `app/api/admin/posts/[id]/status/route.ts`; `DELETE /api/admin/posts/:param` -> `app/api/admin/posts/[id]/route.ts`; `POST /api/admin/posts/:param/duplicate` -> `app/api/admin/posts/[id]/duplicate/route.ts`
- Hazards: missing-asset (line 63): `/countries/russia/hero.webp` is not in public/

### `seo/CountryPageSeoPanel.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/seo/SeoPanel.tsx`, `components/cms/records/seo/TagChipsInput.tsx`, `lib/cms/country-page-schema.ts` (type), `lib/cms/country-page-seo.ts`
- Consumers (1): `components/cms/records/CountryPageEditorClient.tsx`

### `seo/SeoPanel.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/MediaPicker.tsx`, `components/cms/records/blog/TagsTextField.tsx`, `lib/cms/blogs/seo.ts` (type)
- Packages: `lucide-react`, `react`
- Consumers (2): `components/cms/records/blog/BlogSeoPanel.tsx`, `components/cms/records/seo/CountryPageSeoPanel.tsx`

### `seo/TagChipsInput.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/blog/TagsTextField.tsx`
- Packages: `lucide-react`, `react`
- Consumers (1): `components/cms/records/seo/CountryPageSeoPanel.tsx`

### `universityRecordsClient.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/RootUrlPanel.tsx`
- Packages: `next/link`, `react`
- Consumers (1): `app/admin/dashboard/universities/page.tsx`
- Fetches: `GET /api/admin/universities` -> `app/api/admin/universities/route.ts`; `DELETE /api/admin/universities/:param` -> `app/api/admin/universities/[id]/route.ts`; `PATCH /api/admin/universities/:param` -> `app/api/admin/universities/[id]/route.ts`
- Hazards: missing-asset (line 68): `/universities/image.webp` is not in public/

<!-- graph:generated:end -->
