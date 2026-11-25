# app/admin

`app/admin/layout.tsx` is the admin-only route-group shell. It renders a
no-index gray wrapper and does not render the public Navbar or Footer.

`app/admin/login/page.tsx` renders `components/admin/LoginForm`. The form posts
to `/api/admin/login`, which verifies the admin in PostgreSQL and sets the signed
session cookie.

`app/admin/dashboard/page.tsx` is a thin server page: it redirects to `/admin/login` unless `verifyAdmin()` passes, then renders `components/cms/dashboardClient.tsx` (the dashboard UI, moved there unchanged apart from persistence). `app/admin/login/page.tsx` redirects signed-in admins to the dashboard and `LoginForm` posts to `/api/admin/login`. Dashboard layout: icon rail → list pane (live routes +
CMS entries) → edit form pane → live preview pane.

The "Page sections" card in the form pane is now the shared `SectionEditor` (university pages are edited in the full-screen University Page Builder, `app/admin/dashboard/universities/[id]/builder`, which renders without the workspace shell)
(`components/cms/sectionEditor.tsx`): sections are typed against the university
page layout registry (`components/cms/sectionOptions.ts`) and can be added,
reordered, toggled and given per-type Heading/Body copy. When no live route is
selected in the preview pane and `active === "universities"`, we render
`UnivLayoutPreview` (`components/cms/univLayoutPreview.tsx`), which composes the
real university section components from the entry's sections, so edits show on
the FE preview; countries still render `components/cms/template.tsx`.

University "Live routes" come from `GET /api/admin/universities` (DB rows,
name+slug) and fall back to the hardcoded `ROUTES` list if the request fails.

**Live page mode:** while a live route is previewed (`useCmsStore` selection),
the form pane swaps to `LiveSectionEditor` — click any section in the preview
(`SectionHitbox`) and its content, seeded from `lib/constants.tsx` (countries)
or the section component's `DEFAULT_CONTENT` (universities), loads into the
editor. Edits go to `useCmsStore.overrides` (in-memory) and re-render the preview;
the footer's **Save page edits** PUTs them to `/api/admin/pages` (live on the
site at once) and **Restore built-in** deletes them. Saved edits are loaded back
into the store when a route is selected.
Per-section editor fields come from `components/cms/sectionFieldSchemas.ts`.

`app/admin/dashboard/posts/page.tsx` is a separate authenticated page for the Posts CMS. It renders `components/cms/records/postsClient.tsx`, which loads PostgreSQL list/count data and edits normalized `cms_pages`, `cms_sections`, `cms_seo`, `cms_page_versions`, and `cms_page_universities` through `/api/admin/posts`. It leaves the existing dashboard route and component editors intact.

The post workspace lives at `/admin/dashboard/posts/[id]`; the media catalog
is `/admin/dashboard/media`; and `/admin/dashboard/page-builder` lists authored
country posts for page composition. These pages check read permissions before
rendering. Their client components use protected APIs, which independently
check each required write permission.

The country-scoped university builder is `/admin/dashboard/universities/[id]/builder`. Its `?preview=1` variant verifies the admin session and renders only the latest saved private draft in a full-width responsive view, without the workspace sidebar; draft reads still use the protected University Page Builder API.
- `dashboard/countries/[countryId]/edit-page/page.tsx`: full-screen country page editor (`CountryPageEditorClient`); requires a session and `cms.countries.write`. `?preview=1` is the private full-page preview of the saved draft.
- `dashboard/main-page/page.tsx`: full-screen homepage editor (`HomepageEditorClient`); requires a session and `cms.pages.write`. `?preview=1` is the private full-page draft preview.
- `dashboard/global/footer/page.tsx`: independent Global Components > Footer editor; requires a session and `cms.pages.write`, and uses the existing footer draft/publish API and version history.
- Admin dashboard redesign (2026-11-13): `dashboard/global/footer/page.tsx` renders the Footer editor inside `UniversityWorkspaceShell` without a title (sidebar only; the editor keeps its own header, offset below the mobile hamburger). `dashboard/media/page.tsx` passes breadcrumb and description to the shell; `MediaLibraryClient` no longer renders a second page title or the storage note.

## Update 2026-11-13: Lead Management, Global Navbar

- `dashboard/leads/page.tsx`: Lead Management (`LeadsClient`) inside `UniversityWorkspaceShell`; requires a session and `leads.read` (else redirect to `/admin/dashboard`).
- `dashboard/global/navbar/page.tsx`: Global Components › Navbar editor (`GlobalNavbarEditorClient`); requires a session and `cms.pages.write`.
- `dashboard/global/footer/page.tsx`: unchanged route; its editor is now the shared `GlobalComponentEditor` (sticky action bar, sticky preview).

## Blog admin screens (hand-written)

Permissions/Auth: each page calls `verifyAdmin` and requires `cms.blog.write` (`dashboard/blogs/import` requires `cms.blog.publish`).

- `dashboard/blogs/page.tsx` (All Blog Posts; `?status=` all|draft|published|scheduled|in_review|archived), `dashboard/blogs/new/page.tsx` (Create; `?template=`), `dashboard/blogs/[id]/page.tsx` (Visual Designer; `?panel=publish|seo`), `dashboard/blogs/authors|categories|tags|redirects|import/page.tsx`, `dashboard/blog-templates/page.tsx` (template gallery).

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 35 source file(s) in `app/admin/` and its subfolders that have no AGENT_CONTEXT.md of their own. Paths are repo-relative; `(type)` = `import type` only.

### `dashboard/blog-templates/page.tsx`
- Runtime: server · Kind: page `/admin/dashboard/blog-templates` (entry point)
- Packages: `next/navigation`
- Consumers: none

### `dashboard/blogs/[id]/page.tsx`
- Runtime: server · Kind: page `/admin/dashboard/blogs/[id]` (entry point)
- Dependencies: `components/cms/records/BlogManagementClient.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/blogs/authors/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/blogs/authors` (entry point)
- Dependencies: `components/cms/records/UniversityWorkspaceShell.tsx`, `components/cms/records/blog/BlogSectionTabs.tsx`, `components/cms/records/blog/BlogTaxonomyManager.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/blogs/categories/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/blogs/categories` (entry point)
- Dependencies: `components/cms/records/UniversityWorkspaceShell.tsx`, `components/cms/records/blog/BlogSectionTabs.tsx`, `components/cms/records/blog/BlogTaxonomyManager.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/blogs/import/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/blogs/import` (entry point)
- Dependencies: `components/cms/records/UniversityWorkspaceShell.tsx`, `components/cms/records/blog/BlogLegacyImport.tsx`, `components/cms/records/blog/BlogSectionTabs.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/blogs/new/page.tsx`
- Runtime: server · Kind: page `/admin/dashboard/blogs/new` (entry point)
- Dependencies: `components/cms/records/BlogManagementClient.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/blogs/page.tsx`
- Runtime: server · Kind: page `/admin/dashboard/blogs` (entry point)
- Dependencies: `components/cms/records/BlogManagementClient.tsx`, `components/cms/records/UniversityWorkspaceShell.tsx`, `components/cms/records/blog/BlogSectionTabs.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/blogs/redirects/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/blogs/redirects` (entry point)
- Dependencies: `components/cms/records/UniversityWorkspaceShell.tsx`, `components/cms/records/blog/BlogRedirectsManager.tsx`, `components/cms/records/blog/BlogSectionTabs.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/blogs/tags/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/blogs/tags` (entry point)
- Dependencies: `components/cms/records/UniversityWorkspaceShell.tsx`, `components/cms/records/blog/BlogSectionTabs.tsx`, `components/cms/records/blog/BlogTaxonomyManager.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/countries/[countryId]/edit-page/page.tsx`
- Runtime: server · Kind: page `/admin/dashboard/countries/[countryId]/edit-page` (entry point)
- Dependencies: `components/cms/records/CountryPageEditorClient.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/countries/[countryId]/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/countries/[countryId]` (entry point)
- Dependencies: `components/cms/records/CountryUniversitiesClient.tsx`, `components/cms/records/UniversityWorkspaceShell.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/countries/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/countries` (entry point)
- Dependencies: `components/cms/records/UniversityCountriesClient.tsx`, `components/cms/records/UniversityWorkspaceShell.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/events/[id]/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/events/[id]` (entry point)
- Dependencies: `components/cms/events/EventPageBuilder.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/events/new/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/events/new` (entry point)
- Dependencies: `components/cms/events/EventPageBuilder.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/events/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/events` (entry point)
- Dependencies: `components/cms/events/EventsDashboard.tsx`, `components/cms/records/UniversityWorkspaceShell.tsx`, `lib/cms/auth.ts`
- Packages: `next/link`, `next/navigation`
- Consumers: none

### `dashboard/events/registrations/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/events/registrations` (entry point)
- Dependencies: `components/cms/events/EventRegistrations.tsx`, `components/cms/records/UniversityWorkspaceShell.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/gallery/[id]/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/gallery/[id]` (entry point)
- Dependencies: `components/cms/gallery/GalleryAlbumBuilder.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/gallery/categories/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/gallery/categories` (entry point)
- Dependencies: `components/cms/gallery/GalleryCategoriesManager.tsx`, `components/cms/records/UniversityWorkspaceShell.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/gallery/new/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/gallery/new` (entry point)
- Dependencies: `components/cms/gallery/GalleryAlbumBuilder.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/gallery/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/gallery` (entry point)
- Dependencies: `components/cms/gallery/GalleryAlbumsDashboard.tsx`, `components/cms/records/UniversityWorkspaceShell.tsx`, `lib/cms/auth.ts`
- Packages: `next/link`, `next/navigation`
- Consumers: none

### `dashboard/global/footer/page.tsx`
- Runtime: server · Kind: page `/admin/dashboard/global/footer` (entry point)
- Dependencies: `components/cms/global/GlobalFooterEditorClient.tsx`, `components/cms/records/UniversityWorkspaceShell.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/global/navbar/page.tsx`
- Runtime: server · Kind: page `/admin/dashboard/global/navbar` (entry point)
- Dependencies: `components/cms/global/GlobalNavbarEditorClient.tsx`, `components/cms/records/UniversityWorkspaceShell.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/leads/page.tsx`
- Runtime: server · Kind: page `/admin/dashboard/leads` (entry point)
- Dependencies: `components/cms/leads/LeadsClient.tsx`, `components/cms/records/UniversityWorkspaceShell.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/main-page/page.tsx`
- Runtime: server · Kind: page `/admin/dashboard/main-page` (entry point)
- Dependencies: `components/cms/homepage/HomepageEditorClient.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/media/page.tsx`
- Runtime: server · Kind: page `/admin/dashboard/media` (entry point)
- Dependencies: `components/cms/media/MediaLibraryClient.tsx`, `components/cms/records/UniversityWorkspaceShell.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/page-builder/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/page-builder` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`
- Packages: `drizzle-orm`, `next/link`, `next/navigation`
- Consumers: none

### `dashboard/page.tsx`
- Runtime: server · Kind: page `/admin/dashboard` (entry point)
- Dependencies: `components/cms/dashboardClient.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/pages/[page]/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/pages/[page]` (entry point)
- Dependencies: `components/cms/pages/SitePageEditorClient.tsx`, `lib/cms/auth.ts`, `lib/cms/gallery/cards.ts`, `lib/cms/site-pages/countries-data.ts`, `lib/cms/site-pages/registry.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/posts/[id]/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/posts/[id]` (entry point)
- Dependencies: `components/cms/records/PostWorkspace.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/posts/page.tsx`
- Runtime: server · Kind: page `/admin/dashboard/posts` (entry point)
- Dependencies: `components/cms/records/postsClient.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/universities/[id]/builder/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/universities/[id]/builder` (entry point)
- Dependencies: `components/cms/records/UniversityPageBuilderClient.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `dashboard/universities/page.tsx` _(not described above)_
- Runtime: server · Kind: page `/admin/dashboard/universities` (entry point)
- Dependencies: `components/cms/records/universityRecordsClient.tsx`, `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

### `layout.tsx`
- Runtime: server · Kind: layout (entry point)
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`
- Packages: `react`
- Consumers: none

### `login/page.tsx`
- Runtime: server · Kind: page `/admin/login` (entry point)
- Dependencies: `components/admin/LoginForm.tsx`, `lib/cms/auth.ts`
- Packages: `next`, `next/navigation`
- Consumers: none

### `page.tsx`
- Runtime: server · Kind: page `/admin` (entry point)
- Dependencies: `lib/cms/auth.ts`
- Packages: `next/navigation`
- Consumers: none

<!-- graph:generated:end -->
