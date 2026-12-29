# Directory: scripts

`test-blog-designer.mjs` exercises dedicated Blog draft/published isolation and cleanup only in guarded `TEST_DATABASE_URL`; `test-blog-browser.mjs` uses the isolated server and Playwright with synthetic admins/articles, cleaning created rows in `finally`.

- `test-gallery-permanent-delete.mjs` (`npm run test:gallery-permanent-delete`) uses synthetic Gallery albums and the guarded test server/database to verify state-based authorization, permanent deletion, owned versions/redirects/audit, shared media preservation, public 404, cancellation and responsive confirmation layout. Screenshots are written to `work/`.

Project setup, administrator, and source-data import scripts.

- `test-university-http.mjs`: real HTTP/PostgreSQL lifecycle regression suite against localhost. Creates temporary administrators, media and universities, exercises publication isolation, independent data, conflicts and deletion safety, then removes run-owned fixtures in `finally` and compares counts and the original university fingerprint. It also covers inherited verification grants/revokes, audit records, forged marks, rollback, university isolation, review-gated publishing, identical Benefits cards, and canonical root URLs. Run `npm run test:university-http` with the local server running; results go to `work/university-http-results.json`. New universities start at draft version 1 with the `master-template` marker (2026-12-28): this suite and `test-security-regression.mjs` assert that, then delete only that version row of their own fixtures so the authored/inherited checks start from version 0.
- The HTTP suite also verifies that new university creation initializes all 16 university section types in the required order and rejects a repeated university slug.
- The HTTP suite verifies Hero moves down and back up through draft snapshots, duplicate-Hero rejection and public markup ordering; it also persists and renders accreditation, faculty and event data.
- `university-source-inventory.mjs` performs a read-only source/catalog inventory and emits an import dry-run report. It never changes page records.
- `test-university-browser.mjs` drives the existing dashboard on localhost with Playwright and temporary admin/media/university fixtures, then removes its fixtures and compares database counts. Its inherited-page scenario verifies checkbox grant/persistence/edit invalidation/revoke, CMS preview and public rendering, duplicate Benefits cards, and overflow/label bounds at 320, 375, 390, 430, 768, 820, 1024, 1280, 1440 and 1920px.
- `test-kazan-legacy-browser.mjs` checks Kazan's real legacy page against inherited builder content, creates one private draft, verifies full-screen draft rendering at desktop/tablet/mobile widths, confirms public and other-university data is unchanged, and cleans up its temporary admin. It intentionally leaves that Kazan draft in place.
- `test-university-master-template.mts` (no database, no server): the master template for new universities (valid sections, parity with the shipped defaults, independent copies, fact findings).
- `import-samara-university-draft.mjs` defaults to a read-only dry-run; `--apply` transactionally creates the Samara CMS draft only if the verified catalog target still has no page, using the existing 16-section template and a strict source-field allowlist. It preserves catalog fields, never publishes, and skips any existing CMS page.
- `test-samara-draft-browser.mjs` opens the imported Samara draft through the real admin builder, verifies its mapped fields and empty unknown content, saves/reloads the draft, compares public output and other university records, and leaves the target draft in place.

- `create-admin.mjs` creates an admin account with the same scrypt format used by `lib/cms/password.ts`.
- `seed-country-data.mjs` imports the existing country/university catalogue through the established relational schema.
- `seed-legacy-posts.mjs` extracts the Russia/Kyrgyzstan `COUNTRY_CONTENT` objects from `lib/constants.tsx`, converts React children to plain text, and transactionally imports only their source-backed posts/sections/SEO. It resolves university links to existing rows from `lib/cms/legacy-catalog.json` and never creates duplicate university records. Before inserting or repairing a post it calls the CMS root-slug registry (`claimRootSlug`, via `lib/legacy-post-root-slug.mjs`); when any other record (e.g. the country itself) owns the slug, the entry is skipped and reported, never inserted, renamed or overwritten. Run through `npm run db:seed:legacy-posts` (needs the tsx + image-stub loaders).
- `lib/legacy-post-root-slug.mjs` adapts a postgres.js transaction to the registry `Executor` and maps `claimRootSlug` to insert / existing / skip for the legacy seed. Database errors are rethrown, never reported as collisions.
- `test-legacy-seed-root-slugs.mjs` (`npm run test:legacy-seed-root-slugs`) is database-free: it deletes `DATABASE_URL`, runs the real `claimRootSlug` against an in-memory executor, and checks that `next.config.ts` has no `/countries/*` redirect.
- `test-cms-posts.mjs` runs dependency-light Zod unit checks for valid post data, slug/URL safety, duplicate relations/section IDs, strict component types, and size limits. Run with `npm run test:cms-posts`.
- `test-country-post-publishing.mjs` (`npm run test`) logs in through Playwright on the guarded test server, discovers every test-database country, and runs draft creation/reload, component editing, publish/public rendering, republish, unpublish and cleanup with record fingerprints. It records 400 request/response details and separately probes strict validation errors.
- `test-university-page-builder.mjs` runs dependency-light schema and page-data independence checks for supported university sections, fee rows, gallery images, FAQ items, unsafe URLs, unknown types and duplicated component IDs. Run with `npm run test:university-builder`.
- `test-cms-country-ordering.mjs` runs create/publish, update-position, Move to Top, draft visibility, deletion-compaction, rollback-preservation, and advisory-lock serialization checks against PostgreSQL. All fixture writes are inside an intentionally aborted transaction. Run with `npm run test:cms-ordering`.
- The post seed is idempotent: new slugs are inserted; unchanged importer-owned seed rows may receive one guarded additive/source reconciliation; rows with admin authors, changed timestamps, or additional versions are skipped. A repeated seed after repair reports zero inserts/repairs.
- See `cms-post-content-inventory.md` in the project root for the verified imported-content inventory and exclusions.
- `test-kazan-workflow-browser.mjs` (`npm run test:kazan-workflow`) runs the full Kazan workflow: inherited content in the editor, every section editable, no duplicate controls, unsaved-change guards, draft save/reload, template refusal/approval/insert, admin-only full-screen preview, publish isolation and unpublish keeping the university listed. It snapshots every Kazan row it can touch as JSON in PostgreSQL, restores them exactly in `finally`, verifies the restore, and removes its admin and templates.
- The HTTP suite also checks that unpublishing keeps `universities.published`, the listing API entry and the standard route, and covers the component-template API (auth, approval, university-specific refusal, media references, deletion).
- `run-samara-browser-with-restore.mjs` (`npm run test:samara-draft-browser:safe`) runs `test-samara-draft-browser.mjs`, then restores every Samara row (university, page, sections, SEO, full version history with authorship/timestamps, redirects) from a JSON snapshot and verifies the restore. Use it instead of running the Samara test directly.
- The Kazan workflow test also audits 20 previously hardcoded legacy fields and 8 photo slots (prefill, save/reload, preview, publish parity), browser Back/Forward guarding without loops, and template-copy independence; the HTTP suite verifies the same fields and photos render from CMS data and that template copies stay independent across universities.
- Test isolation (2026-11-12): every DB/browser test imports `scripts/lib/test-safety.mjs` (`openTestDatabase`, `testServerUrl`, `assertServerUsesTestDatabase`) and is run with `--env-file=.env.test`; none read `DATABASE_URL`. Setup: `npm run test:db:setup` then `npm run test:server`. `setup-test-db.mjs`, `start-test-server.mjs`, `cleanup-test-db.mjs`, `test-safety-guards.mjs`, `test-security-regression.mjs`, `test-content-accuracy.mjs` and `audit-university-content.mjs` implement setup, isolation, security regression and the read-only content audit.
- `test-builder-save-regression.mjs` (`npm run test:builder-save`) reproduces the reported save failure on the test copy of university ff4363a9 (restored exactly afterwards): readable server error for an empty item title, empty rows no longer blocking saves, client-side required-field messages without a request, one PUT per action (no retries, double-click safe), preview and publish.
- `test-university-builder-components.mjs` (`npm run test:builder-components`) creates a temporary university with all 16 standard components (2 hidden, 2 empty) in the test database and checks: registry/editor coverage, data-derived counts, editor preview (every instance, ordered, marked placeholders, click-to-edit), public view and published page (no placeholders, hidden or empty components), editing each component, save/reload, ordering, visibility, responsive layout at 320–1920px, and request counts plus keystroke-to-paint latency. Results: `work/university-builder-components-results.json`. Fixture rows are deleted afterwards.
- Browser tests open University Page Builder components from the left list (`li[data-component-name]`) and read fields from the settings panel (`data-testid="component-settings"`); Unpublish is in the More actions menu. The Kazan workflow and legacy tests first return a published TEST copy of Kazan to a private draft (as Unpublish does) and restore and verify the original published state afterwards.
- `test-university-images.mjs` (`npm run test:university-images`): unit checks of `lib/image-source.ts`, then a temporary test-database university with all 16 components and every image variant (valid, "", whitespace, missing, `null`, an unconfigured remote host): Live Preview isolation and recovery, testimonials with mixed photos (1 photo, 4 placeholders), typing/clearing image fields, Save Draft/reload, full-screen preview and the published page (no `<img>` without a source, no image errors). Screenshot: `work/testimonial-photo-fallback.png`; results: `work/university-image-regression-results.json`.
- `test-country-pages.mjs` (`npm run test:country-pages`): for every country in the test database — All Countries row has Open (still 200) and Edit Page, the editor opens for that country, built-in pages load their content and unedited publishing keeps the public text identical, other countries start empty with no Russia text in their own components, Save Draft/reload, private preview (anonymous refused), publish, public URL, update, unpublish (previous page back exactly), archive/restore; universities, posts, countries and other pages fingerprinted unchanged. Creates only `country-<id>` pages (refuses if any exist) and deletes them. `COUNTRY_PAGES_ONLY=slug,slug` limits a debug run. Results: `work/country-pages-test-results.json`.
- `test-homepage-cms.mjs` (`npm run test:homepage-cms`): Main Page end-to-end on the test database (sidebar, inventory/order/original content, edit text/image/links, add/reorder/remove, draft isolation, reload, private preview + permission checks, publish, update, unpublish, version history, CSRF/invalid/stale/concurrent saves, responsive editor, other records unchanged). `homepage-baseline.mjs capture|compare` (`npm run test:homepage-baseline`) snapshots the rendered public homepage structure per viewport into `work/homepage-baseline/` and fails on any change. `audit-site-links.mjs` (`npm run audit:site-links`) is a read-only internal link audit → `work/site-link-audit.{json,md}`.
- `test-main-page-fixes.mjs` (`npm run test:main-page-fixes`): browser test of hero search-bar placement, YouTube links and homepage country cards through save/reload/preview/publish, plus a regression that Main Page excludes Footer and links to Global Components > Footer. Footer lifecycle, independence, links and responsive controls are covered by `test-global-footer-editor.mjs`. Refuses to run if fixture `__homepage`/`__footer` rows exist and cleans up its own rows afterwards.
- `test-global-footer-editor.mjs` (`npm run test:global-footer`): isolated browser lifecycle for the standalone Footer editor (Main Page API separation, existing values, row editing and preview, draft privacy, independent homepage/Footer publication, public links on multiple routes, unpublish fallback, no duplicate Footer, responsive layout). Requires the dedicated test database/server from `.env.test` and removes its fixture admin and CMS rows.
- `test-website-pages.mjs` (`npm run test:website-pages`): Website Pages end-to-end (sidebar order; each of the 12 pages: original component order, publishing the unedited page reproduces the original markup, draft isolation, reload, update, unpublish; editor operations; CRUD for blog posts incl. article pages/SEO/archive 404/draft preview, events incl. /collections, brochures incl. PDF upload/download/nosniff and scripted-PDF rejection, web stories, gallery albums incl. album pages, gallery videos; Navbar desktop dropdowns + mobile menu; contact form; API security; responsive editor; unchanged records). Refuses to run if `__page-*` rows exist; unpublishes and deletes its rows and uploaded media.
- `test-admin-navigation.mjs` (`npm run test:admin-navigation`): admin sidebar sections and Navbar order, no duplicate Main Page item, every destination (URL, heading, `aria-current`), group expand/collapse, Back/Forward/refresh, consistent header (breadcrumb + one Preview website link), overview statistics equal live database counts with no repeated captions, responsive drawer at 320–1024px and fixed sidebar above (no horizontal overflow, single scrollbar, Sign out reachable), unauthenticated redirects and Sign out. Temporary admin only; nothing else is written.

## Update 2026-11-13: new tests (isolated test DB + test server only)

- `lib/test-admins.mjs`: temporary `@test.invalid` admins, API/browser login helpers, check runner. `lib/mock-smtp.mjs`: local in-memory SMTP server (never relays).
- `test-leads.mjs` (`npm run test:leads`), `test-lead-notifications.mts` (`npm run test:lead-notifications`), `test-auth-security.mjs` (`npm run test:auth-security`; set `TEST_SERVER_LOG` to scan the server log for passwords/tokens), `test-global-navbar.mjs` (`npm run test:global-navbar`, also checks Footer editor scrolling), `test-information-pages.mjs` (`npm run test:information-pages`), `test-ambassador-video.mjs` (`npm run test:ambassador-video`).
- `navbar-baseline.mjs capture|compare`: DOM signature of the public header (desktop + each dropdown, mobile + each submenu) on `/` and `/contact-us`; baseline in `work/navbar-baseline/`.
- `migrate-test-db.mjs` (`npm run test:db:migrate`): applies Drizzle migrations to the test database only.

## Update 2026-11-14: Codex QA regressions

- `test-qa-regressions.mjs` (`npm run test:qa-regressions`): read-only checks for the 2026-11-13 Codex QA findings — homepage server HTML = first paint = settled page (no country-card swap), the former 404 cards (Novi Sad / Tashkent) are not linked and open a working page when clicked, every `/universities` link on the card pages answers 200, and the Navbar at 320/375/390/768 (drawer) and 1024/1440/1920 (desktop): Home visible and opens `/`, every drawer link answers. Waits for the App Router's committed `history.state` before tapping (a tap before commit is dropped). `QA_MOBILE_WIDTHS=390` limits the mobile widths. Results: `work/production-readiness/qa-regressions-results.json`.

## Update 2026-11-14: production hardening

- `measure-homepage-network.mjs` (`npm run measure:homepage-network -- [base] [outFile]`): read-only, local servers only. Mobile 390×844 and desktop 1440×900, cold cache; records every request of the homepage at load (top of page, no scroll) and after scrolling to the bottom, grouped by origin (first-party JS/CSS/images, YouTube player, YouTube images, googlevideo, Google Fonts, others) with encoded body sizes, plus iframe/poster counts. Default output `work/production-readiness/perf/T1-network.json`.
- `compare-homepage-baselines.mjs <oldDir> <newDir> [outJson]`: full structural diff of two `homepage-baseline.mjs` snapshot folders (every node, attribute, text, image `src` and link, per viewport) with node/img/iframe/link/text/section counts — used to review a baseline before accepting it.
- `measure-mobile-interactivity.mjs` (`npm run measure:mobile-interactivity -- [base] [path-without-leading-slash] [runs] [outFile]`): read-only, local servers only. 390×844 mobile emulation, cold/warm cache, 1× and 4× CPU; real pointer taps at the Navbar menu button (default: every 250 ms from first paint; `TAP_MODE=single`: one tap at first paint, no retries) and records first paint, when the drawer opened, ignored taps, script bytes, long tasks and CLS. Intended for a `next start` production build.
- `test-security-headers.mjs` (`npm run test:security-headers`; `CMS_TEST_URL=http://localhost:3201` for a production build reading the test DB): response headers on public/admin/API/static routes (CSP directives, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, no X-Powered-By, HSTS only for HTTPS), then a browser sweep of every public page template at 390/1440 px (scrolled through) and the main admin screens (temporary admin) failing on any CSP violation; checks that homepage YouTube players load. Results: `work/production-readiness/security-headers-results.json`.

- `test-fresh-migrations.mjs` (`npm run test:migrations`): creates a disposable empty database `studypalace_migrations_fresh_<run>_test` next to the test database, runs the real `drizzle-kit migrate` twice (second = no-op), checks the ledger has every journal entry once, compares every column/constraint/index with the test database (two known-equivalent CHECK texts) and drops the database (also on failure). Results: `work/production-readiness/fresh-migrations-results.json`.

## Update 2026-11-14: image optimisation

- `test-image-optimization.mjs` (`npm run test:image-optimization`) — guarded end-to-end suite on the isolated test server/DB: large JPEG with EXIF orientation, large PNG photo, transparent PNG logo, already-optimised WebP, SVG with embedded bitmap, animated GIF, invalid/damaged/decompression-bomb files, 8 malicious SVGs, safe DOCTYPE SVG, anonymous/no-permission/cross-site uploads, delivery headers, next/image responsive widths, Media Library UI (progress, savings notice, thumbnails), replacement + variant deletion, 4 concurrent uploads, no stray files. Verifies DB metadata against the stored files and measures PSNR independently. Removes every row/file it created. Results: `work/image-optimization-test-results.json`.
- `test-video-thumbnail-profile.mjs` (`npm run test:video-thumbnail`) — database-free checks for the `video-thumbnail` optimiser profile (1280 px cap, aspect kept, never enlarged), the unchanged 640 px `thumbnail` profile and Blog author photo, the five video poster field definitions, and the usage chain from field to optimiser (source-level). Runs with `node --import tsx`; no server or database.
- `measure-image-optimization.mjs` (`npm run measure:image-optimization -- [base] [outFile]`) — read-only: records the homepage's first-party image requests at load and runs the same files through `lib/cms/image-optimizer.ts` to report today's vs optimised transfer size (SVG compared gzipped, as served). Output `work/image-optimization-homepage.json`.
- `optimize-static-images.mjs` (`node scripts/optimize-static-images.mjs [base] [--apply]`; without `--apply` a dry run) — one-off optimisation of the static images the homepage loads (files in `public/`), keeping every path and format family: measures each image's largest rendered size in Chromium (390/768/1440 px, honours `object-fit: contain`), targets 3× that size, re-renders bitmap-dominated SVGs in Chromium and re-wraps them as an SVG with the same width/height/viewBox around one WebP, uses SVGO for real vector SVGs, MozJPEG for JPEG and lossless/palette PNG for PNG. Accepts a replacement only with encoding PSNR ≥ 40 dB (photos) / ≥ 42 dB (graphics) against the ideal resample of the original, a Chromium side-by-side ≥ 35 dB with colour shift ≤ 2, and ≥ 5 % saving. Always starts from the backup; originals in `work/static-image-backup/` (manifest with SHA-256 before/after). Restore: copy `work/static-image-backup/public/…` back over `public/…`.

- `test-blog-cms.mjs` (`npm run test:blog-cms`, needs `BLOG_SCHEDULER_SECRET` equal to the test server's): Blog CMS API/integration suite on the isolated test DB — migration, taxonomy, templates, workflow, security, publish/SEO, scheduler, redirects, revisions, dashboard, leads, legacy import; removes everything it created.
- `test-blog-admin-ui.mjs` (`npm run test:blog-admin-ui`): Playwright test of the Blog admin screens and public pages on the test server; saves the 23 review screenshots to `work/blog-editor-screenshots/`; removes everything it created.

- `test-blog-workspace.mjs` (`npm run test:blog-workspace`): Blog designing workspace, 35 blocks, rich-text safety, single-record saves and automatic listing publication (isolated test DB; written for Codex, not yet run).

## Update 2026-11-24: Cloudinary storage tests

- `lib/mock-cloudinary.mjs` — in-process mock of the Cloudinary Upload API (upload/destroy), selected through `CLOUDINARY_URL=cloudinary://k:s@cloud?upload_prefix=http://127.0.0.1:<port>`; verifies the SDK's sha1 request signature, refuses a transmitted `api_secret`, keeps assets in memory, `failNext(action, regex)` for failure injection.
- `test-cloudinary-storage.mts` (`npm run test:cloudinary-storage`) — adapter level, no DB/server: driver selection, production rule, missing/invalid credentials, image/thumbnail/private original/PDF/university scope, signing, no transformations, key validation, delete failure, upload failure cleanup, overwrite refusal, URL validators, local-driver round trip.
- `test-cloudinary-media-api.mjs` (`npm run test:cloudinary-media-api`) — starts its own `next dev` on :3210 (`.next-cloudinary-test`, removed afterwards; restores `next-env.d.ts`/`tsconfig.test.json`) on the isolated test DB with the Cloudinary driver pointed at the mock (mock credentials override `.env.local`). Always: 401/CSRF/403, invalid files, failure cleanup. Success path (rows, Media Library render under CSP, PDF, reference protection, replacement, delete) runs only when migration 0015 is applied to the test DB, otherwise BLOCKED (exit 2). Results `work/cloudinary-storage/media-api-results.json`.
- `migrate-media-to-cloudinary.mts` (2026-11-24; no npm script — `node --env-file=<env> --import tsx scripts/migrate-media-to-cloudinary.mts --source <dir>`) — moves `cms_media` rows with `storage_provider='local'` to Cloudinary. Default `--dry-run` (read-only report: files, SHA-256, Cloudinary keys, references in every public text/JSON column, unowned files). `--upload-only` uploads + verifies (size + MD5 etag, HTTPS fetch / private originals refused unsigned) without DB writes. `--apply` additionally switches each row in one transaction under the `cms_media_references` lock (exact URL rewrite in content columns, never in audit/leads/admin/registration tables; refuses URLs embedded in absolute URLs; requires migration 0015 and `--confirm-db <db@host>`). `--rollback` reverses applied rows from the state file. Never overwrites an existing asset, never deletes local files; resumable via `--state` (default `work/cloudinary-storage/media-migration-state.json`).
- `lib/media-references.mts` (2026-11-24) — reference search used by the migration script: `contentColumns()` (public text/varchar/json/jsonb columns minus audit/leads/admin/registration tables), `findReferences(tx, columns, urls)` = ONE statement (a `needles` CTE from parameterised `unnest()` arrays, UNION ALL of one aggregate per column; `position()` on the column text, so any JSON nesting depth; "embedded" = URL preceded by a host/path character), `findReferencesPerUrl()` (the original urls × columns form, kept only as the test oracle) and `rewrite()`. `--apply`/`--rollback` rewrite only the columns found under the lock and re-search every column afterwards. Reports include `queries` and `durationMs`.
- `test-media-migration.mts` (2026-11-24) — end-to-end test of the script above against its own signature-checked Cloudinary mock (upload + admin resource lookup) and a throwaway local database whose name ends in `_test` (`MEDIA_MIGRATION_TEST_DATABASE_URL`, `--source <media dir>`): dry run writes nothing (and uses ≤ 10 statements), guards, failure + resume, mismatched existing asset refused, apply, idempotency, exact rollback fingerprint; batched search == per-url oracle on all real URLs; 1 vs urls × columns statements; nested JSONB/JSON/text/varchar and blog/event/gallery version-history fixtures (rolled back). Results `work/cloudinary-storage/media-migration-test-results.json`.
- `test-media-delete-references.mts` (2026-11-24; `node --env-file=.env.test --import tsx scripts/test-media-delete-references.mts`, needs `npm run test:server`) — media DELETE guard on the isolated server/DB: anonymous 401; a file whose thumbnail URL is used only by `cms_blog_authors.photo` → 409 with row and both files kept; main URL nested in JSONB of a table the old fixed list missed → 409; old-list table (`cms_content`) still 409; blog/event/gallery version history and gallery cover found by `findMediaReferences` (rolled-back transaction); unreferenced delete 200 with file + thumbnail removed. Creates and removes only its own rows/files. Results `work/production-readiness/media-delete-references-results.json`.
- `test-cloudinary-live.mts` (`npm run test:cloudinary-live`, reads `.env.local`) — the only script that talks to the real account: uploads tiny generated files under fresh UUIDs, checks HTTPS delivery (bytes unchanged), that the private original is refused unsigned and served signed, PDF delivery, then deletes everything and confirms `not found`. No DB. Cloud name redacted. Exit 2 = BLOCKED (HTTP 403 permissions). Results `work/cloudinary-storage/live-results.json`.

## Update 2026-12-29: country management tests (no server, no database)
- `test-country-management.mts`: real country routes, public helpers, sitemap and cards over an in-memory driver: activation, RBAC, ordering, visibility, revalidation, Create Country templates and publish checks.
- `test-country-management-browser.mjs`: All Countries screen and Navbar menus in headless Chromium, bundled with esbuild and a mocked API. An optional argument saves screenshots to that directory.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 109 source file(s) in `scripts/` and its subfolders that have no AGENT_CONTEXT.md of their own. Paths are repo-relative; `(type)` = `import type` only.

### `.opt-svg-all.tmp.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/image-optimizer.ts` (dynamic)
- Packages: `node:fs`
- Consumers: none

### `audit-root-slugs.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/root-slugs/rules.ts`
- Packages: `node:fs`, `node:path`, `pg`
- Consumers: none

### `audit-site-links.mjs`
- Runtime: node · Kind: script (entry point)
- Packages: `node:fs`, `playwright`
- Consumers: none

### `audit-university-content.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/content-accuracy.ts`, `scripts/lib/test-safety.mjs`
- Packages: `node:fs/promises`
- Consumers: none

### `cleanup-test-db.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:fs/promises`
- Consumers: none

### `compare-homepage-baselines.mjs`
- Runtime: node · Kind: script (entry point)
- Packages: `node:fs`, `node:path`
- Consumers: none

### `create-admin.mjs`
- Runtime: node · Kind: script (entry point)
- Packages: `node:crypto`, `postgres`
- Consumers: none

### `homepage-baseline.mjs`
- Runtime: node · Kind: script (entry point)
- Packages: `node:fs`, `node:path`, `playwright`
- Consumers: none

### `import-samara-university-draft.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/university-template.ts`
- Packages: `node:assert/strict`, `node:fs/promises`, `node:path`, `postgres`, `typescript`
- Consumers: none

### `lib/asset-hooks.mjs` _(not described above)_
- Runtime: node · Kind: module
- Consumers: none (orphan)
- Assets: `/blog/center.jpg`

### `lib/asset-register.mjs` _(not described above)_
- Runtime: node · Kind: module
- Packages: `node:module`
- Consumers (1): `scripts/test-blog-deletion-marker-failure.mjs`

### `lib/image-stub-hooks.mjs` _(not described above)_
- Runtime: node · Kind: module
- Consumers: none (orphan)

### `lib/image-stub-register.mjs` _(not described above)_
- Runtime: node · Kind: module
- Packages: `node:module`
- Consumers: none (orphan)

### `lib/legacy-post-root-slug.mjs`
- Runtime: node · Kind: module
- Packages: `drizzle-orm/pg-core`
- Consumers (2): `scripts/seed-legacy-posts.mjs`, `scripts/test-legacy-seed-root-slugs.mjs`

### `lib/media-references.mts`
- Runtime: node · Kind: module
- Dependencies: `lib/cms/media-references.ts`
- Packages: `postgres`
- Consumers (2): `scripts/migrate-media-to-cloudinary.mts`, `scripts/test-media-migration.mts`

### `lib/mock-cloudinary.mjs`
- Runtime: node · Kind: module
- Packages: `node:crypto`, `node:http`
- Consumers (3): `scripts/test-cloudinary-direct.mts`, `scripts/test-cloudinary-media-api.mjs`, `scripts/test-cloudinary-storage.mts`

### `lib/mock-smtp.mjs`
- Runtime: node · Kind: module
- Packages: `node:net`
- Consumers (1): `scripts/test-lead-notifications.mts`

### `lib/test-admins.mjs`
- Runtime: node · Kind: module
- Packages: `node:crypto`, `playwright`
- Consumers (16): `scripts/test-ambassador-video.mjs`, `scripts/test-api-docs.mjs`, `scripts/test-auth-security.mjs`, `scripts/test-blog-admin-ui.mjs`, `scripts/test-blog-cms.mjs`, `scripts/test-blog-permanent-delete.mjs`, `scripts/test-blog-workspace.mjs`, `scripts/test-cloudinary-media-api.mjs`, `scripts/test-global-navbar.mjs`, `scripts/test-image-optimization.mjs`, `scripts/test-information-pages.mjs`, `scripts/test-leads.mjs`, `scripts/test-media-delete-references.mts`, `scripts/test-qa-regressions.mjs`, `scripts/test-security-headers.mjs`, `scripts/test-university-content-cleanup.mjs`

### `lib/test-safety.mjs`
- Runtime: node · Kind: module
- Packages: `node:assert/strict`, `node:crypto`, `node:fs`, `postgres`
- Consumers (57): `scripts/audit-university-content.mjs`, `scripts/cleanup-test-db.mjs`, `scripts/migrate-test-db.mjs`, `scripts/run-samara-browser-with-restore.mjs`, `scripts/setup-test-db.mjs`, `scripts/start-test-server.mjs`, `scripts/test-admin-navigation.mjs`, `scripts/test-ambassador-video.mjs`, `scripts/test-api-docs.mjs`, `scripts/test-auth-security.mjs`, `scripts/test-blog-admin-ui.mjs`, `scripts/test-blog-cms.mjs`, `scripts/test-blog-deletion-marker-failure.mjs`, `scripts/test-blog-designer.mjs`, `scripts/test-blog-permanent-delete.mjs`, `scripts/test-blog-workspace.mjs`, `scripts/test-builder-save-regression.mjs`, `scripts/test-card-image-editing.mjs`, `scripts/test-cloudinary-media-api.mjs`, `scripts/test-cms-country-ordering.mjs`, ... (+37 more; `npm run graph -- --file scripts/lib/test-safety.mjs`)
- Fetches: `GET /api/content/countries/:param/universities` -> `app/api/content/countries/[slug]/universities/route.ts`

### `measure-homepage-network.mjs`
- Runtime: node · Kind: script (entry point)
- Packages: `node:fs/promises`, `node:path`, `playwright`
- Consumers: none

### `measure-image-optimization.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/image-optimizer.ts` (dynamic)
- Packages: `node:fs`, `node:path`, `node:zlib`, `playwright`
- Consumers: none

### `measure-mobile-interactivity.mjs`
- Runtime: node · Kind: script (entry point)
- Packages: `node:fs`, `playwright`
- Consumers: none

### `migrate-media-to-cloudinary.mts`
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/cloudinary-url.ts`, `lib/cms/media.ts`, `lib/cms/storage-cloudinary.ts`, `scripts/lib/media-references.mts`
- Packages: `cloudinary`, `node:crypto`, `node:fs`, `node:path`, `postgres`
- Consumers: none

### `migrate-test-db.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:child_process`, `postgres`
- Consumers: none

### `navbar-baseline.mjs`
- Runtime: node · Kind: script (entry point)
- Packages: `node:fs`, `playwright`
- Consumers: none

### `optimize-static-images.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/image-optimizer.ts` (dynamic)
- Packages: `node:crypto`, `node:fs`, `node:path`, `playwright`, `sharp`
- Consumers: none

### `provision-db-permissions.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Packages: `postgres`
- Consumers: none

### `run-samara-browser-with-restore.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:child_process`
- Consumers: none

### `seed-country-data.mjs`
- Runtime: node · Kind: script (entry point)
- Packages: `node:fs/promises`, `postgres`
- Consumers: none
- Assets: `/svg/card-image.png`, `/svg/card-image2.png`, `/svg/card-image3.png`, `/svg/card-image4.png`

### `seed-country-post-drafts.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Packages: `postgres`
- Consumers: none

### `seed-legacy-posts.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/root-slugs/registry.ts` (dynamic), `scripts/lib/legacy-post-root-slug.mjs`
- Packages: `node:fs`, `node:module`, `node:path`, `postgres`, `typescript`
- Consumers: none
- Assets: `/bg-doctor.jpg`

### `setup-test-db.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:child_process`, `node:crypto`, `node:fs`, `postgres`
- Consumers: none

### `start-test-server.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:child_process`, `node:fs`
- Consumers: none

### `test-admin-navigation.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-ambassador-video.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-api-docs.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:fs`, `playwright`
- Consumers: none

### `test-auth-security.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-blog-admin-ui.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs`, `playwright`
- Consumers: none
- Assets: `/blog/center.jpg`

### `test-blog-browser.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/test-blog-workspace.mjs`
- Consumers: none

### `test-blog-cms.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs`
- Consumers: none
- Assets: `/blog/center.jpg`

### `test-blog-deletion-marker-failure.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/blogs/legacy.ts` (dynamic), `lib/cms/blogs/store.ts` (dynamic), `scripts/lib/asset-register.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:child_process`, `node:crypto`
- Consumers: none

### `test-blog-designer.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`
- Consumers: none

### `test-blog-permanent-delete.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs`, `playwright`
- Consumers: none
- Assets: `/blog/center.jpg`

### `test-blog-workspace.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs`, `playwright`
- Consumers (1): `scripts/test-blog-browser.mjs`
- Assets: `/blog/center.jpg`

### `test-builder-save-regression.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-card-image-editing.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none
- Assets: `/about-us/bengaluru.webp`, `/about-us/chennai.webp`

### `test-carousel-indexing.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `components/ui/threeDCarousel.tsx` (dynamic)
- Packages: `node:assert/strict`, `react`, `react-dom/server`
- Consumers: none

### `test-cloudinary-direct.mts` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/cloudinary-direct.ts` (dynamic), `lib/cms/storage-cloudinary.ts` (dynamic), `scripts/lib/mock-cloudinary.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `sharp`
- Consumers: none

### `test-cloudinary-live.mts`
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/storage-cloudinary.ts` (dynamic), `lib/cms/storage.ts` (dynamic)
- Packages: `cloudinary`, `node:assert/strict`, `node:crypto`, `node:fs`, `sharp`
- Consumers: none

### `test-cloudinary-media-api.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/mock-cloudinary.mjs`, `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:child_process`, `node:crypto`, `node:fs`, `node:path`, `playwright`, `sharp`
- Consumers: none

### `test-cloudinary-storage.mts`
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/media.ts` (dynamic), `lib/cms/storage-cloudinary.ts` (dynamic), `lib/cms/storage.ts` (dynamic), `lib/cms/validation.ts` (dynamic), `scripts/lib/mock-cloudinary.mjs`
- Packages: `node:assert/strict`, `node:fs`, `node:path`, `sharp`
- Consumers: none

### `test-cms-country-ordering.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`
- Consumers: none

### `test-cms-posts.mjs`
- Runtime: node · Kind: script (entry point)
- Packages: `node:assert/strict`, `node:crypto`, `node:fs`, `node:module`, `node:path`, `typescript`
- Consumers: none
- Assets: `/bg-doctor.jpg`

### `test-collections-overview.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none
- Assets: `/home/about-graduation.jpg`

### `test-content-accuracy.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/content-accuracy.ts`
- Packages: `node:assert/strict`
- Consumers: none

### `test-country-page-seo.mts` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/blogs/seo.ts`, `lib/cms/country-page-schema.ts`, `lib/cms/country-page-seo.ts`
- Packages: `node:assert/strict`
- Consumers: none

### `test-country-page-tags-browser.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Packages: `esbuild`, `node:assert/strict`, `node:path`, `playwright`
- Consumers: none

### `test-country-pages.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-country-post-publishing.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-event-permanent-delete.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none
- Assets: `/home/globe-image.png`

### `test-fresh-migrations.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:child_process`, `node:crypto`, `node:fs/promises`, `postgres`, `drizzle/migrations/meta/_journal.json`
- Consumers: none

### `test-gallery-header-background.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none
- Assets: `/home/globe-image.png`, `/home/mbbs-abroad-georgia.jpg`, `/home/team-sam.jpg`

### `test-gallery-layout.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none
- Assets: `/home/globe-image.png`, `/home/mbbs-abroad-georgia.jpg`, `/home/team-sam.jpg`

### `test-gallery-permanent-delete.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `playwright`
- Consumers: none
- Assets: `/home/globe-image.png`

### `test-gallery-youtube.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none
- Assets: `/home/globe-image.png`

### `test-global-footer-editor.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-global-navbar.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-homepage-cms.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-image-optimization.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs`, `node:path`, `playwright`, `sharp`
- Consumers: none

### `test-information-pages.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-kazan-legacy-browser.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `playwright`
- Consumers: none

### `test-kazan-workflow-browser.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-latest-blogs-fix.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/homepage/content.ts` (dynamic)
- Packages: `pg`
- Consumers: none

### `test-latest-blogs-validation.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Packages: `pg`
- Consumers: none
- Hazards: unresolved-import (line 17): cannot resolve `./lib/cms/homepage/content.ts`

### `test-lead-notifications.mts`
- Runtime: node · Kind: script (entry point)
- Dependencies: `drizzle/index.ts` (dynamic), `lib/leads/email.ts` (dynamic), `lib/leads/notifications.ts` (dynamic), `lib/leads/store.ts` (dynamic), `scripts/lib/mock-smtp.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`
- Consumers: none

### `test-leads.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-legacy-seed-root-slugs.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/root-slugs/registry.ts` (dynamic), `next.config.ts` (dynamic), `scripts/lib/legacy-post-root-slug.mjs`
- Packages: `drizzle-orm/pg-core`, `node:assert/strict`, `node:fs`
- Consumers: none

### `test-main-page-fixes.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-media-delete-references.mts`
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/media-references.ts`, `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `drizzle-orm/postgres-js`, `node:assert/strict`, `node:crypto`, `node:fs`, `node:path`, `sharp`
- Consumers: none
- Fetches: `DELETE /api/admin/media/:param` -> `app/api/admin/media/[id]/route.ts`

### `test-media-migration.mts`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/media-references.mts`
- Packages: `node:assert/strict`, `node:child_process`, `node:crypto`, `node:fs`, `node:http`, `node:os`, `node:path`, `postgres`
- Consumers: none

### `test-mobile-testimonial-playback.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `@playwright/test`, `node:assert/strict`, `node:fs/promises`
- Consumers: none

### `test-normalization.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Consumers: none

### `test-qa-regressions.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-root-slugs.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/root-slugs/rules.ts`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs`, `node:path`, `playwright`
- Consumers: none
- Assets: `/blog/center.jpg`, `/home/globe-image.png`

### `test-safety-guards.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`
- Consumers: none

### `test-samara-draft-browser.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-search-keywords.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/search/keywords.ts`
- Packages: `node:assert/strict`
- Consumers: none

### `test-security-headers.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-security-regression.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `node:http`, `node:path`
- Consumers: none
- Assets: `/svg/card-image.png`

### `test-services-grid.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Consumers: none

### `test-store-validation.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Packages: `zod`
- Consumers: none

### `test-total-countries.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-university-browser.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-university-builder-components.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-university-builder-url.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs`, `playwright`
- Consumers: none
- Assets: `/home/globe-image.png`

### `test-university-content-cleanup.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/cms/content-accuracy.ts`, `scripts/lib/test-admins.mjs`, `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-university-http.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`
- Consumers: none

### `test-university-images.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs`, `node:fs/promises`, `node:module`, `node:path`, `playwright`, `typescript`
- Consumers: none

### `test-university-page-builder.mjs`
- Runtime: node · Kind: script (entry point)
- Packages: `node:assert/strict`, `node:crypto`, `node:fs`, `node:module`, `node:path`, `typescript`
- Consumers: none
- Assets: `/bg-doctor.jpg`

### `test-university-testimonials.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none
- Assets: `/home/globe-image.png`, `/home/service-student.png`, `/home/team-sam.jpg`

### `test-university-verification.mts` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `components/universities/inheritedContent.ts`, `components/universities/universityName.ts`, `lib/cms/university-verification-core.ts`, `lib/cms/university-verification.ts`, `lib/cms/validation.ts`, `types/types.ts` (type)
- Packages: `node:assert/strict`
- Consumers: none

### `test-university-video-nav.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-video-playback-browser.mjs`
- Runtime: node · Kind: script (entry point)
- Packages: `node:assert/strict`, `node:fs/promises`, `playwright`
- Consumers: none

### `test-video-playback.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `lib/video-playback.ts`
- Packages: `node:assert/strict`
- Consumers: none

### `test-video-thumbnail-profile.mjs`
- Runtime: node · Kind: script (entry point)
- Packages: `node:assert/strict`, `node:fs`, `node:path`, `node:url`, `sharp`
- Consumers: none

### `test-website-pages.mjs`
- Runtime: node · Kind: script (entry point)
- Dependencies: `scripts/lib/test-safety.mjs`
- Packages: `node:assert/strict`, `node:crypto`, `node:fs/promises`, `playwright`
- Consumers: none

### `tmp-overflow.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Packages: `playwright`
- Consumers: none

### `university-source-inventory.mjs`
- Runtime: node · Kind: script (entry point)
- Packages: `node:fs/promises`, `postgres`
- Consumers: none

### `verify-seo.mjs` _(not described above)_
- Runtime: node · Kind: script (entry point)
- Packages: `node:assert/strict`
- Consumers: none

<!-- graph:generated:end -->

- `test-video-playback.mjs`: deterministic player mocks verify switching, position retention, pause, duplicate instance identity, rapid switching, unregistration and buffering cancellation. Run `node --experimental-strip-types scripts/test-video-playback.mjs`.
- `test-video-playback-browser.mjs`: read-only actual YouTube playback checks on the owner-authorized localhost:3000 Gallery page; writes states/positions and responsive widths to `work/video-playback-browser-results.json`. Requires external YouTube access. Does not modify CMS content.
- `test-carousel-indexing.mjs`: server-renders `ThreeDCarousel` with React's development build and checks slide labels, renderItem/click-to-focus indices, the active slide and unique keys with the looping clones. No server or database. Run `NODE_ENV=development node --import tsx scripts/test-carousel-indexing.mjs`.

- `test-mobile-testimonial-playback.mjs`: read-only real YouTube first-touch regression across every testimonial slide, with sustained PLAYING/time progression, single-active playback, outgoing pause, and connected iframe checks. Defaults to the isolated test server; explicit `--owner-read-only` selects the authorized port-3000 diagnostic. Third-party connectivity failures fail the test, never count as playback passes. Permissions/Auth: public reads only; no CMS or DB writes.
