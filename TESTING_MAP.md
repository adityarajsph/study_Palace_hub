# TESTING_MAP.md — testing infrastructure

Generated 2026-11-18 from `package.json` + `scripts/AGENT_CONTEXT.md` + guard sources.
**No historical test result is claimed to be a current result** — see
`work/production-readiness/PROGRESS.md` for the latest reported runs.

## Swagger UI testing rules (interactive API docs at `/api/docs`)

- Open Swagger UI **only on the isolated test server origin** (`http://localhost:3200/api/docs`).
  The UI is GET-only unless the server is the verified test environment; it never points at the
  dev server or a production host.
- Sign in at `/admin/login` in the same browser first — Swagger UI reuses the real HttpOnly
  `sp_admin_session` cookie (same-origin); no tokens are shown or stored.
- Mutations: synthetic records only (`@test.invalid`, `test-*` slugs); clean up with
  `npm run test:db:cleanup`; never execute internal scheduler endpoints (`/api/internal/*` —
  Bearer-token cron routes) or bulk destructive operations (blog permanent-delete) outside
  dedicated suites.
- The spec itself is GET-safe everywhere: `/api/openapi.json` (production returns 404 unless
  `API_DOCS_ENABLED=true`, and then requires an admin session).


## Isolation rules (non-negotiable, enforced by `scripts/lib/test-safety.mjs`)

### Public keyword search

`GET /api/search?q=<query>` is read-only and public. It searches only published relational records and their published snapshots (active Countries, published Universities and Country Posts/Blogs/Events, plus published albums in visible categories). Roman-Hindi fillers are removed and a small domain vocabulary expands common terms such as `kharcha`/`fees` and `jaruri`; distinct query concepts must match. Single-character and numeric-only fragments are ignored; SQL-like regression coverage is in `npm run test:search-keywords`. The route limits input to 160 characters and returns at most eight results with relevance scores. Verify against the isolated server on port 3200; do not use the development database. UI behavior lives in the Homepage Hero SearchBar.

- **Test database:** `studypalace_test` (any local DB whose name matches `^[a-z0-9_]+_test$`), created by `npm run test:db:setup` as a `pg_dump` copy of the dev DB `studypalace`. Verified by a marker table `studypalace_test_database_marker` that every `openTestDatabase()` requires.
- **Test server:** localhost:3200 (`npm run test:server`, Next dev mode, `DATABASE_URL` forced to the test URL, build dir `.next-test`, `CMS_TEST_URL`). **Dev database: `studypalace` on localhost:3000** — never used by tests.
- **Advisory lock:** session-level `pg_try_advisory_lock(hashtext('studypalace_integration_tests'))` held for the whole run (10-min wait); parallel runs queue.
- **Server proof:** `assertServerUsesTestDatabase()` inserts a probe country `zz-test-probe-<uuid>` in the test DB and requires it via the test server's public API — a server reading any other DB fails.
- **Cleanup guards:** only QA-created fixtures are deletable; test admins must match `<uuid>@test.invalid`; seeded admins (`*@seed.invalid`, disabled passwords) are untouchable.
- **`.env.test`** (git-ignored, mode 0600, written by `test:db:setup`): `TEST_DATABASE_URL`, `CMS_TEST_URL`, `CMS_SESSION_SECRET`, `CMS_STORAGE_DRIVER`. Values never documented here.

## Infrastructure scripts

| Script | File | Purpose |
|---|---|---|
| `test:db:setup` | `scripts/setup-test-db.mjs` | Create `_test` DB copy + marker table + `.env.test`; needs local `pg_dump`/`psql`; disables copied admin logins |
| `test:db:migrate` | `scripts/migrate-test-db.mjs` | `drizzle-kit migrate` against test DB, under the lock. Needs `TEST_MIGRATOR_DATABASE_URL` (DDL-capable credential for the same `*_test` DB); the app role's `TEST_DATABASE_URL` is used only for the marker check and lock |
| `test:server` | `scripts/start-test-server.mjs` | Isolated dev server :3200; preserves/restores `next-env.d.ts`; accepts `TEST_NEXT_DIST_DIR` |
| `test:db:cleanup` | `scripts/cleanup-test-db.mjs` | Removes ONLY QA leftovers (`@test.invalid` admins, `test-*`/`e2e-*`/`zz-test-probe-*` universities, probe countries, their media/uploads); seeded data untouched |
| `test:safety` | `scripts/test-safety-guards.mjs` | Verifies the guards refuse unsafe URLs + live lock serialization |
| `test:migrations` | `scripts/test-fresh-migrations.mjs` | Fresh-install migration chain on disposable DB `studypalace_migrations_fresh_<run>_test`; drops it even on failure |

## Scheduler-enabled Blog CMS runner

## Gallery album permanent deletion

`npm run test:gallery-permanent-delete` runs synthetic deletion fixtures on the guarded `studypalace_test` database and localhost:3200. It covers authorization/CSRF, published and draft deletion, owned versions/redirects/audit, shared media retention, public 404, and confirmation cancellation. It cleans only its own rows and writes the Delete button/dialog screenshots under `work/`.

## Gallery Album Header background image

`npm run test:gallery-header-background` drives the real album builder with a synthetic album: Background style Image, choosing and replacing the photograph from the Media Library, overlay and position, Save Draft, reopen, publish, the public header, switching to Soft tint and back, Remove image, and the public page at 320–1920px (image fills the header, white title, no horizontal overflow, breadcrumb and header clear the floating Navbar). The Cover Image and the Media Library records must stay unchanged. Screenshots and results go to `work/gallery-header-background/`.

`node --env-file=.env.test work/run-blog-cms-with-scheduler.mjs` (not an npm script): spawns a
second isolated test server on **port 3201** (build dir `.next-test-scheduler`, per-run random
`BLOG_SCHEDULER_SECRET` in process env only), warms routes, probes the scheduler endpoint
(expects 401 anonymous), runs `scripts/test-blog-cms.mjs` against `CMS_TEST_URL=http://localhost:3201`,
then kills only its own processes. The :3200 server is untouched. `test:blog-cms` requires the
secret to match the server.

## Test suites (all `node --env-file=.env.test scripts/<file>`; DB = studypalace_test; Server = :3200 unless noted)

| Script | File | Module tested | Type | DB | Server | Env var names |
|---|---|---|---|---|---|---|
| (no npm alias) `node scripts/test-country-page-tags-browser.mjs` | `test-country-page-tags-browser.mjs` | MBBS Country Page SEO Tags input in headless Chromium (esbuild bundle; no server/DB): Enter/comma, spaces kept, case-insensitive dedupe, removal, limits | browser | — | — | — |
| (no npm alias) `node --import tsx scripts/test-country-page-seo.mts` | `test-country-page-seo.mts` | MBBS Country Page SEO: 13-slug scope, stored-value tolerance, validation, metadata/robots/canonical/OG/Twitter, JSON-LD, readiness | unit | — | — | — |
| (no npm alias) `node --import tsx --import ./scripts/lib/image-stub-register.mjs scripts/test-country-management.mts` | `test-country-management.mts` | Country status PATCH, RBAC, ordering, public visibility, sitemap, revalidation, Create Country templates, publish checks (real handlers over an in-memory driver; no server/DB) | unit |
| (no npm alias) `node --import tsx --import ./scripts/lib/image-stub-register.mjs scripts/test-country-template-samples.mts` | `test-country-template-samples.mts` | Russia Template samples: recognised while unchanged, resolved by replacing or checking, existing pages unaffected, guidance, empty SEO | unit | — | — | — |
| (no npm alias) `node scripts/test-country-management-browser.mjs [screenshot dir]` | `test-country-management-browser.mjs` | All Countries badges, Activate/Deactivate, Create Country, Navbar built-in list, in headless Chromium (esbuild bundle, mocked API; no server/DB) | browser |
| `test:cms-posts` | `test-cms-posts.mjs` | Zod schemas: post data, slug safety, duplicate IDs, size limits | unit | — | — | — |
| (no npm alias) `node --import tsx --import ./scripts/lib/image-stub-register.mjs scripts/test-university-master-template.mts` | `test-university-master-template.mts` | Master template for new universities: 16 valid sections, parity with the shipped defaults, no Samara/lorem/placeholder video, independent copies, fact findings | unit | — | — | — |
| `test:blog` | `test-blog-designer.mjs` | Blog draft/published isolation | DB | ✅ | — | `TEST_DATABASE_URL` |
| `test:blog-browser` | `test-blog-browser.mjs` | Blog UI (imports test-blog-workspace) | browser | ✅ | ✅ | `TEST_DATABASE_URL`, `CMS_TEST_URL` |
| `test` / `test:country-posts` | `test-country-post-publishing.mjs` | Country posts lifecycle | browser | ✅ | ✅ | `TEST_DATABASE_URL`, `CMS_TEST_URL` |
| `test:university-builder` | `test-university-page-builder.mjs` | University schema/page-data independence | unit | — | — | — |
| `test:university-http` | `test-university-http.mjs` | University HTTP lifecycle, verification grant/revoke/audit/rollback, publishing without a review, last-save-wins and canonical root redirects; asserts the version-1 master-template start of new universities, then resets only its own fixtures (⚠ never against dev server) | http | ✅ | ✅ | `TEST_DATABASE_URL`, `CMS_TEST_URL` |
| `test:university-browser` | `test-university-browser.mjs` | University dashboard, inherited verification workflow, preview/public output and 10 responsive widths | browser | ✅ | ✅ | same |
| `test:kazan-legacy-browser` | `test-kazan-legacy-browser.mjs` | Kazan legacy page (leaves draft) | browser | ✅ | ✅ | same |
| `test:samara-draft-browser` (+`:safe`) | `test-samara-draft-browser.mjs` / `run-samara-browser-with-restore.mjs` | Samara draft (safe variant snapshots/restores rows) | browser | ✅ | ✅ | + `STUDYPALACE_TEST_LOCK_HELD_BY_PARENT` |
| `test:cms-ordering` | `test-cms-country-ordering.mjs` | Ordering, deletion compaction, lock serialization | DB | ✅ | — | `TEST_DATABASE_URL` |
| `test:root-slugs` | `test-root-slugs.mjs` | Root-level URLs `/{slug}`: existing-record 308s, new records of all 6 types, cross-type/reserved/concurrent slug claims, rename redirects, draft privacy, sitemaps, link search, mobile/desktop | browser+http | ✅ | ✅ | `TEST_DATABASE_URL`, `CMS_TEST_URL` |
| `test:university-builder-url` | `test-university-builder-url.mjs` | University Page Builder: slug field, Public URL panel states, root SEO preview, Save Draft/Publish slug sync, collision refusal, old-URL 308s, mobile 390 px | browser | ✅ | ✅ | `TEST_DATABASE_URL`, `CMS_TEST_URL` |
| `audit:root-slugs` | `audit-root-slugs.mjs` | READ-ONLY inventory + collision report of every public record (dev DB by default, `--test` for the test DB) | DB (read-only) | — | — | `DATABASE_URL` / `TEST_DATABASE_URL` |
| `test:kazan-workflow` | `test-kazan-workflow-browser.mjs` | Full Kazan workflow (snapshot/restore) | browser | ✅ | ✅ | same |
| `test:security` | `test-security-regression.mjs` | Security regression; includes publishing a new master-template page without a review | http | ✅ | ✅ | same |
| `audit:university-content` | `audit-university-content.mjs` | Read-only content audit (`--experimental-strip-types`) | audit | ✅ | — | `TEST_DATABASE_URL` |
| `test:content-accuracy` | `test-content-accuracy.mjs` | `lib/cms/content-accuracy.ts` | unit | — | — | — |
| `test:builder-save` | `test-builder-save-regression.mjs` | Save-failure regression (university ff4363a9, restored) | browser | ✅ | ✅ | same |
| `test:builder-components` | `test-university-builder-components.mjs` | All 16 components, editor/preview/public | browser | ✅ | ✅ | same |
| `test:university-images` | `test-university-images.mjs` | Image-source checks + 16-component image variants | unit+browser | ✅ | ✅ | same |
| `test:country-pages` | `test-country-pages.mjs` | All-country editor/publish lifecycle | browser | ✅ | ✅ | + `COUNTRY_PAGES_ONLY/DEBUG` |
| `test:homepage-cms` | `test-homepage-cms.mjs` | Main Page E2E (draft/publish/versions/CSRF) | browser | ✅ | ✅ | + `HOMEPAGE_CMS_DEBUG` |
| `test:main-page-fixes` | `test-main-page-fixes.mjs` | Hero search, YouTube links, country cards | browser | ✅ | ✅ | + `MAIN_PAGE_DEBUG` |
| `test:global-footer` | `test-global-footer-editor.mjs` | Footer editor lifecycle | browser | ✅ | ✅ | same |
| `test:collections-overview` | `test-collections-overview.mjs` | Collections overview page | browser | ✅ | ✅ | same |
| `test:website-pages` | `test-website-pages.mjs` | 12 website pages + navbar + API security | browser | ✅ | ✅ | + `WEBSITE_PAGES_DEBUG` |
| `test:admin-navigation` | `test-admin-navigation.mjs` | Admin sidebar/navbar, stats, responsive drawer | browser | ✅ (read + temp admin) | ✅ | + `ADMIN_NAV_DEBUG` |
| `test:lead-notifications` | `test-lead-notifications.mts` (tsx) | Lead notifications via in-memory SMTP (`scripts/lib/mock-smtp.mjs`) | DB + mock email | ✅ | — | `SMTP_HOST/PORT/FROM`, `LEADS_NOTIFICATION_EMAIL` |
| `test:leads` | `test-leads.mjs` | Leads admin/flow | browser | ✅ | ✅ | same |
| `test:auth-security` | `test-auth-security.mjs` | Auth security | browser+http | ✅ | ✅ | + `TEST_SERVER_LOG` |
| `test:global-navbar` | `test-global-navbar.mjs` | Navbar + footer editor scrolling. Needs a database WITHOUT a `__navbar` page (refuses otherwise; the shared `studypalace_test` holds a leftover 2026-11-18 draft that is not deleted). Isolated run (2026-11-24): restore a backup into a disposable local `*_test` database with the marker table, then `TEST_DATABASE_URL=<disposable> CMS_TEST_URL=http://localhost:3201 TEST_NEXT_DIST_DIR=.next-test-navbar node --env-file=.env.test scripts/start-test-server.mjs` and run the suite with the same two variables | browser | ✅ | ✅ | same |
| `test:information-pages` | `test-information-pages.mjs` | Information pages | browser | ✅ | ✅ | same |
| `test:ambassador-video` | `test-ambassador-video.mjs` | Ambassador video page | browser | ✅ | ✅ | same |
| `test:university-cleanup` | `test-university-content-cleanup.mjs` | University content cleanup | browser | ✅ | ✅ | same |
| `audit:site-links` | `audit-site-links.mjs` | Read-only internal link audit → `work/site-link-audit.*` | audit | — | ✅ | `CMS_TEST_URL` |
| `test:homepage-baseline` | `homepage-baseline.mjs compare` | Homepage structural baseline per viewport | browser (read-only) | — | ✅ | `CMS_TEST_URL` |
| `test:qa-regressions` | `test-qa-regressions.mjs` | 2026-11-13 QA findings | browser | ✅ | ✅ | + `QA_MOBILE_WIDTHS` |
| `test:security-headers` | `test-security-headers.mjs` | Response headers/CSP sweep | http+browser | ✅ | ✅ (CMS_TEST_URL may be prod build :3201) | `CMS_TEST_URL` |
| `test:blog-cms` | `test-blog-cms.mjs` | Blog CMS API (taxonomy/templates/scheduler/redirects/revisions/leads/legacy import) | http | ✅ | ✅ :3201 runner | + `BLOG_SCHEDULER_SECRET` |
| `test:image-optimization` | `test-image-optimization.mjs` | Image upload E2E (EXIF/PNG/SVG/bombs/malicious SVG), PSNR, Media UI | browser+http | ✅ | ✅ | same |
| `test:cloudinary-storage` | `test-cloudinary-storage.mts` | Cloudinary adapter vs local mock API (config, upload/variants/private/PDF, delete, failures, validators, local round trip) | unit (tsx) | — | — | none (mock credentials) |
| `test:cloudinary-media-api` | `test-cloudinary-media-api.mjs` | Media API + Media Library with Cloudinary driver (mock); success path needs migration 0015 on the test DB, else BLOCKED (exit 2) | browser+http | ✅ | own server :3210 | `CLOUDINARY_TEST_PORT` |
| — (`node --import tsx scripts/test-media-migration.mts --source <media dir>`) | `test-media-migration.mts` | Local→Cloudinary media migration script: dry run, guards, failure/resume, mismatched asset refusal, apply, idempotency, exact rollback (own mock) | integration (tsx) | throwaway local `*_test` DB with 0015 (`MEDIA_MIGRATION_TEST_DATABASE_URL`) | — | none (mock credentials) |
| — (`node --env-file=.env.test --import tsx scripts/test-media-delete-references.mts`) | `test-media-delete-references.mts` | Media DELETE guard: thumbnail-only and nested-JSONB references in any table → 409 (files kept), old-list tables still 409, blog/event/gallery version history + gallery cover found (rolled back), unreferenced delete 200, anonymous 401 | http + db | ✅ | :3200 | — |
| `test:cloudinary-live` | `test-cloudinary-live.mts` | ONE live upload/verify/delete run on the real Cloudinary account (no DB; reads `.env.local`) | live external | — | — | real `CLOUDINARY_*` |
| `test:blog-admin-ui` | `test-blog-admin-ui.mjs` | Blog admin screens + public pages | browser | ✅ | ✅ | same |
| `test:blog-workspace` | `test-blog-workspace.mjs` | Blog workspace, 35 blocks, rich-text safety | browser | ✅ | ✅ | same |
| `measure:mobile-interactivity` | `measure-mobile-interactivity.mjs` | Mobile tap latency/CLS — **intended for `next start` prod build** | browser (read-only) | — | running server | `TAP_MODE`, `SETTLE_MS` |
| `measure:homepage-network` | `measure-homepage-network.mjs` | Homepage request census | browser (read-only) | — | running server | — |
| `measure:image-optimization` | `measure-image-optimization.mjs` | Homepage image sizes vs optimizer | browser (read-only) | — | running server | — |

Non-npm scripts run directly (`node --env-file=.env.test scripts/<file>`): `test-blog-permanent-delete.mjs`, `test-blog-deletion-marker-failure.mjs`, `test-card-image-editing.mjs`, `test-total-countries.mjs`, `test-normalization.mjs`, `test-services-grid.mjs`, `test-store-validation.mjs`, `verify-seo.mjs`. Setup/seed tools (dev DB, `.env.local`): `create-admin.mjs`, `seed-country-data.mjs`, `seed-legacy-posts.mjs`, `seed-country-post-drafts.mjs`, `import-samara-university-draft.mjs` (dry-run default, `--apply`), `optimize-static-images.mjs` (`--apply`).

## Known limitations

1. `.env.test` required by nearly all suites (produced only by `test:db:setup`).
2. All browser/http suites need the isolated :3200 server; `test:university-http` must never hit the dev server.
3. `measure:*` scripts target a production build via `next start`; local servers only.
4. `test:security-headers` needs a production build (CSP/HSTS differ in dev).
5. `test:blog-cms` needs the scheduler-enabled :3201 runner.
6. `test-kazan-legacy-browser` / `test-samara-draft-browser` deliberately leave drafts; the `:safe` wrapper restores Samara rows.
7. `test:db:setup` needs local `pg_dump`/`psql` and running PostgreSQL.
8. Baseline tests fail on intentional visual changes until baselines are re-captured (`compare-homepage-baselines.mjs`).
9. `scripts/test-latest-blogs-fix.mjs` / `-validation.mjs` connect to the dev DB directly (no guards) and are not npm scripts; the validation file has an unresolved import (see DEPENDENCY_GRAPH).
10. `--experimental-strip-types` scripts are Node-version dependent; `test:lead-notifications` requires `tsx`.
11. **NOT RUN since the master-template change (2026-12-28):** `test:university-http`, `test:security` and `test:university-builder-url`. They need `studypalace_test`, which the local-only policy does not allow; the guard was not bypassed. The first two were updated for the new version-1 start, the third is unchanged. Only the added blocks and the third suite's `publish()` helper were exercised, on `studypalace_local_dev` (`work/university-master-template/restricted-flow-check.mjs`, 4/4); that is not a pass of the suites.

Video playback regression: `node --experimental-strip-types scripts/test-video-playback.mjs` uses deterministic mock players. `node scripts/test-video-playback-browser.mjs` separately verifies actual YouTube states and resume position through read-only browser operations on localhost:3000/gallery/videos. External playback failures are not counted as mocked-test success.

Carousel index regression: `NODE_ENV=development node --import tsx scripts/test-carousel-indexing.mjs` server-renders `components/ui/threeDCarousel.tsx` (no server or database) and checks that, with the looping clones, every real slide reports its own index (slide labels, renderItem index, click-to-focus target), only the first real slide is active, and React reports no duplicate keys.

## Mobile testimonial playback

`npm run test:mobile-testimonial-playback` (= `node --env-file=.env.test scripts/test-mobile-testimonial-playback.mjs`) is the permanent regression for the reproduced rapid slide-change failure (play a slide, tap Next, tap the next slide's Play 500 ms later: the first touch was lost while the card animated). It tests genuine Chromium touch input on all published testimonial slides. It waits 500 ms after navigation, taps the native Play control once, and requires sustained PLAYING plus more than two seconds of time advancement. It also verifies outgoing pause, stable iframe connection, and single-active playback. Requires external YouTube access. `--owner-read-only` explicitly opts into public read-only diagnosis on port 3000; it does not enable CMS mutations. Evidence: `work/mobile-playback-investigation/permanent-regression.json`.
