# Directory: components/cms

Gallery Website Pages preview receives published Gallery data as serializable server props. `pages/SitePageEditorClient.tsx` applies the pure merge from `lib/cms/gallery/preview.ts`; it must not import the server-only `gallery/cards.ts` loader. Gallery album removal uses the existing shared confirmation provider and DELETE route; state-sensitive authorization is enforced again on the locked database row.

Verification fix: `univLayoutPreview.tsx` leaves authored empty FAQ lists empty when `clearDefaults` is enabled; only legacy compositions retain the shared FAQ fallback.

Legacy page parity: the University Page Builder seeds an unsaved inherited baseline from the same rendered legacy component defaults when a university has no CMS page. It flags shared claims for review, preserves that source in version snapshots, retains fee table groupings and source icons, and offers a protected full-screen Save & Preview view.

Primary Purpose: In-app CMS authoring UI for `/admin/dashboard` — `dashboardClient.tsx` (the dashboard itself), form-pane widgets, the editable-page composer and its preview renderers. Everything is client-side; no DB access (content goes through `/api/admin/content` and `/api/admin/pages`).

Permissions/Auth: admin only. `app/admin/dashboard/page.tsx` checks the session before rendering `dashboardClient.tsx`; every API it calls enforces the session too.

- `AdminFeedbackProvider.tsx`: shared Admin toast stack and accessible confirmation dialog. Blog editor actions use it for operation results, validation/network feedback, and confirmed destructive or publication-state actions.

### `dashboardClient.tsx`

[dashboardClient.tsx]: Authenticated SaaS dashboard with a database-backed overview, country/university tables, server search/status/recent filters, sorting, 25-row pagination, real status/component statistics, built-in fallback route labeling, CRUD/duplicate/publish/unpublish/Move-to-Top actions, tabbed editor, SEO fields, responsive page preview, and existing live-route text overrides. Data is loaded from `/api/admin/content`, `/api/admin/me`, `/api/admin/pages`, and `/api/admin/universities`; every mutation is authorized again by its API route. Unsupported media/user/role/audit/settings modules are not exposed as navigation.

- **Runtime:** client. **Consumers:** `app/admin/dashboard/page.tsx`.

## Files

### `sectionOptions.ts`

[sectionOptions.ts]: Registry of section types the editor can compose. `SECTION_OPTIONS` mirrors the live university layout and Russia-derived country components; each option includes a category, description and editor field mapping. Exports `getSectionOption(type)` and `blankTypedSection(type)`.

- **Runtime:** no directive (pure data/helpers).
- **Consumers:** `components/cms/sectionEditor.tsx`, `components/cms/univLayoutPreview.tsx`.
- **Auth:** admin UI.

### `sectionEditor.tsx`

[sectionEditor.tsx]: Generic page-component list editor for the CMS dashboard (country/content pages): searchable categorized library, add, independent duplicate, heading/body editing, visibility, drag-and-drop plus up/down reorder and remove. University pages no longer use it (their fields live in `records/UniversitySectionSettings.tsx`). Re-exports `isEmptySectionData` from `lib/cms/section-content.ts`. Pure controlled component: `sections` + `onChange(next)` + `active`.

- **Runtime:** client (`"use client"`; modal dialog state and native drag events).
- **Dependencies:** `lucide-react` (ArrowUp/ArrowDown/ChevronDown/Plus/Trash2), `./smallerComponents` (Card/Field), `./sectionOptions`.
- **Consumers:** `app/admin/dashboard/page.tsx` (replaced the old inline `Page sections` card).
- **Auth:** admin UI.

### `univLayoutPreview.tsx`

[univLayoutPreview.tsx]: Shared university page renderer used by the dashboard preview, the University Page Builder canvas and the public `/mbbs-abroad/[slug]/[universitySlug]` route. `clearDefaults` is on for CMS-authored pages and off for `inherited-legacy` pages (preview and public route agree), so inherited pages keep the original design attributes (icons, colours, legacy images) by position. `mode="public"` (default) renders what visitors see: hidden components are skipped and, when `clearDefaults` is on, so are components without content (`lib/cms/section-content.ts`), which previously rendered as blank blocks; the sub-nav lists only rendered components. `mode="editor"` renders every stored instance in order inside a selectable frame (`data-section-id`, `data-section-state`, outline when `selectedId` matches, `onSelect`), with editor-only placeholders for hidden and empty components; links/forms inside the canvas do not navigate. Section and Hero renderers are memoised. Heading/body editor aliases never blank authored fields; build-hashed `/_next/` image paths are ignored; the university description renders once.

- **Runtime:** client (`"use client"`).
- **Dependencies:** `universitySectionRegistry` (13 section components + boundaries), `universityName.ts` (`withUniversityName`, `slugToUniversityName`), `/countries/mbbs-russia/RussiaBanner`, `/universities/univNav`, `/universities/studentTestimonials`, `ui/Faq`, `images/EventContactForm`, `./sectionOptions`.
- **Consumers:** `app/admin/dashboard/page.tsx` — rendered in the preview pane when no live route is selected and `active === "universities"`; `countries` still render `Template`.
- **Auth:** admin UI.

### `previewSection.tsx`

[previewSection.tsx]: Live-route preview (see its header comment): clicking a "Live routes" item stores it in `useCmsStore` and this component renders that page inline. Now edit-aware: every content-bearing wrapper is a `SectionHitbox` — clicking selects `<pageKey>:<type>` in the store (`activeSection` + `editRequest` bump) — and `useCmsStore.overrides` values are laid over `lib/constants.tsx` content (countries) / `buildSectionProps` defaults (universities), so in-memory edits render immediately. Sections without prop-driven copy (EligibilitySection/SSMUDurations/StepsSSMU/stepSection/EventContactForm/MBBSAbroadHero/AboutRussia/Faq/StudentTestimonials) are hitboxes marked `readOnly`. A tail `EditorHint` explains the flow until something is selected.

### `sectionHitbox.tsx`

[sectionHitbox.tsx]: Client wrapper making a previewed section clickable: green inset ring on hover, ring + "Editing" chip when active; writes `activeSection` (and bumps `editRequest`) via `useCmsStore.setActiveSection`. `readonly` prop only affects the aria-label.

### `liveSectionEditor.tsx`

[liveSectionEditor.tsx]: The form-pane editor while a live page preview is active. Parses `activeSection` (`<kind>:<slug>:<type>`), seeds values in `getSectionSeed` — countries from `getCountryContent` (CountryContent fields), universities from `getUniversityContent` + `RUSSIA_BANNER_DEFAULTS` (hero) or the section's `DEFAULT_CONTENT` through `withUniversityName` — then renders one input per `FieldSpec` (text/textarea/list) from `sectionFieldSchemas`. Edits go to `store.setOverride`; empty/blank values fall back to the seed (see `effectiveOverrides`). "Revert" clears one section's override, "Reset all edits for this page" clears `u:<slug>:*` / `c:<slug>:*`. Makes no API calls itself; edits stay in the store until the dashboard footer saves them (`dashboardClient.tsx`).

### `sectionFieldSchemas.ts`

[sectionFieldSchemas.ts]: Per-section editor field specs + display names. University keys = university section component prop names; country keys = `CountryContent` fields (`heroTitle`, `heroSubtitle`, `intro`, `whyPoints`, `eligibility`, `languages`, `currency`). `getSectionSchema(active, type)` returns fields + `readOnly` flag; `getSectionLabel` gives the header title.

### `universitySectionRegistry.tsx`

[universitySectionRegistry.tsx]: Shared wiring of the 13 university section components + their `DEFAULT_CONTENT`s (previously inline in `univLayoutPreview.tsx`): `UNIVERSITY_SECTIONS` registry, `UNIV_TYPE_BY_ANCHOR` (live-route nav anchor → type key), `buildSectionProps(type, name, overrides)` (DEFAULT_CONTENT → `withUniversityName` → caller props, with `blankAnchorId` deduping) and the `SectionErrorBoundary` copied from `components/universities/sections.tsx`.

### `template.tsx`

[template.tsx]: Generic skeleton preview (title hero + label/heading/body blocks). Still the fallback for `active === "countries"`. Unchanged.

### `smallerComponents.tsx`

[smallerComponents.tsx]: `SectionLabel`, `StatusBadge`, `Card`, `Field` primitives used by the dashboard/editor. Unchanged.

## Posts and media CMS

- `records/postsClient.tsx` is the DB-backed Posts table at `/admin/dashboard/posts`; it supports search, country/status filters, sorting, pagination, counts, duplicate, publish/unpublish, archive, delete confirmation, and links into a post workspace. The sidebar loads all post pages from `/api/admin/posts`, grouped by live country names.
- `records/PostWorkspace.tsx` is the country post workspace at `/admin/dashboard/posts/[id]`. It edits page fields, status, country, associated universities, content, sections, SEO, and preview. Saves go to the authenticated `/api/admin/posts/:id` and nested university APIs.
- `records/RichContentEditor.tsx` is the Tiptap JSON editor. It accepts structured text, approved image URLs, tables, lists, links and YouTube embeds; it does not render arbitrary HTML or execute scripts.
- `records/PostSectionBuilder.tsx` configures only the types in `POST_SECTION_OPTIONS`; instances can be added, edited, duplicated, removed, toggled and reordered, with typed form controls and media selection.
- `records/StructuredContent.tsx` renders validated Tiptap JSON as React nodes with an allowlisted node/mark set.
- `media/MediaLibraryClient.tsx` manages the `/admin/dashboard/media` catalog and calls protected upload/list/metadata/delete endpoints. The API stores metadata in PostgreSQL and binaries through `lib/cms/storage.ts`.
- Public authored routes are `/mbbs-abroad`, `/mbbs-abroad/[slug]`, and `/mbbs-abroad/[slug]/[universitySlug]`; the legacy `/posts` routes remain for compatibility. Public readers require published status, active country, and eligible publication time.
- The separate built-in country and university editor still uses `cms_content` and `cms_page_overrides`; the Posts CMS uses `cms_pages`, `cms_sections`, `cms_seo`, `cms_page_versions`, `cms_page_universities`, and redirects.
# University builder now recognizes an ordered Hero section and stores new universities with an empty, 16-section database template. CMS-managed testimonials read their saved entries; the existing hardcoded testimonial display remains for legacy pages without CMS snapshots.
# Section editor now exposes the component prop schemas as simple controls, plus repeatable faculty/accreditation/event items with images, safe icon choices and links. University page validation allowlists these fields and their media/URL formats.
- `sectionFieldSchemas.ts` exports `getUniversityPageFields(type)` (live-editor fields plus University Page Builder-only fields: overview badge, accreditation checklist, FMGE quote/video/pathways/standards, Why Choose Us training card, eligibility footer highlight, benefits video, hostel mess highlights, testimonials heading/intro) and `UNIVERSITY_SECTION_IMAGES` (each component's replaceable photo: `data.imageUrl`/`imageAlt` -> component prop). The legacy dashboard live editor still uses `getSectionSchema` unchanged.
- Error isolation (2026-11-12): `SectionErrorBoundary` (universitySectionRegistry.tsx) takes `resetKey` (a failed section re-renders when its data changes) and `fallback`. `univLayoutPreview.tsx` wraps every component including the Hero; in editor mode a failing component shows an editor-only "Could not display" placeholder (`data-editor-placeholder="error"`) with the error message, while public pages render nothing for it. Its `imageOf` passes section images through `imageSource`, and the gallery skips unusable image URLs.
- `homepage/HomepageEditorClient.tsx` (Main Page, `/admin/dashboard/main-page`): component manager (19 homepage components in the original order; show/hide, move, duplicate where allowed, remove with confirmation, Add Component from the registry), live preview with the real components (desktop/tablet/mobile, click-to-edit), settings panel generated from each component's field spec (text, markup-free textarea, url with route validation, Media Library images with "use the original image", lists, rows), Save Draft / Preview Page (`?preview=1`) / Publish / Update Published Page / Unpublish / Version history (load any earlier version). Starts from the original homepage content when nothing is saved. The dashboard sidebars (`dashboardClient.tsx`, `records/UniversityWorkspaceShell.tsx`) list Main Page below Overview.
- Main Page fixes (2026-11-13) in `homepage/HomepageEditorClient.tsx`: the hero search bar is kept directly after the hero banner and moves with it (its own move buttons are disabled); `youtube` fields validate YouTube links and link to the video; url fields honour per-field `allow` protocols and flag empty destinations; "Study MBBS abroad" country cards are loaded from `/api/content/countries` into the editor (also into the saved baseline) with "Add a country from the Countries list" (sets `/countries/<slug>`) and "Reload all cards". Main Page contains only homepage components and never loads or saves footer data. Row editors carry `data-field` / `data-row` attributes (tests).
- `global/GlobalFooterEditorClient.tsx` is the standalone Global Components > Footer editor at `/admin/dashboard/global/footer`. It reuses `FOOTER_COMPONENT.fields`, `FieldEditor`/MediaPicker, link validation, existing `/api/admin/footer` draft/publish/unpublish/version APIs, and the shared Footer renderer for preview. The footer remains rendered once by `app/(site)/layout.tsx`.
- Website Pages (2026-11-13): `pages/CmsPageEditor.tsx` is the shared page editor (was HomepageEditorClient) configured by `PageEditorConfig`; `homepage/HomepageEditorClient.tsx` is now its Main Page config (footer, hero search bar rules) and `pages/SitePageEditorClient.tsx` builds the config for each Website Page (Collections overview previews Upcoming Events data; Blog full preview can show a draft post with `?preview=1&post=<slug>`). `pages/FieldEditor.tsx`: all field editors incl. slug, PDF document picker (upload / Media Library / link), archived-row styling and remove confirmation. `WebsitePagesNav.tsx`: "Website pages" sidebar section (Navbar order, expandable groups; `compact` collapses on small screens) used by `dashboardClient.tsx` and `records/UniversityWorkspaceShell.tsx` (both sidebars now scroll). `media/MediaLibraryClient.tsx` shows PDF documents and accepts PDF uploads.
- Admin dashboard redesign (2026-11-13): `AdminSidebar.tsx` is the single sidebar for every CMS screen with a sidebar (dashboard overview and built-in page tables in `dashboardClient.tsx`; `records/UniversityWorkspaceShell.tsx` for All Countries, country universities, Media Library and Global Components › Footer). Sections in order: Dashboard (Overview) · Website pages (`WebsitePagesNav.tsx`, public Navbar order; Home = Main Page editor, Countries = country landing pages) · University management (All Countries) · Global components (Footer, accessible name "Global Components Footer") · Media (Media Library) · Account (administrator email from `/api/admin/me` when not passed, Sign out). Desktop: fixed 272px column (content beside it uses the literal class `lg:pl-[272px]`; a string constant exported from this client module is not readable from server components) that scrolls on its own only when taller than the window; below lg a hamburger (`aria-controls="admin-sidebar"`) opens a drawer that closes on a link, Escape, the backdrop or a resize to desktop, locking page scroll meanwhile. Active items carry `aria-current="page"`; `/admin/dashboard/countries` highlights All Countries unless the path is an `/edit-page` editor (then Website pages › Countries). The duplicate "Main Page" item and the instructional cards were removed. `AdminPageHeader.tsx` (no hooks): breadcrumb (`nav[aria-label=Breadcrumb]`), title, optional description, one "Preview website" link and page actions; used by the shell and the dashboard overview/table screens. Overview (`dashboardClient.tsx`): welcome header, six statistic cards (`data-stat`) with one "Live counts from the CMS database." caption (the per-card captions and the gradient hero banner are gone), recent countries/universities, last update, built-in pages shortcut.
- Responsive (2026-11-24): `AdminSidebar.tsx` — the closed drawer below lg is also `invisible` (visibility is in its transition), so its off-screen links are no longer keyboard-focusable.

## Update 2026-11-14: university content cleanup

- `univLayoutPreview.tsx#universitySectionState(section, clearDefaults, name)`: shared "content / empty / hidden" rule for the renderer and the builder's list and counts; sample-only components (non-sample universities) and testimonials without items are empty. The CMS hero no longer falls back to the banner's built-in 4.0 rating, "English" or currency (empty = not shown).
- `records/UniversityPageBuilderClient.tsx`: the legacy import uses `universityDefaults` (sample-only components start empty, no placeholder testimonials, hero facts only from the university's own legacy content). Review UI: one-line `data-testid="content-review-status"` ("Content to check · N fields may not match this university" + "Show details") only while findings exist; findings in the collapsible `data-testid="content-review"` panel; per-component note "Content to check". Hints only since 2026-12-31: there is no review dialog and neither the builder nor the server blocks publishing.
- `liveSectionEditor.tsx`: seeds university sections with `universityDefaults`; hero rating/languages/currency only for universities with their own legacy content.
- `univLayoutPreview.tsx`: on INHERITED pages (`clearDefaults` false) every stored section goes through `components/universities/inheritedContent#inheritedSectionForDisplay` before rendering and before `universitySectionState` decides content/empty, so the builder preview, its component list/counts and the public page agree; a sample-only component left out this way shows an editor-only note ("Holds only the sample university's content…"). The public route `app/(site)/mbbs-abroad/[slug]/[universitySlug]/page.tsx` applies the same function on the server, so the stored sample text never reaches the browser.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 35 source file(s) in `components/cms/` and its subfolders that have no AGENT_CONTEXT.md of their own. Paths are repo-relative; `(type)` = `import type` only.

### `AdminFeedbackProvider.tsx`
- Runtime: client · Kind: module
- Packages: `lucide-react`, `react`
- Consumers (30): `app/admin/layout.tsx`, `components/cms/dashboardClient.tsx`, `components/cms/events/EventPageBuilder.tsx`, `components/cms/events/EventRegistrations.tsx`, `components/cms/events/EventsDashboard.tsx`, `components/cms/gallery/GalleryAlbumBuilder.tsx`, `components/cms/gallery/GalleryAlbumsDashboard.tsx`, `components/cms/gallery/GalleryPhotoPanel.tsx`, `components/cms/gallery/GalleryReplaceImage.tsx`, `components/cms/global/GlobalComponentEditor.tsx`, `components/cms/media/MediaLibraryClient.tsx`, `components/cms/pages/CmsPageEditor.tsx`, `components/cms/pages/FieldEditor.tsx`, `components/cms/records/BlogManagementClient.tsx`, `components/cms/records/BlogPostDesigner.tsx`, `components/cms/records/CountryPageEditorClient.tsx`, `components/cms/records/CountryUniversitiesClient.tsx`, `components/cms/records/MediaPicker.tsx`, `components/cms/records/PostWorkspace.tsx`, `components/cms/records/UniversityPageBuilderClient.tsx`, ... (+10 more; `npm run graph -- --file components/cms/AdminFeedbackProvider.tsx`)

### `AdminPageHeader.tsx`
- Runtime: shared · Kind: module
- Packages: `lucide-react`, `react`
- Consumers (2): `components/cms/dashboardClient.tsx`, `components/cms/records/UniversityWorkspaceShell.tsx`

### `AdminSidebar.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/WebsitePagesNav.tsx`
- Packages: `lucide-react`, `next/link`, `next/navigation`, `react`
- Consumers (2): `components/cms/dashboardClient.tsx`, `components/cms/records/UniversityWorkspaceShell.tsx`
- Fetches: `GET /api/admin/me` -> `app/api/admin/me/route.ts`; `POST /api/admin/logout` -> `app/api/admin/logout/route.ts`

### `RootUrlPanel.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `lib/cms/root-slugs/rules.ts`
- Packages: `react`
- Consumers (7): `components/cms/events/EventPageBuilder.tsx`, `components/cms/gallery/GalleryAlbumBuilder.tsx`, `components/cms/records/BlogPostDesigner.tsx`, `components/cms/records/PostWorkspace.tsx`, `components/cms/records/UniversityPageBuilderClient.tsx`, `components/cms/records/countryRecordsClient.tsx`, `components/cms/records/universityRecordsClient.tsx`
- Fetches: `GET /api/admin/root-slugs` -> `app/api/admin/root-slugs/route.ts`

### `WebsitePagesNav.tsx`
- Runtime: client · Kind: module
- Dependencies: `lib/cms/site-pages/nav.ts`
- Packages: `lucide-react`, `next/link`, `next/navigation`, `react`
- Consumers (1): `components/cms/AdminSidebar.tsx`

### `dashboardClient.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/AdminPageHeader.tsx`, `components/cms/AdminSidebar.tsx`, `components/cms/liveSectionEditor.tsx`, `components/cms/previewSection.tsx`, `components/cms/sectionEditor.tsx`, `components/cms/smallerComponents.tsx`, `components/cms/univLayoutPreview.tsx`, `components/countries/CountryEntryPage.tsx`, `store/cmsStore.ts`, `types/types.ts` (type)
- Packages: `lucide-react`, `next/image`, `next/link`, `next/navigation`, `react`
- Consumers (1): `app/admin/dashboard/page.tsx`
- Assets: `/about-us/bengaluru.webp`
- Fetches: `GET /api/admin/overview` -> `app/api/admin/overview/route.ts`; `GET /api/admin/me` -> `app/api/admin/me/route.ts`; `GET /api/admin/content` -> `app/api/admin/content/route.ts`; `GET /api/admin/universities` -> `app/api/admin/universities/route.ts`; `GET /api/admin/pages` -> `app/api/admin/pages/route.ts`; `PUT /api/admin/pages` -> `app/api/admin/pages/route.ts`; `DELETE /api/admin/pages` -> `app/api/admin/pages/route.ts`; `DELETE /api/admin/content/:param` -> `app/api/admin/content/[id]/route.ts`; `PATCH /api/admin/content/:param` -> `app/api/admin/content/[id]/route.ts`; `POST /api/admin/content` -> `app/api/admin/content/route.ts`; `PATCH /api/admin/content/:param/top` -> `app/api/admin/content/[id]/top/route.ts`; `POST /api/admin/logout` -> `app/api/admin/logout/route.ts`; `DELETE /api/admin/content/:param` -> `app/api/admin/content/[id]/route.ts`
- Hazards: missing-asset (line 790): `/countries/russia/hero.webp` is not in public/; missing-asset (line 799): `/countries/russia/card.webp` is not in public/; missing-asset (line 830): `/countries/example/social.webp` is not in public/

### `events/EventFieldEditor.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/MediaPicker.tsx`, `components/cms/records/blog/ImageGridFields.tsx`, `components/cms/records/blog/YouTubeVideoFields.tsx`, `lib/cms/events/dates.ts`, `lib/cms/events/fields.ts` (type)
- Packages: `lucide-react`, `react`
- Consumers (3): `components/cms/events/EventPageBuilder.tsx`, `components/cms/events/EventRegistrations.tsx`, `components/cms/events/EventsDashboard.tsx`

### `events/EventPageBuilder.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/RootUrlPanel.tsx`, `components/cms/events/EventFieldEditor.tsx`, `components/events/EventDetails.tsx`, `lib/cms/blogs/blocks.ts`, `lib/cms/events/blocks.ts`, `lib/cms/events/dates.ts`, `lib/cms/events/deletion-copy.ts`, `lib/cms/events/fields.ts`, `lib/cms/events/public.ts`, `lib/cms/validation/editorErrors.ts`
- Packages: `lucide-react`, `next/navigation`, `react`
- Consumers (2): `app/admin/dashboard/events/[id]/page.tsx`, `app/admin/dashboard/events/new/page.tsx`
- Fetches: `GET /api/admin/events/:param` -> `app/api/admin/events/[id]/route.ts`; `DELETE /api/admin/events/:param` -> `app/api/admin/events/[id]/route.ts`; `DELETE /api/admin/events/:param/schedule` -> `app/api/admin/events/[id]/schedule/route.ts`; `GET /api/admin/events/:param` -> `app/api/admin/events/[id]/route.ts`

### `events/EventRegistrations.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/events/EventFieldEditor.tsx`
- Packages: `react`
- Consumers (1): `app/admin/dashboard/events/registrations/page.tsx`
- Fetches: `GET /api/admin/events` -> `app/api/admin/events/route.ts`; `GET /api/admin/events/registrations` -> `app/api/admin/events/registrations/route.ts`; `PATCH /api/admin/events/registrations/:param` -> `app/api/admin/events/registrations/[id]/route.ts`

### `events/EventsDashboard.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/events/EventFieldEditor.tsx`, `components/ui/OptionalImage.tsx`, `lib/cms/events/dates.ts`, `lib/cms/events/deletion-copy.ts`
- Packages: `lucide-react`, `next/link`, `react`
- Consumers (1): `app/admin/dashboard/events/page.tsx`
- Fetches: `GET /api/admin/events` -> `app/api/admin/events/route.ts`; `DELETE /api/admin/events/:param` -> `app/api/admin/events/[id]/route.ts`; `POST /api/admin/events/:param/:param` -> `app/api/admin/events/[id]/archive/route.ts`

### `gallery/GalleryAlbumBuilder.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/RootUrlPanel.tsx`, `components/cms/gallery/GalleryComponentSettings.tsx`, `components/cms/gallery/GalleryMediaPicker.tsx`, `components/cms/gallery/GalleryPhotoPanel.tsx`, `components/cms/gallery/galleryPhotoSources.ts`, `components/cms/gallery/galleryUpload.ts`, `components/gallery/AlbumRenderer.tsx`, `lib/cms/blogs/youtube.ts`, `lib/cms/gallery/model.ts`
- Packages: `lucide-react`, `next/link`, `next/navigation`, `react`
- Consumers (2): `app/admin/dashboard/gallery/[id]/page.tsx`, `app/admin/dashboard/gallery/new/page.tsx`
- Fetches: `GET /api/admin/gallery/categories` -> `app/api/admin/gallery/categories/route.ts`; `GET /api/admin/gallery/albums` -> `app/api/admin/gallery/albums/route.ts`; `GET /api/admin/gallery/albums/:param` -> `app/api/admin/gallery/albums/[id]/route.ts`; `GET /api/admin/gallery/events` -> `app/api/admin/gallery/events/route.ts`; `POST /api/admin/gallery/albums` -> `app/api/admin/gallery/albums/route.ts`; `PUT /api/admin/gallery/albums/:param` -> `app/api/admin/gallery/albums/[id]/route.ts`; `GET /api/admin/gallery/albums/:param` -> `app/api/admin/gallery/albums/[id]/route.ts`; `POST /api/admin/gallery/albums/:param/publish` -> `app/api/admin/gallery/albums/[id]/[action]/route.ts`; `POST /api/admin/gallery/albums/:param/:param` -> `app/api/admin/gallery/albums/[id]/[action]/route.ts`; `DELETE /api/admin/gallery/albums/:param` -> `app/api/admin/gallery/albums/[id]/route.ts`

### `gallery/GalleryAlbumsDashboard.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`
- Packages: `lucide-react`, `next/link`, `next/navigation`, `react`
- Consumers (1): `app/admin/dashboard/gallery/page.tsx`
- Fetches: `GET /api/admin/gallery/categories` -> `app/api/admin/gallery/categories/route.ts`; `GET /api/admin/gallery/albums` -> `app/api/admin/gallery/albums/route.ts`; `DELETE /api/admin/gallery/albums/:param` -> `app/api/admin/gallery/albums/[id]/route.ts`; `POST /api/admin/gallery/albums/:param/:param` -> `app/api/admin/gallery/albums/[id]/[action]/route.ts`

### `gallery/GalleryCategoriesManager.tsx` _(not described above)_
- Runtime: client · Kind: module
- Packages: `react`
- Consumers (1): `app/admin/dashboard/gallery/categories/page.tsx`
- Fetches: `GET /api/admin/gallery/categories` -> `app/api/admin/gallery/categories/route.ts`

### `gallery/GalleryComponentSettings.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/gallery/GalleryReplaceImage.tsx`, `components/cms/gallery/galleryUpload.ts` (type), `components/cms/media/uploadMedia.ts`, `lib/cms/blogs/youtube.ts`, `lib/cms/gallery/model.ts`
- Packages: `lucide-react`, `react`
- Consumers (1): `components/cms/gallery/GalleryAlbumBuilder.tsx`

### `gallery/GalleryMediaPicker.tsx` _(not described above)_
- Runtime: client · Kind: module
- Packages: `lucide-react`, `react`
- Consumers (1): `components/cms/gallery/GalleryAlbumBuilder.tsx`
- Fetches: `GET /api/admin/media` -> `app/api/admin/media/route.ts`

### `gallery/GalleryPhotoPanel.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/gallery/galleryUpload.ts`, `components/cms/media/uploadMedia.ts`, `lib/cms/gallery/model.ts` (type)
- Packages: `react`
- Consumers (1): `components/cms/gallery/GalleryAlbumBuilder.tsx`

### `gallery/GalleryReplaceImage.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/gallery/galleryPhotoSources.ts`, `components/cms/media/ImageSizeHint.tsx`, `components/cms/media/uploadMedia.ts`, `lib/cms/gallery/model.ts` (type)
- Packages: `react`
- Consumers (1): `components/cms/gallery/GalleryComponentSettings.tsx`
- Fetches: `GET /api/admin/media` -> `app/api/admin/media/route.ts`

### `gallery/galleryPhotoSources.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/gallery/model.ts` (type)
- Consumers (3): `components/cms/gallery/GalleryAlbumBuilder.tsx`, `components/cms/gallery/GalleryReplaceImage.tsx`, `components/cms/gallery/galleryUpload.ts`

### `gallery/galleryUpload.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `components/cms/gallery/galleryPhotoSources.ts`, `components/cms/media/uploadMedia.ts`, `lib/cms/gallery/model.ts` (type)
- Consumers (3): `components/cms/gallery/GalleryAlbumBuilder.tsx`, `components/cms/gallery/GalleryComponentSettings.tsx` (type), `components/cms/gallery/GalleryPhotoPanel.tsx`

### `homepage/HomepageEditorClient.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/pages/CmsPageEditor.tsx`, `components/homepage/HomePageRenderer.tsx`, `lib/cms/homepage/content.ts` (type), `lib/cms/homepage/registry.ts`
- Consumers (1): `app/admin/dashboard/main-page/page.tsx`

### `liveSectionEditor.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/sectionFieldSchemas.ts`, `components/cms/smallerComponents.tsx`, `components/cms/universitySectionRegistry.tsx`, `components/universities/universityName.ts`, `lib/constants.tsx`, `store/cmsStore.ts`, `types/types.ts` (type)
- Packages: `lucide-react`, `react`
- Consumers (1): `components/cms/dashboardClient.tsx`

### `pages/CardImageEditors.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `components/cms/records/MediaPicker.tsx`, `lib/cms/image-guidance.ts`, `lib/cms/site-pages/countries.ts`
- Packages: `react`
- Consumers (1): `components/cms/pages/SitePageEditorClient.tsx`
- Fetches: `GET /api/admin/me` -> `app/api/admin/me/route.ts`; `GET /api/admin/countries` -> `app/api/admin/countries/route.ts`; `GET /api/admin/countries` -> `app/api/admin/countries/route.ts`; `PATCH /api/admin/countries/:param` -> `app/api/admin/countries/[id]/route.ts`; `GET /api/admin/universities` -> `app/api/admin/universities/route.ts`; `GET /api/admin/universities/:param` -> `app/api/admin/universities/[id]/route.ts`; `PATCH /api/admin/universities/:param` -> `app/api/admin/universities/[id]/route.ts`

### `pages/CmsPageEditor.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/pages/FieldEditor.tsx`, `components/cms/pages/SharedEventsContext.tsx`, `components/homepage/MBBSAbroad.tsx`, `components/ui/Footer.tsx`, `components/ui/footerContent.ts`, `lib/cms/homepage/content.ts`, `lib/cms/homepage/registry.ts`
- Packages: `lucide-react`, `next/link`, `next/navigation`, `react`
- Consumers (2): `components/cms/homepage/HomepageEditorClient.tsx`, `components/cms/pages/SitePageEditorClient.tsx`
- Fetches: `GET /api/admin/footer` -> `app/api/admin/footer/route.ts`; `PUT /api/admin/footer` -> `app/api/admin/footer/route.ts`

### `pages/FieldEditor.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/media/uploadMedia.ts`, `components/cms/records/MediaPicker.tsx`, `components/cms/records/RichContentEditor.tsx` (dynamic), `components/cms/records/blog/BlogListingArticles.tsx`, `components/homepage/MBBSAbroad.tsx`, `lib/cms/homepage-fields.ts` (type), `lib/cms/homepage/content.ts`, `lib/cms/youtube.ts`
- Packages: `@tiptap/react`, `lucide-react`, `next/dynamic`, `react`
- Consumers (2): `components/cms/global/GlobalComponentEditor.tsx`, `components/cms/pages/CmsPageEditor.tsx`
- Fetches: `GET /api/content/countries` -> `app/api/content/[type]/route.ts`; `GET /api/admin/media` -> `app/api/admin/media/route.ts`

### `pages/SharedEventsContext.tsx` _(not described above)_
- Runtime: client · Kind: module
- Dependencies: `lib/cms/homepage/content.ts` (type)
- Packages: `react`
- Consumers (2): `components/cms/pages/CmsPageEditor.tsx`, `components/cms/pages/SitePageEditorClient.tsx`

### `pages/SitePageEditorClient.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/blog-details/BlogPostView.tsx`, `components/cms/pages/CardImageEditors.tsx`, `components/cms/pages/CmsPageEditor.tsx`, `components/cms/pages/SharedEventsContext.tsx`, `components/cms/records/blog/BlogListingPreview.tsx`, `components/site-pages/SitePageRenderer.tsx`, `lib/cms/gallery/preview.ts`, `lib/cms/homepage/content.ts` (type), `lib/cms/site-pages/countries.ts`, `lib/cms/site-pages/registry.ts`
- Packages: `next/link`, `react`
- Consumers (1): `app/admin/dashboard/pages/[page]/page.tsx`
- Fetches: `GET /api/admin/site-pages/upcoming-events` -> `app/api/admin/site-pages/[page]/route.ts`; `PUT /api/admin/site-pages/upcoming-events` -> `app/api/admin/site-pages/[page]/route.ts`

### `previewSection.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/sectionHitbox.tsx`, `components/cms/universitySectionRegistry.tsx`, `components/countries/mbbs-russia/AboutRussia.tsx`, `components/countries/mbbs-russia/CountryIntro.tsx`, `components/countries/mbbs-russia/EligibilitySection.tsx`, `components/countries/mbbs-russia/RussiaBanner.tsx`, `components/countries/mbbs-russia/WhyRussia.tsx`, `components/countries/mbbs-russia/ssmuDurations.tsx`, `components/countries/mbbs-russia/stepSection.tsx`, `components/countries/mbbs-russia/stepsSSMU.tsx`, `components/homepage/MBBSAbroadHero.tsx`, `components/images/EventContactForm.tsx`, `components/ui/Faq.tsx`, `components/universities/studentTestimonials.tsx`, `components/universities/univNav.tsx`, `lib/constants.tsx`, `store/cmsStore.ts`
- Packages: `react`
- Consumers (1): `components/cms/dashboardClient.tsx`

### `sectionEditor.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/sectionOptions.ts`, `components/cms/smallerComponents.tsx`, `lib/cms/section-content.ts`, `types/types.ts` (type)
- Packages: `lucide-react`, `react`
- Consumers (1): `components/cms/dashboardClient.tsx`

### `sectionFieldSchemas.ts`
- Runtime: shared · Kind: module
- Dependencies: `components/cms/sectionOptions.ts`
- Consumers (4): `components/cms/liveSectionEditor.tsx`, `components/cms/records/UniversityPageBuilderClient.tsx`, `components/cms/records/UniversitySectionSettings.tsx`, `components/cms/univLayoutPreview.tsx`

### `sectionHitbox.tsx`
- Runtime: client · Kind: module
- Dependencies: `store/cmsStore.ts`
- Packages: `lucide-react`, `react`
- Consumers (1): `components/cms/previewSection.tsx`

### `sectionOptions.ts`
- Runtime: shared · Kind: module
- Dependencies: `types/types.ts` (type)
- Consumers (7): `components/cms/records/PostSectionBuilder.tsx`, `components/cms/records/UniversityComponentLibrary.tsx`, `components/cms/records/UniversityPageBuilderClient.tsx`, `components/cms/records/UniversitySectionSettings.tsx`, `components/cms/sectionEditor.tsx`, `components/cms/sectionFieldSchemas.ts`, `components/cms/univLayoutPreview.tsx`

### `smallerComponents.tsx`
- Runtime: shared · Kind: module
- Dependencies: `types/types.ts` (type)
- Packages: `react`
- Consumers (3): `components/cms/dashboardClient.tsx`, `components/cms/liveSectionEditor.tsx`, `components/cms/sectionEditor.tsx`

### `template.tsx`
- Runtime: shared · Kind: module
- Dependencies: `types/types.ts` (type)
- Consumers: none (orphan)

### `univLayoutPreview.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/sectionFieldSchemas.ts`, `components/cms/sectionOptions.ts`, `components/cms/universitySectionRegistry.tsx`, `components/countries/mbbs-russia/RussiaBanner.tsx`, `components/images/EventContactForm.tsx`, `components/ui/Faq.tsx`, `components/ui/OptionalImage.tsx`, `components/universities/inheritedContent.ts`, `components/universities/studentTestimonials.tsx`, `components/universities/univNav.tsx`, `components/universities/universityName.ts`, `lib/cms/section-content.ts`, `lib/cms/validation.ts` (type), `lib/image-source.ts`, `types/types.ts` (type)
- Packages: `react`
- Consumers (5): `app/(site)/mbbs-abroad/[slug]/[universitySlug]/page.tsx`, `components/cms/dashboardClient.tsx`, `components/cms/records/UniversityPageBuilderClient.tsx`, `components/universities/PublicUniversityPage.tsx`, `components/universities/UniversityRoute.tsx`

### `universitySectionRegistry.tsx`
- Runtime: shared · Kind: module
- Dependencies: `components/universities/accreditation.tsx`, `components/universities/admissionProcess.tsx`, `components/universities/benefits.tsx`, `components/universities/documents.tsx`, `components/universities/duration.tsx`, `components/universities/eligibility.tsx`, `components/universities/events.tsx`, `components/universities/faculty.tsx`, `components/universities/feesStructure.tsx`, `components/universities/fmgeClasses.tsx`, `components/universities/hostelFacilities.tsx`, `components/universities/overview.tsx`, `components/universities/universityName.ts`, `components/universities/whyChooseUs.tsx`
- Packages: `react`
- Consumers (7): `components/cms/liveSectionEditor.tsx`, `components/cms/previewSection.tsx`, `components/cms/records/UniversityComponentLibrary.tsx`, `components/cms/univLayoutPreview.tsx`, `components/homepage/HomePageRenderer.tsx`, `components/site-pages/SitePageRenderer.tsx`, `components/universities/PublicUniversityPage.tsx`

<!-- graph:generated:end -->
