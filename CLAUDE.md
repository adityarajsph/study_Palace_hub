@AGENTS.md
@AGENTS.md

# StudyPalaceHub — Project Instructions and Production Readiness

## 1. Project context

- Project: StudyPalaceHub, a single-organization MBBS-abroad education consultancy website and Admin CMS.
- Original Windows workspace: `C:\Users\hkhar\OFFICE\StudyPalaceHub`.
- Stack: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, PostgreSQL, Drizzle ORM.
- Existing CMS modules include Homepage, Country Pages, Country Posts, University Page Builder, Global Navbar, Global Footer, Media Library, Leads, and other website-page editors. Verify the current implementation rather than assuming every module is complete.
- Claude is the implementation agent. Codex is the independent QA agent unless the user explicitly assigns Codex an implementation task.
- Current priority: production hardening and regression verification, not adding unrelated features.

## 2. Mandatory instructions for every session

1. Read `AGENTS.md`, this file, relevant `AGENT_CONTEXT.md` files, the current decision log and relevant architecture notes before changing code. Follow the repository's conventions and verify that documentation matches the current code.
2. Read the production-readiness reports listed below and the progress checklist. Resume the first unresolved item relevant to the user's task; do not repeat completed work or overwrite newer changes.
3. Treat the current code and freshly executed tests as the authority for behavior. Historical reports are evidence about their snapshots, not proof of current behavior.
4. Inspect current files and concurrent agent activity before editing. Keep changes narrowly scoped. If another agent is editing the same files, isolate the implementation or report the conflict; never overwrite their work.
5. Preserve existing public website designs, section order, styling, animations, responsiveness, working links, CMS workflows, saved data and access controls unless a specific behavior must change to fix a verified defect.
6. Do not rebuild a working module, add unnecessary dependencies, fabricate business content, invent URLs or credentials, or delete genuine records.
7. Keep public content, draft content, and global component publication independent. Preserve existing IDs, versions, media references, roles and permissions.
8. Never disable validation, bypass authorization, hide an actual error, or weaken a test to obtain a passing result.
9. Do not declare the project production-ready solely because TypeScript, lint or build succeeds. Report actual tested results and remaining deployment, security and content blockers.
10. If the user assigns a narrowly scoped task, do that task only. This file is a persistent backlog and safety guide, not permission to silently edit unrelated modules.

## 3. Required QA evidence

Read all applicable files in these locations (discover the actual files present; do not invent missing reports):

### Independent Codex audit — read-only

`C:\Users\hkhar\OFFICE\StudyPalaceHub-QA\work\qa-audit\`

- `EXECUTIVE_SUMMARY.md`
- `FINAL_QA_REPORT.md`
- `TEST_RESULTS.json`
- `STATIC_CONTENT_AUDIT.md`
- `API_TEST_RESULTS.md`
- Any additional frontend, database, security, responsive, performance or university content reports and failure artifacts.

### Independent Leads QA — read-only

`C:\Users\hkhar\OFFICE\StudyPalaceHub-QA-leads\work\qa-audit\`

- `LEADS_END_TO_END_TEST.md`, if present, and associated test outputs.

### Current project's remediation evidence

Inspect `work/production-readiness/` and other existing `work/` reports, including:

- `QA_FIX_SUMMARY.md`
- `QA_BEFORE_AFTER.md`
- `UNIVERSITY_CONTENT_FIX_REPORT.md`
- `STATIC_CONTENT_REMAINING.md`
- `SECURITY_VERIFICATION.md`
- `PRODUCTION_READINESS_CHECKLIST.md`
- `FINAL_TEST_RESULTS.json`
- `logs/prod-timing.json` (locate under the relevant report directory)
- `work/collections-overview-verification.md`, if present.

Do not overwrite Codex's independent reports or modify either QA copy or its database. If a report is absent, note that limitation and consult the available evidence.

## 4. Last reported baseline — verify against current source

The latest supplied QA fix summary (work dated 2026-11-14) reports the following. These are historical reported results, not freshly verified by this file.

| Area | Last reported result | Required follow-up |
|---|---|---|
| University shared Samara facts | Known issue reduced from 99/101 active pages to 0/102 flagged; cleanup tests 9/9 | Preserve fix; verify current routes; factual accuracy still needs source-backed human review |
| Homepage draft/publish/unpublish | 15/15 twice; server-provided initial country catalogue resolved unstable first-paint/settled output | Regression test; preserve behavior |
| Broken university links | Two nonexistent slugs changed to directory links; audit 155 links, 0 broken | Preserve valid navigation; rerun link audit |
| Mobile Navbar | Home available after React commit; test fixed, product interactivity delay persists | OPEN: improve hydration/interactions |
| Main Page editor | 11/11 | Regression test |
| Dependency graph | `npm run graph` and `npm run graph:check` work | Preserve generator and verify |
| ESLint | 0 errors, 62 warnings | OPEN: classify and safely address meaningful warnings |
| Gallery videos | 14 unrelated placeholder video URLs removed; safe unavailable state | BLOCKED on authentic URLs unless already supplied |
| Authentication/security | Auth 12/12, security 11/11 | Reverify; public hardening and real HTTPS checks remain |
| Country Page workflows | Earlier independent QA 19/19 | Rerun current implementation; discover actual records dynamically |
| Country Post workflows | Earlier independent QA 19/19 | Rerun current implementation |
| Global Footer | Earlier independent QA 8/8 | Rerun current implementation |
| Global Navbar | Latest report 10/10 | Rerun current implementation |
| Contact Us → Leads | Independent browser test returned 201; one matching database row and CMS detail; unauthorized API returned 401 | Reverify current source; broader regression and actual email delivery not established |
| Fresh database migrations | Earlier QA found migration 0004 requires `cms_pages` on empty DB; schema push used as workaround | OPEN: test migration chain, not just ledger or schema push |
| Collections Overview | Editable shared-event integration requested | UNVERIFIED: inspect implementation and current tests |
| Public hardening headers | Missing in latest report | OPEN |
| Published keyboard-test universities | Two reported | OPEN: investigate only; no deletion/archive without permission |
| Static business content | Lorem ipsum, missing destinations, dummy brochures, dead Figma images, missing authentic videos | OPEN/BLOCKED depending on available approved content |
| Production infrastructure | Email, media storage, deployment, backup/restore, monitoring require verification | OPEN/BLOCKED |

A zero-flag content audit does not establish that every university fact is accurate. A passing test after hydration does not establish that the navigation responds immediately to visitors.

## 5. Production hardening tasks

### TASK 1 — Homepage performance and mobile hydration

The report identified a remaining production UX issue: mobile Navbar clicks are ignored for approximately 1.5–2.5 seconds after first visible render without throttling, and approximately 20 seconds under 4× CPU throttling. The automated test now waits for React commit, but the user-facing delay was not fixed. A previous Suspense boundary experiment did not measurably help and was not retained.

- [ ] Reproduce and measure the issue using a production build; record cold/warm conditions, viewport, throttling, initial visible render and actual menu interaction readiness.
- [ ] Inspect the homepage client bundle, Server/Client Component boundaries, heavy carousels and video initialization, image loading, React effects and rerenders.
- [ ] Reduce initial client JavaScript and hydrate interactive elements efficiently. Move suitable presentation into Server Components; split or defer below-fold interactive code where appropriate. Preserve SEO/server-rendered content and design.
- [ ] Prioritize Navbar interaction readiness and test taps before and during hydration rather than merely increasing timeouts or waiting for commit.
- [ ] Preserve all existing homepage components (latest report describes 19), original styles, animations, saved CMS values, preview, drafts, publication and fallback behavior.
- [ ] Compare before/after measurements under equivalent conditions, including mobile interaction and layout stability; report remaining limitations.

Acceptance: navigation is reliably usable promptly on mobile, no ignored early interactions in the tested scenario, a measured improvement is documented, and homepage regressions pass. Do not invent performance scores or arbitrary benchmarks; record actual results.

### TASK 2 — Public website security headers

- [ ] Audit existing Next.js header configuration, public/admin route response headers, proxy/deployment behavior and existing security protections.
- [ ] Implement appropriate Content-Security-Policy, X-Content-Type-Options, Referrer-Policy, Permissions-Policy and frame protection. Scope CSP carefully; use approved sources and avoid unnecessarily broad allowances.
- [ ] Verify HSTS only in the appropriate HTTPS production environment; avoid blindly enabling preload or subdomain inclusion. Verify Secure, HttpOnly and SameSite cookie behavior under the intended deployment configuration.
- [ ] Ensure approved YouTube embeds, image sources, forms, global Navbar/Footer and authenticated previews continue to function. Consider staged CSP report-only validation when necessary and distinguish report-only from enforced protection.
- [ ] Test actual response headers and browser behavior on public and admin routes; verify no regression in authentication, RBAC or CSRF protections.

Acceptance: appropriate headers are enforced and verified for their intended environment; any HTTPS or external deployment checks that cannot be performed are explicitly BLOCKED.

### TASK 3 — Fresh database migrations and upgrade compatibility

Earlier Leads QA: migration `0004` failed on an empty PostgreSQL database because `cms_pages` was expected to exist. The isolated QA used `drizzle-kit push` to prepare a schema. A subsequent audit found an existing ledger with migrations 0000–0009; that does not prove the fresh-install chain works.

- [ ] Create a dedicated completely empty isolated PostgreSQL database and verify its connection identity.
- [ ] Execute the project's real migration workflow from the beginning; do not use `drizzle-kit push`, manual pre-creation of missing tables or a cloned ledger as a substitute for this verification.
- [ ] If a migration fails, capture the exact migration, SQL error, dependency and expected schema. Inspect existing migration history and bootstrap assumptions.
- [ ] Design a compatible correction that preserves already-applied migration history and checksums on existing environments. Do not blindly edit/replay historical migrations or reset a database. If a separate documented baseline is needed, verify both the clean-install procedure and existing-database upgrade path.
- [ ] Separately test an upgrade from a representative existing database in isolation. Verify constraints, indexes, foreign keys, CMS tables, migration ledger and essential application operations.

Acceptance: a documented fresh installation and an existing-database upgrade both succeed with reproducible commands and no data loss. If an unsafe migration-history decision needs approval, leave it BLOCKED and explain.

### TASK 4 — Remaining static content and public accuracy

Read `STATIC_CONTENT_REMAINING.md` and the independent audit before making changes.

- [ ] Inventory public lorem ipsum, dummy brochure/download links, dead Figma assets, missing CTA destinations, missing authentic gallery video URLs and remaining hardcoded business content.
- [ ] Separate intentional styles/configuration/legacy fallbacks from content expected to be CMS-editable. Add missing controls only where needed within the authorized scope.
- [ ] Reuse existing verified source values where available. Never fabricate university facts, tuition, accreditations, testimonials, addresses, contact details, images, video URLs, legal terms or business promises.
- [ ] Keep 16 standard university component types and their designs. Suppress unsupported factual content rather than restoring misleading shared Samara defaults. Preserve existing drafts, versions and review safeguards.
- [ ] Handle empty images, links and videos safely: no empty image src, dummy `#` destination, unsafe iframe, broken anchor or editor-only placeholder on public pages. Do not silently overwrite administrator-authored content.
- [ ] Record every missing approved text, asset or destination requiring administrator input, with route, component, source file and field.

Acceptance: no known misleading shared facts reintroduced; incomplete content is handled safely; remaining owner-provided content is explicitly listed. Human factual review remains required where source verification is unavailable.

### TASK 5 — Investigate published keyboard-test university records

- [ ] Identify the two reported records from `UNIVERSITY_CONTENT_FIX_REPORT.md` and current read-only database inspection.
- [ ] Record their names, IDs, slugs, creation timestamps, publication status, linked CMS data and evidence they are test fixtures.
- [ ] Report the recommended cleanup and its effect on routes/relationships. Do not delete, archive, unpublish or modify these records without explicit administrator authorization.
- [ ] Confirm genuine university data remains unaffected; redact personal or sensitive details from reports where unnecessary.

Acceptance: identification and recommended action documented; cleanup remains pending approval if not authorized.

### TASK 6 — Leads and email verification

The previous isolated Contact Us test reported HTTP 201, exactly one matching lead row, search and detail display in the authenticated CMS, and HTTP 401 for anonymous API access. Real email was `not_configured`. Verify current implementation rather than assuming these results persist.

- [ ] Test Contact Us, application submissions and other implemented enquiry forms through actual browser workflows. Preserve existing application fields and lead-source tracking.
- [ ] Verify PostgreSQL persistence, exactly-one lead for a submission, correct CMS list/details/search/filter, valid status changes, and relevant validation/error handling.
- [ ] Test duplicate submission protection, bounded rate limiting, anonymous and insufficient-permission access rejection, CSRF and private lead data handling.
- [ ] Verify email outbox/queue, processing, success/failure status and safe retries using an isolated mock/local email service. Lead storage must not depend on immediate delivery; retries must not create duplicates or mislabel queued messages as delivered.
- [ ] Do not send real test emails to unapproved recipients; do not print credentials. Actual recipient and provider configuration require administrator input if missing. Report real delivery as BLOCKED/NOT CONFIGURED until demonstrated.
- [ ] Verify all enquiry/application CTAs lead to the appropriate existing form without breaking login or replacing an actual Submit Application handler with a redirect.

Acceptance: contact/application flows and protected CMS retrieval pass; mock notification behavior is verified; live email delivery is separately classified.

### TASK 7 — Production configuration and operations

- [ ] Audit required environment variables and validate configuration without exposing secret values. Document which are development/test vs production only.
- [ ] Verify least-privilege PostgreSQL credentials, connection security, migration execution policy, backup schedule and a separate test restoration.
- [ ] Verify production S3-compatible media storage, permissions, upload limits, correct media URLs, error handling and environment-specific storage isolation.
- [ ] Verify email provider/recipient configuration, notification reliability, structured logging, monitoring, health checks, error reporting, deployment and rollback plan.
- [ ] Confirm admin authentication/session revocation, role enforcement, secure cookies, rate limiting, CSRF and access to sensitive leads independently of UI visibility.
- [ ] Prepare a production configuration checklist with placeholders only (no real credentials). Do not rotate secrets, overwrite live settings, send real emails or deploy without authorization.

Acceptance: every operational requirement is either verified with evidence or explicitly blocked by missing infrastructure/approval.

### TASK 8 — ESLint and code quality

Latest report: 0 errors / 62 warnings. It classified 31 unused imports/variables, 19 `@next/next/no-img-element`, 11 `no-location-assign-relative-destination`, and other remaining warning(s) as reported. Recount from actual current output rather than relying on historical arithmetic.

- [ ] Review current warning output and prioritize functional bugs, hooks, security, accessibility and performance issues.
- [ ] Remove safely identifiable unused imports/variables where in scope. Review image and navigation warnings in context; do not blindly replace intentional behavior or change layout/remote-host requirements.
- [ ] Avoid large unrelated refactors and blanket lint suppressions. Retain meaningful architecture/security comments; remove only obsolete or redundant comments in files directly touched.
- [ ] Report current error/warning counts and explain intentionally retained warnings.

Acceptance: no lint errors; genuine defects fixed; remaining warnings classified and justified. Zero warnings alone is not a production-readiness criterion.

### TASK 9 — Complete regression verification

Discover actual scripts in `package.json`; do not assume historical commands still exist. Use isolated guarded testing, current source and actual browser/API/database evidence. At minimum cover:

| Area | Required verification |
|---|---|
| Build/tooling | TypeScript, ESLint, production build, `npm run graph:check`, migration verification |
| Homepage | Original layout, CMS editor, draft/preview/publish/unpublish, stable fallback, performance, Hero Search Bar, Ambassador/Testimonial/Freshers video handling |
| Global components | Navbar and Footer independent draft/publish, working links, mobile navigation, no duplicate global render, Footer editor scrolling |
| Collections | Overview banner and shared upcoming/previous events editable where implemented, safe CRUD, shared publication behavior, no duplicate events or unintended deletion |
| Countries | Dynamically discover and test all country landing pages and country post workflows; preserve university relationships |
| Universities | All active public URLs, content accuracy audit, 16 standard types, editor/preview, empty/missing image handling, visibility/order, template independence, save/reload/publish/unpublish, concurrency, content review |
| Leads | Actual browser submission, persistence, CMS read/update access, notification outbox/retries and mock email |
| Auth/API/security | Admin login/logout, session expiry/revocation, permissions, CSRF, safe URLs, injection, upload checks, security headers and unauthorized access |
| Media | File types/sizes, isolated storage, upload/delete safety, shared media references |
| All public/admin routes | Internal links, route status, console/hydration errors, responsive layout, accessibility basics and metadata |

- [ ] Run relevant existing suites and add focused regression tests for verified defects without weakening assertions.
- [ ] Test representative desktop/tablet/mobile widths (320, 375, 390, 768, 1024, 1440, 1920 px as applicable); record failures with route and evidence.
- [ ] Re-run the previous Codex non-passing checks on the updated implementation and preserve previously passing features (Country Page and Country Post workflows, Global Footer, etc.).
- [ ] For external videos, distinguish validated URLs and iframe rendering from actual playback restricted by YouTube/network; do not claim third-party playback without evidence.
- [ ] Record exact commands, exit codes, test scope, counts and failures; do not silently skip blocked tests or count them as passed.

Acceptance: no unresolved critical test failures; partial, blocked and not-tested coverage is clearly stated.

### TASK 10 — Final report and independent handoff

- [ ] Create/update `work/production-readiness/FINAL_PRODUCTION_AUDIT.md` and a machine-readable test result file (reuse the existing report location/names where appropriate).
- [ ] Include each historical QA finding, current reproducibility, root cause, exact files changed, migration changes, verification/test evidence, and remaining blockers.
- [ ] Include before/after performance measurements, public security header results, fresh migration and upgrade results, Leads/email results, remaining static content, owner-provided content and production infrastructure requirements.
- [ ] Include a table: Finding ID | Previous result | Current root cause | Fix | New test result | Status | Evidence.
- [ ] Include actual executed/passed/failed/partial/blocked/not-tested counts with clear denominators. Distinguish grouped suites from individual assertions. Do not invent totals.
- [ ] After fixes, recommend a fresh isolated independent Codex audit; do not claim to have performed that independent audit yourself.

## 6. Data and parallel-development safety — non-negotiable

- Original development source may be edited only for the user's authorized implementation scope. The independent QA copies and evidence are read-only.
- All mutation-based tests must use a verified isolated test database, separate port/build directory and isolated media storage. Check the effective connection URL, actual database identity, server target and test guards; a `_test` suffix alone is insufficient.
- Do not use the development or production database for destructive tests. Never run a database reset, destructive migration, `drizzle-kit push --force` on real data, or bulk cleanup of real records.
- Serialize shared test database operations using the existing guard/advisory lock. Do not start/stop another agent's services or modify their workspace.
- Create unique synthetic fixtures; cleanup only the specific QA-created records/files, including on failure. Verify cleanup and report residual artifacts.
- Do not overwrite `.env` files, credentials, admin passwords, real lead data, CMS drafts or published records. Never log secrets or unnecessary personal information.
- If Git is unavailable, do not initialize it without permission. Use a separate copy or reviewable patch when isolation is necessary; do not automatically merge or copy whole files over another agent's work.
- Do not deploy, publish actual business content, or delete/archive the suspected test universities without explicit user approval.

## 7. Persistent progress across sessions

Maintain `work/production-readiness/PROGRESS.md` in the original project (create it if absent; this is a proposed progress file, not an assertion it already exists). Do not overwrite historical independent QA reports. This `CLAUDE.md` describes ongoing requirements; the progress file records current execution state.

At the start of each session, read the latest progress file and reconcile it with current code and reports. At the end of each completed phase or interrupted task, update it with:

- Task ID and title.
- Status: `OPEN`, `IN PROGRESS`, `PASS`, `FAIL`, `PARTIAL`, `BLOCKED`, or `NOT TESTED`.
- Date/time and source revision or snapshot identity, when available.
- Root cause, changed files, exact test commands and evidence paths.
- Remaining issues, dependencies and next action.

Never tick a checklist item merely because it was planned or another session claimed success. Mark it verified only when supported by applicable evidence. Keep unresolved blockers visible even when the conversation is compacted or restarted. Do not silently redo tasks already verified unless relevant code changed or a regression requires it.

## 8. Production release gate

The project may be described as production-ready only after critical functional, security, database, data accuracy and operational requirements are actually verified on the intended release configuration. An isolated build/test pass is not proof of production deployment readiness. Real SMTP/provider settings, approved policy/business content, verified university information, production media storage, HTTPS, backups/restore and monitoring may require owner action.

Final report must state exactly what is ready, what is not, and what is blocked by missing inputs. If production-readiness conditions are unmet, say so clearly.

## 9. Status snapshot — hardening session 2026-11-14 (details: `work/production-readiness/PROGRESS.md`)

This section records execution state only; sections 1–8 remain the instructions. Reconcile it with `PROGRESS.md`
and fresh test results at the start of the next session.

| Task | Status (2026-11-14) | Evidence / remaining |
|---|---|---|
| T1 Homepage performance | PARTIAL | Early taps no longer lost (4/4 vs 1/4 at 4× CPU), long tasks −75–80 %, no YouTube player loaded before scrolling. Remaining: hydration wait (~10 s at 4×), ~11 MB SVG images, duplicate catalogue fetches |
| T2 Security headers | PASS locally · HTTPS BLOCKED | Production build headers + Secure/HttpOnly/SameSite cookie verified; HSTS needs the real host |
| T3 Fresh migrations | PASS | `npm run test:migrations` (new `0004_1_cms_core_tables.sql`); upgrade copy unchanged |
| T4 Static content | PARTIAL · content BLOCKED | Dead/wrong default images fixed; owner content list in `STATIC_CONTENT_REMAINING.md` §C |
| T5 Test universities | Investigated · cleanup awaits approval | `TEST_UNIVERSITY_RECORDS.md` (2 records in development DB; nothing changed) |
| T6 Leads/email | PASS locally · real delivery BLOCKED | leads 15/15, notifications 7/7 (mock SMTP) |
| T7 Production config/ops | BLOCKED (infrastructure) | `PRODUCTION_CONFIG_TEMPLATE.md`; university page saves now audited |
| T8 ESLint | PASS | 0 errors / 34 classified warnings |
| T9 Regression | PASS on final source | all regression suites + migration suite PASS (`FINAL_PRODUCTION_AUDIT.md`) |
| T10 Final report | Done | `work/production-readiness/FINAL_PRODUCTION_AUDIT.md` + `FINAL_PRODUCTION_AUDIT_RESULTS.json` |

Pending administrator decisions: test-university cleanup; approved copy/brochures/videos/images; source-backed
university fact review; SMTP, S3, database roles/backups, HTTPS host, monitoring.
Next step: a fresh isolated independent Codex audit; then merge the Collections Overview work from
`StudyPalaceHub-collections-work` (it also changed `lib/cms/homepage/content.ts`, `scripts/test-website-pages.mjs`,
`package.json` — merge by hand) and re-run its tests.
Not production-ready while the BLOCKED items above remain.
