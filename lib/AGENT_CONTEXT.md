# Directory: lib

Shared data and utilities used by public pages and CMS server routes.

- `cms/gallery/preview.ts`: client-safe Gallery card types and pure `withLiveGallery` runtime merge; its only import is type-only. Preserves stored legacy values while live albums/categories override rendered props.
- `cms/gallery/cards.ts`: server-only published Gallery loader and album-card mapping; re-exports preview helpers for existing server consumers. Client editors import `preview.ts` directly.

## Files

- `blogPosts.ts`: the shared blog registry and related lookup helpers.
- `constants.ts`: shared presentation constants.
- `utils.ts`: shared UI utility functions.

The database client and CMS data layer live in `@/drizzle` and `lib/cms/`. The existing blog registry remains framework-free.

### Posts CMS data access
- `cms/posts.ts` provides post detail/list readers, nested university lookups, and bounded redirect resolution. Public reads filter out inactive countries, unpublished/archived posts, unpublished universities, and future publication dates.
- `cms/validation.ts` contains strict Zod schemas for canonical records, structured sections, content documents, image URLs, and redirects. Arbitrary HTML and component imports are rejected. University components also accept `intro`, `checklist`, item `duration`, and in-page anchors (`#section`) for component links; `UNIVERSITY_ITEM_ICONS`/`UniversityItemIcon`/`UniversityPageItem` are the shared item types, and `componentTemplateSaveSchema` validates approved templates.
- `cms/media.ts`, `cms/media-references.ts`, and `cms/storage.ts` validate media URLs/types, serialize reference checks against deletion, and store/delete files using local development or S3-compatible persistent storage.
- `cms/media-references.ts#findMediaReferences` (2026-11-24) is the media DELETE guard: one statement searches every public text/varchar/json/jsonb column (schema-discovered; json as text, so drafts, published snapshots, blog/event/gallery/page version history, gallery covers and nested content count) for the file URL AND its thumbnail URL; `MEDIA_REFERENCE_EXCLUDED_TABLES` (cms_media, audit, leads, admin, registrations) is shared with `scripts/lib/media-references.mts`. It replaced a fixed 14-table list that ignored thumbnails, version tables, `cms_gallery_albums.cover_url` and `cms_blog_authors`. Test: `scripts/test-media-delete-references.mts`.
- `cms/auth.ts` checks signed sessions, same-site writes, and specific database-backed permissions; `cms/password.ts` handles admin password hashing.
- `cms/content.ts`, `cms/records.ts`, and `cms/overrides.ts` query the pre-existing built-in page CMS and canonical country/university records.
- `cms/university-pages.ts` reads published university pages for `/mbbs-abroad/[slug]/[universitySlug]`; it filters by page/university/country publication status and resolves the published hero action and `contentSource` (inherited-legacy pages render over original component defaults) from that page's version snapshot. Admin saves and version conflict checks live in `/api/admin/universities/:id/page`.
- `cms/university-template.ts` defines the 16 blank standard components (builder "add component", coverage list, Samara import script; no longer the start of new universities) (only list containers such as `items`, `feeCards`, `faqs`); no placeholder heading/body keys. Uses the global Web Crypto API so the builder can import `UNIVERSITY_TEMPLATE` / `STANDARD_UNIVERSITY_COMPONENT_TYPES` in the browser.
- `cms/university-master-template.ts` (pure, client+server, 2026-12-28): what NEW universities start from: the 16 standard components pre-filled from the shipped Samara defaults as plain JSON with `{name}`/`{country}` placeholders. `createMasterTemplateSections` returns a deep copy with fresh ids; `masterTemplateFlags` lists template facts that are still unedited (fees, faculties, accreditation, founding year, ...). It never reads the Samara record. The marker `contentSource: "master-template"` is written only by the create route.
- `cms/section-content.ts` (pure, client+server): `isEmptySectionData`, `sectionHasContent` (Hero and Free Counselling always render), `sectionDisplayState` (`content` / `empty` / `hidden`) and `countSections`; shared by the public renderer, the builder canvas and its counts.
- `cms/content-accuracy.ts` (pure, client+server) reports text naming the shared sample university (Samara/SamSMU/SemSMU) or another catalog university, and sample-content facts (1919, WFME, IAAR/NAAR, sample fee figures, 14+ Years badge) on inherited content. It never rewrites content. `PLACEHOLDER_TEXT_PATTERN` (standard lorem-ipsum passage, word-bounded) is shared with `components/universities/universityName#withoutSampleText`. `cms/request.ts#readJsonBody` streams JSON bodies with a hard byte cap. `cms/validation.ts#isSafeCountryImage` accepts local paths only when they are image files outside `/api`, `/_next` and `/admin`.
- `image-source.ts` (pure): `imageSource(value)` returns a source `next/image` can render — static imports, site-relative paths (not protocol-relative) and HTTPS URLs, trimmed — or `undefined` for empty, whitespace-only, missing, `null`, non-HTTPS or malformed values.
- `cms/country-page-schema.ts` (pure): the country page model (11 components in the original order, `COUNTRY_PAGE_SECTIONS`), strict Zod schemas for content/SEO/save actions, `blankCountryPage`, `countrySectionHasContent` and `findOtherCountryMentions` (text naming another country, India excluded).
- `cms/country-pages.ts`: country pages are `cms_pages` rows with `content_type='page'`, `university_id` NULL, `country_id` set and slug `country-<countryId>`; drafts are `cms_page_versions` snapshots `{status, content, seo}`, publishing writes one `cms_sections` row per component and `cms_seo`. `getPublishedCountryPage` (never throws) serves the public route. University queries join through `university_id`, so these rows never appear in university features or counts. No migration.
- `cms/homepage-fields.ts` (`HomeField` spec type) and `cms/homepage/fields/*.ts` (one spec per homepage component; keys = that component's DEFAULT_CONTENT keys). `cms/homepage/registry.ts`: the 19 homepage components in original order with names, files, `duplicable` and fields. `cms/homepage/content.ts` (pure): section model, `isSafeHomeLink` (site paths, #anchors, https, mailto, tel), strict Zod schema per field spec, `editableFromDefaults` (images "" = keep original; rows carry `_origin`) and `propsFromData`. `cms/homepage/page.ts`: the homepage is one `cms_pages` row (slug `__homepage`, no country/university); drafts are `cms_page_versions` snapshots, publishing writes `cms_sections`; `getPublishedHomepage` never throws (the original homepage is the fallback). No migration.
- Main Page fixes (2026-11-13): `cms/youtube.ts` (pure): `parseYouTube`, `isYouTubeLink`, `youTubeEmbedUrl`, `youTubeWatchUrl` (https only; youtube.com/m./www., youtu.be, youtube-nocookie.com; rejects other hosts, http, iframe HTML). `cms/homepage-fields.ts`: new kind `youtube`; `url` fields take `allow` (`path|anchor|https|mailto|tel`); rows take `source: "countries"` (absent = live catalogue) and `titleKey`. `cms/homepage/content.ts`: `isSafeHomeLink(value, allow?)`, `linkRule()`, `FOOTER_SLUG = "__footer"`. `cms/homepage/store.ts` (server): `createCmsDocumentHandlers()` — the draft/publish/unpublish/version/lock/audit logic shared by `/api/admin/homepage` and `/api/admin/footer` (per-document advisory lock `cms_<noun>`, audit `<noun>.*`). `cms/homepage/page.ts`: `findCmsDocument()`, `getPublishedFooterProps()` (never throws). `cms/homepage/registry.ts`: `FOOTER_COMPONENT` (not in `HOME_COMPONENTS`). `cms/homepage/fields/footer.ts`: footer fields (nav links: path/https/mailto/tel; socials: https only).
- Website Pages CMS (2026-11-13): `cms/site-pages/registry.ts` (pure) lists every Navbar page edited in the shared page editor (key, admin title, route, ORIGINAL component order with page-specific instance content, root element className/style, layout wrappers, extra revalidation paths, editor note) and `SITE_COMPONENTS` (type -> name, file, duplicable, fields). Field specs: `cms/site-pages/fields/*.ts` (keys = each component's DEFAULT_CONTENT keys). `cms/site-pages/nav.ts`: admin "Website pages" items in Navbar order. `cms/site-pages/page.ts`: `getPublishedSitePage` / `getPublishedComponentData` (never throw). `cms/site-pages/blog.ts`: CMS blog post rows -> records (images fall back to the built-in post), related posts, section anchors. Storage reuses `cms/homepage/store.ts` (slug `__page-<key>`, audit `site_page.*`, entity `cms_site_page`, message label "page"); `publishedSections` is exported from `cms/homepage/page.ts`. Field kinds added: `slug` (unique within its rows, validated) and `file` (`isSafeDocumentUrl`: "", site .pdf path, https). `editableFromDefaults` now stores non-storable original images (static imports, build URLs) as "" and "#" links as "". `cms/media.ts`: `sniffCmsDocument` accepts PDFs (header + trailer, no JavaScript/Launch/embedded files); media URLs/keys accept .pdf.

## Update 2026-11-13: sessions, field kinds, leads

- `cms/auth.ts`: the cookie is an HMAC-signed `{ sub, sid, exp }`; `verifyAdmin` also requires the `admin_sessions` row (not revoked, not expired) and an active admin, so logout, expiry, disabling and deletion take effect immediately. `createAdminSession`, `revokeAdminSession`, `privacyHash` (HMAC of e-mail/IP for rate limits), `clientIp` (first `X-Forwarded-For` entry; only trustworthy behind a proxy that sets it). Permissions `leads.read` / `leads.update`.
- `cms/homepage-fields.ts` / `cms/homepage/content.ts`: new field kinds `select` (one of `options`) and `richtext` (Tiptap JSON validated by `richContentDocumentSchema`).
- `cms/homepage/store.ts`: `refineSections(sections, addIssue, action)` now receives section data and the action (publish-only rules).
- `cms/homepage/registry.ts` + `cms/homepage/fields/navbar.ts`: `NAVBAR_COMPONENT`; `cms/homepage/page.ts#getPublishedNavbarProps`.
- `cms/site-pages/registry.ts`: `LEGAL_PAGES` (privacy-policy, refund-policy, social-awareness; `group: "legal"`) with placeholder drafts, `PLACEHOLDER_MARK`; `cms/site-pages/nav.ts`: "Legal & Information" sidebar group.
- `leads/`: see `lib/leads/AGENT_CONTEXT.md`.

## Update 2026-11-14

- `cms/content-accuracy.ts`: also flags placeholder text (lorem ipsum) on every page.
- `cms/section-content.ts#sectionDisplayState(section, clearDefaults, noDefaultTypes?)`: components in `noDefaultTypes` are empty without authored content even on pages built on the original designs.

## Update 2026-11-14: CMS image optimisation

- `cms/image-optimizer.ts` — server-only. `optimizeCmsImage(bytes, mimeType, usage)` validates, orients, resizes (usage profiles: general/logo/icon/flag/card/event/hero/background/gallery/thumbnail 640 px/video-thumbnail 1280 px; `video-thumbnail` is set only by the five video poster fields), encodes with Sharp, guards quality by PSNR against the decoded upload, keeps the original when nothing better exists, sanitises/optimises SVG with SVGO (rejects scripts, handlers, external references, entity DOCTYPEs) and returns the served bytes, the `original` marker (informational: set when information was lost; never stored) and a report. Since 2026-11-26 it no longer produces a thumbnail (single-asset policy, below). Throws `CmsImageRejected` (status 413/415/422/503). Concurrency gate on `globalThis` (2 running, 8 queued) — intentional process-wide state like the DB pool. No `@/` imports: scripts load it directly with Node type stripping. Only caller: `app/api/admin/media/route.ts`.
- `cms/media.ts` — `sniffCmsImage` also detects GIF and SVG (`sniffSvg`: text with an `<svg>` root after XML declaration/comments/DOCTYPE); `isCmsMediaUrl` accepts `.gif`/`.svg`.
- `cms/storage.ts` — `storeCmsMedia(…, { id, variant })` stores `<id>-thumb.webp` / `<id>-original.<ext>` next to `<id>.<ext>`; key validation covers the variants; `newCmsMediaId()`.
  **Single-asset policy (2026-11-26):** `cms/media-service.ts#ingestCmsUpload` stores exactly ONE permanent file per upload/replacement (the optimised image or the PDF) and one `cms_media` row; no thumbnail file and no original are stored (`optimization.originalStored: false`). On Cloudinary `optimization.thumbUrl` is a delivery transformation of that file (`cms/cloudinary-url.ts#cloudinaryThumbnailUrl`, `c_limit,f_auto,h_320,q_auto,w_320`); local/S3 rows have no `thumbUrl` and every grid falls back to `fileUrl`. A replacement rewrites old-thumbnail references to the new derived thumbnail (or the new file); revert maps them back. Rows uploaded earlier keep their `thumbKey`/`originalKey` files, which purge still removes.
  Legacy kept originals (`variant: "original"`, uploads before 2026-11-26) are private: local key `private/<key>` → `storage/cms-private/` (outside `public/`, mode 600, git-ignored), S3 key prefix `cms-private/` (bucket policy must not expose it); no URL. `cms/image-optimizer.ts` `stripImageMetadata()` removes EXIF/XMP/IPTC/text losslessly from JPEG/PNG/WebP served unchanged (JPEG keeps an orientation-only EXIF).

## Update 2026-11-16: SEO

- `seo/site-sitemap.ts` — server-only (DB). `siteSitemapEntries()` builds `/sitemap.xml`: homepage, Website Pages (`SITE_PAGES`), the public listing pages, active countries, published country posts and published university pages. Only public, published, self-canonical URLs; `lastModified` only from a real publication date. Blog, Events and Image Gallery are left out (they have their own sitemaps, listed in `app/robots.ts`). Dynamic queries are wrapped so a DB failure still returns the static entries.
- `seo/jsonld.ts` — `jsonLdText(data)`: JSON-LD serialisation that escapes `<`, `>`, `&` and line separators, so the output cannot close the `<script>` tag.
- `cms/blogs/seo.ts` — `siteOrigin()` is the single absolute-origin policy (`NEXT_PUBLIC_SITE_URL`, else `https://studypalacehub.com` in production, localhost only in development); `contentReadiness()` is the weighted editorial checklist used by the Blog SEO panel and dashboard (not a ranking score; "fix" only for real problems); `isSelfCanonical()` decides sitemap inclusion.

## Update 2026-11-18: openapi/ (documentation layer, server-only)

- `openapi/endpoints.ts` — hand-maintained registry of all 128 implemented HTTP operations (81 route files): method, OpenAPI path, tag, summary, auth, RBAC permission, path/query params, request body, ACTUAL status codes, notes. Verified against the route files (see API_MAP.md). Documentation only — never imported by business code.
- `openapi/spec.ts` — builds the OpenAPI 3.0.3 document (paths from the registry; request-body components generated from the SAME zod schemas via `z.toJSONSchema`), plus `apiDocsState()`: production → docs 404 unless `API_DOCS_ENABLED=true` (admin session required, GET-only UI); dev/test → mutations enabled only when the process is the verified isolated test server (`CMS_TEST_URL` + `TEST_DATABASE_URL` set and `DATABASE_URL` equals it). Fail-closed. Consumed by the three `app/api/docs*` + `app/api/openapi.json` route handlers. No module-level mutable state.

## Update 2026-11-24: Cloudinary media storage (`CMS_STORAGE_DRIVER=cloudinary`)

- `cms/storage.ts` — third driver `cloudinary` beside `local`/`s3`; `StoredFile.provider` / `StorageProvider` = `"local" | "s3" | "cloudinary"`. Production still refuses `local` (accepts `s3` or `cloudinary`; unset still defaults to `s3`). `deleteCmsMedia` dispatches on the provider recorded with the file, not the current driver, so old local/S3 rows stay deletable after a switch.
- `cms/storage-cloudinary.ts` — server-only adapter on the official `cloudinary` SDK (`upload_stream` / `uploader.destroy`), credentials (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) passed per call, never logged or put in errors (errors carry the HTTP status only). Storage key = `<resource_type>/<delivery_type>/<path>.<ext>`: images `image/upload/cms/<id>.<ext>`, PDFs `raw/upload/cms/<id>.pdf` (bytes unchanged); legacy uploads also have `image/upload/cms/<id>-thumb.webp` and `image/authenticated/cms-private/<id>-original.<ext>` (signed delivery only, no URL stored), still parsed so they can be deleted. Keys are regex-validated; deletion never derives targets from URLs. No incoming/eager transformations and the stored file URL is untransformed (the existing optimiser runs first); only the CMS thumbnail URL is a delivery transformation, `overwrite: false`; failed/unexpected uploads remove their own fresh public_id. Needs migration 0015 (CHECK constraint) before rows can be stored.
- `cms/cloudinary-url.ts` — SDK-free helper: `cloudinaryCloudName()`, `isOwnCloudinaryUrl(url)`; accepts only `https://res.cloudinary.com/<own cloud>/image/upload/…` (shared host, so never host-only). Used by `cms/media.ts#isCmsMediaUrl` (image + raw PDF under `cms/`), `cms/validation.ts#isSafeCountryImage` and `components/cms/records/StructuredContent.tsx`. `next.config.ts` mirrors it for `images.remotePatterns` and CSP `img-src`.

- **2026-11-25:** `constants.tsx` JSX list items (`introParagraphs`, default `whyPoints`) carry static `Fragment` keys — rendering them as server-passed props otherwise logged "unique key" warnings.


### Existing-media deployment (2026-11-25)
- `cms/storage.ts`: `CMS_STORAGE_DRIVER=disabled` rejects new storage writes; `assertCmsUploadsConfigured` produces safe actionable configuration failures. Existing URL validation and deletion-by-original-provider contracts remain unchanged. No local production fallback.
- `cms/homepage/page.ts`: getPublishedHomepage returns null only for absent/non-visible published content; database failures throw a sanitized availability error instead of rendering stale built-in homepage content.

## Update 2026-11-25: public read failures
- `cms/public-data.ts` — `PublicDataUnavailableError`, `databaseErrorSummary(error)` (error name + SQLSTATE/errno code; unwraps Drizzle's `Failed query` wrapper; withholds messages naming a host, address, port, user or URL) and `publicDataFailure(context, error): never` (logs `[public-data] <context> failed: …` and throws).
- Public readers in `cms/records.ts`, `cms/content.ts`, `cms/site-pages/page.ts`, `cms/site-pages/countries-data.ts`, `cms/country-pages.ts`, `cms/university-pages.ts`, `cms/root-slugs/registry.ts` (`resolveRootSlug`, `ambiguousRootSlugs`, `rootRedirectTarget`), `cms/blogs/store.ts` and `cms/events/store.ts` (public readers and redirects), `cms/homepage/page.ts#getPublishedHomepage` and `seo/site-sitemap.ts` now **throw** on a database error instead of returning `[]`/`null`/`{}`; "no published record" still returns null. `getPublishedNavbarProps`/`getPublishedFooterProps` keep their built-in fallback (layout). Decision: `decisions.md` 2026-11-25.

- `cms/image-guidance.ts` — client/server-safe `ImageSizeGuide` type, `size(w, h?, storedMax?)` shorthand (`storedMax` = optimiser cap, used by `storedGuide()` so the hint compares with what is stored) used by image field definitions (`homepage/fields/*`, `site-pages/fields/*`, `events/fields.ts` `size`) and direct `MediaPicker recommended=` props, `compareImageSize()` and `aspectLabel()`. Values = largest rendered CSS box × 2, scaled down to the optimiser usage cap; derivation in `docs/cms-image-dimensions.md`.

## Update 2026-12-20: Zod-free public renderer helpers

- `cms/safe-image.ts` (pure, no Zod): `isSafeCountryImage` (moved verbatim from `cms/validation.ts`, which re-exports it, so its importers are unchanged).
- `cms/homepage/props.ts` (pure, no Zod): `editableFromDefaults`, `propsFromData`, `EMPTY_RICH_DOCUMENT` (moved verbatim from `cms/homepage/content.ts`, which re-exports them). Public client renderers (`HomePageRenderer`, `SitePageRenderer`) import from here: importing `content.ts` runs `z.config()` and ships all of Zod (~110 KB) to every public page. Keep both modules Zod-free. Decision: `decisions.md` 2026-12-20.

## Update 2026-12-29: country activation, templates, publish checks
- `cms/hidden-catalogue.ts` (pure, client-safe): hashes inactive countries and their published universities and matches public cards or links against them (`isHiddenItem`, `visibleCountryNames`). `cms/records.ts` `getHiddenCatalogue` loads the list; it never throws (a failed read hides nothing).
- `cms/country-templates.ts` (pure, client-safe): the Create Country starting points. `countryTemplatePage("russia", name)` returns a new, complete draft under the new country's name, with no images or SEO. Its descriptions and values are samples: `findSamples` recognises them while unchanged, `sampleIssues` blocks publishing until each is replaced or listed in `checkedSamples`. `countryStarterPage(name)` returns a ready-to-publish version (own facts, neutral wording, SEO) for the 12 countries in `STARTERS` that had no page content, or null. `COUNTRY_SECTION_GUIDANCE` is the editor's "What to write" text.
- `cms/country-page-schema.ts`: `countryPublishIssues` lists what blocks publishing (missing SEO, `missingCountrySeo`, blocks only a page that is not live yet); `findOtherCountryMentions` also checks SEO text and always checks Russia, its cities and universities.
- `cms/revalidate.ts` `revalidateCountryVisibility`: the public paths a country's status decides.
  Permissions/Auth: the country routes check `cms.countries.write`; these modules check nothing themselves.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 130 source file(s) in `lib/` and its subfolders that have no AGENT_CONTEXT.md of their own. Paths are repo-relative; `(type)` = `import type` only.

### `auth.ts`
- Runtime: server · Kind: module
- Packages: `node:crypto`, `node:fs/promises`, `node:util`
- Consumers: none (orphan)

### `blogPosts.ts`
- Runtime: shared · Kind: module
- Consumers (12): `app/(site)/collections/blog/[slug]/page.tsx`, `components/blog-details/ArticleBlocks.tsx`, `components/blog-details/BlogPostView.tsx`, `components/blog-details/BlogsGrid.tsx`, `components/blog-details/RelatedBlogs.tsx`, `components/blog-details/leftbar.tsx` (type), `lib/cms/blogs/api.ts`, `lib/cms/blogs/latest.ts`, `lib/cms/blogs/legacy.ts`, `lib/cms/blogs/store.ts`, `lib/cms/blogs/validation.ts`, `lib/cms/site-pages/blog.ts`
- Assets: `/blog/center.jpg`

### `cms/auth.ts`
- Runtime: server · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`
- Packages: `drizzle-orm`, `next/headers`, `next/server`, `node:crypto`
- Consumers (116): `app/admin/dashboard/blogs/[id]/page.tsx`, `app/admin/dashboard/blogs/authors/page.tsx`, `app/admin/dashboard/blogs/categories/page.tsx`, `app/admin/dashboard/blogs/import/page.tsx`, `app/admin/dashboard/blogs/new/page.tsx`, `app/admin/dashboard/blogs/page.tsx`, `app/admin/dashboard/blogs/redirects/page.tsx`, `app/admin/dashboard/blogs/tags/page.tsx`, `app/admin/dashboard/countries/[countryId]/edit-page/page.tsx`, `app/admin/dashboard/countries/[countryId]/page.tsx`, `app/admin/dashboard/countries/page.tsx`, `app/admin/dashboard/events/[id]/page.tsx`, `app/admin/dashboard/events/new/page.tsx`, `app/admin/dashboard/events/page.tsx`, `app/admin/dashboard/events/registrations/page.tsx`, `app/admin/dashboard/gallery/[id]/page.tsx`, `app/admin/dashboard/gallery/categories/page.tsx`, `app/admin/dashboard/gallery/new/page.tsx`, `app/admin/dashboard/gallery/page.tsx`, `app/admin/dashboard/global/footer/page.tsx`, ... (+96 more; `npm run graph -- --file lib/cms/auth.ts`)

### `cms/cloudinary-direct.ts` _(not described above)_
- Runtime: server · Kind: module
- Dependencies: `lib/cms/cloudinary-url.ts`, `lib/cms/storage-cloudinary.ts`
- Packages: `cloudinary`, `node:crypto`
- Consumers (3): `app/api/admin/media/upload-authorization/route.ts`, `app/api/admin/media/upload-registration/route.ts`, `scripts/test-cloudinary-direct.mts`

### `cms/cloudinary-url.ts`
- Runtime: shared · Kind: module
- Consumers (9): `components/cms/records/StructuredContent.tsx`, `lib/cms/cloudinary-direct.ts`, `lib/cms/media-service.ts`, `lib/cms/media.ts`, `lib/cms/safe-image.ts`, `lib/cms/storage-cloudinary.ts`, `lib/cms/validation.ts`, `next.config.ts`, `scripts/migrate-media-to-cloudinary.mts`

### `cms/content-accuracy.ts`
- Runtime: shared · Kind: module
- Consumers (6): `components/cms/records/UniversityPageBuilderClient.tsx` (type), `components/universities/universityName.ts`, `lib/cms/university-verification.ts`, `scripts/audit-university-content.mjs`, `scripts/test-content-accuracy.mjs`, `scripts/test-university-content-cleanup.mjs`

### `cms/content.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/public-data.ts`, `lib/cms/validation.ts`, `types/types.ts` (type)
- Packages: `drizzle-orm`
- Consumers (6): `app/(site)/universities/[slug]/page.tsx`, `components/cms/records/CountryPageEditorClient.tsx` (type), `components/cms/records/countryBuiltInContent.ts` (type), `components/countries/CountryRoute.tsx`, `components/universities/UniversityRoute.tsx`, `lib/cms/overrides.ts` (type)

### `cms/country-page-schema.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/country-page-seo.ts`, `lib/cms/validation.ts`
- Packages: `zod`
- Consumers (9): `app/api/admin/countries/[id]/page/route.ts`, `components/cms/records/CountryPageEditorClient.tsx`, `components/cms/records/countryBuiltInContent.ts` (type), `components/cms/records/seo/CountryPageSeoPanel.tsx` (type), `components/countries/CountryLandingPage.tsx`, `lib/cms/country-page-seo.ts` (type), `lib/cms/country-pages.ts`, `lib/openapi/spec.ts`, `scripts/test-country-page-seo.mts`

### `cms/country-page-seo.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/blogs/seo.ts`, `lib/cms/country-page-schema.ts` (type), `lib/cms/validation.ts`, `lib/seo/jsonld.ts`
- Packages: `zod`
- Consumers (8): `app/api/admin/countries/[id]/page/route.ts`, `components/cms/records/CountryPageEditorClient.tsx`, `components/cms/records/seo/CountryPageSeoPanel.tsx`, `components/countries/CountryRoute.tsx`, `lib/cms/country-page-schema.ts`, `lib/cms/country-pages.ts`, `lib/seo/site-sitemap.ts`, `scripts/test-country-page-seo.mts`

### `cms/country-pages.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/country-page-schema.ts`, `lib/cms/country-page-seo.ts`, `lib/cms/public-data.ts`
- Packages: `drizzle-orm`
- Consumers (3): `app/api/admin/countries/[id]/page/route.ts`, `components/countries/CountryRoute.tsx`, `lib/seo/site-sitemap.ts`

### `cms/db.ts` _(not described above)_
- Runtime: server · Kind: module
- Packages: `pg`
- Consumers: none (orphan)
- Hazards: global-singleton (line 6): process-wide `globalThis.cmsPool` assignment

### `cms/events/api.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/auth.ts`, `lib/cms/events/workflow.ts` (type)
- Packages: `next/cache`, `next/server`
- Consumers (11): `app/api/admin/events/[id]/archive/route.ts`, `app/api/admin/events/[id]/cancel/route.ts`, `app/api/admin/events/[id]/duplicate/route.ts`, `app/api/admin/events/[id]/publish/route.ts`, `app/api/admin/events/[id]/route.ts`, `app/api/admin/events/[id]/schedule/route.ts`, `app/api/admin/events/[id]/unpublish/route.ts`, `app/api/admin/events/registrations/[id]/route.ts`, `app/api/admin/events/registrations/route.ts`, `app/api/admin/events/route.ts`, `app/api/internal/event-scheduler/route.ts`

### `cms/events/blocks.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/blogs/blocks.ts`
- Consumers (4): `components/cms/events/EventPageBuilder.tsx`, `components/events/EventDetails.tsx`, `lib/cms/events/fields.ts` (type), `lib/cms/events/validation.ts`

### `cms/events/cards.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/events/dates.ts`, `lib/cms/events/public.ts`, `lib/cms/events/store.ts`, `lib/cms/homepage/content.ts` (type)
- Consumers (2): `app/(site)/collections/page.tsx`, `app/(site)/collections/upcoming-event/page.tsx`

### `cms/events/dates.ts` _(not described above)_
- Runtime: shared · Kind: module
- Consumers (15): `app/(site)/collections/events/page.tsx`, `app/api/admin/events/[id]/route.ts`, `app/api/admin/events/route.ts` (type), `app/api/events/[slug]/register/route.ts`, `components/cms/events/EventFieldEditor.tsx`, `components/cms/events/EventPageBuilder.tsx`, `components/cms/events/EventsDashboard.tsx`, `components/events/EventDetails.tsx`, `components/events/EventRoute.tsx`, `lib/cms/events/cards.ts`, `lib/cms/events/fields.ts`, `lib/cms/events/public.ts`, `lib/cms/events/store.ts`, `lib/cms/events/validation.ts`, `lib/cms/events/workflow.ts`

### `cms/events/deletion-copy.ts` _(not described above)_
- Runtime: shared · Kind: module
- Consumers (2): `components/cms/events/EventPageBuilder.tsx`, `components/cms/events/EventsDashboard.tsx`

### `cms/events/fields.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/events/blocks.ts` (type), `lib/cms/events/dates.ts`, `lib/cms/image-guidance.ts`
- Consumers (2): `components/cms/events/EventFieldEditor.tsx` (type), `components/cms/events/EventPageBuilder.tsx`

### `cms/events/public.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/events/dates.ts`
- Consumers (9): `app/api/admin/events/[id]/route.ts`, `app/api/events/[slug]/register/route.ts`, `components/cms/events/EventPageBuilder.tsx`, `components/events/EventDetails.tsx` (type), `components/events/EventRoute.tsx` (type), `lib/cms/events/cards.ts`, `lib/cms/events/store.ts`, `lib/cms/events/workflow.ts`, `lib/cms/validation/editorErrors.ts` (type)

### `cms/events/store.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/events/dates.ts`, `lib/cms/events/public.ts`, `lib/cms/public-data.ts`
- Packages: `drizzle-orm`
- Consumers (9): `app/(site)/collections/events/[slug]/page.tsx`, `app/(site)/collections/events/page.tsx`, `app/(site)/collections/events/sitemap.ts`, `app/api/admin/events/[id]/route.ts`, `app/api/admin/events/registrations/route.ts`, `app/api/admin/events/route.ts`, `components/events/EventRoute.tsx`, `lib/cms/events/cards.ts`, `lib/cms/events/workflow.ts`

### `cms/events/validation.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/blogs/blocks.ts`, `lib/cms/blogs/rich-text.ts`, `lib/cms/blogs/youtube.ts`, `lib/cms/events/blocks.ts`, `lib/cms/events/dates.ts`, `lib/cms/homepage/content.ts`, `lib/cms/media.ts`, `lib/cms/validation.ts`
- Packages: `zod`
- Consumers (2): `lib/cms/events/workflow.ts`, `lib/openapi/spec.ts`

### `cms/events/workflow.ts` _(not described above)_
- Runtime: server · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/events/dates.ts`, `lib/cms/events/public.ts`, `lib/cms/events/store.ts`, `lib/cms/events/validation.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/root-slugs/rules.ts`, `lib/cms/scheduling.ts`
- Packages: `drizzle-orm`, `node:crypto`
- Consumers (10): `app/api/admin/events/[id]/archive/route.ts`, `app/api/admin/events/[id]/cancel/route.ts`, `app/api/admin/events/[id]/duplicate/route.ts`, `app/api/admin/events/[id]/publish/route.ts`, `app/api/admin/events/[id]/route.ts`, `app/api/admin/events/[id]/schedule/route.ts`, `app/api/admin/events/[id]/unpublish/route.ts`, `app/api/admin/events/route.ts`, `app/api/internal/event-scheduler/route.ts`, `lib/cms/events/api.ts` (type)

### `cms/gallery/api.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/auth.ts`, `lib/cms/gallery/workflow.ts`
- Packages: `next/cache`, `next/server`
- Consumers (6): `app/api/admin/gallery/albums/[id]/[action]/route.ts`, `app/api/admin/gallery/albums/[id]/route.ts`, `app/api/admin/gallery/albums/route.ts`, `app/api/admin/gallery/categories/[id]/route.ts`, `app/api/admin/gallery/categories/reorder/route.ts`, `app/api/admin/gallery/categories/route.ts`

### `cms/gallery/cards.ts`
- Runtime: server-only · Kind: module
- Dependencies: `lib/cms/gallery/preview.ts`, `lib/cms/gallery/store.ts`
- Packages: `server-only`
- Consumers (2): `app/(site)/gallery/images/page.tsx`, `app/admin/dashboard/pages/[page]/page.tsx`

### `cms/gallery/model.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/blogs/youtube.ts`
- Packages: `zod`
- Consumers (11): `app/api/admin/gallery/albums/[id]/route.ts`, `components/cms/gallery/GalleryAlbumBuilder.tsx`, `components/cms/gallery/GalleryComponentSettings.tsx`, `components/cms/gallery/GalleryPhotoPanel.tsx` (type), `components/cms/gallery/GalleryReplaceImage.tsx` (type), `components/cms/gallery/galleryPhotoSources.ts` (type), `components/cms/gallery/galleryUpload.ts` (type), `components/gallery/AlbumRenderer.tsx`, `lib/cms/gallery/store.ts`, `lib/cms/gallery/workflow.ts`, `lib/openapi/spec.ts`

### `cms/gallery/preview.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage/content.ts` (type)
- Consumers (2): `components/cms/pages/SitePageEditorClient.tsx`, `lib/cms/gallery/cards.ts`

### `cms/gallery/store.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/gallery/model.ts`, `lib/cms/gallery/workflow.ts` (type)
- Packages: `drizzle-orm`
- Consumers (7): `app/(site)/gallery/images/sitemap.ts`, `app/api/admin/gallery/albums/[id]/route.ts`, `app/api/admin/gallery/albums/route.ts`, `app/api/admin/gallery/categories/route.ts`, `app/api/admin/gallery/events/route.ts`, `components/gallery/AlbumRoute.tsx`, `lib/cms/gallery/cards.ts`

### `cms/gallery/workflow.ts` _(not described above)_
- Runtime: server · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/gallery/model.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/root-slugs/rules.ts`
- Packages: `drizzle-orm`, `node:crypto`
- Consumers (8): `app/api/admin/gallery/albums/[id]/[action]/route.ts`, `app/api/admin/gallery/albums/[id]/route.ts`, `app/api/admin/gallery/albums/route.ts`, `app/api/admin/gallery/categories/[id]/route.ts`, `app/api/admin/gallery/categories/reorder/route.ts`, `app/api/admin/gallery/categories/route.ts`, `lib/cms/gallery/api.ts`, `lib/cms/gallery/store.ts` (type)

### `cms/homepage-fields.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/image-guidance.ts` (type), `lib/cms/image-optimizer.ts` (type)
- Consumers (60): `components/cms/pages/FieldEditor.tsx` (type), `lib/cms/homepage/content.ts` (type), `lib/cms/homepage/fields/about-section.ts` (type), `lib/cms/homepage/fields/ambassador-section.ts` (type), `lib/cms/homepage/fields/big-news-section.ts` (type), `lib/cms/homepage/fields/enroll-now-section.ts` (type), `lib/cms/homepage/fields/expert-counselling-section.ts` (type), `lib/cms/homepage/fields/footer.ts` (type), `lib/cms/homepage/fields/freshers-party-highlights.ts` (type), `lib/cms/homepage/fields/globally-recognized-universities.ts` (type), `lib/cms/homepage/fields/hero-banner.ts` (type), `lib/cms/homepage/fields/latest-blogs.ts` (type), `lib/cms/homepage/fields/mbbs-abroad-hero.ts` (type), `lib/cms/homepage/fields/mbbs-abroad.ts` (type), `lib/cms/homepage/fields/mbbs-countries.ts` (type), `lib/cms/homepage/fields/meet-our-team.ts` (type), `lib/cms/homepage/fields/navbar.ts` (type), `lib/cms/homepage/fields/our-strength.ts` (type), `lib/cms/homepage/fields/partners-marquee.ts` (type), `lib/cms/homepage/fields/personalised-services.ts` (type), ... (+40 more; `npm run graph -- --file lib/cms/homepage-fields.ts`)

### `cms/homepage/content.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/homepage/props.ts`, `lib/cms/validation.ts`, `lib/cms/youtube.ts`
- Packages: `zod`
- Consumers (22): `app/api/admin/footer/route.ts`, `app/api/admin/homepage/route.ts`, `app/api/admin/navbar/route.ts`, `components/blog-details/BlogPostView.tsx` (type), `components/cms/global/GlobalComponentEditor.tsx`, `components/cms/homepage/HomepageEditorClient.tsx` (type), `components/cms/pages/CmsPageEditor.tsx`, `components/cms/pages/FieldEditor.tsx`, `components/cms/pages/SharedEventsContext.tsx` (type), `components/cms/pages/SitePageEditorClient.tsx` (type), `components/cms/records/blog/BlogListingPreview.tsx` (type), `components/homepage/HomePageRenderer.tsx` (type), `components/site-pages/SitePageRenderer.tsx` (type), `lib/cms/blogs/validation.ts`, `lib/cms/events/cards.ts` (type), `lib/cms/events/validation.ts`, `lib/cms/gallery/preview.ts` (type), `lib/cms/homepage/page.ts`, `lib/cms/homepage/store.ts`, `lib/cms/site-pages/countries.ts` (type), ... (+2 more; `npm run graph -- --file lib/cms/homepage/content.ts`)

### `cms/homepage/fields/about-section.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/ambassador-section.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/big-news-section.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/enroll-now-section.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/expert-counselling-section.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/footer.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/freshers-party-highlights.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/globally-recognized-universities.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/hero-banner.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/latest-blogs.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/mbbs-abroad-hero.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (2): `lib/cms/homepage/registry.ts`, `lib/cms/site-pages/registry.ts`

### `cms/homepage/fields/mbbs-abroad.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/mbbs-countries.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/meet-our-team.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (2): `lib/cms/homepage/registry.ts`, `lib/cms/site-pages/registry.ts`

### `cms/homepage/fields/navbar.ts`
- Runtime: shared · Kind: module
- Dependencies: `components/ui/navbarContent.ts`, `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/our-strength.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/partners-marquee.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/personalised-services.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/search-bar.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/search-section.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/fields/testimonials-section.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers (1): `lib/cms/homepage/registry.ts`

### `cms/homepage/page.ts`
- Runtime: shared · Kind: module
- Dependencies: `components/ui/footerContent.ts`, `components/ui/navbarContent.ts`, `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/homepage/content.ts`, `lib/cms/homepage/registry.ts`, `lib/cms/public-data.ts`
- Packages: `drizzle-orm`
- Consumers (4): `app/(site)/layout.tsx`, `app/(site)/page.tsx`, `lib/cms/homepage/store.ts`, `lib/cms/site-pages/page.ts`

### `cms/homepage/props.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/safe-image.ts`
- Consumers (3): `components/homepage/HomePageRenderer.tsx`, `components/site-pages/SitePageRenderer.tsx`, `lib/cms/homepage/content.ts`

### `cms/homepage/registry.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/homepage/fields/about-section.ts`, `lib/cms/homepage/fields/ambassador-section.ts`, `lib/cms/homepage/fields/big-news-section.ts`, `lib/cms/homepage/fields/enroll-now-section.ts`, `lib/cms/homepage/fields/expert-counselling-section.ts`, `lib/cms/homepage/fields/footer.ts`, `lib/cms/homepage/fields/freshers-party-highlights.ts`, `lib/cms/homepage/fields/globally-recognized-universities.ts`, `lib/cms/homepage/fields/hero-banner.ts`, `lib/cms/homepage/fields/latest-blogs.ts`, `lib/cms/homepage/fields/mbbs-abroad-hero.ts`, `lib/cms/homepage/fields/mbbs-abroad.ts`, `lib/cms/homepage/fields/mbbs-countries.ts`, `lib/cms/homepage/fields/meet-our-team.ts`, `lib/cms/homepage/fields/navbar.ts`, `lib/cms/homepage/fields/our-strength.ts`, `lib/cms/homepage/fields/partners-marquee.ts`, `lib/cms/homepage/fields/personalised-services.ts`, `lib/cms/homepage/fields/search-bar.ts`, `lib/cms/homepage/fields/search-section.ts`, `lib/cms/homepage/fields/testimonials-section.ts`
- Consumers (12): `app/api/admin/footer/route.ts`, `app/api/admin/homepage/route.ts`, `app/api/admin/navbar/route.ts`, `components/cms/global/GlobalComponentEditor.tsx` (type), `components/cms/global/GlobalFooterEditorClient.tsx`, `components/cms/global/GlobalNavbarEditorClient.tsx`, `components/cms/homepage/HomepageEditorClient.tsx`, `components/cms/pages/CmsPageEditor.tsx`, `components/homepage/HomePageRenderer.tsx`, `lib/cms/homepage/page.ts`, `lib/cms/homepage/store.ts` (type), `lib/cms/site-pages/registry.ts` (type)

### `cms/homepage/store.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/homepage/content.ts`, `lib/cms/homepage/page.ts`, `lib/cms/homepage/registry.ts` (type), `lib/cms/media-references.ts`, `lib/cms/request.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers (4): `app/api/admin/footer/route.ts`, `app/api/admin/homepage/route.ts`, `app/api/admin/navbar/route.ts`, `app/api/admin/site-pages/[page]/route.ts`

### `cms/image-guidance.ts`
- Runtime: shared · Kind: module
- Consumers (54): `components/cms/media/ImageSizeHint.tsx`, `components/cms/pages/CardImageEditors.tsx`, `components/cms/records/BlogPostDesigner.tsx`, `components/cms/records/CountryPageEditorClient.tsx`, `components/cms/records/CountryUniversitiesClient.tsx`, `components/cms/records/MediaPicker.tsx` (type), `components/cms/records/UniversityPageBuilderClient.tsx`, `components/cms/records/UniversitySectionSettings.tsx`, `components/cms/records/blog/BlockContentFields.tsx`, `components/cms/records/blog/BlogTaxonomyManager.tsx`, `components/cms/records/blog/RichTextToolbar.tsx`, `lib/cms/events/fields.ts`, `lib/cms/homepage-fields.ts` (type), `lib/cms/homepage/fields/about-section.ts`, `lib/cms/homepage/fields/big-news-section.ts`, `lib/cms/homepage/fields/enroll-now-section.ts`, `lib/cms/homepage/fields/expert-counselling-section.ts`, `lib/cms/homepage/fields/footer.ts`, `lib/cms/homepage/fields/freshers-party-highlights.ts`, `lib/cms/homepage/fields/globally-recognized-universities.ts`, ... (+34 more; `npm run graph -- --file lib/cms/image-guidance.ts`)

### `cms/image-optimizer.ts`
- Runtime: shared · Kind: module
- Packages: `sharp`, `svgo`
- Consumers (8): `app/api/admin/media/route.ts`, `app/api/admin/media/upload-authorization/route.ts`, `app/api/admin/media/upload-registration/route.ts`, `lib/cms/homepage-fields.ts` (type), `lib/cms/media-service.ts`, `scripts/.opt-svg-all.tmp.mjs`, `scripts/measure-image-optimization.mjs`, `scripts/optimize-static-images.mjs`
- Hazards: global-singleton (line 92): process-wide `globalThis.GATE_KEY` assignment

### `cms/media-references.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts` (type), `drizzle/schema.ts`, `lib/cms/media.ts`
- Packages: `drizzle-orm`
- Consumers (23): `app/api/admin/blog-templates/[id]/route.ts`, `app/api/admin/blog-templates/route.ts`, `app/api/admin/blogs/[id]/publish/route.ts`, `app/api/admin/blogs/[id]/route.ts`, `app/api/admin/blogs/route.ts`, `app/api/admin/component-templates/route.ts`, `app/api/admin/content/[id]/route.ts`, `app/api/admin/content/route.ts`, `app/api/admin/countries/[id]/page/route.ts`, `app/api/admin/countries/[id]/route.ts`, `app/api/admin/countries/route.ts`, `app/api/admin/media/upload-authorization/route.ts`, `app/api/admin/pages/route.ts`, `app/api/admin/posts/[id]/route.ts`, `app/api/admin/posts/[id]/universities/route.ts`, `app/api/admin/posts/route.ts`, `app/api/admin/universities/[id]/page/route.ts`, `app/api/admin/universities/[id]/route.ts`, `app/api/admin/universities/route.ts`, `lib/cms/homepage/store.ts`, ... (+3 more; `npm run graph -- --file lib/cms/media-references.ts`)

### `cms/media-service.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/cloudinary-url.ts`, `lib/cms/image-optimizer.ts`, `lib/cms/media-references.ts`, `lib/cms/media.ts`, `lib/cms/storage-cloudinary.ts`, `lib/cms/storage.ts`
- Packages: `drizzle-orm`
- Consumers (7): `app/api/admin/media/[id]/purge/route.ts`, `app/api/admin/media/[id]/restore/route.ts`, `app/api/admin/media/[id]/revert-replacement/route.ts`, `app/api/admin/media/[id]/route.ts`, `app/api/admin/media/route.ts`, `app/api/admin/media/upload-authorization/route.ts`, `app/api/admin/media/upload-registration/route.ts`

### `cms/media.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/cloudinary-url.ts`
- Packages: `zod`
- Consumers (12): `app/api/admin/media/[id]/route.ts`, `app/api/admin/media/route.ts`, `app/api/admin/media/upload-authorization/route.ts`, `app/api/admin/media/upload-registration/route.ts`, `lib/cms/blogs/taxonomy.ts`, `lib/cms/blogs/validation.ts`, `lib/cms/events/validation.ts`, `lib/cms/media-references.ts`, `lib/cms/media-service.ts`, `lib/openapi/spec.ts`, `scripts/migrate-media-to-cloudinary.mts`, `scripts/test-cloudinary-storage.mts`

### `cms/overrides.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/content.ts` (type), `types/interfaces.ts` (type)
- Consumers (2): `components/cms/records/countryBuiltInContent.ts`, `components/countries/CountryRoute.tsx`

### `cms/password.ts`
- Runtime: server · Kind: module
- Packages: `node:crypto`
- Consumers (1): `app/api/admin/login/route.ts`

### `cms/posts.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`
- Packages: `drizzle-orm`
- Consumers (9): `app/(site)/gallery/images/[slug]/page.tsx`, `app/(site)/mbbs-abroad/[slug]/[universitySlug]/page.tsx`, `app/(site)/mbbs-abroad/[slug]/page.tsx`, `app/(site)/mbbs-abroad/page.tsx`, `app/(site)/posts/[slug]/page.tsx`, `app/(site)/posts/page.tsx`, `app/(site)/universities/[slug]/page.tsx`, `app/api/admin/posts/[id]/duplicate/route.ts`, `app/api/admin/posts/[id]/route.ts`

### `cms/public-data.ts`
- Runtime: shared · Kind: module
- Consumers (11): `lib/cms/blogs/store.ts`, `lib/cms/content.ts`, `lib/cms/country-pages.ts`, `lib/cms/events/store.ts`, `lib/cms/homepage/page.ts`, `lib/cms/records.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/site-pages/countries-data.ts`, `lib/cms/site-pages/page.ts`, `lib/cms/university-pages.ts`, `lib/seo/site-sitemap.ts`

### `cms/rate-limit.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `lib/cms/auth.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers (3): `app/api/admin/media/route.ts`, `app/api/admin/media/upload-authorization/route.ts`, `app/api/admin/media/upload-registration/route.ts`

### `cms/records.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/public-data.ts`
- Packages: `drizzle-orm`
- Consumers (10): `app/(site)/countries/[slug]/page.tsx`, `app/(site)/page.tsx`, `app/(site)/universities/[slug]/page.tsx`, `app/(site)/universities/page.tsx`, `app/api/content/countries/[slug]/universities/route.ts`, `components/countries/CountryRoute.tsx`, `components/universities/UniversityRoute.tsx`, `lib/cms/site-pages/countries-data.ts`, `lib/leads/store.ts`, `lib/seo/site-sitemap.ts`

### `cms/request.ts`
- Runtime: shared · Kind: module
- Consumers (7): `app/api/admin/component-templates/route.ts`, `app/api/admin/countries/[id]/page/route.ts`, `app/api/admin/leads/[id]/route.ts`, `app/api/admin/universities/[id]/page/route.ts`, `app/api/events/[slug]/register/route.ts`, `app/api/leads/route.ts`, `lib/cms/homepage/store.ts`

### `cms/revalidate.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `types/types.ts` (type)
- Packages: `next/cache`
- Consumers (7): `app/api/admin/content/[id]/route.ts`, `app/api/admin/content/[id]/top/route.ts`, `app/api/admin/content/route.ts`, `app/api/admin/pages/route.ts`, `app/api/admin/universities/[id]/page/route.ts`, `app/api/admin/universities/[id]/route.ts`, `app/api/admin/universities/route.ts`

### `cms/safe-image.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/cloudinary-url.ts`
- Consumers (2): `lib/cms/homepage/props.ts`, `lib/cms/validation.ts`

### `cms/scheduling.ts` _(not described above)_
- Runtime: shared · Kind: module
- Consumers (4): `app/api/admin/blogs/[id]/workflow/route.ts`, `app/api/internal/blog-scheduler/route.ts`, `app/api/internal/event-scheduler/route.ts`, `lib/cms/events/workflow.ts`

### `cms/section-content.ts`
- Runtime: shared · Kind: module
- Consumers (4): `components/cms/records/UniversityPageBuilderClient.tsx`, `components/cms/records/UniversitySectionSettings.tsx`, `components/cms/sectionEditor.tsx`, `components/cms/univLayoutPreview.tsx`

### `cms/site-pages/blog.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/blogPosts.ts`, `lib/cms/blogs/public.ts` (type)
- Consumers (13): `app/(site)/collections/blog/page.tsx`, `app/(site)/collections/blog/sitemap.ts`, `app/api/admin/blogs/listing/route.ts`, `components/blog-details/ArticleBlocks.tsx`, `components/blog-details/BlogArticleRoute.tsx`, `components/blog-details/BlogPostView.tsx`, `components/cms/records/BlogPostDesigner.tsx` (type), `components/cms/records/blog/BlogListingPreview.tsx`, `components/events/EventDetails.tsx` (type), `lib/cms/blogs/legacy.ts`, `lib/cms/blogs/listing.ts` (type), `lib/cms/blogs/live.ts`, `lib/cms/blogs/public.ts` (type)

### `cms/site-pages/countries-data.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/public-data.ts`, `lib/cms/records.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/root-slugs/rules.ts`, `lib/cms/site-pages/countries.ts`
- Consumers (2): `app/(site)/countries/page.tsx`, `app/admin/dashboard/pages/[page]/page.tsx`

### `cms/site-pages/countries.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage/content.ts` (type)
- Consumers (4): `app/(site)/countries/page.tsx`, `components/cms/pages/CardImageEditors.tsx`, `components/cms/pages/SitePageEditorClient.tsx`, `lib/cms/site-pages/countries-data.ts`
- Assets: `/about-us/bengaluru.webp`

### `cms/site-pages/fields/about-image-section.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/about-text-content.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/admission-process.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/benefits-gallery.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/blogs-grid.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/brochures-grid.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/brochures-intro.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/contact-hero-banner.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/contact-section.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/countries-carousel.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/country-universities.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers (1): `lib/cms/site-pages/registry.ts`
- Hazards: mutable-singleton (line 10): top-level `const CARD_FIELDS = []` (empty at load, presumably filled later)

### `cms/site-pages/fields/drop-cap-intro.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/event-description.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers: none (orphan)

### `cms/site-pages/fields/event-gallery-grid.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers: none (orphan)

### `cms/site-pages/fields/exclusive-universities.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/expert-counselling-location.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/faq-section.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/gallery-grid.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/join-team-section.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/mission-core-values.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/national-presence.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/page-banner.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/partner-benefits.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/partner-contact-section.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/partnership-scope.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/policy-content.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/previous-events.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/quote-banner.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/recruitment-grid.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type)
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/services-grid.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/upcoming-events.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/video-grid.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/web-stories-carousel.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/web-stories-viewer.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/fields/welcome-banner.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage-fields.ts` (type), `lib/cms/image-guidance.ts`
- Consumers (1): `lib/cms/site-pages/registry.ts`

### `cms/site-pages/nav.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/site-pages/registry.ts`
- Consumers (1): `components/cms/WebsitePagesNav.tsx`

### `cms/site-pages/page.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage/content.ts` (type), `lib/cms/homepage/page.ts`, `lib/cms/public-data.ts`, `lib/cms/site-pages/registry.ts`
- Consumers (20): `app/(site)/about-us/career/page.tsx`, `app/(site)/about-us/partner-with-us/page.tsx`, `app/(site)/about-us/services/page.tsx`, `app/(site)/collections/blog/page.tsx`, `app/(site)/collections/blog/sitemap.ts`, `app/(site)/collections/brochures/page.tsx`, `app/(site)/collections/page.tsx`, `app/(site)/collections/upcoming-event/page.tsx`, `app/(site)/contact-us/page.tsx`, `app/(site)/countries/page.tsx`, `app/(site)/gallery/images/page.tsx`, `app/(site)/gallery/videos/page.tsx`, `app/(site)/web-stories/page.tsx`, `components/about-us/page.tsx`, `components/site-pages/InformationPage.tsx`, `lib/cms/blogs/api.ts`, `lib/cms/blogs/legacy.ts`, `lib/cms/blogs/live.ts`, `lib/cms/blogs/validation.ts`, `lib/seo/site-sitemap.ts`

### `cms/site-pages/registry.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/homepage/fields/mbbs-abroad-hero.ts`, `lib/cms/homepage/fields/meet-our-team.ts`, `lib/cms/homepage/registry.ts` (type), `lib/cms/site-pages/fields/about-image-section.ts`, `lib/cms/site-pages/fields/about-text-content.ts`, `lib/cms/site-pages/fields/admission-process.ts`, `lib/cms/site-pages/fields/benefits-gallery.ts`, `lib/cms/site-pages/fields/blogs-grid.ts`, `lib/cms/site-pages/fields/brochures-grid.ts`, `lib/cms/site-pages/fields/brochures-intro.ts`, `lib/cms/site-pages/fields/contact-hero-banner.ts`, `lib/cms/site-pages/fields/contact-section.ts`, `lib/cms/site-pages/fields/countries-carousel.ts`, `lib/cms/site-pages/fields/country-universities.ts`, `lib/cms/site-pages/fields/drop-cap-intro.ts`, `lib/cms/site-pages/fields/exclusive-universities.ts`, `lib/cms/site-pages/fields/expert-counselling-location.ts`, `lib/cms/site-pages/fields/faq-section.ts`, `lib/cms/site-pages/fields/gallery-grid.ts`, `lib/cms/site-pages/fields/join-team-section.ts`, `lib/cms/site-pages/fields/mission-core-values.ts`, `lib/cms/site-pages/fields/national-presence.ts`, `lib/cms/site-pages/fields/page-banner.ts`, `lib/cms/site-pages/fields/partner-benefits.ts`, `lib/cms/site-pages/fields/partner-contact-section.ts`, `lib/cms/site-pages/fields/partnership-scope.ts`, `lib/cms/site-pages/fields/policy-content.ts`, `lib/cms/site-pages/fields/previous-events.ts`, `lib/cms/site-pages/fields/quote-banner.ts`, `lib/cms/site-pages/fields/recruitment-grid.ts`, `lib/cms/site-pages/fields/services-grid.ts`, `lib/cms/site-pages/fields/upcoming-events.ts`, `lib/cms/site-pages/fields/video-grid.ts`, `lib/cms/site-pages/fields/web-stories-carousel.ts`, `lib/cms/site-pages/fields/web-stories-viewer.ts`, `lib/cms/site-pages/fields/welcome-banner.ts`
- Consumers (8): `app/admin/dashboard/pages/[page]/page.tsx`, `app/api/admin/site-pages/[page]/route.ts`, `components/cms/pages/SitePageEditorClient.tsx`, `components/site-pages/InformationPage.tsx`, `components/site-pages/SitePageRenderer.tsx`, `lib/cms/site-pages/nav.ts`, `lib/cms/site-pages/page.ts`, `lib/seo/site-sitemap.ts`
- Assets: `/bg-doctor.jpg`, `/home/about-graduation.jpg`

### `cms/storage-cloudinary.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/cloudinary-url.ts`
- Packages: `cloudinary`
- Consumers (7): `lib/cms/cloudinary-direct.ts`, `lib/cms/media-service.ts`, `lib/cms/storage.ts`, `scripts/migrate-media-to-cloudinary.mts`, `scripts/test-cloudinary-direct.mts`, `scripts/test-cloudinary-live.mts`, `scripts/test-cloudinary-storage.mts`

### `cms/storage.ts`
- Runtime: server · Kind: module
- Dependencies: `lib/cms/storage-cloudinary.ts`
- Packages: `@aws-sdk/client-s3`, `node:crypto`, `node:fs/promises`, `node:path`
- Consumers (5): `app/api/admin/media/route.ts`, `app/api/admin/media/upload-authorization/route.ts`, `lib/cms/media-service.ts`, `scripts/test-cloudinary-live.mts`, `scripts/test-cloudinary-storage.mts`

### `cms/university-pages.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/public-data.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`
- Consumers (4): `app/(site)/mbbs-abroad/[slug]/[universitySlug]/page.tsx`, `app/(site)/mbbs-abroad/[slug]/page.tsx`, `app/(site)/universities/[slug]/page.tsx`, `components/universities/UniversityRoute.tsx`

### `cms/university-template.ts`
- Runtime: shared · Kind: module
- Consumers (3): `app/api/admin/universities/route.ts`, `components/cms/records/UniversityPageBuilderClient.tsx`, `scripts/import-samara-university-draft.mjs`

### `cms/university-verification-core.ts` _(not described above)_
- Runtime: shared · Kind: module
- Consumers (6): `components/cms/records/UniversityPageBuilderClient.tsx`, `components/cms/records/UniversitySectionSettings.tsx`, `components/universities/inheritedContent.ts`, `components/universities/universityName.ts`, `lib/cms/university-verification.ts`, `scripts/test-university-verification.mts`

### `cms/university-verification.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `components/universities/universityName.ts`, `lib/cms/content-accuracy.ts`, `lib/cms/university-verification-core.ts`
- Consumers (4): `app/api/admin/universities/[id]/page/route.ts`, `components/cms/records/UniversityPageBuilderClient.tsx`, `components/cms/records/UniversitySectionSettings.tsx`, `scripts/test-university-verification.mts`

### `cms/validation.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/cloudinary-url.ts`, `lib/cms/safe-image.ts`
- Packages: `zod`
- Consumers (29): `app/api/admin/component-templates/route.ts`, `app/api/admin/content/[id]/route.ts`, `app/api/admin/content/route.ts`, `app/api/admin/countries/[id]/route.ts`, `app/api/admin/countries/route.ts`, `app/api/admin/login/route.ts`, `app/api/admin/pages/route.ts`, `app/api/admin/posts/[id]/duplicate/route.ts`, `app/api/admin/posts/[id]/route.ts`, `app/api/admin/posts/[id]/universities/route.ts`, `app/api/admin/posts/route.ts`, `app/api/admin/universities/[id]/page/route.ts`, `app/api/admin/universities/[id]/route.ts`, `app/api/admin/universities/route.ts`, `app/api/content/[type]/route.ts`, `components/blog-details/RichText.tsx`, `components/cms/records/UniversityPageBuilderClient.tsx` (type), `components/cms/univLayoutPreview.tsx` (type), `lib/cms/blogs/taxonomy.ts`, `lib/cms/blogs/validation.ts`, ... (+9 more; `npm run graph -- --file lib/cms/validation.ts`)

### `cms/validation/editorErrors.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/events/public.ts` (type)
- Consumers (2): `components/cms/events/EventPageBuilder.tsx`, `components/cms/records/ValidationErrorSummary.tsx`

### `cms/youtube.ts`
- Runtime: shared · Kind: module
- Consumers (6): `components/cms/pages/FieldEditor.tsx`, `components/homepage/AmbassadorSection.tsx`, `components/homepage/FreshersPartyHighlights.tsx`, `components/homepage/TestimonialsSection.tsx`, `components/videos/VideoGrid.tsx`, `lib/cms/homepage/content.ts`

### `constants.tsx`
- Runtime: shared · Kind: module
- Dependencies: `types/interfaces.ts` (type), `types/types.ts`
- Packages: `next/link`, `react`
- Consumers (21): `app/(site)/collections/brochures/page.tsx`, `app/(site)/universities/[slug]/page.tsx`, `components/brochures/BrochuresGrid.tsx`, `components/cms/liveSectionEditor.tsx`, `components/cms/previewSection.tsx`, `components/cms/records/UniversityPageBuilderClient.tsx`, `components/cms/records/countryBuiltInContent.ts`, `components/countries/CountryRoute.tsx`, `components/countries/mbbs-russia/AboutRussia.tsx`, `components/countries/mbbs-russia/CountryIntro.tsx`, `components/countries/mbbs-russia/EligibilitySection.tsx`, `components/countries/mbbs-russia/RussiaBanner.tsx`, `components/countries/mbbs-russia/WhyRussia.tsx`, `components/countries/mbbs-russia/ssmuDurations.tsx`, `components/countries/mbbs-russia/stepSection.tsx`, `components/countries/mbbs-russia/stepsSSMU.tsx`, `components/ui/eligibilityCard.tsx`, `components/ui/infoCard.tsx`, `components/universities/PublicUniversityPage.tsx`, `components/universities/UniversityRoute.tsx`, ... (+1 more; `npm run graph -- --file lib/constants.tsx`)
- Assets: `/svg/star-grey.svg`, `/svg/star-yellow.svg`

### `image-source.ts`
- Runtime: shared · Kind: module
- Packages: `next/image`
- Consumers (11): `components/about-us/AboutImageSection.tsx`, `components/about-us/NationalPresence.tsx`, `components/brochures/BrochuresGrid.tsx`, `components/cms/univLayoutPreview.tsx`, `components/homepage/GloballyRecognizedUniversities.tsx`, `components/homepage/HeroBanner.tsx`, `components/homepage/MBBSAbroad.tsx`, `components/ui/OptionalImage.tsx`, `components/universities/events.tsx`, `components/universities/studentTestimonials.tsx`, `components/videos/VideoGrid.tsx`

### `openapi/endpoints.ts`
- Runtime: shared · Kind: module
- Consumers (1): `lib/openapi/spec.ts`
- Hazards: missing-asset (line 296): `/cms/media/example-hero.webp` is not in public/

### `openapi/spec.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/cms/blogs/validation.ts`, `lib/cms/country-page-schema.ts`, `lib/cms/events/validation.ts`, `lib/cms/gallery/model.ts`, `lib/cms/media.ts`, `lib/cms/validation.ts`, `lib/leads/admin.ts`, `lib/leads/schema.ts`, `lib/openapi/endpoints.ts`
- Packages: `zod`
- Consumers (3): `app/api/docs/route.ts`, `app/api/docs/static/[...file]/route.ts`, `app/api/openapi.json/route.ts`

### `search/keywords.ts` _(not described above)_
- Runtime: shared · Kind: module
- Consumers (3): `components/ui/SearchSuggestions.tsx` (type), `lib/search/store.ts`, `scripts/test-search-keywords.mjs`

### `search/store.ts` _(not described above)_
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/root-slugs/rules.ts`, `lib/search/keywords.ts`
- Packages: `drizzle-orm`
- Consumers (1): `app/api/search/route.ts`

### `seo/jsonld.ts`
- Runtime: shared · Kind: module
- Consumers (3): `components/seo/JsonLd.tsx`, `lib/cms/blogs/seo.ts`, `lib/cms/country-page-seo.ts`

### `seo/site-sitemap.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/blogs/seo.ts`, `lib/cms/country-page-seo.ts`, `lib/cms/country-pages.ts`, `lib/cms/public-data.ts`, `lib/cms/records.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/root-slugs/rules.ts`, `lib/cms/site-pages/page.ts`, `lib/cms/site-pages/registry.ts`
- Packages: `drizzle-orm`
- Consumers (1): `app/sitemap.ts`

### `utils.ts`
- Runtime: shared · Kind: module
- Packages: `clsx`, `tailwind-merge`
- Consumers (4): `components/ui/Button.tsx`, `components/ui/carousal.tsx`, `components/ui/threeDCarousel.tsx`, `components/web-stories/WebStoriesViewer.tsx`

### `video-playback.ts`
- Runtime: shared · Kind: module
- Consumers (4): `components/blog-details/YouTubeEmbed.tsx`, `components/homepage/TestimonialsSection.tsx`, `components/ui/CoordinatedVideoFrame.tsx`, `scripts/test-video-playback.mjs`

<!-- graph:generated:end -->

- `video-playback.ts`: browser-owned official YouTube API loader and instance-based pause coordinator. No server-shared mutable playback state, authentication, or database access.
