# ERRORS-AND-WARNINGS.md — Production-Readiness Audit (2026-11-22)

All confirmed errors and important warnings, grouped by severity and source. "Pre-existing"
means present before this audit's session; fixes made during this audit are linked to
REMEDIATION-LOG.md.

## 1. Build-blocking errors

**None.** TypeScript (`tsc --noEmit`): 0 errors. Fresh production build (`next build` into an
isolated `.next-audit-1122`): success (compile 27 s, type-check 46 s, all 67 pages +
131 API handlers built). Dependency graph check (`npm run graph:check`): OK (41 generated
files up to date, 639 source files).

## 2. Confirmed application findings (fixed during this audit)

| ID | Severity | Where | What | Status |
|---|---|---|---|---|
| APP-008 | P3 | `components/homepage/MBBSAbroad.tsx` | ~20 px horizontal page overflow at 1024–1230 px (fixed-width cards inside narrower 3-col grid tracks) | **FIXED (R-002)** + regression checks in `test:qa-regressions` (14/14 PASS) |
| AUD-014 | P2 (test infra) | `scripts/test-country-pages.mjs` | Suite crashed (unhandled promise rejection) on inactive countries and leaked fixtures | **FIXED (R-001)**; suite now 19/19 PASS |
| AUD-015 | P3 (test infra) | `scripts/test-admin-navigation.mjs` | Suite stale vs intentional sidebar redesign (labels, groups, 264 px) | **RE-CAPTURED (R-003)**; suite 6/6 PASS |
| AUD-016 | P3 | `app/(site)/about-us/services/page.tsx` | Built-in intro drifted from `DropCapIntro` (no mobile variant, missing `hidden sm:block`); broke publish-parity | **FIXED (R-004)**; website-pages suite 26/26 PASS |

## 3. Code-quality warnings (pre-existing, OPEN)

- **APP-009 (re-verified): 21 ESLint errors** in the blog/internal-link module
  (`npx eslint app lib components --quiet`):
  `app/api/admin/internal-link-search/route.ts` (4 × no-explicit-any),
  `components/blog-details/RichContentInline.tsx` (2 × react-hooks/error-boundaries),
  `RichContentRenderer.tsx` (2 × error-boundaries),
  `components/cms/records/blog/InternalLinkPickerModal.tsx` (set-state-in-effect + any),
  `InternalLinkSearchInput.tsx` (set-state-in-effect + any + 2 unescaped entities),
  `RichTextEditorV2.tsx` (2 any + set-state-in-effect),
  `lib/cms/blogs/rich-text-json.ts` (prefer-const + 3 any).
  Reviewed: no exploitable path found; quality debt. Historical note: KNOWN_ISSUES lists 22;
  current count is 21.
- 56 warnings repo-wide when including `work/` scratch scripts (dev-only scratch; a parsing
  error exists in `work/first-tap-lab/debug-swipe2.mjs` — scratch file, not shipped).
- Invalid Tailwind utilities (APP-007): the instance in the touched file (`sm:75` in
  MBBSAbroad.tsx) was removed with the APP-008 fix; others remain per the "clean up in touched
  files only" policy.

## 4. Test-infrastructure limitations (pre-existing, re-verified)

| ID | Status in this audit |
|---|---|
| TEST-001 (`test:blog-cms` needs scheduler runner + secret) | NOT RUN — replaced by blog-admin-ui/blog-workspace coverage (see TEST-MATRIX) |
| TEST-002 (no HTTP fault-injection for blog deletion markers) | unchanged (function-level checks + code review only) |
| TEST-003 (visual baselines fail on intentional changes) | unchanged; admin-navigation expectations re-captured (R-003) |
| TEST-005 (4 residual synthetic countries in `studypalace_test`, created 2026-11-18 by a prior session: `zz-csrf2` "CSRF", `zz-test-mwlrvy7a/-mwls1vse/-mwlsy3ia` "ZZ Test Country (edited)", all `is_active=false`) | **CONFIRMED STILL PRESENT — preserved untouched** (not created by this session; ownership/provenance documented here and in KNOWN_ISSUES). They no longer break `test:country-pages` (R-001 skips inactive countries). Visible as "Inactive countries: 4" on the test dashboard. |
| TEST-006 (intermittent third-party YouTube CSP console message in security-headers run) | did not reproduce this audit (6/6 PASS) |
| NEW: `test:global-navbar` BLOCKED | a `cms_pages` row slug `__navbar` (status draft, created 2026-11-18 07:01 by the same prior session as TEST-005) exists in the test copy; the suite correctly refuses to run with pre-existing navbar state. Not deleted (prior-session artifact). Unblock: owner-approved `npm run test:db:setup` refresh. |
| NEW: events rollback-failure check BLOCKED | the least-privileged test role cannot create the failure-injection trigger (PG 42501) — deliberate guard, documented in the suite output. |

## 5. Browser console / runtime (from suite runs)

- "browser: no page errors" checks passed in every browser suite executed this audit
  (website-pages, homepage-cms, information-pages, country-pages, admin-navigation, qa-regressions,
  gallery/university/video suites).
- Next.js `<Image>` sizes warnings (`bg-doctor.jpg`, `mbbs-bg-pattern.jpg` "fill + sizes=100vw
  but not rendered at full viewport width") appear in dev logs — performance hints, P4.

## 6. Third-party / environmental warnings

- YouTube in-frame report-only CSP messages can surface in console listeners (TEST-006) —
  third-party, not a site policy violation; did not fire in this audit's runs.
- Node quirk (environmental): `node --env-file=` injects into `NODE_OPTIONS`, which Next.js
  build workers reject ("--env-file= is not allowed in NODE_OPTIONS"). Environment setup note
  for future sessions: export variables via shell instead. Not an application defect.

## 7. New warnings introduced by this audit

**None.** All modifications are covered by passing suites (see TEST-MATRIX.md), and the
dependency graph remains clean after the changes.
