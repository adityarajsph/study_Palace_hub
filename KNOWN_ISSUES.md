# KNOWN_ISSUES.md — verified and suspected known issues

Generated 2026-11-18. Sources: `architecture.md` §11 (verified 2026-11-14),
`work/production-readiness/PROGRESS.md`, `CLAUDE.md` §4 baseline, `graph/repo-graph.md`.
**Historical QA reports are evidence about their snapshot, not proof of current behavior** —
re-verify against current source before acting. Suspected issues are not silently promoted
to confirmed.

Severity: P1 critical · P2 major · P3 minor · P4 cosmetic/optional.

## A. Application bugs / defects

| ID | Module | Affected file/page | Description | Sev | Status | Evidence | Required action | Owner |
|---|---|---|---|---|---|---|---|---|
| APP-001 | Homepage perf | `components/homepage/*`, Navbar | Mobile menu unusable ~10 s at 4× CPU throttle (hydration wait); improved (early taps 4/4) but not fully fixed | P2 | Confirmed (measured) | `work/production-readiness/perf/T1-ab-summary.json` | Server Component conversion / asset reduction / shared loader | Implementation agent |
| APP-002 | Homepage perf | `public/` SVGs | ~11 MB SVG images loaded at startup; duplicate catalogue fetches | P2 | Confirmed (measured) | `perf/T1-network-final.json`, `PROGRESS.md` T1 | Asset re-export, shared loader | Implementation agent |
| APP-003 | Dependency graph | `components/ui/NavDropdown.tsx` ⇄ `Navbar.tsx`; `homepage/GloballyRecognizedUniversities.tsx` ⇄ `univCard.tsx` | 2 import cycles (tolerated, reported by graph) | P3 | Confirmed | `graph/repo-graph.md` §Import cycles | Break cycles opportunistically | Implementation agent |
| APP-004 | Graph hygiene | `scripts/test-latest-blogs-validation.mjs:17` | Unresolved import `./lib/cms/homepage/content.ts` | P3 | Confirmed | `graph/repo-graph.md` §Unresolved imports | Fix path or remove script | Implementation agent |
| APP-005 | Assets | dashboard clients, `ui/PageBanner.tsx`, `lib/cms/blogs/rich-text.ts` | 8 missing local asset path strings (placeholder defaults, e.g. `/bd-doctor.jpg`) | P4 | Confirmed | `graph/repo-graph.md` §Missing local assets | Replace or tolerate (call sites override) | Implementation agent |
| APP-006 | CMS | `drizzle` schema | No index on `cms_audit_logs.action` — deletion-marker lookups do a full scan; fine at test scale, unmeasured in production | P3 | Confirmed (test scale) · suspected (prod scale) | `work/production-readiness/PROGRESS.md` 2026-11-17 | Partial index requires owner approval (schema change) | Owner + agent |
| APP-007 | Stale CSS | various components | Invalid Tailwind utilities (`h-[60]`, `sm:75`, `insert-0`, dynamic `h-${size}`) silently do nothing | P4 | Confirmed 2026-11-14 | `architecture.md` §11 | Clean up in touched files only | Implementation agent |
| APP-008 | Homepage layout | `components/homepage/MBBSAbroad.tsx:120` (MBBS Abroad cards, `md:w-92`), `/` at 1024 px | Page scrolls horizontally by 20 px at 1024 px desktop width (the cards end at x=1044). Not observed at 1440/1920 or mobile widths. Unrelated to the Testimonials carousel | P3 | Confirmed 2026-11-22 (isolated :3210 and owner :3000) | `work/mobile-playback-overflow-1024.mjs`; `work/mobile-playback-investigation/final-verify/verify-carousel.json` | Fix card width/overflow at the `md` breakpoint (not yet authorized) | Implementation agent |
| APP-009 | Code quality (ESLint) | `app/api/admin/internal-link-search/route.ts` (4), `components/blog-details/RichContentInline.tsx` (2), `RichContentRenderer.tsx` (2), `components/cms/records/blog/InternalLinkPickerModal.tsx` (2), `InternalLinkSearchInput.tsx` (4), `RichTextEditorV2.tsx` (3), `lib/cms/blogs/rich-text-json.ts` (4), `scripts/test-latest-blogs-validation.mjs` (1) | 22 ESLint errors in blog / internal-link files: `no-explicit-any` ×11, `react-hooks/error-boundaries` ×4, `react-hooks/set-state-in-effect` ×3, `react/no-unescaped-entities` ×2, `prefer-const` ×1, `@next/next/no-assign-module-variable` ×1. Supersedes the "0 errors" T8 snapshot for current source. Note: `npm run lint` additionally scans ad-hoc build dirs (`.next-*` other than `.next`/`.next-test`), inflating counts | P3 | Confirmed 2026-11-22 (`npx eslint . --ignore-pattern ".next-*/**"`: 22 errors / 52 warnings) | this row | Fix in the blog module; add `.next-*/**` to `eslint.config.mjs` ignores (needs approval) | Implementation agent |
| APP-010 | Video playback (YouTube in carousels) | `components/ui/threeDCarousel.tsx` (Testimonials) | Chromium ignores the first input on a cross-origin YouTube iframe for a short time after the iframe moves. Touch devices (instant switch since 2026-11-22): a tap ≤300 ms after navigation is lost, ≥400 ms works. Fine-pointer desktop (450 ms animation, unchanged): a click ≤800 ms after Next is lost, ≥1000 ms works. Touch-screen laptops whose primary pointer is fine keep the animation, so a touch tap there behaves like desktop (simulated) | P3 | Confirmed in emulated Chromium on :3000, 2026-11-22; physical devices not tested | `work/mobile-playback-investigation/LOCALHOST_3000_VERIFICATION.md` | Owner decision: accept, or extend instant switching to `(any-pointer: coarse)` / all pointers | Owner + agent |
| APP-ROOT-1 | Root URLs | 13 country ↔ country-post pairs (`mbbs-in-*`) | Shared slugs: these 26 records have no `/{slug}` page and stay on their old URLs until an administrator gives one record of each pair a unique slug | P3 | Confirmed (read-only audit) | `work/root-slug-migration/ROUTE_INVENTORY.md` | Owner decision per pair | Owner |
| APP-ROOT-2 | Tests | `test-security-regression.mjs`, `test-university-http.mjs`, `test-event-permanent-delete.mjs` | Assert old nested URLs return 200 / appear in the sitemap; they now 308 to `/{slug}` by design | P3 | Confirmed | `work/root-slug-migration/MIGRATION_REPORT.md` §4 | Update tests (owner/QA approval) | Owner + QA |

## B. Test limitations / failures (current suites PASS on last run; limitations below)

| ID | Module | Description | Sev | Status | Evidence |
|---|---|---|---|---|---|
| TEST-001 | Blog CMS | `test:blog-cms` requires the scheduler-enabled runner (:3201, `work/run-blog-cms-with-scheduler.mjs`) — fails without a matching `BLOG_SCHEDULER_SECRET` | P3 | Confirmed | `TESTING_MAP.md` §limitations |
| TEST-002 | Blog deletion marker | HTTP fail-closed paths (article/listing/sitemap on marker read failure) have no automated HTTP fault test — covered by function-level checks + code review | P3 | Confirmed | `PROGRESS.md` 2026-11-17 |
| TEST-003 | Baselines | `test:homepage-baseline` / navbar baseline fail on intentional visual changes until re-captured | P4 | Confirmed | `TESTING_MAP.md` |
| TEST-005 | Country posts | `test:country-posts` fails overall (19/19 real countries pass) because 4 residual synthetic countries ("ZZ Test Country (edited)" ×3, "CSRF"; created 2026-11-18) remain in `studypalace_test`. Not removed: not created by the 2026-11-22 session | P3 | Confirmed 2026-11-22 | `work/mobile-playback-residual-countries.mjs` |
| TEST-006 | Security headers | Check 2a can fail when YouTube's own in-frame report-only CSP messages reach the console listener (`/`@390); site policy not violated. 1 of 3 runs on 2026-11-22 | P4 | Confirmed (intermittent) | `work/mobile-playback-investigation/final-verify/logs/security-headers-run*.{log,json}` |
| TEST-004 | Unmanaged scripts | `scripts/test-latest-blogs-fix.mjs` / `-validation.mjs` hit the dev DB directly, no guards, not npm scripts | P3 | Confirmed | `TESTING_MAP.md` limitation 9 |

## C. Missing content (owner-provided; BLOCKED)

| ID | Module | Description | Sev | Status |
|---|---|---|---|---|
| CNT-001 | Static content | Lorem ipsum, dummy brochure links (`fileUrl: "#"` — re-verify, T4 may have fixed), dead Figma images, missing authentic gallery video URLs | P2 | BLOCKED on owner content — list: `work/production-readiness/STATIC_CONTENT_REMAINING.md` §C |
| CNT-002 | University facts | Source-backed human review of all university facts still required; zero-flag audits don't prove accuracy | P2 | BLOCKED (human review) |
| CNT-003 | Policies | Privacy/Refund/Social Awareness show "being prepared" notice until admin publishes real wording | P3 | BLOCKED on owner wording |
| CNT-004 | Web Stories | Hardcoded 7-item placeholder; no CMS module | P3 | OPEN (feature gap, not a bug) |
| CNT-005 | Test universities | Two keyboard-test university records published in dev DB; cleanup awaits administrator approval — **do not delete without authorization** | P3 | BLOCKED on approval — `work/production-readiness/TEST_UNIVERSITY_RECORDS.md` |

## D. Infrastructure requirements (BLOCKED — owner)

| ID | Area | Description |
|---|---|---|
| INF-001 | Email | Real SMTP provider + approved recipients never verified; leads classified `not_configured` until then |
| INF-002 | Media storage | Production S3-compatible storage config + permissions + upload limits unverified |
| INF-003 | HTTPS | Security headers PASS locally; HSTS/`upgrade-insecure-requests` only verifiable on the real HTTPS host |
| INF-004 | Scheduler | No production cron for `/api/internal/blog-scheduler`, `event-scheduler`, `lead-notifications` |
| INF-005 | DB ops | Least-privilege credentials, TLS, backup schedule + restore test, monitoring/alerting — all owner-side |
| INF-006 | Deploy | Deployment + rollback plan unverified (`work/DEPLOYMENT_ARCHITECTURE.md`, `NGINX_CONFIGURATION.md` exist as docs) |

## E. Production configuration gaps

| ID | Area | Description |
|---|---|---|
| CFG-001 | Env/secrets | Production env checklist with placeholders: `work/production-readiness/PRODUCTION_CONFIG_TEMPLATE.md` (no values documented anywhere in docs) |
| CFG-002 | RBAC admin | No admin user/role management UI; role grants seeded directly in DB — operational risk when staff changes |
| CFG-003 | Blog templates API | `/api/admin/blog-templates*` has no frontend caller (orphaned/awaiting UI) — verify intended |
| CFG-004 | Migrations | Fresh-install chain PASS (`test:migrations`); staging must run `npm run db:migrate` before production |

## F. Optional improvements

- ORP-001: 21 orphan files + 52 unreferenced public assets (candidates — verify before deleting; `graph/repo-graph.md`).
- ORP-002: 62→34 classified ESLint warnings; classify the remainder.
- ORP-003: custom error boundary (blog fail-closed 500 uses Next's default page).
- ORP-004: audit-log retention policy (must exclude `blog.permanently_deleted` markers).
