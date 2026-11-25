# PERFORMANCE-REPORT.md — Production-Readiness Audit (2026-11-22)

Environment: fresh production build (`.next-audit-1122`) served by `next start` on
`http://localhost:3300`, PostgreSQL `studypalace_test` on localhost. **Local measurements —
not production field data.** No real-device testing was performed.

## 1. Route timing (curl, warm production server)

| Route | TTFB | Total | HTML size |
|---|---|---|---|
| `/` (force-dynamic, CMS-rendered) | 0.30 s | 0.31 s | 437 KB |
| `/countries` (revalidate 300) | 15 ms | 15 ms | 104 KB |
| `/universities` (revalidate 300) | 52 ms | 53 ms | 180 KB |
| `/collections/blog` | 51 ms | 52 ms | 165 KB |
| `/gallery/videos` (static) | 6 ms | 6 ms | 65 KB |
| `/contact-us` (static) | 10 ms | 10 ms | 63 KB |
| `/mbbs-abroad` | 38 ms | 39 ms | 47 KB |

All routes answer 200. The homepage is the heaviest (dynamic CMS composition); everything else
is cached/static or cheaply dynamic.

## 2. Homepage network profile (`scripts/measure-homepage-network.mjs` against :3300)

| Phase | Requests | Transfer | Notes |
|---|---|---|---|
| Load (mobile) | 102 | 2 552 kB | first-party JS 372 kB (19 files), images 1 535 kB, fonts 269 kB, YouTube posters 209 kB |
| Load (desktop) | ~102 | 2 552 kB | same shape + CSS 38 kB |
| After scroll | +256 | +7 430 kB | YouTube player 1 652 kB + googlevideo data 2 655–3 193 kB, lazy images 2 238–2 358 kB |

Interpretation:
- The historical APP-002 problem (~11 MB SVGs at startup) is gone: heavy content is lazy-loaded
  on scroll.
- First-party JS at load (372 kB) is reasonable for the page's interactivity.
- **P3 opportunities:** (a) Google Fonts transfer 269–295 kB at load — the root layout already
  uses `next/font` for Geist; the additional CSS `@import` families (Lexend/Inter) load via
  Google Fonts CSS — consider migrating them to `next/font` too; (b) the homepage HTML is
  437 KB (CMS composition) — mostly content, watch growth; (c) YouTube iframes (9) initialize
  on scroll and pull ~1.6 MB player code + video data — by design for the testimonials section,
  but the single-active-player behaviour is what keeps this bounded.

## 3. Backend/database

- Connection pools: 2 × 5 per process (documented in DATABASE-AUDIT.md §6); no per-request
  clients; scripts clean up connections.
- API timings observed during suites: typical admin CRUD 20–120 ms application time (server
  logs), publish/save operations well under 100 ms on the isolated database.
- Known unindexed paths (APP-006: `cms_audit_logs.action`; `cms_blog_posts.country_id`) —
  unmeasurable at test scale; require owner approval for schema changes.
- No slow-query or N+1 pattern was found during suite runs (server log review: batched queries,
  counts run as single aggregate queries on the dashboard).

## 4. Known performance findings from prior sessions (status in this audit)

- APP-001 (mobile menu hydration wait under CPU throttle): improved in earlier sessions; not
  re-measured here under throttle (documented as remaining owner-verified item).
- APP-002 (~11 MB SVGs): resolved — current load profile shows no startup SVG flood.
- APP-008 (1024 px overflow): **fixed in this audit (R-002)**; regression tests added.

## 5. Not measured (honest scope)

- LCP/CLS/INP lab scores (Lighthouse) were not run in this session; prior session baselines
  exist under `work/production-readiness/perf/`. Field data requires the production host.
- Real-device (iPhone/Android) measurements — emulation only.
