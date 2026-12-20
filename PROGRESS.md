# PROGRESS.md — progress status

> **Canonical progress record:** [work/production-readiness/PROGRESS.md](work/production-readiness/PROGRESS.md)
> (maintained per `CLAUDE.md` §7 — session log + per-task status with evidence paths).
> This file is the top-level pointer; it does not duplicate the log.

## Latest reported status (from `work/production-readiness/PROGRESS.md` + `CLAUDE.md` §9, snapshot 2026-11-14; later blog-CMS sessions 2026-11-17 recorded in the canonical file)

Status values: OPEN · IN PROGRESS · PASS · FAIL · PARTIAL · BLOCKED · NOT TESTED.
All entries below are **historical reported results of their snapshot**, not freshly verified.

| Task | Status | Evidence | Remaining |
|---|---|---|---|
| T1 Homepage performance / mobile hydration | PARTIAL | `perf/T1-ab-summary.json` — early taps 1/4 → 4/4 at 4× CPU; long tasks −75–80% | Menu waits for hydration (~10 s at 4×); ~11 MB SVG images; duplicate catalogue fetches |
| T2 Public security headers | PASS (local) · HTTPS BLOCKED | `test:security-headers` 6/6 prod build; cookie `Secure; HttpOnly; SameSite=lax` | HSTS/HTTPS only on the real host |
| T3 Fresh migrations | PASS | `npm run test:migrations` (`work/production-readiness/fresh-migrations-results.json`) | Run `db:migrate` on staging first; backups (T7) |
| T4 Static content accuracy | PARTIAL (code done) · content BLOCKED | `work/production-readiness/STATIC_CONTENT_REMAINING.md` §C | Owner-provided copy, brochures, videos, images |
| T5 Keyboard-test universities | Investigated · cleanup BLOCKED on approval | `work/production-readiness/TEST_UNIVERSITY_RECORDS.md` | Administrator decision |
| T6 Leads / email | PASS locally · real delivery BLOCKED | leads 15/15, notifications 7/7 (mock SMTP), auth 12/12 | SMTP provider + approved recipient |
| T7 Production config / ops | BLOCKED (infrastructure) | `work/production-readiness/PRODUCTION_CONFIG_TEMPLATE.md` | SMTP, S3, DB roles/TLS, backups, monitoring, HTTPS host |
| T8 ESLint | PASS | 0 errors / 34 classified warnings | — |
| T9 Regression | PASS on final source | `work/production-readiness/FINAL_PRODUCTION_AUDIT.md` | — |
| T10 Final report | Done | `work/production-readiness/FINAL_PRODUCTION_AUDIT_RESULTS.json` | Next: fresh independent Codex audit |
| Testimonials mobile first-tap (2026-11-22) | PASS isolated + localhost:3000 (emulated Chromium) · physical device NOT TESTED | `work/mobile-playback-investigation/FINAL_VERIFICATION.md`, `LOCALHOST_3000_VERIFICATION.md`; 6/6 on :3210 and :3000 | Real phone check; residual ~0.3 s tap window, hybrids/desktop unchanged (KNOWN_ISSUES APP-010) |
| Blog CMS sessions (2026-11-16/17) | PASS (isolated test env) | permanent deletion 18/18, admin UI 7/7, workspace 5/5, browser 5/5, Blog CMS 16/16; deletion-marker fail-closed 5/5 | See canonical log tail |

## Classification

- **Implemented** (verified in source, see [CMS_WORKFLOW.md](CMS_WORKFLOW.md)): homepage/navbar/footer/site-pages CMS, countries, universities builder, country posts, blog CMS, events, gallery, media, leads, audit logging, RBAC.
- **Developer-tested** (last runs PASS in isolated test env): T1–T10 suites, blog suites.
- **Independently verified**: the 2026-11-13/14 Codex QA rounds (`work/production-readiness/QA_FIX_SUMMARY.md`, `QA_BEFORE_AFTER.md`); results are snapshot-specific.
- **Pending verification**: anything after the last recorded session; rerun per [TESTING_MAP.md](TESTING_MAP.md).
- **Blocked**: production infrastructure (SMTP, S3, HTTPS host, backups, monitoring), owner-provided content, test-university cleanup approval.
- **NOT production-ready** while the blocked items above remain (per `CLAUDE.md` §8/§9).

## Next recommended action

Fresh isolated independent Codex audit; then merge the Collections Overview work from
`StudyPalaceHub-collections-work` (it changed `lib/cms/homepage/content.ts`,
`scripts/test-website-pages.mjs`, `package.json` — merge by hand) and re-run its tests.

## MBBS Country Page SEO (Blog parity, 13 country pages) — 2026-12-20 — PARTIAL
- Implemented in the Country Page editor (earlier Country Post integration and migration 0017 removed; those files are back to HEAD). No migration.
- PASS: tsc; eslint 0 errors/48 warnings (none new); `next build` (isolated dist dir, DB unreachable); graph:check; `node --import tsx scripts/test-country-page-seo.mts` 11/11; Country Page panel render check; Blog before/after equivalence identical; test:cms-posts 10/10, test:university-builder 25/25, test:search-keywords, test:content-accuracy 7/7.
- BLOCKED (no isolated local test DB: .env.test absent, local postgres credentials unknown, only DATABASE_URL is Neon): DB draft/publish/reload, per-country independence, snapshot query on real data, HTTP metadata/JSON-LD/sitemap, browser CMS checks, test:country-pages, test:blog-cms/browser.
- Next: provision .env.test (`npm run test:db:setup`), then `npm run test:country-pages` and a browser pass on the 13 pages.
