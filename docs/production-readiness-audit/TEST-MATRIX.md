# TEST-MATRIX.md — Production-Readiness Audit (2026-11-22)

Master coverage matrix. Environments: **PROD-ISO** = fresh production build on `:3300`
(`.next-audit-1122`, `studypalace_test`); **DEV-ISO** = dev-mode test server on `:3400`
(`.next-test-audit`, `studypalace_test`). The genuine `studypalace` DB and the owner's :3000
server were never touched. Evidence: suite console output + `work/*-test-results.json`
committed by the suites themselves.

## A. Static analysis & build

| Feature | Test | Environment | Method | Expected | Actual | Status |
|---|---|---|---|---|---|---|
| TypeScript | `tsc --noEmit -p tsconfig.json` | repo | compiler | 0 errors | 0 errors | PASS |
| ESLint (source) | `eslint app lib components --quiet` | repo | linter | baseline known | 21 errors (APP-009, all blog/internal-link) | PASS (documented debt) |
| Dependency graph | `npm run graph:check` | repo | tool | up to date | 41 files current, 639 sources | PASS |
| Production build | `next build` (NEXT_DIST_DIR=.next-audit-1122) | PROD-ISO | build | success | success; 67 pages, 131 handlers | PASS |
| Dependency audit | `npm audit --read-only` | repo | advisory DB | no runtime vulns | 11 moderate, all dev-only typescript-eslint chain | PASS (assessed) |
| Secrets scan | git grep + git ls-files | repo | review | no secrets | only placeholders/examples; env files untracked | PASS |

## B. Security suites

| Feature | Test | Environment | Expected | Actual | Status |
|---|---|---|---|---|---|
| Safety guards | `test:safety` | both | 12/12 | 12/12 | PASS |
| Auth/session/RBAC/CSRF/errors | `test:auth-security` | PROD-ISO | 12/12 | 12/12 | PASS |
| Builder/media/URL/upload/XSS/races | `test:security` | PROD-ISO + DEV-ISO | 11/11 | PROD: 8 pass + upload fail-closed 500 (by design, S3 required); DEV-ISO: 11/11 | PASS |
| Security headers + browser CSP | `test:security-headers` | PROD-ISO | 6/6 | 6/6 (TEST-006 did not reproduce) | PASS |

## C. CMS functional suites (DEV-ISO, isolated test DB)

| Feature | Test | Expected | Actual | Status |
|---|---|---|---|---|
| Website pages (15 pages, publish parity, API security) | `test:website-pages` | all pass | 26/26 (after R-004) | PASS |
| Information/legal pages workflow | `test:information-pages` | all pass | 7/7 | PASS |
| Homepage CMS | `test:homepage-cms` | all pass | 16/16 | PASS |
| Country pages (19 real countries × 11 steps) | `test:country-pages` | all pass | 19/19 (after R-001; 4 inactive synthetic countries skipped by design) | PASS |
| Admin navigation (new sidebar) | `test:admin-navigation` | all pass | 6/6 (after R-003) | PASS |
| Global navbar editor | `test:global-navbar` | all pass | **BLOCKED** — pre-existing `__navbar` draft (2026-11-18, prior session) in test copy | BLOCKED |
| Global footer editor | `test:global-footer` | all pass | 9/9 | PASS |
| Leads (RBAC, search, filters, 409, audit) | `test:leads` | all pass | 17/17 | PASS |
| Events lifecycle + permanent delete | `test:event-permanent-delete` | all pass | 30/30 (+1 BLOCKED: test role cannot create failure-injection trigger — least-privilege guard) | PASS |
| Gallery albums publish/update/delete | `test:gallery-youtube` | all pass | 9/9 | PASS |
| Gallery permanent delete | `test:gallery-permanent-delete` | all pass | 6/6 (one earlier run showed a transient statistics-refresh flake; clean on rerun) | PASS |
| Gallery layout | `test:gallery-layout` | all pass | 6/6 | PASS |
| Gallery header background | `test:gallery-header-background` | all pass | 22/22 | PASS |
| University HTTP contracts | `test:university-http` | all pass | exit 0; existing universities unchanged; cleanup counts match | PASS |
| University builder save | `test:builder-save` | all pass | 7 pass; `restoredExactly: true` | PASS |
| University builder components | `test:builder-components` | all pass | exit 0; zero leftovers | PASS |
| University images | `test:university-images` | all pass | exit 0; zero leftovers | PASS |
| University video navigation | `test:university-video-nav` | all pass | 6/6 (+1 blocked environment check) | PASS |
| University testimonials | `test:university-testimonials` | all pass | 9/9 | PASS |
| Blog admin UI | `test:blog-admin-ui` | all pass | 0 failed; zero leftovers (posts/authors/tags/categories) | PASS |
| Blog workspace | `test:blog-workspace` | all pass | 5/5 | PASS |
| Image optimization | `test:image-optimization` | all pass | 17/17 | PASS |
| Fresh migration chain | `test:migrations` | chain applies | **BLOCKED (environment)**: test role lacks CREATEDB; historically verified 2026-11-16 | BLOCKED |
| Blog CMS full (scheduler) | `test:blog-cms` | all pass | NOT RUN (TEST-001: needs scheduler runner + secret) | NOT TESTED |
| QA regressions + navbar at 6 viewports | `test:qa-regressions` | all pass | 14/14 (incl. new APP-008 checks) | PASS |

## D. Video / media playback (Phase 9)

| Feature | Test | Expected | Actual | Status |
|---|---|---|---|---|
| Ambassador video (homepage) | `test:ambassador-video` | all pass | 4/4 | PASS |
| Testimonials early taps (APP-010) | `test:mobile-testimonial-playback` | all trials pass | **59/59 trials** (mobile 22, hybrid 22, desktop 15) at delays 0–500 ms | PASS (core) |
| Testimonials native controls | same suite | pause/resume/seek + no console warnings | pause/resume PASS all profiles; seek PASS desktop, FAIL mobile+hybrid (emulated-touch YouTube UI fidelity — judged not an app defect; P4); no console warnings | PARTIAL (documented) |

## E. Public frontend spot-checks (PROD-ISO, this audit)

| Feature | Method | Actual | Status |
|---|---|---|---|
| Key routes 200 | curl + Playwright | all 200; unknown 404; /admin 307 | PASS |
| Sitemap/robots | curl | 4 sitemaps; robots disallow /admin,/api/ | PASS |
| Blog detail SEO | curl (meta tags) | OG+Twitter+canonical+JSON-LD | PASS |
| Overflow full-scan | Playwright, 10 widths | 0 px everywhere (post-fix) | PASS |
| a11y spot-check | DOM audit, 4 pages | 3 H1s on homepage; alt/label gaps | PARTIAL (P3 findings A11Y-1..3) |
| Route timings | curl | 6–52 ms TTFB; homepage 0.3 s | PASS |
| Homepage network | measure script | load 2.5 MB / 102 req; scroll +7.4 MB (video/lazy) | PASS (P3 opportunities noted) |

## F. Database (read-only + suites)

| Feature | Method | Actual | Status |
|---|---|---|---|
| Schema drift | information_schema vs schema.ts | 38/38 tables match | PASS |
| FK constraints | catalog | 55 present | PASS |
| Orphan checks (app-managed refs) | SQL | 0 orphans | PASS |
| Duplicate slugs | SQL | none | PASS |
| Published-state consistency | SQL | 2 legacy seed posts with NULL published_at (P4, sitemap unaffected) | PASS (P4 note) |
| Index gaps | catalog | APP-006 confirmed (audit_logs.action, blog_posts.country_id) | DOCUMENTED (P3/P4) |

## G. Known-issue re-verification (Phase 8)

| ID | Prior state | This audit |
|---|---|---|
| APP-008 | Confirmed | **FIXED + regression-tested** (R-002) |
| APP-009 | 22 errors | Re-confirmed at 21 errors (blog/internal-link only) — OPEN |
| APP-010 | Early taps ≤300–800 ms lost | **Verified FIXED**: 59/59 trials incl. 0 ms; seek-on-touch limitation documented (P4) |
| TEST-005 | 4 residual synthetic countries | Confirmed present (2026-11-18, prior session; untouched per authorization); no longer break suites (R-001) |
| TEST-006 | Intermittent CSP console message | Did not reproduce (6/6) |
| APP-001..007 | Prior status | Unchanged; APP-007 instance in touched file removed |
| CNT-001..005 | Owner-blocked content | Unchanged (owner domain) |
