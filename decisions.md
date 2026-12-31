# Decisions Log

## D-COUNTRY-STATUS-TEMPLATE | 2026-12-29 | Country activation, Create Country templates, publish checks

- **Status:** `countries.is_active` stays the only visibility switch. `PATCH { isActive }` changes nothing else (no move to first place, unlike a full-record save that activates), so reactivating restores the previous state.
- **Catalogue API caching:** `/api/content/countries`, `/api/content/universities` and the per-country list are `no-store`. `revalidatePath` cannot clear their former CDN/browser copies, which kept a deactivated country listed for up to 6 minutes.
- **Lists outside the catalogue:** (Navbar and Footer built-in lists, destination cards, partner strips) filtered while rendering through one context set by the public layout. Saved CMS cards are never changed. The list is sent as hashes, because an inactive country may be an unannounced draft. If it cannot be read, nothing is filtered.
- **Russia Template:** a fixed, complete copy in code, not a copy of the live page, so the two never affect each other. It is a worked example for administrators (owner clarification, 2026-12-29): headings, card titles, steps and fact labels are ready to use; descriptions and values are samples. `findSamples` recognises a sample by its unchanged text (any country name), the editor marks it, and publishing is refused until it is replaced or marked as correct for the country. Marks (`checkedSamples`) live in the existing version snapshot, so there is no new table. SEO and images start empty. Superseded: publishing the untouched template after one confirmation.
- **Publishing:** unfinished template items and missing SEO title/description block (400 with a list). A page that is already live is not blocked for missing SEO, only warned in the editor, because it may have been published before this rule (the Russia page has none); text that mentions Russia or another country needs confirmation, because such mentions can be legitimate.
- **Alternatives considered:** copying the live Russia page (rejected: carries facts and couples the pages); a status column or table (rejected: duplicates `is_active`).
- Status: Active (not deployed).

## D-URL-FINAL-CLEANUP | 2026-12-20 | Final URL/SEO cleanup: canonical internal links, listing canonicals

- **CMS links:** redirecting internal links in live CMS content now point at the canonical root URL (homepage, Web Stories and Blog `mbbs-abroad-hero` cards -> `/samara-|ural-|tver-state-medical-university`; Russia country page `why` -> `/mbbs-in-russia`); two published blogs' `http://(www.)studypalacehub.com` link marks -> `https://studypalacehub.com/`. Each change is a new page/blog version plus a `cms_audit_logs` row (`admin_id` null, reason `URL cleanup: ...`); historical versions are unchanged. Destinations were the published records, verified 200 at the root before writing.
- **Built-in defaults:** `MBBSAbroadHero` default hrefs use the same root URLs (same destinations, no redirect hop).
- **Canonicals:** `/`, `/universities`, `/countries` declare self canonicals via `metadata.alternates`, resolved against the root layout's `metadataBase` (`siteOrigin()`), the same origin as the sitemap. Correct only when `NEXT_PUBLIC_SITE_URL=https://studypalacehub.com` is set at build time in the real deployment.
- **Navbar:** desktop country links `/{slug}` kept (all 19 active countries verified to render at the root); mobile links keep `/countries/{slug}` (308 to the root; also correct while a slug is shared with another record).
- Status: Active.

## D-ROOT-SLUGS | 2026-11-23 | One root-level URL `/{slug}` for every individual public record

- **Decision:** Universities, countries, country posts, Blog articles (CMS and live original articles), events and Gallery albums are served at `/{slug}` by `app/(site)/[slug]/page.tsx`, rendered by the same shared views their previous routes used (`components/*/…Route.tsx`). Ownership is derived from the existing slug columns — **no registry table, no migration** (schema changes need owner approval, AGENTS.md §4). `claimRootSlug` (lib/cms/root-slugs/registry.ts) runs inside every slug-writing transaction under a per-slug `pg_advisory_xact_lock`, rejecting reserved routes, slugs owned by any other record (any status: drafts reserve), live original Blog slugs and slugs still used by a redirect to another record. Resolution is strict: a root URL renders only when exactly one record owns the slug and it is public; existing cross-type collisions therefore keep their previous URLs (no winner is picked). Legacy routes 308 to `/{slug}` (query kept) only after verifying the root URL renders that same record. Slug changes record `/old → /new` (no chains, no loops). Listing routes, website pages and admin/API routes are unchanged. No trailing slash (the site's existing convention; Next.js 308s `/x/` → `/x`).
- **Why:** Owner request for one universal flat URL system for existing and future content, without destructive data changes.
- **Alternatives considered:** A `root_slugs` registry table with a DB unique index (rejected for now: needs an approved migration; can be added later without changing the public behaviour); picking a winner for colliding slugs (rejected: the owner must decide); `trailingSlash: true` (rejected: changes every URL on the site).
- **Impact / evidence:** `work/root-slug-migration/MIGRATION_REPORT.md`.
- **Status:** Active (isolated test environment verified; not applied to any genuine database, not deployed).

## D-UNIV-NAV-VIDEO-LAYOUT | 2026-11-21 | University navigation, University videos, testimonials, Gallery header/text, mobile Event header

- **Decision:** University section links target per-instance ids from the persistent section id (legacy type anchors kept on the first instance). University videos use the shared YouTube parser and youtu.be links are accepted by validation. `CoordinatedVideoFrame` defaults to `referrerPolicy=strict-origin-when-cross-origin`. The shared Student Testimonials component centres short rows, aligns card footers, uses 4:3 photo frames and computes pages from card geometry. The Gallery Album Header gains an independent background image (`backgroundPhotoId`), text components gain Right/Justify and keep line breaks, Short Description shares the photo container and limits are shown with a counter. The Event hero changes only below 640px; tablet and desktop geometry is unchanged (measured).
- **Why:** Owner-reported defects, each reproduced and measured before the change.
- **Impact:** see `work/production-readiness/PROGRESS.md` (2026-11-21 entry) for files and evidence.

## D-GALLERY-YOUTUBE | 2026-11-20 | Gallery YouTube: canonical video items and the embed referrer policy

- **Task:** Fix the Gallery YouTube Embed (Error 153) and the empty YouTube Video Grid.
- **Decision:** A YouTube Video Grid item is `{ url, title, caption }` (the editor's shape); legacy bare URL strings are read as the URL. `galleryVideosOf` (lib/cms/gallery/model.ts) is the single normalizer for saving, and `playableVideosOf` is the single rule for what renders and what the builder counts as non-empty. Invalid items are kept so the editor can flag them. Every Gallery and Blog YouTube iframe sets `referrerPolicy="strict-origin-when-cross-origin"`; the site-wide and admin `Referrer-Policy` headers are unchanged. Aspect-ratio and desktop-column classes are complete static strings.
- **Why:** The admin preview is served with `Referrer-Policy: same-origin`, so the embed request carried no Referer and YouTube returned Error 153. The grid saved objects but the save normalizer and the renderer accepted only strings, so every video was dropped on save and nothing rendered. Runtime-built Tailwind classes are not generated.
- **Impact:** `lib/cms/gallery/model.ts`, `components/gallery/AlbumRenderer.tsx`, `components/cms/gallery/GalleryAlbumBuilder.tsx`, `components/cms/gallery/GalleryComponentSettings.tsx` (working move and remove icons), `components/blog-details/YouTubeEmbed.tsx`, `scripts/test-gallery-youtube.mjs`.

## D-EVENT-REGISTRATION-DELETE | 2026-11-20 | Owner-approved: registrations are deleted with their Event; registrations never block deletion

- **Task:** Owner-approved permanent deletion policy for Events and every registration-enabled post type.
- **Decision:** When a registration-enabled post is permanently deleted, the registrations it exclusively owns are deleted in the same transaction. The registration count never blocks deletion. Direct deletion is allowed for every Event state (draft, scheduled, published, archived, cancelled, completed, upcoming). Permission: a never-published draft needs `cms.events.write`; any other event needs `cms.events.write` and `cms.events.publish`. The button reads "Delete". Shared records are protected: leads (a registration also writes a lead row to the shared Leads inbox, which is kept because it is managed independently), contacts, universities, countries, media, Gallery albums and admin accounts. Optional Gallery links to the event are cleared, not the albums. This supersedes the registration block of D-EVENT-DELETE and its published-event restriction.
- **Why:** The owner approved this policy explicitly; registration-retention blocking had left the CMS unable to delete events that already had registrations.
- **Impact:** `lib/cms/events/workflow.ts` (deleteEvent), `lib/cms/events/deletion-copy.ts` (confirmation and notice wording), `app/api/admin/events/[id]/route.ts`, `components/cms/events/EventsDashboard.tsx`, `components/cms/events/EventPageBuilder.tsx`, `lib/openapi/endpoints.ts`, `scripts/test-event-permanent-delete.mjs`.
- **Registration-enabled modules (inventory):** only Events own registrations (`cms_event_registrations`, FK `ON DELETE RESTRICT`, deleted explicitly before the Event). Blogs, Universities, Countries and the Image Gallery have no registration tables and no change was made to them. The public contact and application forms create Leads rows, which are shared records outside this policy.

## D-EVENT-DELETE | 2026-11-20 | Permanent deletion of Events

- **Task:** Add a Delete Permanently action to the Events listing and editor.
- **Decision:** A never-published draft can be permanently deleted with `cms.events.write` (the previous draft-delete permission, preserved). Archived or previously published Events need `cms.events.publish`. Published Events must be unpublished and archived first. The optional Gallery album link to a deleted Event is cleared from the album's draft and live copy inside the same transaction; the album, its images and other content are kept. Events with any registration are never deleted: no approved retention or anonymisation policy exists, so the server refuses (409) and states the count. Deletion runs in one transaction, removes the event's redirects, keeps shared records (universities, media, gallery albums, audit history) and writes `event.permanently_deleted`.
- **Why:** Registration data is personal and the project defines no retention rule for it; the existing draft-only delete could not remove archived events.
- **Impact:** `lib/cms/events/workflow.ts` (deleteEvent), `app/api/admin/events/[id]/route.ts`, `components/cms/events/EventsDashboard.tsx`, `components/cms/events/EventPageBuilder.tsx`, `app/admin/dashboard/events/[id]/page.tsx`, `lib/openapi/endpoints.ts`, `scripts/test-event-permanent-delete.mjs`.

## D-028 | 2026-11-15 | Preserve responsive Blog content and optimize public images

- **Task:** Correct confirmed Blog QA failures in publication dates, narrow mobile article overflow, and oversized public Blog images.
- **Decision:** Accept full and abbreviated English month names for valid text publication dates, retaining real calendar validation. Apply `overflow-wrap:anywhere` to the article content grid so long user-authored tokens cannot expand the viewport. Remove `unoptimized` from Blog listing, related-card and avatar images while keeping responsive `sizes` hints.
- **Why:** The date validator rejected a valid legacy-style date; the live reference article's long unbroken text overflowed mobile; unoptimized Blog imagery transferred the original 9.7 MB cover image.
- **Impact:** `lib/cms/blogs/dates.ts`, `components/blog-details/BlogPostView.tsx`, `components/blog-details/BlogCard.tsx`, `components/blog-details/BlogsGrid.tsx`, current-workspace guarded browser tests.
- **Verification:** Independent Blog QA in `work/blog-independent-qa-report.md`.
- **Status:** Active.

## D-029 | 2026-11-19 | Responsive service cards, Big News section, and preview-accurate CMS layouts

- **Task:** Fix screenshot defects (service-card text wrapping character-by-character; Big News text/controls overlapping) in CMS Mobile Preview and on the public site, correct Next.js image sizing warnings, and remove the unrecognized `browsing-topics` Permissions-Policy directive.
- **Decision:** (1) `components/homepage/PersonalisedServices.tsx`: grid container with `containerType: inline-size`, base 3 columns, `@container (max-width: 767px)` → 1 column — readable cards at 390px in public, CMS preview, and on desktop hosts. (2) `components/homepage/BigNewsSection.tsx`: section `containerType: inline-size`, `height`→`minHeight`, plus `@container (max-width: 1279px)` stacking photo/content/footer/nav/card into a flowing layout — no fixed-height clipping or absolute-percentage overlaps at any width ≤1279px; 1280px+ keeps the original side-by-side design. (3) `components/homepage/MBBSAbroadHero.tsx`: add missing `sizes="100vw"` to the `mbbs-bg-pattern.jpg` fill image. (4) `next.config.ts`: drop `browsing-topics=()` from Permissions-Policy (no target browser recognizes it; the directive enforces nothing). (5) `components/countries/mbbs-russia/stepsSSMU.tsx`: `key={label}` → `key={\`${index}-${label}\`}` deterministic unique key.
- **Why:** Preview canvases are sized to the device width (390/768/1440px) but Tailwind media queries respond to the outer browser viewport, so CMS Mobile Preview on a desktop host renders desktop layouts inside a 390px box. Container queries key off the canvas width, making previews accurate on any host without an iframe migration. The two screenshot defects also reproduce on the public mobile site, so component-level fixes cover both contexts.
- **Impact:** 5 source files modified; no imports changed (graph:check OK); homepage-baseline re-captured against the dev server and compare passes (desktop/tablet/mobile identical); production build green; lint on touched files clean (0 errors).
- **Verification:** DOM measurements at 390/768/1024/1280/1440px viewports before and after; Before: cards 109px wide in a 390px section, Big News body (y 2527–2905) overlapping footer (y 2770) and Previous button over footer text at 1024px. After: single 350px card column; stacked Big News with card h=126px visible, footer bottom 3139 < Previous top 3155, no overflow (scrollWidth = viewport) at every tested width.
- **Status:** Active.

## D-027 | 2026-11-14 | Blog CMS management: taxonomy, review workflow, scheduling, SEO and legacy import

- **Task:** Complete the Blog CMS (dashboard, authors/categories/tags, review and scheduled publishing, revisions, SEO/technical SEO, redirects, templates, legacy article import) without changing other modules.
- **Decision:** Additive migration `0012_blog_cms_management.sql` (relational author/category/tag tables, mirror columns on `cms_blog_posts`, review events, schedule columns with a both-or-neither CHECK, `legacy_key`, permissions `cms.blog.write` / `cms.blog.publish`, role `blog_writer`). Article JSON in `draft`/`published` stays the source of public rendering; relational columns mirror the draft for admin filters. A single `publishRevision` path is used by manual publish and the scheduler, which publishes the exact scheduled version (`FOR UPDATE SKIP LOCKED`) via a secret-protected internal route meant for an external cron. Slug changes create 301s in the existing `cms_page_redirects`. Static legacy articles stay the fallback until a CMS record with the same slug/`legacy_key` exists, so importing never duplicates cards and unpublishing an import never revives the static copy. Built-in templates live in source (read-only, structural headings only).
- **Why:** Display names must come from real records (no spoofed authors), scheduled publication must not leak later edits, and the 12 original articles must keep their URLs and design.
- **Impact:** Blog schema/migration, Blog API routes, Blog admin screens, public Blog listing/article/author/sitemap/robots routes. No other module changed; no historical migration edited.
- **Verification:** `test:blog-cms` 16/16, `test:blog-admin-ui` 7/7, `test:blog` PASS, `test:blog-browser` 12/12, `test:website-pages` 26/26, `test:migrations` (fresh install with 0012) PASS; `work/blog-designer-verification-report.md`.
- **Open:** Legacy import into the development DB awaits approval; production needs a cron calling `/api/internal/blog-scheduler` with `BLOG_SCHEDULER_SECRET`.
- **Status:** Active.

## D-026 | 2026-11-14 | Gutenberg-style versioned Blog article editor

- **Task:** Complete the Blog article editor while retaining the existing public card and article designs.
- **Decision:** Use `BlogPostDesigner` as an authoring shell around the existing `BlogPostView`, so editor preview and published rendering share the validated block renderer. Keep original listing posts sourced from `BUILT_IN_BLOG_POSTS`; only pass published Website Pages rows through `blogPostsFromRows`.
- **Why:** Converting the built-in listing through editable row data can lose the featured-card baseline; published CMS sections still require their own row conversion and draft/publish isolation.
- **Impact:** Blog admin editor, shared Blog renderer, validation and public route adapter.
- **Verification:** `test:blog`, `test:blog-browser`, and Website Pages regression against the isolated PostgreSQL test server.
- **Status:** Active.

## D-021 | 2026-11-14 | Independent versioned Collections Blog articles

- **Task:** Add article-level Blog authoring without reusing Country Posts or coupling article publishing to the Blog listing page.
- **Decision:** Store individual articles, draft/published JSONB snapshots, version history, and reusable block templates in additive `cms_blog_*` tables. Guard mutations with existing admin permission, Origin/CSRF validation, Zod schemas, row locks, media-reference checks, audit logs, and slug uniqueness. Public routes read only published snapshots; the existing hard-coded and Website Pages Blog data remain as a compatibility source, with duplicate slugs rejected on create.
- **Why:** `cms_pages` is restricted to country `post` and `page` records. Reusing that model would couple Country Posts and article publication state.
- **Impact:** Drizzle schema/migration, Blog APIs/admin routes/editor, public Blog listing/detail integration, and Blog-scoped media reference protection.
- **Compatibility:** Existing Blog listing records, public slugs, Country Posts, and Website Pages versions are not migrated or overwritten. No automatic publish occurs.
- **Status:** Active; migration and guarded API/browser tests must pass against the isolated test database before production deployment.

## Automatic image optimisation for every CMS upload | 2026-11-14

- **One place:** `POST /api/admin/media` (the only upload endpoint; Media Library, MediaPicker and every editor that embeds MediaPicker use it) calls `lib/cms/image-optimizer.ts` once per upload. No component compresses anything; public pages never re-process images per request.
- **Pipeline:** real-content type detection (JPEG/PNG/WebP/AVIF/GIF/SVG; PDFs untouched) → header-only limits (≤12 000 px per side, ≤40 MP, ≤300 frames) → EXIF orientation applied → resize to the usage profile's longest side (aspect kept, never upscaled; `usage` form field, inferred from the field label) → candidates (WebP/MozJPEG for photos, lossless WebP/PNG for graphics and transparency, animated WebP for GIF, AVIF kept) → **quality guard**: every lossy candidate is compared pixel-by-pixel with the decoded upload (premultiplied RGBA PSNR ≥ 40 dB photos / ≥ 42 dB graphics); the original is kept when nothing is smaller, when the saving is too small to justify re-compressing a lossy file, or when quality would drop.
- **SVG:** parsed with SVGO; scripts, event handlers, `javascript:`/external references, `foreignObject`, entity/DOCTYPE subsets, CSS imports and href-changing animations are rejected (422). Embedded base64 bitmaps are re-encoded (PNG/JPEG only — librsvg cannot decode embedded WebP for the render check) and capped at 2× the SVG size. SVGO runs with `convertTransform` disabled (it broke Figma pattern matrices: rendered PSNR 18–25 dB) and `removeDesc` disabled; the optimised SVG must render ≥ 42 dB against the upload, otherwise the next safer step is used.
- **Storage:** optimised file + 320 px WebP thumbnail (`<id>-thumb.webp`) + the untouched upload (`<id>-original.<ext>`, only when the served copy was resized or lossy) under one id; failed uploads remove every file already written. Delete removes all three. Works with local and S3 storage (same keys).
- **Metadata:** migration `0010_cms_media_image_metadata.sql` (additive nullable columns `width`, `height`, `original_size`, `original_mime_type`, `optimization` jsonb) — needed for layout-stable dimensions and accurate savings; existing rows keep NULL.
- **Limits:** at most 2 optimisations run at once per server process (8 queued, 60 s wait → 503); 25 s per Sharp operation. Uploaded files are served with `Cache-Control: public, max-age=31536000, immutable` (unique names, never overwritten); a directly opened `.svg` gets a sandboxing CSP.
- **Originals are private (follow-up, same day):** the untouched upload kept for editing may carry GPS/author EXIF, so it is stored outside the public folder (`storage/cms-private/`, S3 prefix `cms-private/`) with no URL; files served unchanged have EXIF/XMP/IPTC/text removed losslessly (JPEG keeps an orientation-only EXIF).
- **Static homepage assets:** optimised in place with the same strategy (`scripts/optimize-static-images.mjs`), same paths and formats, sized to 3× their largest rendered size; bitmap-dominated SVGs re-rendered in Chromium (librsvg drew some masks differently) and re-wrapped as SVG around one WebP. Originals in `work/static-image-backup/`. Mid-page images no longer load eagerly (`flight.svg` lost `priority`; country cards `loading="lazy"`).
- Status: Active. Evidence: `work/image-optimization-report.md`.

## Production hardening: homepage interactivity, security headers, fresh migrations | 2026-11-14

- **Homepage/mobile Navbar (TASK 1):** profiling a production build showed the 7 homepage YouTube players (created at load despite `loading="lazy"`) ran ~17 s of YouTube JavaScript at 4× CPU, so the Navbar could not respond and taps before hydration were lost. Players are now created when their section is reached (`components/homepage/useNearViewport.ts`; Testimonials within 200 px, Ambassador at its existing 30 % autoplay trigger), with the video's still image in the same frame until then. A tap on "Open menu" made before hydration is recorded by a tiny inline script in `app/(site)/layout.tsx` and replayed by the Navbar. Interleaved A/B (work/production-readiness/perf/T1-ab-summary.json): one tap at first paint honoured 1/4 → 4/4 at 4× CPU; long tasks 34 s → 7 s (4×), 2.7 s → 0.6 s (1×). A `<Suspense>` boundary was measured twice and not kept. Remaining: layout + hydration of the 19 client sections (Server Component conversion would be the next step).
- **Security headers (TASK 2):** site-wide CSP following the Next 16 "without nonces" guide (nonces would force dynamic rendering of every page): `'unsafe-inline'` scripts/styles, explicit image/font/frame sources, `object-src 'none'`, `base-uri`/`form-action 'self'`, `frame-ancestors 'self'` (admin `'none'`), plus nosniff, `strict-origin-when-cross-origin`, Permissions-Policy (camera, microphone, geolocation, payment, usb, browsing-topics off), no `X-Powered-By`. HSTS (`max-age=31536000`, no includeSubDomains/preload) and `upgrade-insecure-requests` only when `NEXT_PUBLIC_SITE_URL` is https. Zod's eval probe (a CSP violation on every form) is disabled with `z.config({ jitless: true })` in the four browser-reachable schema modules.
- **Fresh migrations (TASK 3):** the chain failed on an empty database in 0005 (ten CMS/RBAC tables were never created by a migration; `admin_users` had drifted). New `0004_1_cms_core_tables.sql`, timestamped between 0004 and 0005 so existing databases (at 0009) skip it; historical files unchanged. Verified by `npm run test:migrations` and an upgrade of a full copy of an existing database.
- **Dead default images (TASK 4):** remote defaults that now return 404 (four homepage country-card photos, two Unsplash photos, Figma export icons/covers) are emptied, not swapped for other stock photos; `OptionalImage` renders nothing and the existing frame remains. The homepage country cards use one generic medical photo for every country instead of photos chosen by list position (which could show another country). Replacements are owner input (`work/production-readiness/STATIC_CONTENT_REMAINING.md` §C).
- **University page audit trail (found in TASK 5):** `PUT /api/admin/universities/[id]/page` now writes `cms_audit_logs` (`university_page.draft_saved` / `.published` / `.unpublished`, entity `cms_university_page`, version, slug change, review confirmation) in the same transaction as the save, like country pages and posts. Refused saves write nothing.
- **Lint (TASK 8):** unused imports/variables removed (no behaviour change). Kept and documented: four unused design blocks, 19 `<img>` (CMS/catalogue images from administrator-supplied hosts, admin list thumbnails, decorative SVG icons in the Russia page and video thumbnails; moving them to `next/image` needs host configuration and layout changes, not done without a measured need), 11 full-page navigations (10 redirects to `/admin/login` after a 401 in admin record screens, 1 after login so the server reads the new session cookie — a full reload is intended in both cases).
- Status: Active.

## Codex QA follow-up: homepage first paint, dead cards, mobile Navbar, graph tool, placeholder videos | 2026-11-14

- **Homepage "unpublish did not restore the original" (QA FAIL):** not a publishing bug. `MBBSAbroad` first rendered a built-in five-country list and replaced it with the Countries catalogue after a client fetch, so the same original homepage showed different text depending on hydration speed (QA's before/after snapshots landed on different sides of the swap). `app/(site)/page.tsx` now reads the catalogue on the server (`lib/cms/records.ts#listPublicCountryCatalogue`, same rows/order as `/api/content/countries`) and passes it as `initialCatalogue`; server HTML, first paint and settled page are identical. Without a catalogue (DB down) the built-in list is kept. Publish/unpublish logic unchanged.
- **Novi Sad / Tashkent cards (QA 404s):** no catalogue record exists for either name (only "Tashkent Medical Academy", a different name), so no university was guessed; both cards open `/universities` until an admin sets the exact destination in Main Page.
- **Mobile Navbar "Home not visible" (QA FAIL):** Home is present. QA tapped the menu button before the App Router had committed on a cold dev server (React drops the click; on `/` in dev the commit came 19 s after `load`). Tests now wait for the router's committed `history.state` entry (not `__reactProps`, which React sets before commit). Product code unchanged. Measured on the production build (`next start`, 390px): on `/` the menu ignores taps for 1.5–2.5 s after the page is visible, and ~20 s with 4× CPU throttling (mid-range phone), because the large client homepage bundle must load and hydrate first. A `<Suspense>` boundary around the homepage was tried (separate build, A/B) and gave no measurable improvement, so it was not kept; reducing the homepage client JavaScript is a separate performance task (work/production-readiness).
- **Gallery videos:** the 14 default video links were one placeholder (an unrelated public video) shown as Study Palace Hub videos; they are now empty, which shows the existing "Video unavailable" state. Titles and layout unchanged.
- **Graph tool:** `tools/graph.mjs` restored (see tools/AGENT_CONTEXT.md). It owns only the marked block of each AGENT_CONTEXT.md.
- **Not changed (needs business input):** Lorem ipsum on the homepage hero and Partner With Us, dummy brochures, two published keyboard-test university pages (see work/production-readiness/).
- Status: Active.

## University pages: production content cleanup | 2026-11-14

- **Root cause fixed at the source:** every university component's `DEFAULT_CONTENT` was written about Samara State Medical University and `withUniversityName` only swapped the name, so 99 of 100 public pages repeated Samara's facts. `components/universities/universityName.ts#universityDefaults` is now the one place defaults are applied: the sample university keeps its content; for every other university six sample-only components (accreditation, FMGE classes, duration, fees, faculty, events) start empty and reviewed sentences (city, 1919, heritage badge, recognition/accreditation, medium of instruction, student population, Russia-only steps, climate) are removed or rewritten neutrally. No replacement facts were written.
- **Hero facts:** the shared fallback (`lib/constants.tsx#DEFAULT_UNIVERSITY_CONTENT`: rating 4.0, "English, Russian", "Russian Ruble") is no longer shown for universities without their own content; empty = not shown. Placeholder (lorem ipsum) testimonials are never shown; the FAQ default list is de-duplicated for university pages only.
- **Stored inherited content is cleaned at render time, not in the database:** a published inherited page (Kazan Federal University, published 2026-11-12 before the review rule existed) stored Samara's content with the name swapped. `components/universities/inheritedContent#inheritedSectionForDisplay` applies the same rules to inherited pages, on the server for the public route (so the stored sample text is not sent to browsers) and in the builder preview; to make that possible the six sample-only components' `DEFAULT_CONTENT` objects moved unchanged into the server-safe `components/universities/sampleContent.tsx`; a sample-only component is hidden only while its body is entirely unedited sample text (any edit makes it authored content, shown and still flagged). Versions, drafts and history are unchanged; the builder still lists the findings and the server still refuses to publish unreviewed inherited content.
- **Review UI:** one concise status ("Content review required · N fields need verification") with the findings in a collapsed panel, shown only while findings exist; no warnings are hidden while problems remain, and nothing is marked reviewed automatically.
- **Authored content is never changed automatically:** two published, manually authored pages with placeholder-like text and the Kyrgyzstan country copy are listed for manual review instead.
- Status: Active.

## Leads, Global Navbar, information pages, footer scrolling, admin security | 2026-11-13

- **Leads are stored before anything else:** every public form posts to `/api/leads`; the lead and its notification row are written in one transaction, so storage never depends on email. One idempotency key per form fill prevents duplicates (double clicks, retries). Personal data is never logged; the API answers with the reference only.
- **Email = outbox, not fire-and-forget:** `lead_notifications` rows are claimed with `FOR UPDATE SKIP LOCKED`, marked `sent` only after the SMTP server accepted every recipient, retried with backoff and marked `dead` after 5 attempts. Without SMTP settings the status is "not configured" (shown in the dashboard), never "sent". Credentials only in server env vars; no address or credential was invented or committed; tests use a local mock SMTP server.
- **Lead Management RBAC:** new permissions `leads.read` / `leads.update`, granted to `content_admin` and a new `lead_manager` role (migration 0009, additive, idempotent). Updates use optimistic concurrency and are audited without note text. Leads are never deleted from the UI.
- **CTA tracking without markup changes:** a single click listener in the site layout remembers which link led to the contact form (sessionStorage, one hour). Dead or placeholder enquiry CTAs now point to `/contact-us` or the page's own form anchor.
- **Global Navbar = independent CMS document (`__navbar`)** using the same store as the Footer. The Navbar component takes optional props; with none its DOM is byte-identical to the original (baseline compare). Login destination fixed; admin/API/build paths refused in public navigation.
- **Shared global editor:** Footer and Navbar use one `GlobalComponentEditor`. Footer scrolling root cause: the 9,000px form had its Save/Publish toolbar in a non-sticky header and a non-sticky preview with its own scroll; fixed with a sticky action bar, a sticky bounded preview on wide screens and `scroll-padding-top`.
- **Ambassador video:** the field is a validated YouTube field (any supported link → embed URL); the iframe sets `referrerPolicy="strict-origin-when-cross-origin"` because admin pages send `Referrer-Policy: same-origin`, which made YouTube refuse playback in previews; an empty link shows "Video unavailable".
- **Information pages:** Privacy Policy, Refund Policy and Social Awareness are Website Pages (`policy-content` component with rich text). They ship as placeholder drafts only; publishing is refused while "[TO BE PROVIDED" text remains, and the public routes show a neutral notice (noindex) until the business publishes approved wording.
- **Sessions:** server-side `admin_sessions` rows (revocable; checked on every request together with the admin's active flag); login rate limiting per account and per IP with hashed identifiers; Origin checks on login/logout. The IP limit trusts the first `X-Forwarded-For` entry, so production must sit behind a proxy that sets it.
- Status: Active.

## Admin dashboard and sidebar redesign | 2026-11-13

- **One sidebar everywhere:** `components/cms/AdminSidebar.tsx` replaces the dashboard's in-file navigation and the separate workspace sidebar, so every CMS screen shows the same six sections (Dashboard, Website pages, University management, Global components, Media, Account) in the same order. Website pages keeps the public Navbar order; Home opens the existing Main Page editor and Countries the existing All Countries screen (country landing pages via Edit Page), so no editor was duplicated.
- **Duplicates removed:** the "Main Page" item (Home is the same editor). Footer lives only under Global components (its editor and API, added separately, are unchanged; the page now sits inside the shared shell). Countries vs All Countries are both kept and explained by their sections and tooltips.
- **Consistent header:** `components/cms/AdminPageHeader.tsx` (breadcrumb, title, description, Preview website, actions) on the overview, built-in page tables, All Countries, country universities and Media Library.
- **Overview:** restrained redesign: no gradient hero, six compact statistic cards from `/api/admin/overview` (never hardcoded), one live-data caption, recent records, last update, built-in pages shortcut (the only way into the legacy built-in page tables, so it stays).
- **Responsive:** 320–1920px without horizontal overflow; a drawer below 1024px; the sidebar scrolls independently only when taller than the window. A pre-existing 320px overflow in the overview (no-wrap rows inside an `auto` grid column) was fixed with `minmax(0,1fr)` / `min-w-0`.
- Status: Active.

## Website Pages CMS (every Navbar page) | 2026-11-13

- **Inventory (from components/ui/Navbar.tsx + NavDropdown.tsx):** Home, About Us (Overview, Our Services, Career, Partner With Us), Collections (Blog, Upcoming Events, Brochures, Web Stories; the mobile menu adds Collections Overview), Countries (live country records), Gallery (Images, Videos; /gallery only redirects to /gallery/images), Contact Us, plus the Login link (/admin/login) and the Contact Us button.
- **Reuse, no duplicate editors:** Home opens the existing Main Page editor, Countries the existing country management. All other pages use the same editor as Main Page (`CmsPageEditor`), the same draft/publish/version/lock/audit storage (`createCmsDocumentHandlers`, slug `__page-<key>`) and the same field system. No migration.
- **Original design preserved:** each page keeps its original JSX as the fallback until a version is published; the components render byte-identically with no props (verified per component by the conversion scripts) and publishing an unedited page reproduces the original markup (test 2). Collections overview splits its `py-12` wrapper into `pt-12`/`pb-12` (same rendering).
- **Repeatable content lives in its page component:** blog posts, events, brochures, web stories, gallery albums and videos are rows with an `archived` flag. Removing a row is recoverable through version history. Blog article pages and gallery album pages read the published rows; archived or removed items return 404.
- **Shared data is edited once:** the Collections overview shows the events of Upcoming Events; the web-stories carousel shows the viewer's stories.
- **Brochure PDFs:** the Media Library now accepts PDFs (strict sniffing, active content refused, served with nosniff).
- **Not editable (by design):** the Navbar itself (all destinations verified working), the country dropdown (canonical records), form logic (contact/partner forms keep their behaviour), LocationMap pins and the shared form component.
- Status: Active.

## Main Page fixes: hero search bar, YouTube links, country cards, shared footer | 2026-11-13

- **Hero search bar:** it is an absolute overlay (`top-123`) whose containing block was never the hero: in the editor it was the editor's `fixed inset-0` root (so it stayed fixed over e.g. Student testimonials while the canvas scrolled), in the CMS renderer `<main>`. It is now always anchored to the visible hero banner (same offset as the original page) and shown in normal flow when the hero is hidden or removed. The editor keeps it directly after the hero and moves them together. Saved data and section IDs are unchanged.
- **YouTube:** Testimonials (`video`) and Freshers (`id`) fields are kind `youtube`, validated on client and server; any supported link becomes the original embed URL form. Existing saved values (embed URLs and bare IDs) stay valid. Empty or invalid links show "Video unavailable" instead of another video. No autoplay with sound: testimonials keep their original muted autoplay on the active slide; Freshers play only on click.
- **Country cards:** homepage presentation data (`cards`) on the "Study MBBS abroad" component; absent = the live Countries catalogue (original behaviour). The editor loads the catalogue cards; saving stores them. Countries and universities are never written.
- **Footer:** a separate CMS document (`__footer`) so footer publication is never coupled to the homepage. It is rendered only by `app/(site)/layout.tsx` (never by the homepage renderer), so there is no duplicate footer. All original `#` placeholders became empty destinations (rendered as text); no destinations were invented.
- **Storage:** no migration. `lib/cms/homepage/store.ts` holds the shared document logic.
- **Known (not changed):** `/countries/mbbs-in-russia` logs a pre-existing React "unique key" warning in development (present in the test-server log before this work).
- Status: Active.

## Global Footer editor | 2026-11-13

- **Decision:** Keep the shared Footer as its existing independent `__footer` CMS document, but expose it at `/admin/dashboard/global/footer` under Global Components. The Main Page editor contains only homepage components and does not fetch or save Footer drafts.
- **Reuse:** Continue using `/api/admin/footer`, the existing version storage and the shared public layout renderer. No new table, migration, duplicate renderer, or Navbar editor.
- **Status:** Active.

## Homepage CMS (Main Page) | 2026-11-13

- **Inventory:** the homepage renders 19 blocks in a fixed order (HeroBanner, hero SearchBar overlay, PartnersMarquee, OurStrength, MBBSAbroadHero, BigNewsSection, AmbassadorSection, TestimonialsSection, AboutSection, PersonalisedServices, GloballyRecognizedUniversities, SearchSection, LatestBlogs, MBBSAbroad, MeetOurTeam, ExpertCounsellingSection, FreshersPartyHighlights, EnrollNowSection, MBBSCountries). `MBBSHeroSection` and `univCard` are not rendered by the homepage.
- **Design preserved:** every component keeps its markup when rendered without props (checked by server-markup comparison per component and by `scripts/homepage-baseline.mjs`: identical at 1440/768/390 apart from the intentional CTA link fixes). The original homepage stays the public page until a CMS version is published, and returns on unpublish.
- **Links:** site-wide audit found 153 internal links, 4 broken (homepage/blog destination cards pointing at non-existent university slugs) and 12 homepage buttons that went nowhere. Fixed only where the destination already existed; "Courses" and "Nearby Counsellor" chips, "Explore Courses", "Read Full Story" (blog cards) and "Novi Sad University"/"Tashkent University" cards have no matching existing page and are left for the admin to set in Main Page.
- **Storage:** reuses `cms_pages` (slug `__homepage`), `cms_page_versions` and `cms_sections`; no migration. Editor header/menus use z-index 54–55 so the More-actions menu is never covered by the settings panel (fixed in the University and Country editors too).
- Status: Active.

## Editable country landing pages (All Countries -> Edit Page) | 2026-11-12

- **Existing frontends:** `/countries/[slug]` had dedicated built-in pages only for Russia and Kyrgyzstan (lib/constants COUNTRY_CONTENT, 11 components from components/countries/mbbs-russia + shared blocks); the other 17 countries rendered the generic `CountryRecordPage` (banner, description, university list). No CMS country content, overrides or country pages existed.
- **Decision:** one CMS page per country in the existing `cms_pages`/`cms_sections`/`cms_page_versions`/`cms_seo` tables (slug `country-<id>`, no university, no migration), edited with the original components (`CountryLandingPage`). Built-in pages load their current content; the other countries reuse the same design starting empty (no facts copied). Unpublished or archived pages fall back to the existing page; archive is reversible (no hard delete).
- **Content notes:** Kyrgyzstan's built-in content already contains Russia/Samara text (shared defaults); the editor loads it unchanged and flags other-country mentions, and publishing them requires confirmation. The shared counselling form and destinations block mention Russia site-wide and can be hidden per page.
- Status: Active.

## Fix: empty image sources in the University Page Builder | 2026-11-12

- **Cause:** `studentTestimonials.tsx` passed `testimonial.image` straight to `next/image`. "Add testimonial" creates `image: ""` (React: empty string passed to src) and older or partial data can omit it (`Image is missing required "src"`). The throw was caught by the section error boundary, which silently dropped the whole Testimonials component. Other components guarded only falsy values, so whitespace or half-typed URLs (and `null` in three components without a guard) could fail the same way; the Hero had no error boundary at all.
- **Fix:** `lib/image-source.ts` + `components/ui/OptionalImage.tsx` used for every university component image, the hero banner, gallery and Media Picker thumbnail; testimonials show an initials/icon placeholder; boundaries reset on edit and show an editor-only "Could not display" notice (public pages render nothing for a failing component); saves store whitespace/null image fields as "".
- **Tests:** `npm run test:university-images` (11 checks) plus the University Page Builder regression suites.
- Status: Active.

## University Page Builder: component audit, preview modes and responsive redesign | 2026-11-12

- **Audit:** 16 standard component types (registry: 13 designs plus Hero, Student Testimonials and FAQ) all have editors and renderers. The reported mismatch is real for CMS-authored pages: e.g. "MBBS from Ratnesh College of management" stores 16 visible instances, 15 of them empty. The live preview and the published page rendered 13 of those as blank blocks (headings cleared, no content) and Testimonials/FAQ at zero height, so only the Hero was recognisable. Nothing was missing or unmapped.
- **Fix:** `UnivLayoutPreview` gained `mode="editor"` (every stored instance, editor-only hidden/empty placeholders, click-to-select) and `mode="public"` (hidden and content-less components are skipped on pages that do not use the legacy defaults; the public route uses the same rule, so blank blocks no longer appear to visitors). Inherited-legacy pages render as before. No stored content was changed.
- **Redesign:** full-screen three-panel builder (component manager, canvas with device sizes/zoom/fit/full screen and Editor/Public views, grouped settings panel); tablet drawer and phone tabs. Save, review gate, concurrency, templates and unsaved-change guards unchanged.
- **Performance (development build, keystroke-to-paint):** original builder median ~80 ms / p95 ~270 ms; redesigned builder median ~85 ms / p95 ~115 ms and ~28% less CPU while typing; component test page median 58 ms / p95 72 ms. One page GET and one template GET per load; no API requests while editing.
- **Tests:** new `npm run test:builder-components` (12 checks); the five existing browser tests were updated to the new layout. Kazan tests make a published TEST copy private first and restore it exactly.
- Status: Active.

## Country post publishing verification and validation feedback | 2026-11-12

- **Reproduction:** Ran the authenticated admin UI workflow against the guarded local `*_test` database for every country discovered in PostgreSQL (19). Valid draft creation, component save/reload, publish, public rendering, edit/republish and unpublish all succeeded. No valid workflow request returned HTTP 400. The exact request that originally failed was not available, so its triggering field cannot be confirmed.
- **Defect fixed:** Country post create/update APIs returned strict Zod validation issues, but both post editors displayed only the generic `Invalid post` message and discarded the issue details. Create/update now return `fieldErrors` from `describePostIssues`; both editors show those details. Strict allowlist validation remains enforced. A controlled `PATCH` containing unsupported `sections[0].content.html` returns HTTP 400 with `Page Builder › Intro › Content contains unsupported fields` and the issue path.
- **University API relationship:** The country post workflow emitted zero `/api/admin/universities/:id/page` requests. The University Page Builder endpoint is a separate code path; no repeated failing requests were observed in the post workflow.
- **Verification:** `npm run test` covered 19/19 countries, including private draft checks, publication and unpublication. Test-created data was removed; baseline counts and fingerprints matched. Build passed; ESLint reported 0 errors and 71 warnings. Related University Page Builder HTTP, browser, save-regression, country-ordering, posts-schema, security and test-safety suites passed. `graph:check` remains unavailable because `tools/graph.mjs` is absent.
- **Artifacts:** `work/country-post-publishing-test-report.md` and `work/country-post-publishing-test-results.json`.
- Status: Active.

## Fix: University Page Builder save failing with 400 | 2026-11-12

- **Root cause:** "Add detail" (and Add question / Add fee row) inserts an empty row; the strict schema requires a non-empty title, so every later Save Draft, Preview Page (which saves first) and Publish sent the same row and got 400 "Invalid university page" with no field information. Validation was not loosened.
- **Fix:** the editor drops untouched empty rows before saving, explains partly filled rows locally, allows one save at a time, and shows the server's new field-level `fieldErrors`.
- **404:** not reproduced. The record and its draft page exist, the route resolves (307 to login when anonymous) and the builder loads (200) with the same code and data in the isolated environment. Checking the authenticated development session would have required signing a session for the real admin account, which was not done.
- **Data:** development rows for ff4363a9 are unchanged (draft page, 16 template sections, no versions); all tests used the isolated test copy.
- Status: Active.

## Production hardening: content accuracy, test isolation, security | 2026-11-12

- **Content accuracy:** a read-only audit found 99 of 100 public university pages render facts from the shared Samara sample (Samara mentions, founding year 1919, WFME/IAAR claims, Samara fee table, "14+ Years" badge). Nothing was rewritten. The builder now flags such text live and the API refuses to publish inherited or flagged content without an explicit, recorded administrator review (`inheritedReviewConfirmed`, stored as `review` in the version snapshot). Inherited attribution became server-owned after a defect let a reload drop it.
- **Test isolation:** tests use a separate local `studypalace_test` database (cloned from dev, admin logins disabled) and a separate test server (:3200, `.next-test`, `tsconfig.test.json`); guards refuse the app database, non-`_test` names and remote hosts, verify the server reads the test database before mutating, and serialize runs with an advisory lock. Chosen over a Docker database because Docker is not installed here.
- **Security fixes:** admin anti-framing/nosniff headers; JSON body caps (page 1 MB, template 256 KB); media upload requires a declared length; local image paths restricted to image files outside `/api`, `/_next`, `/admin`; testimonial video URLs restricted to YouTube; unexpected page-save errors logged.
- **Not production-ready yet:** see the open items in the final report (login rate limiting, S3 media storage configuration, public legacy-page content accuracy, secrets in `.env.local`).
- Status: Active.

## University Page Builder: complete legacy content editability | 2026-11-12

- **Audit result:** previously uneditable visible content was the Overview badge, accreditation checklist, FMGE quote/video/career pathways/standards label/thumbnail, the "Advanced Clinical Training & Labs" card embedded in Why Choose Us (not reachable at all), the eligibility footer (a JSX default), Benefits video block, Documents/Admission/Hostel-mess photos, the hostel mess list, and the testimonials and FAQ headings (FAQ heading was saved but never rendered).
- **Decision:** add optional props with defaults equal to the previous output (verified: legacy university and country pages render identical text, DOM structure and image alt text against the pre-change build), and expose them through one shared field list and image map used by the editor, inherited-content extraction, preview and public renderer. Inherited pages keep source attribution; absent keys of older inherited drafts are filled only with the content they already render.
- **Back/Forward:** one same-URL guard history entry while dirty; no loops, no duplicate entries after save or confirmed navigation.
- **Samara test:** now run through `run-samara-browser-with-restore.mjs`, which restores the page and its full version history exactly.
- **Remaining:** the counselling form (company contact details) and generic UI labels ("Year", "YouTube") are site-wide, not university-specific. Shared sample facts in inherited content (e.g. "Samara's cold winters" on non-Samara pages) are now editable and flagged by the inherited-content banner; they are not rewritten automatically.
- Status: Active.

## University Page Builder: independent visibility, templates and editor fidelity | 2026-11-12

- **Unpublish:** unpublishing a university CMS page now only sets its `cms_pages` status to draft. `universities.published` is no longer changed, so the university stays in listings, the Navbar API and its standard `/universities/[slug]` page. Publishing still marks the record published.
- **Inherited fidelity:** published snapshots keep `contentSource`; inherited-legacy pages render with `clearDefaults` off on the public route exactly as in the builder preview, so publishing unedited inherited content reproduces the legacy page. Heading/body aliases no longer blank authored fields (previously `heading` was deleted and inherited titles/paragraphs were cleared on publish).
- **Save defects fixed:** `intro` (FMGE, Eligibility, Faculty, Hostel) and the legacy `#free-counselling` CTA anchor were rejected by the strict save schema, so editing those fields or any inherited page failed with 400. In-page anchors are now valid component links; script URLs remain rejected.
- **Templates:** additive table `cms_component_templates` (migration 0008). Admins approve a component as a template only after confirming it is generic; the API also refuses content naming the source university and never accepts Hero. Templates are inserted as copies or used to start empty components; existing drafts are never replaced. Chosen over reusing `cms_pages`/`cms_content` to keep templates isolated from page readers.
- **Editor:** duplicate hero/CTA/label controls and blank generic fields removed (data preserved); one fee-table model for new pages; duration figures, hostel photos and accreditation checklist editable; unsaved-change guard on close and in-app links; single Preview Page button.
- **Verification:** `test:university-builder` 22/22, `test:university-http` 16 checks, `test:kazan-workflow` 10 checks (Kazan restored exactly), `test:kazan-legacy-browser`, `test:university-browser`, `test:cms-ordering` 13/13, `test:cms-posts` 9/9, `tsc`, ESLint (0 errors), `npm run build`. `graph:check` is unavailable (`tools/graph.mjs` missing). `test:samara-draft-browser` was not run because it intentionally keeps a new version on the real Samara page.
- Status: Active.

## University template initialization | 2026-11-12

New university creation now inserts an ordered, empty 16-section template in the same transaction as its university and draft page. Hero has a section instance while retaining the existing banner renderer. CMS-managed testimonial sections consume saved entries and do not append the legacy sample carousel. The real HTTP/PostgreSQL test verifies section order, country assignment, duplicate-slug rejection and cleanup. Existing university source-content import and complete per-component field coverage remain future work; no legacy content is overwritten by this change.

## University component data mapping | 2026-11-12

Hero renders in its saved section position; API validation rejects multiple Hero sections. Added CMS rendering/editor fields for faculty profile cards, accreditation cards and event cards using the existing visual sections. The HTTP lifecycle suite now exercises those saved values and Hero placement. Existing university page imports remain deferred because only Samara has a keyed source content record and other legacy slugs currently receive shared component defaults; treating those defaults as verified university-specific data would incorrectly copy facts.

## University verification fixes | 2026-11-12

Real HTTP/PostgreSQL tests now exercise isolated temporary universities through login, creation, draft reload, publishing, private revisions, conflicts and unpublishing. Tests found introduction-image rendering failures and lost hero actions on unpublish. URL image dimensions and complete snapshot preservation fix those defects. Empty authored FAQs no longer restore sample answers. Listing fetches are scheduled and cancelled on effect cleanup; unpublishing no longer marks unsaved form edits as saved. No schema migration or real university edits were needed. See `work/university-verification.md` for results and remaining browser limitations.

## Samara source metadata import | 2026-11-12

The source inventory verifies one university-keyed literal for Samara. The importer parses that existing literal, matches the verified university ID/slug/Russia relationship, and creates a draft only when no CMS page exists. It reuses the existing 16-section template, writes a source allowlist into the version snapshot, and skips any existing page on rerun. Hero copy/languages/currency, established year, duration and SEO copy were mapped to renderer-backed fields. Legacy rating, tuition, medium, recognition claims and ambiguous images/cards were excluded. A Samara Playwright check verifies the builder, draft reload, public isolation, and other-university independence; it leaves Samara unpublished.

This file records meaningful technical and product decisions for this project.
Newest entries go on top. Never delete old entries; mark them Superseded instead.
Agents must read this file before starting any task.

## D-023 | 2026-11-12 | Isolate university page drafts from published content

- Task: Improve the existing University Page Builder without creating a second page builder or changing the dashboard design.
- Decision: Keep the current `cms_pages`, `cms_sections`, `cms_seo`, and `cms_page_versions` storage. Draft saves write version snapshots and do not mutate university/public section rows. Publish applies the selected content atomically; unpublish changes public status while keeping saved content. Require the editor's expected page version under the existing per-university advisory lock to reject stale concurrent saves. Preserve component UUIDs when applying section rows. Add editable gallery and FAQ instances to the shared renderer, with gallery media URLs checked against the Media Library and protected by the existing deletion reference lock.
- Why: The public reader uses the current relational rows directly, so writing drafts into those rows could expose private edits. Version snapshots avoid an additive migration and preserve each university's independent authoring history.
- Impact: University page API, builder client, section editor/preview, validation, media deletion reference checks, builder schema tests and folder context docs.
- Verification: TypeScript, affected-file ESLint, University Builder Zod tests, existing CMS schema and rollback-only DB integration tests, and production build. Full graph check remains unavailable because `tools/graph.mjs` is missing; browser E2E was not available in the repository.
- Status: Active

## Project guidelines (edit this section yourself)

- Stack: Next.js 16 (Turbopack), React 19, Tailwind CSS v4, TypeScript 5, Lucide React
- Code style rules: Functional React components, strict TypeScript typing (avoid `any`), App Router structure
- Things the agent must never do: Use `any` as a permanent fix, delete files without permission, run destructive commands
- Things the agent must always do: Verify build after modifications, log decisions in decisions.md
- Testing expectations: `npm run build` (Next.js production build with TypeScript checks)

## Noticed but not touched

### Zip #2 reconciliation — 2026-10-29

- The current tree already contains `app/(site)/layout.tsx` and `app/(site)/page.tsx`; do not repeat CMSplan B2’s homepage move.
- The current tree has public auth routes under `app/api/auth/*`, a JSON-file auth module at `lib/auth.ts`, and no tracked MongoDB integration.
- The current tree has `app/admin/login/page.tsx` but no tracked dashboard page; this slice creates `/admin/dashboard` and an admin-only layout.
- Drizzle/Postgres, CMS APIs, and admin authentication enforcement remain out of scope for this slice.

## Decisions

### D-025 | 2026-11-11 | Hierarchical country-post CMS

- Task: Extend the existing CMS with country-wise post workspaces, safe structured editing, component composition, media management, and public PostgreSQL routes.
- Decision: Reuse `cms_pages`, `cms_sections`, `cms_seo`, `cms_page_versions`, and `cms_page_universities` for authored posts; retain the separate built-in `cms_content`/page-override flow for existing Russia and Kyrgyzstan designs. Keep existing `/countries/...` URLs and add the `/mbbs-abroad/...` post route family with compatibility routes/redirects. Store rich content as validated JSON; allow only registered section renderers. Keep file bytes in local development storage or configured S3-compatible production storage.
- Why: This preserves existing site architecture and records while allowing country posts to be managed without source edits or arbitrary code execution.
- Data policy: Import only verified Russia/Kyrgyzstan source copy; use blank drafts for other catalog countries. Do not fill unknown fees, eligibility, universities, or SEO facts with inferred content.
- Verification: Live PostgreSQL has seven recorded migrations and schema objects matching the Drizzle CMS tables; rollback-only country ordering integration checks passed 13 assertions and confirmed existing rows are unchanged.
- Impact: `/admin/dashboard/posts`, `/admin/dashboard/posts/[id]`, `/admin/dashboard/media`, `/admin/dashboard/page-builder`, `/mbbs-abroad`, `/mbbs-abroad/[slug]`, and nested university routes; richer post/media APIs and authoring components.
- Status: Active

### D-024 | 2026-11-11 | CMS dashboard uses only implemented modules and live CMS data

- Task: Redesign the admin dashboard as a usable, responsive StudyPalace Hub CMS while retaining the existing auth, PostgreSQL, Drizzle, and public page architecture.
- Decision: The dashboard exposes Overview, Countries, and Universities because those are the implemented modules. It shows database counts and records, a 25-row paginated table, title/slug search, status and recent-update filters, supported sorts, and a tabbed editor with general, SEO, page-components, preview, and publishing panels. Built-in Russia/Kyrgyzstan routes are labeled as fallback pages and are not counted as CMS records.
- Component library: Reuse the current registered country/university React sections; show only supported components, with searchable categories, add/edit/duplicate/remove/reorder, and controlled text fields. No HTML, CSS, script editor, upload API, role manager, or audit module is fabricated.
- SEO: Country SEO fields live in the existing `cms_content.data` JSONB. Validation, listing card image selection, and Next metadata consume those fields without a database migration.
- Status: Implemented; build, type-check, ESLint, temporary-fixture CMS workflow, and responsive checks passed. Existing full-project lint warnings and the missing `tools/graph.mjs` remain documented.

### D-023 | 2026-11-11 | Country CMS uses transaction-locked sort order and reusable Russia sections

- Task: Safely reconcile the approved country ordering migration, provide transactional country CRUD/order actions, and build public pages from admin-selected components.
- Decision: `cms_content.sort_order` is authoritative for published country listing order. New published records and draft-to-published transitions take position 1; Move to Top shifts other published countries; edits preserve position; unpublishing/deletion compacts positions. All content mutations share a PostgreSQL transaction advisory lock to serialize ordering changes.
- Editor: country section library reuses existing Russia page React components and exposes plain heading/body inputs, component duplication, removal, visibility and reorder controls. The public listing uses only published database entries when present; built-in destination cards remain as a fallback when no countries are published. Existing Russia/Kyrgyzstan detail page designs remain available. Unknown non-CMS slugs return 404.
- Migration reconciliation: only 0000 and 0001 were baselined after comparison with the live database; 0002 and 0003 were then run/tracked by Drizzle. Existing rows and extra live columns were preserved.
- Status: Implemented and production build passed; transactional ordering and concurrent writer checks passed in rollback-only database checks.

### D-022 | 2026-11-11 | Countries created in the admin panel appear on the site

- Task: A country entry created and published in the dashboard must be visible in the Countries tab.
- Decision: `/countries/[slug]` renders a published `countries` entry with the new `CountryEntryPage` (banner + heading/body sections + counselling form + FAQ; also used by the dashboard preview, replacing `Template` there). `/countries` is now an async server page that appends published entries to the carousel (card image = the entry's hero image, links to its page). The Navbar's Countries dropdown (desktop and mobile) fetches `GET /api/content/countries` once and appends them. That endpoint now returns light summaries (`slug,title,description,image,flagCode`) via `listPublished`. New admin fields: languages, currency, flag code. Saves also revalidate `/countries`.
- Why: Composed country entries were stored but never rendered or listed publicly.
- Limits: A published entry with the same slug as a built-in country (e.g. `russia`) REPLACES that built-in page; use new slugs. Navbar additions appear after the API's 60s cache. Entry images must be a site path or https URL. Entry pages have no per-country college list (the navbar hover panel shows "View country page" instead).
- Impact: `lib/cms/content.ts`, `lib/cms/revalidate.ts`, `app/api/content/[type]/route.ts`, `app/(site)/countries/page.tsx`, `app/(site)/countries/[slug]/page.tsx`, `components/countries/CountryEntryPage.tsx`, `components/countries/countryCarousal.tsx`, `components/ui/Navbar.tsx`, `components/cms/dashboardClient.tsx`.
- Status: Active. Reversal: revert those files.

### D-021 | 2026-11-11 | Admin-controlled universities and countries (CMS persistence + real admin auth)

- Task: Make the static university and country pages dynamic and editable by an admin.
- Decision: (1) Postgres/Drizzle is the single backend: new tables `admin_users`, `cms_content` (composed entries, draft/published) and `cms_page_overrides` (saved text edits for the existing code-defined pages). The earlier raw-`pg` helper `lib/cms/db.ts` is no longer used by any route (left in place; delete when approved). (2) Admin auth: scrypt password hashes in `admin_users`, HMAC-signed `sp_admin_session` cookie (`CMS_SESSION_SECRET`), session re-checked against the DB, Origin check on every mutating admin request, first admin from `npm run admin:create`. (3) The dashboard's live-route editor now saves (`PUT /api/admin/pages`) and reloads saved edits; `/universities/[slug]` (now a server page + `PublicUniversityPage`) and `/countries/[slug]` read published entries / saved edits and fall back to the built-in content when there is none or the DB is unreachable. (4) Saves call `revalidatePath`; pages also have `revalidate = 300`.
- Why: The dashboard existed but edits lived only in browser memory, the login was a client-side check against a hard-coded sample password, the dashboard and `/api/admin/universities` were unauthenticated, and `/api/admin/signup` stored plaintext passwords for anyone.
- Security changes: `/api/admin/signup` now returns 404 (disabled). `/api/admin/universities` GET/POST require an admin. The sample admin credentials were removed from `LoginForm`.
- Scope / known limits: only universities and countries. Country pages apply edits to hero, intro and "why" fields (what the editor exposes); composed `countries` entries are not rendered publicly yet. No login rate limiting/lockout. Hero of an unknown-slug university page now uses `getUniversityContent` defaults like the preview (it used the Samara copy); the stray debug `{slug}` text on that page was removed.
- Impact: `drizzle/schema.ts`, `drizzle/index.ts` (now `getDb()`), `drizzle.config.ts` (schema path fixed), `lib/cms/*`, `app/api/admin/**`, `app/api/content/[type]`, `app/admin/**`, `components/cms/dashboardClient.tsx` (moved from `app/admin/dashboard/page.tsx`), `components/universities/PublicUniversityPage.tsx`, public university/country pages, `package.json` scripts, `scripts/create-admin.mjs`, `.env.example`.
- Status: Active. Needs `npm run db:generate && npm run db:migrate` before first use (new migration not generated here).
- Reversal: Revert the files above; drop the three tables.

### D-020 | 2026-10-30 | Recreate web stories carousel reference

- Task: Match the supplied web-stories carousel reference image.
- Decision: Use a wide 1168px card with a 28px radius, top segmented autoplay indicators, vertical edge-tab arrows, a compact landscape height, and a stronger bottom readability gradient.
- Why: These proportions and controls reproduce the reference composition while preserving the existing story data, autoplay, accessible buttons, and shared `WEB_STORIES` export.
- Impact: `components/web-stories/WebStoriesCarousel.tsx`, `components/web-stories/AGENT_CONTEXT.md`.
- Status: Active

### D-019 | 2026-10-29 | Add student testimonials to university pages

- Task: Add the supplied student testimonial design inside the university detail page.
- Decision: Create a university-scoped responsive testimonial component with local data and reuse existing `/home/team-*` portraits rather than adding new assets or changing the homepage carousel.
- Why: The visual is specific to university detail pages, while local typed content and existing assets keep the section self-contained and maintainable.
- Impact: `components/universities/studentTestimonials.tsx`, `app/(site)/universities/[slug]/page.tsx`.
- Status: Active

### D-017 | 2026-10-29 | Add basic local auth flow

- Task: Add basic email/password/username signup and login.
- Decision: Use Node `crypto` for salted scrypt password hashes, signed
  HTTP-only session cookies, and a Git-ignored `.data/users.json` store. Add
  `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout`, and
  `/api/auth/me`, with a shared SVG-led auth form for `/login` and `/signup`.
- Why: The prior MongoDB scaffold was intentionally removed, but the auth
  screens still needed a working local backend without adding a database
  dependency.
- Impact: `lib/auth.ts`, `app/api/auth/**`, `components/auth/AuthForm.tsx`,
  `app/(auth)/**`, `.env.example`.
- Status: Active

### D-018 | 2026-10-29 | Keep admin and public auth forms separate

- Task: Restore the admin-specific login form while keeping the new public auth
  form for user login and signup.
- Decision: `AuthForm` owns `/login` and `/signup`; `LoginForm` owns
  `/admin/login` and posts to the reserved `/api/admin/login` endpoint.
- Why: Admin authentication will have a separate backend and must not be mixed
  with normal user sessions.
- Impact: `components/admin/LoginForm.tsx`, `components/auth/AuthForm.tsx`,
  `app/admin/login/page.tsx`.
- Status: Active

### D-016 | 2026-10-29 | Remove accidental MongoDB scaffold

- Task: Remove the accidentally added MongoDB integration.
- Decision: Remove Mongoose, the in-memory MongoDB dependency, bcrypt, the
  database connection/model/auth files, database scripts, and MongoDB-related
  environment variables. Keep the unrelated public-site code unchanged.
- Why: The database scaffold was unused by the public site and introduced
  unnecessary runtime and install dependencies.
- Impact: `package.json`, `.env.example`, `lib/`, `scripts_ts/`,
  `components/admin/AuthSuccess.tsx`.
- Status: Active

### D-015 | 2026-10-29 | Register duration in university section composer

- Task: Add the MBBS duration section to the university page.
- Decision: Register `DurationSection` in `sections.tsx` for the MBBS duration option while retaining its navigation component reference for the unavailable-section guard.
- Why: The section composer is the clearest source of rendered university sections, and the navigation still needs to know that the section is implemented.
- Impact: `components/universities/duration.tsx`, `components/universities/sections.tsx`, `components/universities/univNav.tsx`.
- Status: Active

### D-013 | 2026-10-29 | Show errors for unavailable university sections

- Task: Notify users when a university navigation item points to a section that is not implemented yet.
- Decision: Make `UnivNav` a client component with local error state; prevent navigation for options without a component and render the shared `ErrorPopup` with the section name. Normalize section wrapper IDs by removing the leading `#` from href values.
- Why: Undefined navigation entries previously changed the URL without showing feedback, and wrapper IDs beginning with `#` did not match anchor targets.
- Impact: `components/universities/univNav.tsx`, `components/universities/sections.tsx`.
- Status: Active

### D-014 | 2026-10-29 | Add reusable university eligibility section

- Task: Add the eligibility section shown in the university page reference image.
- Decision: Create a prop-driven `EligibilitySection` with exported default content, a navy-to-royal-blue gradient, responsive criteria cards, and a configurable footer node. Register it in the university navigation so the existing section composer renders it at `#eligibility`.
- Why: Keeping the content above the component matches the existing university-section pattern and allows other university pages to reuse the same structure with different criteria.
- Impact: `components/universities/eligibility.tsx`, `components/universities/univNav.tsx`, `components/universities/AGENT_CONTEXT.md`.
- Status: Active

### D-012 | 2026-10-27 | Reduce blog share-bar control scale

- Task: Make the blog article share controls slightly smaller without changing the shared button primitive.
- Decision: Reduce the ShareBar's outer/control gaps, horizontal and vertical padding, text sizes, and icon sizes by one small step. Keep the existing responsive wrapping, destinations, labels, counts, copy interaction, and accessible names unchanged.
- Why: The share row was visually larger than necessary and could consume more horizontal space than needed on the article page.
- Impact: `components/blog-details/ShareBar.tsx`
- Status: Active

### D-011 | 2026-10-26 | Flush video card layout for testimonials

- Task: Remove the padding around the testimonial video, shrink the card height, widen it slightly and make the text easier to read.
- Decision: `TestimonialsSection` now passes `cardWidth={400}`, `cardHeight={420}` to `ThreeDCarousel` (scene `440`, desktop ring radius `450`). The video wrapper sits at `top: 0` with `height: 55%`, `padding: 0` and `borderRadius: 0`, so it is flush with the card's top/left/right edges and the bottom edge is straight. The text area occupies the bottom `45%` with `padding: 11px 20px 15px` and `justify-between`, giving quote → divider → avatar/name/role their own bands; the quote is `text-sm` with `leading-[22px]`. The video keeps a soft `0 8px 24px rgba(0,0,0,0.22)` shadow.
- Why: The previous `12px` side padding + `16px` top gap made the iframe look inset and wasted vertical space; the 360×450 card left the quote cramped. 400×420 plus a flat, full-bleed video gives the text more width and a clear reading order without changing the shared carousel defaults.
- Alternatives considered: Shrinking the card globally in `threeDCarousel` (rejected: the generic defaults must stay reusable); keeping rounded video corners (rejected: the curve visually cut the video and worked against the flush look); reducing `line-clamp` to fit more text (rejected: quotes would be truncated).
- Impact: `components/homepage/TestimonialsSection.tsx`, `components/homepage/AGENT_CONTEXT.md`, `components/ui/AGENT_CONTEXT.md`, `decisions.md`. Testimonial data, YouTube autoplay/pointer behaviour, gradient, dots and arrows are unchanged.
- Status: Active
- Reversal: Drop the two geometry props back to the defaults, restore the video wrapper to `top: 16px`, `height: 52%`, `padding: 0 12px`, `borderRadius: 20px`, and the text area to `height: 42%`, `padding: 12px 20px 18px`.

### D-010 | 2026-10-26 | Adopt shared carousel on homepage testimonials

- Task: Replace the inline 3D carousel in `TestimonialsSection.tsx` with the generic `ThreeDCarousel`.
- Decision: The section now holds only the six-testimonial data, the local `TestimonialCard` content, the heading and the `<ThreeDCarousel>` call. The shared component owns the scene, radius/rotation maths, card shell, dots, arrows, keyboard/swipe and reduced-motion behaviour. The old inline `useState`, `navigate`, `normalize`, `Button` controls and decorative/card styling were removed. `isActive` is still passed to the card so the active YouTube iframe keeps `&autoplay=1&mute=1` and pointer events.
- Why: Proves the generic API against the original use case and removes the duplicated transform/control code. The shared defaults (`360×450` card, `470` scene, `1400` perspective, `800ms` easing, brand card shadow/gradient) preserve the old look.
- Alternatives considered: Keeping the inline copy (rejected: two sources of truth); passing pre-rendered children instead of `renderItem` (rejected: card content needs `isActive` for autoplay/pointer events).
- Impact: `components/homepage/TestimonialsSection.tsx`, `components/homepage/AGENT_CONTEXT.md`, `components/ui/AGENT_CONTEXT.md`, `decisions.md`. No data or heading copy changed. This completes the deferred integration mentioned in D-009.
- Status: Active
- Reversal: Restore the inline carousel from git history before D-010 and remove the `threeDCarousel` import.

### D-009 | 2026-10-26 | Extract reusable 3D ring carousel

- Task: Turn the homepage testimonials 3D carousel into a generic, reusable UI component.
- Decision: Added `components/ui/threeDCarousel.tsx` with a generic `renderItem` API, the existing ring maths (`translateZ(-radius) rotateY(-active * angle)`, per-card `rotateY(index * angle) translateZ(radius)`), the brand card shell/controls, and new optional keyboard, swipe, reduced-motion, live-region and loop/configuration support. Kept `TestimonialsSection.tsx` unchanged so the homepage visual is not regressed during extraction.
- Why: The testimonials carousel is useful for other card types (blogs, services, team, events) but its content, video autoplay and page heading were hard-wired. A generic component avoids copy-pasting the transform/animation code and lets consumers render any card body via `renderItem`.
- Alternatives considered: Extracting only the transform helper (rejected: leaves controls, a11y and card chrome duplicated); immediately refactoring `TestimonialsSection` to consume the component (deferred until the generic API is reviewed and the homepage can be visually checked).
- Impact: `components/ui/threeDCarousel.tsx` (new), `components/ui/AGENT_CONTEXT.md` (hand-updated because the graph generator is missing), `decisions.md`. No existing component signatures changed; no consumers yet.
- Status: Active
- Reversal: Delete `threeDCarousel.tsx`, remove its `AGENT_CONTEXT.md` entry and this decision.

### D-008 | 2026-10-23 | Align SSMU document shaders with card content

- Task: Correct the decorative shader panels in the SSMU documents section.
- Decision: Anchor the shader layers to the left edge of the right-hand document-card area at responsive breakpoints, use inset-based vertical sizing, and place the content layer above the shaders.
- Why: The previous layers started too far left, duplicated broad positioning rules, and included malformed sizing classes, causing the shaders to appear detached from the cards.
- Impact: `components/countries/mbbs-russia/stepsSSMU.tsx`
- Status: Active

### D-007 | 2026-10-23 | Standardize shared button controls

- Task: Replace inconsistent button styling and raw button elements with a shared typed primitive.
- Decision: Use CVA variants with `tailwind-merge`, shared brand tokens, accessible icon-only sizing, and migrate button call sites plus carousel and college-card controls.
- Why: Centralizes interaction styling, preserves type safety, and makes button behavior consistent across the site.
- Impact: `components/ui/Button.tsx`, `lib/utils.ts`, `app/globals.css`, `package.json`, and button-consuming components.
- Status: Active

### D-006 | 2026-10-23 | Fix blog grid article expansion

- Task: Make the desktop blog grid's "More Articles" control reveal the remaining cards.
- Decision: Share the existing `showAll` state across responsive layouts, showing 8 desktop cards and 4 mobile cards initially, and toggle the label to "Show Less" after expansion.
- Why: The desktop control had no click handler and all cards were rendered before interaction, so the button appeared non-functional.
- Impact: `components/blogs/BlogsGrid.tsx`
- Status: Active

### D-005 | 2026-10-22 | Paginate country college cards

- Task: Prevent the country college card section from displaying all cards at once.
- Decision: Show 16 cards initially, append up to 8 cards per Load More click, and disable the control when every card is visible.
- Why: Keeps the initial section compact while allowing visitors to progressively reveal the remaining colleges.
- Alternatives considered: Showing all cards immediately (rejected because it creates an unnecessarily long initial section).
- Impact: `components/countries/collegeCards.tsx`
- Status: Active

### D-004 | 2026-10-14 | Agent-readable repo docs and dependency graph generator

- Task: Make the repo understandable to agents (folder docs, architecture, image blueprint, dependency graph)
- Decision: Added `tools/graph.mjs` (`npm run graph`, `graph:check`) that generates `graph/` and refreshes every `AGENT_CONTEXT.md` plus a `public/` image blueprint; added `architecture.md`, `details.md` and a graph section in `AGENTS.md`
- Why: Lets agents see importers/blast radius and shared-state hazards before editing, and keeps folder docs from going stale
- Alternatives considered: Hand-written docs only (rejected: they drift); madge/dependency-cruiser (rejected: extra dependency)
- Impact: new files `tools/graph.mjs`, `graph/*`, `architecture.md`, `details.md`, `public/AGENT_CONTEXT.md`, new `AGENT_CONTEXT.md` in app, app/admin, lib, lib/models, scripts_ts, tools and several components folders; `package.json` scripts
- Status: Active
- Reversal: Delete those files and the two npm scripts

### D-003 | 2025-05-20 | Define global data interfaces in `types/index.ts`

- Task: Type frontend systematically following Phase 3 step 1
- Decision: Created `types/index.ts` containing global data models for UserProfile, NavItem, BlogPost, TeamMember, University, EventItem, Testimonial, ContactFormData, JobOpening, BrochureItem, and CountryInfo.
- Why: Provides single source of truth for component prop interfaces and API data types across the application without duplicating shapes.
- Alternatives considered: Defining types locally inside each component (rejected to preserve single source of truth).
- Impact: Created `types/index.ts`.
- Status: Active
- Reversal: Delete or update `types/index.ts`.

### D-002 | 2025-05-20 | Install `lucide-react` dependency

- Task: Type frontend and fix Next.js build errors
- Decision: Installed `lucide-react` package
- Why: Multiple components (`Navbar`, `NavDropdown`, `HeroBanner`, `MBBSHeroSection`, `SearchSection`, blog components) imported icons from `lucide-react` which was missing from `package.json`
- Alternatives considered: Replacing with inline SVGs (rejected due to large number of icons used)
- Impact: Added `lucide-react` to `dependencies` in `package.json`
- Status: Active
- Reversal: Run `npm uninstall lucide-react`

### D-001 | 2025-05-20 | TS baseline stabilization and empty routes fix

- Task: Type frontend systematically following Phase 1-4 instructions
- Decision: Temporarily set `strict: false` and `noImplicitAny: false` in `tsconfig.json`, and populate empty route/component files with minimal valid React components
- Why: Fix build blockers (prerendering empty route exports and module errors) to enable incremental migration to TypeScript
- Alternatives considered: Direct strict mode conversion in one pass (rejected as it causes unmanageable cascading build failure)
- Impact: `tsconfig.json`, `app/collections/page.js`, `app/contact-us/page.js`, `app/web-stories/page.js`, `components/common/Faq.jsx`
- Status: Active
- Reversal: Revert changes in `tsconfig.json` and empty files
# D-006 | 2026-11-11 | Relational Country and University Catalog

- Task: Make current country and university records relational and manageable in the existing admin CMS while preserving public URLs and designs.
- Decision: Use the existing `countries`, `universities`, and `cms_content` responsibilities: canonical country records, universities with a required country foreign key, and composed page content respectively. Seed existing displayed source names idempotently by stable slugs. Public reads filter to active countries and published universities; Russia/Kyrgyzstan legacy layouts remain available.
- Why: The legacy country strings and hard-coded lists could not support country filters, referential integrity, or complete dashboard CRUD.
- Impact: Drizzle schema/migration, idempotent legacy catalog seed, protected relational APIs, country/university dashboard screens, and public listing/detail/menu data readers.
- Verification: Live PostgreSQL contains 19 countries and 100 universities; duplicate slug, FK, and country-name mismatch checks returned 0. Both seed reruns inserted 0 records. Rollback-only sort/move/delete compaction passed with no fixture residue. TypeScript and production build passed; full ESLint had 0 errors and 72 warnings.
- Status: Active


### 2026-11-19 � Gallery preview module boundary
Keep Gallery database loading in server-only cards.ts. Share the unchanged render-time merge and serializable types through preview.ts, following the Countries loader/utility separation. Preserve cards.ts exports for server callers and all stored legacy values.
- **Decision (2026-11-20, Gallery permanent deletion):** Gallery albums may be permanently deleted directly from draft, published or archived states. A never-published draft requires `cms.gallery.write`; published, archived or previously published albums require both `cms.gallery.write` and `cms.gallery.publish`. In one locked transaction, remove album-owned photo references (draft/live JSON), the album and its cascading version snapshots, album-path redirects, and write `gallery.permanently_deleted` audit metadata. Preserve categories, Events, Media Library rows and uploaded files. Do not perform orphan media cleanup. Revalidate Gallery listing/detail and sitemap after success.
- **Impact:** `lib/cms/gallery/workflow.ts`, `app/api/admin/gallery/albums/[id]/route.ts`, Gallery dashboard and builder, OpenAPI Gallery DELETE operation, and `scripts/test-gallery-permanent-delete.mjs`.

## Single active YouTube playback (2026-11-20)
Use one browser-owned coordinator and official IFrame API loader, reused by existing iframe renderers. Register onReady, pause other playing/buffering instances on PLAYING, and unregister/destroy on unmount. Instance identity permits duplicate video URLs. CSP allows only the official iframe_api and /s/player/ script paths in addition to existing sources. No CMS, schema, layout or deletion-policy changes.

## Cloudinary media storage driver (2026-11-24)
- **Decision:** Add `CMS_STORAGE_DRIVER=cloudinary` as a third driver behind the existing `storeCmsMedia`/`deleteCmsMedia` interface (official `cloudinary` SDK, server-only `lib/cms/storage-cloudinary.ts`). Files are optimised once by `lib/cms/image-optimizer.ts` and stored unchanged (no Cloudinary transformations: Free-plan credits and bandwidth). The storage key `<resource_type>/<delivery_type>/<path>.<ext>` holds everything a delete needs; deletion never uses URLs. Kept originals use Cloudinary `authenticated` delivery (signed only, no URL stored); PDFs are `raw`. Validators and CSP/next-image allow only `res.cloudinary.com/<own cloud>/image/upload/` (shared host).
- **Schema:** `cms_media_storage_provider_check` must accept `cloudinary` → prepared migration `0015_cms_media_cloudinary_provider.sql` (widen-only). Not applied to any database: needs owner approval and the table owner role.
- **Not changed:** existing media, local/S3 drivers, Media Library/MediaPicker UI, upload/delete route logic (only the provider mapping in the delete route).

## Media delete reference guard covers every content column (2026-11-24)
- **Decision:** `DELETE /api/admin/media/[id]` refuses deletion (409) while ANY public text/varchar/json/jsonb column — discovered from the schema, json searched as text — contains the file URL **or its thumbnail URL** (`lib/cms/media-references.ts#findMediaReferences`, one statement). Excluded: `cms_media` and history/credential/personal tables (audit logs, leads, admin, registrations), the same list the media migration tool uses.
- **Why:** the previous fixed 14-table list ignored thumbnail URLs (used by gallery content and covers), `cms_blog_versions`, `cms_event_versions`, `cms_gallery_albums.cover_url` and `cms_blog_authors`; a file used only there could be deleted and break pages or version restores. Verified by `scripts/test-media-delete-references.mts` (thumbnail-only reference was previously deletable).
- **Impact:** stricter, never looser — anything the old list protected is still protected. One extra information_schema read per delete.

## Vercel deployment exclusions (2026-11-24)
- **Decision:** `.vercelignore` keeps `storage/` (private originals), env files, dumps/backups, `db-seed/`, `work/` and local build folders out of Vercel uploads. Nothing there is used at build or runtime (production refuses local storage). Git history is unchanged (private originals remain in this private repository until the owner decides otherwise).

## 2026-11-25 ? Existing-media-only deployment and homepage outage handling
Use the existing account-scoped Cloudinary delivery allow-list (cloud name only), with explicit disabled uploads. Do not broaden image hosts or require upload credentials for delivery/publishing. A homepage database failure must fail the request, not impersonate an absent published homepage. No database/schema/media migration or deployment is part of this change.

## 2026-11-25 — Public database reads fail loudly (extends the homepage outage rule)
- **Decision:** public read loaders (`lib/cms/records.ts`, `content.ts`, `site-pages/page.ts`, `country-pages.ts`, `university-pages.ts`, `root-slugs/registry.ts` resolve/redirect/ambiguity, `blogs/store.ts` and `events/store.ts` public readers, `lib/seo/site-sitemap.ts`) log a safe summary and throw `PublicDataUnavailableError` (`lib/cms/public-data.ts`) on a database error instead of returning `[]`/`null`. `app/(site)/error.tsx` renders the failure (status stays 500, digest shown as a reference).
- **Why:** on the first Vercel deployment the database was unreachable and the old contract rendered `/universities` with 0 universities, `/countries` with no countries (cached by ISR), built-in Website Pages and false 404s for root URLs — all as HTTP 200/404 "content". A missing record still returns null (built-in defaults where intended); the shared Navbar/Footer keep their built-in fallback (they render in the layout, so throwing there would also remove the error page).
- **Impact:** request time → 500 (not cached, not indexed); ISR revalidation keeps the last good page; a build whose prerendered pages cannot read the database now fails instead of shipping fallback content. Logs carry the error name and SQLSTATE/errno code; messages naming a host, address, port, user or URL and Drizzle's `Failed query` text (SQL + params) are withheld.

## University content: "Reviewed and verified for this university" for inherited sample claims | 2026-11-25

- **Decision:** sample-claim filtering stays. An inherited item whose text matches a reviewed `SAMPLE_CONTENT_RULES` entry is hidden until an administrator marks that exact item "Reviewed and verified for this university". Ordinary content, including identical or repeated items, is never hidden or deduplicated.
- **Mark:** `verified: { universityId, snapshot }` on the item (jsonb, no migration). `snapshot` is the item's canonical content; any edit, or a copy on another university, makes the mark stop applying.
- **Ownership:** only the server sets or removes marks (`lib/cms/university-verification.ts#applyVerification`). Client marks are dropped. Grants and revokes arrive as an explicit `verification` block in the save request, are validated against the saved text, and are audited (`university_page.verification_changed`). Authorization is `cms.universities.write`, the same permission as saving the page; a separate verify permission would need a seeded permission row (a data change), which was not made.
- **Scope:** items only (Benefits, Faculty, Admission, FMGE, Duration and other item lists). Plain text fields (for example an overview paragraph) cannot be verified and stay hidden and flagged until edited.
- **Safeguards kept:** `withoutSampleText` is not disabled; verified items skip only sample-rule matching, placeholder text is still removed; other-university and sample-fact flags still apply; inherited pages still require page-level review confirmation before publishing.
- Status: Active.

## Single optimised asset per media upload (2026-11-26)
- **Decision:** a new upload or replacement stores exactly one permanent file (the optimised image, or the validated PDF unchanged) and one `cms_media` row. The separate WebP thumbnail file and the private original are no longer stored. On Cloudinary the CMS thumbnail is the delivery transformation `c_limit,f_auto,h_320,q_auto,w_320` of the stored file (`lib/cms/cloudinary-url.ts#cloudinaryThumbnailUrl`), saved as `optimization.thumbUrl` so pickers, grids and gallery thumbnails keep working; local/S3 fall back to the file itself.
- **Why:** the owner asked to stop spending Cloudinary storage on thumbnails and originals; no CMS feature read the private originals (they were kept "for future editing").
- **Limitation:** an image can no longer be re-optimised from the untouched upload later; re-editing means uploading the source again. Replacement history and undo are unchanged (they use the previous optimised file, kept in the Trash).
- **Existing media:** untouched. Older rows keep their thumbnails/originals and URLs; nothing is reprocessed; purge still removes their variant files.
- **Staging:** unchanged: direct uploads stage under `cms-staging/` (authenticated), the staging asset is removed after registration in every outcome, and abandoned ones are reaped (`reapStagingIntents`).
- Status: Active.

## Public CMS pages render per request (2026-11-28)
- **Problem:** on AWS Amplify, published Website Pages (e.g. `/about-us/career`) kept showing build-time content. The admin reported "Page published" and the database held the new version (`cms_sections` + `cms_page_versions`, committed in one transaction), but routes with no request-time input were prerendered at build and served by the Next.js response cache (`x-nextjs-cache: HIT`, `Cache-Control: s-maxage=31536000`, CloudFront `Miss`). `revalidatePath` only invalidates the cache of the server instance that handled the publish request; Next.js documents on-demand revalidation as working for a single instance with persistent disk, or with a shared `cacheHandler` (`node_modules/next/dist/docs/01-app/02-guides/self-hosting.md`). Amplify compute is multi-instance and ephemeral. Affected: About Us, Career, Services, Partner With Us, Collections, Brochures, Contact Us, Gallery Videos, Privacy/Refund Policy, Social Awareness, Web Stories (static), Countries/Universities (`revalidate = 300` ISR), and the CMS Navbar/Footer on every static page.
- **Decision:** `app/(site)/layout.tsx` exports `dynamic = "force-dynamic"`. The layout already reads the published Navbar/Footer for every public route, so every public route depends on the database. Pages render per request; a published change is visible on the next request with no rebuild, redeploy or shared cache. `revalidatePath` calls stay (harmless; they still refresh the admin's client router cache).
- **Rejected:** a shared `cacheHandler` (DynamoDB/S3/Redis): new infrastructure and dependencies for a low-traffic site. Time-based ISR only: still per instance, and up to N seconds stale after "Visitors now see this version".
- **Cost:** each public page view runs its CMS queries (Neon pooler). No CDN caching of HTML (responses are `private, no-store`); static assets and `/_next/static` are unaffected.
- Status: Active.

## Dedicated `video-thumbnail` optimiser profile, 1280 px (C3, 2026-12-20)
- **Decision:** video posters (Gallery videos featured + grid, Freshers Party thumbnail, FMGE Classes and Benefits posters) store up to 1280 px on the longest edge through their own profile `video-thumbnail`. The shared `thumbnail` profile stays at 640 px (Blog author photo and any other `thumbnail` label).
- **Why 1280 and not 1920:** measured on a photographic 16:7 crop, the 640 px file is visibly soft from about 1024 CSS px, and 1280 px holds near the 1920 px reference at every width tested. Encoded WebP sizes were 31 KB (640), 106 KB (1280) and 212 KB (1920). A single 1920 px file adds about 181 KB to every mobile load of a 335 px-wide box, so it is not the default.
- **How the usage is chosen:** explicit `usage` on the field definition (`HomeField` image fields, `FieldEditor` → `MediaPicker`), not the label guess. The label guess is unchanged for every other field. Unknown usage values still map to `general`; there is no fallback from `video-thumbnail` to `thumbnail`.
- **Guidance:** recommendations stay at the ×2 rendered size (1920×840, 1114×627, 1616×930, 1920×1080). Where they exceed 1280 px, `size(..., storedMax)` makes the hint say what is stored and compare the current image with the stored size.
- **Existing media:** not reprocessed. Images uploaded before this change keep their 640 px copy until re-uploaded.
- **Not done (future work):** responsive delivery (`srcSet` or Cloudinary width variants). The page still serves one stored file at every width, so phones download the full 1280 px file.
- Status: Active.

## Blog-equivalent SEO for the 13 MBBS Country Pages (2026-12-20)
- **Scope:** Country Pages (`content_type = 'page'`, Country Page editor) of the countries whose slug is in `MBBS_COUNTRY_PAGE_SLUGS` (`lib/cms/country-page-seo.ts`: mbbs-in-russia … mbbs-in-tajikistan). Posts, universities, Blog and other country pages are unchanged. (A first version targeted Country Posts by mistake; it was removed.)
- **UI:** the Blog SEO inspector was moved verbatim into the shared `components/cms/records/seo/SeoPanel.tsx`; `BlogSeoPanel` is a thin adapter (rendered HTML, readiness, metadata and JSON-LD verified identical before/after). `CountryPageSeoPanel` replaces the 3-field "Search preview (SEO)" form for the 13 pages only.
- **Storage, no migration:** the extras (primaryKeyword, canonical, ogTitle, ogDescription, ogImage, robotsIndex, robotsFollow, schemaType) are optional fields of the page's existing `seo` object, so they are saved in drafts, published and versioned by the existing snapshot workflow. Supporting keywords = the existing `keywords` field. The API strips the extras for any other country. On publish, canonical and social image also go to `cms_seo.canonical_url`/`og_image`.
- **Public:** `/{slug}` and `/countries/{slug}` read the extras from the newest `published` snapshot (written in the publish transaction, so later drafts never leak) and emit robots, canonical (valid custom value or the served address), Open Graph, Twitter, and JSON-LD (WebPage default or Article, BreadcrumbList, FAQPage from ≥2 visible FAQs; not BlogPosting). Sitemap omits a 13-page whose published SEO is noindex or points its canonical elsewhere.
- Status: Active.

## Public client components stay Zod-free (2026-12-20)
- **Decision:** helpers used by public client components (`editableFromDefaults`, `propsFromData`, `isSafeCountryImage`) live in Zod-free modules (`lib/cms/homepage/props.ts`, `lib/cms/safe-image.ts`); `lib/cms/homepage/content.ts` and `lib/cms/validation.ts` re-export them for existing (admin/server) importers.
- **Why:** `content.ts` calls `z.config()` at module level, so any client import of it bundled all of Zod. Measured on a production build: homepage JS 964 → 837 KB, `/about-us` 1118 → 991 KB (uncompressed transfer).
- **Hero background:** `HeroBanner` renders its CMS background through `next/image` (`fill`, `sizes="100vw"`, eager + `fetchPriority="high"`, `object-left-top` = the former CSS background position) instead of a CSS `url()` of the original file. Homepage image bytes fell 418–504 KB per load across 390/768/1440 px.
- **Not done:** `lib/cms/gallery/model.ts` still brings Zod into the public gallery `AlbumRenderer` (module-level schemas; a larger split).
- Status: Active.

## New universities start from a fixed master template (2026-12-28)

- **Decision (owner-approved):** `POST /api/admin/universities` fills the new page from `lib/cms/university-master-template.ts`, a fixed copy of the 16 components' shipped Samara defaults, instead of 16 blank components. The copy is stored as the page's sections and as private draft version 1; nothing is published. No migration, no template-management screen.
- **Why not copy the Samara record:** its CMS draft is nearly empty (14 of 16 sections blank; the public page renders code defaults), and a live copy would let Samara edits change future universities.
- **Relation to the 2026-11-14 cleanup:** Samara's facts may now appear in a new DRAFT, never silently in public. The page is marked `contentSource: "master-template"` (server-owned), unedited facts are listed in the builder, and publishing returns 409 until an administrator confirms the review (recorded in the version snapshot; this gate was removed 2026-12-31, see below). Unlike `inherited-legacy`, nothing is hidden at render time and design defaults are not used.
- **Differences from the shipped defaults:** no lorem ipsum testimonials, no placeholder FMGE video, Samara's city/abbreviation and Russia-only steps neutral, `{name}`/`{country}` filled at creation.
- **Unchanged:** existing universities, the Samara record, inherited-legacy pages, and the create-from-post API path (creates a record without a page).
- Status: Active.

## University Page Builder: no publish review, last save wins (2026-12-31)

- **Decision (requested by the developer):** publishing a university page no longer needs the content-review confirmation, and a newer version saved by another admin no longer returns 409. Applies to every university page (template, inherited and authored). Country pages, the homepage and Blog keep their checks.
- **Kept:** the builder still lists unedited template and flagged facts, as hints. On `inherited-legacy` pages, unverified sample claims stay hidden from visitors. Permissions, CSRF, validation, slug and media checks are unchanged.
- **Known risk, content:** a new university can be published with Samara's fees, faculties or accreditation still in place; on `master-template` pages nothing is hidden at render time.
- **Known risk, concurrency:** an outdated tab silently replaces another admin's newer work, and can republish a page that was just unpublished. The per-university lock and `cms_page_versions` stay, so the replaced version remains in the database, but there is no restore screen for it.
- **Compatibility:** `expectedVersion` is still sent; `inheritedReviewConfirmed` is still accepted. No migration.
- Status: Active.
