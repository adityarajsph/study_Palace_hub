# StudyPalaceHub — problems and errors

Status on 2026-11-14 at about 15:10 IST, after the production-hardening session. Evidence paths are relative to
`work/production-readiness/` unless they start with a source folder. The full report is `FINAL_PRODUCTION_AUDIT.md`.

**Summary:**
- No test is failing on the current source: 34 of 34 suites pass.
- The project is **not production-ready**. The open problems below are content, infrastructure, performance and
  integration items, not failing tests.

| Severity | Meaning |
|---|---|
| **P1** | Blocks a production release |
| **P2** | Should be fixed before or soon after launch |
| **P3** | Minor, cosmetic or housekeeping |

---

## 1. Open problems

### 1.1 Infrastructure: cannot be verified locally (BLOCKED)

| # | Sev | Problem | Status | What is needed |
|---|---|---|---|---|
| I1 | P1 | No real email delivery. Leads are stored and marked `not_configured`. | BLOCKED | SMTP provider settings (`SMTP_*`), `SMTP_FROM` on a domain with SPF/DKIM, `LEADS_NOTIFICATION_EMAIL`, and a scheduler calling `/api/internal/lead-notifications` with `LEADS_CRON_SECRET`. Then a delivery test to an approved inbox. |
| I2 | P1 | HTTPS and HSTS not verified. HSTS and `upgrade-insecure-requests` are only sent when `NEXT_PUBLIC_SITE_URL` is https. | BLOCKED | A real domain with TLS. Then re-run `test:security-headers` through the proxy. The proxy must overwrite `X-Forwarded-For` (rate limits use it). |
| I3 | P1 | S3-compatible media storage not configured or tested. Production refuses local storage. | BLOCKED | Bucket, a least-privilege key and the `CMS_S3_*` values. Then an upload/delete/URL test on staging. |
| I4 | P1 | No backup schedule and no tested restore on the real database host. | BLOCKED | Automated backups/PITR and a restore into a separate database. The procedure has only been exercised locally. |
| I5 | P2 | No monitoring, alerting, health checks or log shipping. | BLOCKED | Owner/infrastructure choice. |
| I6 | P1 | Production environment variables not set. Least-privilege DB roles and DB TLS not set up. | BLOCKED | Values in the hosting secret store. A placeholder template is in `PRODUCTION_CONFIG_TEMPLATE.md`. |
| I7 | P1 | No staging deployment and no rollback rehearsal. | BLOCKED | Deployment owner. |

### 1.2 Content and data (owner input or administrator decision)

| # | Sev | Problem | Location | Status |
|---|---|---|---|---|
| C1 | P1 | Two keyboard-test universities are **published** in the development database: "MBBS from Graphic Era Hill University" (`cbcd65e5-2cac-4933-9db6-65b8640c4467`, random text, Dehradun filed under Russia) and "MBBS in Graphic Era Hill University" (`ff4363a9-b6b1-4d0c-a313-040d7733bb5c`, empty page, Dehradun filed under Japan). | `TEST_UNIVERSITY_RECORDS.md` | Awaiting approval. Nothing has been changed. |
| C2 | P1 | Lorem ipsum on the homepage hero subtitle. | `components/homepage/HeroBanner.tsx:20` | BLOCKED on approved copy |
| C3 | P1 | Lorem ipsum in the homepage About cards (3 descriptions plus 2 card texts). | `components/homepage/AboutSection.tsx:15-17, 26, 28` | BLOCKED on approved copy |
| C4 | P2 | Lorem ipsum on Partner With Us. | `components/partner-with-us/BenefitsGallery.tsx:43` | BLOCKED on approved copy |
| C5 | P1 | Gallery videos have no real links. The 14 placeholder links were removed, so "Video unavailable" shows. | `components/videos/VideoGrid.tsx` | BLOCKED on real YouTube links |
| C6 | P2 | Brochures are dummy entries: no files and no covers. Download buttons are non-links. | `lib/constants.tsx#DUMMY_BROCHURES`, `/collections/brochures` | BLOCKED on real brochures, or a decision to publish an empty list |
| C7 | P2 | Image slots emptied because their remote files are gone (HTTP 404). Now empty: 4 Partner benefit icons, the "Expanded Reach" photo, the "Selection of University" photo, gallery photo 6 and the brochure covers. | `STATIC_CONTENT_REMAINING.md` §C | BLOCKED on approved images |
| C8 | P2 | Homepage country cards without their own image now share one generic photo. | `components/homepage/MBBSAbroad.tsx` | Upload country photos via Countries |
| C9 | P2 | Eight homepage buttons have no destination: Explore Courses, Courses, Nearby Counsellor, Services, Contact Us, Read Full Story, MBBS Abroad, Study Abroad. | `logs/audit_site-links.log` | Admin to choose existing pages |
| C10 | P2 | Novi Sad and Tashkent cards open `/universities` because no matching record exists. | `components/homepage/MBBSAbroadHero.tsx` | Admin to set exact destinations |
| C11 | P1 | University facts are not source-verified. The audit flags 0 of 102 pages, but that does not prove the facts are correct. | `audit:university-content` | Human review with sources |
| C12 | P2 | Two CMS drafts still contain flagged content: Crimea Federal University (32 findings) and Kazan Federal University (32). They are private drafts and not shown publicly. | `logs/audit_university-content.log` | Admin review before publishing |
| C13 | P3 | Kyrgyzstan country copy is listed for manual review. | `lib/constants.tsx` | Admin review |
| C14 | P3 | Some footer links have no destination and render as plain text. | `components/ui/footerContent.ts` | Admin to review destinations |
| C15 | P3 | `PreviousEventsSection` still has 2 default event photos that return 404. They render nothing and are in the Collections task's files. | `components/collections/PreviousEventsSection.tsx` | Fix in the Collections task or with real photos |

### 1.3 Performance (measured; homepage on a production build)

| # | Sev | Problem | Evidence |
|---|---|---|---|
| P1 | P2 | **The mobile menu waits for hydration.** At 4× slowed CPU it opens 7.7–10.7 s after first paint; at normal CPU it takes 1.0–1.3 s. Taps are no longer lost (16/16 honoured), but the delay remains. Cause: layout (~2.2 s) and hydration (~1.4 s at 4×) of the 19-section client-side homepage (1,651 DOM nodes). | `perf/T1-final-build-single.json` |
| P2 | P2 | **About 11 MB of images load with the homepage.** Most is SVGs with embedded bitmaps: marquee partner logos (0.3–1.7 MB each) and `public/home/flight.svg` (2.4 MB). | `perf/T1-network-final.json` |
| P3 | P3 | **Duplicate data requests.** `/api/content/countries` and `/api/content/universities` are each requested 3 times by separate components (MBBSAbroad, Marquee, GloballyRecognizedUniversities, Navbar). One pair stays pending until the browser aborts it. | `perf/T1-network-final.json`, probe in the session log |
| P4 | P3 | The site's own JavaScript was not reduced: 19 files, 415 kB encoded. The fix removed third-party work only. | `perf/T1-network-final.json` |
| P5 | P3 | One run at 4× CPU (cold) had a layout shift of 0.096. The other runs were ≤ 0.001. | `perf/T1-final-build-single.json` |
| P6 | — | YouTube players load about 10 MB (player plus muted autoplay video) once a visitor scrolls to them. This is by design and no longer happens at load. | `perf/T1-network-final.json` |

### 1.4 Security (residual)

| # | Sev | Problem | Status |
|---|---|---|---|
| S1 | P2 | HSTS, TLS and proxy header behaviour are unverified (see I2). | BLOCKED |
| S2 | P3 | The CSP allows `'unsafe-inline'` scripts, which Next.js's inline bootstrap needs when nonces aren't used. Nonces would force dynamic rendering of every page. | Documented trade-off |
| S3 | P3 | `.env.local` contains an `ADMIN_PASSWORD` value. It must not be reused in production, and test/QA admin accounts must be disabled before launch. | Owner action |

### 1.5 Database and migrations

| # | Sev | Problem | Status |
|---|---|---|---|
| D1 | P3 | Migrations 0004 and 0005 contain their own `BEGIN/COMMIT`. A failure part-way through a fresh install leaves partial state, so the database must be dropped and recreated before retrying. Historical files are intentionally not edited. | Documented |
| D2 | P3 | University page saves made before 2026-11-14 have no audit entries. The two test universities, for example, have 0 audit rows. New saves are now audited. | By history; fixed going forward |

### 1.6 Code quality and documentation

| # | Sev | Problem | Location |
|---|---|---|---|
| Q1 | P3 | ESLint: 0 errors and 34 warnings, all classified and kept on purpose. 4 are unused design blocks (InfoCard, Country list, PINS, YoutubeLogo). 19 are `<img>` elements. 11 are deliberate full-page navigations (10 to `/admin/login` after a 401, 1 after login). | `logs/final-eslint-hardening.log` |
| Q2 | P3 | Two import cycles: `GloballyRecognizedUniversities.tsx` ↔ `univCard.tsx` and `NavDropdown.tsx` ↔ `Navbar.tsx`. | `graph/repo-graph.md` |
| Q3 | — | Two process-wide singletons, the database pools in `drizzle/index.ts:23` and `lib/cms/db.ts:6`, are intentional (they survive hot reloads). | `graph/repo-graph.md` |
| Q4 | P3 | Outdated doc: `components/about-us/AGENT_CONTEXT.md` says the ContactSection form "does not post anywhere". The code now submits through `useLeadSubmit("contact")`. | `components/about-us/AGENT_CONTEXT.md` |
| Q5 | P3 | Three scripts have no hand-written description: `seed-country-post-drafts.mjs`, `test-university-content-cleanup.mjs`, `tmp-overflow.mjs`. | `scripts/AGENT_CONTEXT.md` |
| Q6 | P3 | `components/blog-details/BlogHero.tsx` has no importer (dead component). | — |

### 1.7 Integration and process

| # | Sev | Problem | Status |
|---|---|---|---|
| G1 | P2 | **Collections Overview is not integrated.** It was implemented and tested (8/8) only in `C:\Users\hkhar\OFFICE\StudyPalaceHub-collections-work`. That copy also changed `lib/cms/homepage/content.ts`, `scripts/test-website-pages.mjs` and `package.json`, which were changed here too. Merge by hand, not by copying files. | NOT TESTED here |
| G2 | P3 | The Samara draft browser test's direct run is not executed because it is unsafe by design. Its safe wrapper passes. | NOT TESTED (by design) |
| G3 | P3 | There is no Git repository, so changes are tracked only by file and timestamp (`PROGRESS.md`). | Do not initialize without approval |
| G4 | P3 | The local machine is heavily loaded (CPU up to 96% with several dev servers). The homepage baseline compare took 23 minutes and one run timed out on the shared test database lock. Absolute timings vary with load. | Environment |
| G5 | — | An independent Codex audit of the current snapshot has not been done. | Recommended next step |

---

## 2. Errors found and fixed in this session (history)

### 2.1 Product defects (fixed)

| Error | Cause | Fix | Verified by |
|---|---|---|---|
| Mobile menu taps ignored; ~34 s of main-thread work at 4× CPU | 7 YouTube players created at page load | Players created near the viewport, with still images until then; early-tap replay | A/B `perf/T1-ab-summary.json`; `test:main-page-fixes` and `test:ambassador-video` |
| Fresh database install failed: `relation "public.cms_pages" does not exist` (42P01) in migration 0005, then `is_active` missing in 0006 | 10 CMS/RBAC tables never created by any migration; `admin_users` had drifted | New `drizzle/migrations/0004_1_cms_core_tables.sql` plus a journal entry | `test:migrations` (11 migrations, 441/441 schema items) |
| Security headers missing | Not configured | CSP and other headers in `next.config.ts` | `test:security-headers` 6/6 (dev and production build) |
| Admin CSP violation "script-src blocked eval" | Zod 4 probes `new Function("")` | `z.config({ jitless: true })` in 4 schema modules | `test:security-headers` 2c |
| Homepage cards showed dead (404) or wrong-country photos | Fallback photos picked by list position | One working generic photo | Baseline diff; network profile shows 0 failed images |
| Dead (404) default images on Partner, Services, Gallery and Brochures | Expired Figma exports and removed Unsplash photos | Defaults emptied (safe empty state) | `test:website-pages` 26/26 |
| University page saves were not audited | Route wrote no `cms_audit_logs` | Audit rows inside the save transaction | `test:university-http` 15/15 |
| 28 unused imports and variables | Leftovers | Removed | ESLint warnings 62 → 34 |

### 2.2 Test failures (resolved without weakening assertions)

| Run | Suite | Error | Resolution |
|---|---|---|---|
| 1 | `test:main-page-fixes` | 10/11: testimonials iframe not found in the editor preview | Test now scrolls the section into view and waits for the player → 11/11 |
| 1 | `test:ambassador-video` | 2/4: "Expected values to be strictly equal" (iframe expected at load) | Test asserts the still image before scrolling and the player after → 4/4 |
| 1, 2 | `test:homepage-baseline` | DIFFERENT | Every difference reviewed (`baseline-evidence/`), then the baseline was accepted → identical ×3 |
| — | `test:security-headers` (production build) | `Error: Timed out waiting for the test database lock` | Lock held by another run (the guard worked); re-run afterwards → 6/6 |

### 2.3 Tooling and script errors in this session (fixed)

| Error | Cause | Fix |
|---|---|---|
| Measurement path became a Windows path | Git Bash rewrote the `/` argument | Path is passed without a leading slash |
| Measurement script syntax error | Bad regex escape from `sed` | Corrected to `/^\/+/` |
| Taps hit the wrong element ("never interactive" runs) | Button position read before CSS applied | Position read after first paint (measurement bug, not a product bug) |
| `test-cms-posts` could not resolve `@/lib/zod` | A shared module used the `@/` alias, which the script can't resolve | Config inlined per schema module |
| `drizzle-kit migrate` failed silently | The CLI printed no error | Ran the programmatic migrator to see it |
| `require("postgres")` failure in the fresh-DB helper | ESM default export | Used `.default` |
| Postgres error 42P18 (parameter type) | Ad-hoc query binding | Query moved into a script file |
| Network tool counted YouTube still images as "player" requests | Hostname order in the classifier | Order fixed; Google Fonts grouped separately |
| Baseline compare tool crashed: `Cannot read properties of undefined (reading 'slice')` | `JSON.stringify(undefined)` | Wrapped in `String()` |
| Shell edits failed: "anchor missing", "unknown option to s", "syntax error near )" | CRLF files, `#` used as the `sed` delimiter, an apostrophe inside single quotes | Edit tool or script files used instead |
| A wrong log copy (`security-headers-final-prod.json` made from dev-server results) | `cp` ran after a failed test | Deleted, then regenerated from the real production run |
| Wrong timestamp ("14:05") in `PROGRESS.md` | Clock not checked | Corrected to ~13:55 |
