# CMS_WORKFLOW.md — actual CMS workflows

Generated 2026-11-18, traced from code. Flow convention:
**Admin UI → validation (zod) → API route → service → DB tables → draft/published versioning → revalidation → public website.**

## Generic CMS engine (read first)

`lib/cms/homepage/store.ts` is the shared document engine. Documents are `cms_pages` rows
(`__homepage`, `__footer`, `__navbar`, `country-<id>`, university pages, `site_page:<key>`).
- **Save draft** = new `cms_page_versions` snapshot + optimistic `expectedVersion` check, serialized by a per-document advisory lock.
- **Publish** = one transaction: replace `cms_sections` (+ `cms_seo`), flip status, write `cms_page_redirects` on slug change, write `cms_audit_logs`.
- **All public readers are non-throwing**: on DB failure they fall back to the built-in (code-defined) page.
- Permissions enforced per route via `lib/cms/auth.ts`.
- Revalidation via `lib/cms/revalidate.ts` (`revalidatePublicPage` / `revalidatePath`).

## Modules

### 1. Homepage (Main Page)
`pages/CmsPageEditor.tsx` (+`homepage/HomepageEditorClient.tsx`, route `/admin/dashboard/main-page`) → field-spec validation (`lib/cms/homepage/content.ts`, `fields/*`) → `app/api/admin/homepage/route.ts` → `lib/cms/homepage/{store,page}.ts` → `cms_pages`(`__homepage`) + versions/sections/seo/audit → `revalidatePath("/")` → `app/(site)/page.tsx` → `HomePageRenderer`.
**Supports:** draft, preview (`?preview=1`), publish, update-published, unpublish, version restore. **No delete/archive** (single document). Permission `cms.pages.write`.

### 2. Global Navbar
`global/GlobalNavbarEditorClient.tsx` (+`NavbarPreview`) → navbar field spec (`lib/cms/homepage/fields/navbar.ts`; defaults `ui/navbarContent.ts`) → `app/api/admin/navbar/route.ts` → same engine (`__navbar`) → `revalidatePath("/", "layout")` → `ui/Navbar.tsx` in `app/(site)/layout.tsx` (fallback `NAVBAR_DEFAULTS`).
**Supports:** draft/publish/unpublish/versions. **No archive** (single document).

### 3. Global Footer
`global/GlobalFooterEditorClient.tsx` → footer field spec → `app/api/admin/footer/route.ts` → engine (`__footer`, exactly-one-footer rule) → `revalidatePath("/", "layout")` → `ui/Footer.tsx`.
**Supports:** draft/publish/unpublish/versions. **No archive.**

### 4. Website Pages (about-us, services, career, partner-with-us, collections, blog index, upcoming/previous events, brochures, web-stories, gallery pages, contact-us, countries index, policies)
`pages/SitePageEditorClient.tsx` (built on shared `CmsPageEditor`) → per-page field specs (`lib/cms/site-pages/fields/*`, registry `lib/cms/site-pages/registry.ts` — 15 pages) → `app/api/admin/site-pages/[page]/route.ts` (+ `/api/admin/pages` for live-route overrides) → `lib/cms/site-pages/page.ts` + engine → `cms_pages` + versions/sections/seo → store revalidate callback → each `app/(site)/<page>/page.tsx` calls `getPublishedSitePage(key)`; if unpublished → original built-in page.
**Supports:** create-instance, edit, draft, preview, publish, unpublish, version history. **No delete** of the built-in page itself; overrides deletable via `/api/admin/pages` DELETE.

### 5. Countries / Country landing pages
`records/CountryPageEditorClient.tsx` under `records/UniversityWorkspaceShell.tsx` (`/admin/dashboard/countries`) → `lib/cms/country-page-schema.ts` → `app/api/admin/countries/[id]/page/route.ts` (page) + `app/api/admin/countries/*` (records) → `lib/cms/country-pages.ts`, `lib/cms/records.ts` → `countries` + `cms_pages`(`country-<id>`) + versions/sections/seo → `revalidatePublicPage("countries", slug)` → `app/(site)/countries/[slug]/page.tsx` (legacy fallback).
Record operations: publish/hide, reorder ("top"), deactivate. **Country records have no delete.**
Create Country (All Countries screen): Blank or Russia Template (`lib/cms/country-templates.ts`), always inactive; the page opens in the editor as a draft. Template descriptions and values are marked as samples; each must be replaced or marked as correct for the country before publishing (`sampleIssues`). The 12 countries in `STARTERS` (same file) that have no saved page open on a complete page instead, which publishes without samples or review; nothing is saved until Save Draft or Publish.
Order: the up/down arrows in All Countries change only `countries.sort_order`, live at once. The Navbar dropdown and mobile menu, `/countries`, the `/universities` filter and homepage country cards without saved cards all use this order.
Activate/Deactivate changes only `countries.is_active`; universities, posts and pages follow it at read time. Lists that are not read from the catalogue (Navbar built-in list, Footer country links, destination cards) are filtered by `lib/cms/hidden-catalogue.ts`.
Publishing a country page is refused while template items, required text or the SEO title/description are missing (`countryPublishIssues`; a page that is already live is only warned about missing SEO); other-country and leftover Russia text needs confirmation.
Page operations: draft/preview/publish/unpublish/archive.

### 6. Country Posts (legacy posts workspace)
`records/postsClient.tsx` + `PostWorkspace.tsx` + `PostSectionBuilder.tsx` + `RichContentEditor.tsx` (Tiptap JSON) at `/admin/dashboard/posts` → `lib/cms/validation.ts` → `app/api/admin/posts/*` (incl. `[id]/status`, `[id]/duplicate`, `[id]/universities/*`) → `lib/cms/posts.ts` → `cms_pages` (content_type `post`) + sections + seo + versions + `cms_page_universities` + `cms_page_redirects` → revalidation in posts routes → `/mbbs-abroad/[slug]` routes + `cms/public/PostPublicView.tsx`.
**Supports:** create, edit, duplicate, publish/unpublish, archive, delete (confirm), university linking.

### 7. Universities (Page Builder)
`records/UniversityPageBuilderClient.tsx` + `UniversitySectionSettings.tsx` + `UniversityComponentLibrary.tsx` under `UniversityWorkspaceShell` (`/admin/dashboard/universities`) → 16-section allowlist (`lib/cms/validation.ts`) → `app/api/admin/universities/[id]/route.ts` (record) + `[id]/page/route.ts` (page) → `lib/cms/university-pages.ts` → `universities` + `countries` + `cms_pages` (university-owned, 16-section template seeded on create) + versions/sections/seo → revalidation on save → `app/(site)/mbbs-abroad/[slug]/[universitySlug]/page.tsx` → `cms/univLayoutPreview.tsx` (`mode="public"`) + `inheritedContent.ts`.
**Supports:** record create/edit/publish/deactivate, page draft save, inherited-legacy baseline import with content-review flags (hints only; publishing needs no review), last save wins (no `expectedVersion` conflict on this page), builder-canvas + full-screen Save & Preview, publish, unpublish. **No standalone page delete** (page dies with the university record — DB CASCADE).

### 8. Blogs
`records/BlogManagementClient.tsx` + `BlogPostDesigner.tsx` + `records/blog/*` (BlogDashboard, BlogPublishPanel, BlogSeoPanel, BlogTaxonomyManager, RichTextEditorV2, BlogRedirectsManager) at `/admin/dashboard/blogs*` → `lib/cms/blogs/validation.ts` (`articleSchema`) → `app/api/admin/blogs/*` → `lib/cms/blogs/{store,workflow,scheduler}.ts` → `cms_blog_posts` + versions + review events + tags + redirects + audit → publish route `revalidatePath("/collections/blog")` + article + old slug → `app/(site)/collections/blog*` via `lib/cms/blogs/public.ts`.
**Supports:** create, edit/draft, review workflow (`submit_review`/`request_changes`/`approve` enforced server-side), scheduled publish (`scheduler.ts` via `/api/internal/blog-scheduler`), publish, unpublish, archive, duplicate, version restore, slug redirects, permanent delete (writes durable deletion marker in audit so suppressed originals never reappear), legacy import. Delete of drafts vs permanent delete of published rows distinguished in dashboard menu.

### 9. Authors / Categories / Tags
Admin UI inside blog module (`blog/BlogTaxonomyManager.tsx`; pages `/admin/dashboard/blogs/authors|categories|tags`) → `lib/cms/blogs/{validation,taxonomy}.ts` → `app/api/admin/blog-authors|blog-categories|blog-tags` (+`/[id]`) → `lib/cms/blogs/taxonomy.ts` → `cms_blog_authors|categories|tags` → joined into public blog pages.
**Supports:** create, edit, activate/deactivate (status). **Deletion only when unreferenced** (relation validation in `syncArticleRelations`). No versioning (plain rows).

### 10. Events
`events/EventsDashboard.tsx`, `EventPageBuilder.tsx`, `EventFieldEditor.tsx`, `EventRegistrations.tsx` at `/admin/dashboard/events*` → `lib/cms/events/validation.ts` (`eventSchema`, `publishProblems`) → `app/api/admin/events/*` → `lib/cms/events/{store,workflow}.ts` → `cms_events` + versions + review events + registrations + audit → `revalidateEventPaths` (`/collections/upcoming-event`, `/collections/events`, detail, sitemap) → `app/(site)/collections/events/[slug]/page.tsx` + `components/events/*`; site-pages "events" mirror components read published JSON.
**Supports:** create, edit/draft, publish, unpublish, archive, cancel (`lifecycle_override`), duplicate, delete, scheduled publish (+cancel), registrations viewing/status updates. Public registration via `POST /api/events/[slug]/register` (idempotent; creates a lead + outbox row).

### 11. Web Stories — PLACEHOLDER, NOT CMS-MANAGED
Story data is hardcoded (`WEB_STORIES`, 7 items) in `components/web-stories/WebStoriesCarousel.tsx`. No DB table, no API, no admin editor. Only the surrounding `/web-stories` page text is editable via the generic Website Pages CMS. ⚠ Unsupported: story CRUD.

### 12. Image Gallery
Gallery Website Pages preview: the admin Server Component calls `liveGallery()` in server-only `lib/cms/gallery/cards.ts`, then passes serializable data to `SitePageEditorClient`. The client imports only `withLiveGallery` and types from `lib/cms/gallery/preview.ts`. Public rendering uses the same transformation; legacy stored fields remain excluded from component props and live runtime data takes precedence.
`gallery/GalleryAlbumsDashboard.tsx`, `GalleryAlbumBuilder.tsx`, `GalleryPhotoPanel.tsx`, `GalleryReplaceImage.tsx`, `GalleryCategoriesManager.tsx` at `/admin/dashboard/gallery*` → `lib/cms/gallery/model.ts` (`gallerySaveSchema`) → `app/api/admin/gallery/*` → `lib/cms/gallery/{store,workflow}.ts` → `cms_gallery_albums` + categories + versions + redirects + audit → `revalidateGalleryPaths` (`/gallery/images`, detail, sitemap) → `app/(site)/gallery/images/*` + `components/gallery/*`.
**Supports:** album create/draft/publish/update/unpublish/archive/restore/duplicate/delete; category CRUD + reorder (category delete RESTRICT-guarded by albums).

### 13. Media Library
`media/MediaLibraryClient.tsx` + shared `uploadMedia.ts`/`records/MediaPicker.tsx` at `/admin/dashboard/media` → server MIME/size sniffing → `app/api/admin/media/*` → `lib/cms/{storage,media,image-optimizer,media-references}.ts` → `cms_media` + storage adapter (local dev / S3 prod).
**Supports:** upload (images + PDF documents), list/search/filter, metadata edit (name/alt/caption/folder), delete (**blocked when referenced by CMS content**). No versioning/publish state — media is immediate.

### 14. SEO — no standalone module
SEO fields are embedded in every editor (`FieldEditor`, `BlogSeoPanel`, builder settings) → validated per feature → persisted to `cms_seo` (pages), `cms_blog_posts.seo`, `cms_events.seo`, `cms_gallery_albums.seo` by the publish transactions. Public metadata read alongside published pages; JSON-LD via `components/seo/JsonLd.tsx`; sitemap via `lib/seo/site-sitemap.ts` (`app/sitemap.ts`). ⚠ No global SEO settings screen.

### 15. Leads
Public capture: `components/leads/useLeadSubmit.ts` + `LeadSourceTracker.tsx` → `POST /api/leads` → `lib/leads/{forms,schema,store}.ts` → `leads` + `lead_notifications` (outbox); email via `lib/leads/{email,notifications}.ts` with retries (`/api/internal/lead-notifications` cron).
Admin: `leads/LeadsClient.tsx` (`/admin/dashboard/leads`, `leads.read`) → `app/api/admin/leads*` → `lib/leads/admin.ts`.
**Supports:** view/search/filter, assign, status update (optimistic concurrency), admin notes, notification re-send. **Explicitly no delete** ("Never deletes leads").

### 16. Admin Users / Roles / Permissions — partially unsupported
Tables + permission enforcement exist (`lib/cms/auth.ts`; permission keys `cms.pages.write`, `cms.blog.write`, `cms.blog.publish`, `cms.countries.write`, `cms.universities.write`, `cms.media.*`, `cms.events.*`, `cms.gallery.*`, `cms.posts.*`, `leads.read/update`). But **there is no admin UI or API for managing users/roles** — role grants must be seeded in the database directly; the dashboard does not expose user/role/audit/settings navigation. Blog team picker (`/api/admin/blog-team`) only reads admins.

### 17. Component / Blog templates (supporting)
Reusable sections: `cms_component_templates` via `/api/admin/component-templates` (page builder library). Blog starter templates: `cms_blog_templates` via `/api/admin/blog-templates` (`lib/cms/blogs/starter-templates.ts`, `approved-template.ts`). Insert never modifies existing pages.

## Operation support matrix

| Module | Create | Edit | Save draft | Preview | Publish | Unpublish | Archive | Delete |
|---|---|---|---|---|---|---|---|---|
| Homepage | — (single doc) | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Navbar / Footer | — | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Website Pages | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | overrides only |
| Countries (page) | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Countries (record) | ✅ | ✅ | — | — | ✅ | ✅ (hide) | ❌ | ❌ |
| Country posts | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Universities (record) | ✅ | ✅ | — | — | ✅ | ✅ | ❌ | ✅ (CASCADE page) |
| Universities (page) | seeded | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ (dies with record) |
| Blogs | ✅ | ✅ | ✅ | ✅ | ✅ (+schedule) | ✅ | ✅ | ✅ (draft + permanent) |
| Authors/Categories/Tags | ✅ | ✅ | — | — | — (status flag) | — | archive via status | only unreferenced |
| Events | ✅ | ✅ | ✅ | ✅ | ✅ (+schedule) | ✅ | ✅ (+cancel) | ✅ |
| Gallery albums | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ direct permanent deletion in any state; shared media is preserved |
| Media | ✅ upload | ✅ metadata | — | — | — (immediate) | — | — | ✅ (reference-guarded) |
| Leads | — (public forms) | ✅ status/assign | — | — | — | — | — | ❌ (by design) |
| Web Stories | ❌ hardcoded | page text only | — | — | — | — | — | — |
| Admin users/roles | ❌ (seed in DB) | ❌ | — | — | — | — | — | — |

Unpublish semantics differ per module (page returns to built-in fallback; blog/event/gallery rows leave public listings).

### Existing media without new uploads (2026-11-25)
Set `CMS_STORAGE_DRIVER=disabled` and the existing non-secret `CLOUDINARY_CLOUD_NAME` at build/runtime. Public delivery and valid existing image selection/publishing require no Cloudinary API key/secret. New uploads return 503; production never writes local temporary media. Database failures in homepage loading propagate as availability failures; absent/unpublished content retains the original fallback. See DEPLOYMENT_VERCEL.md.
