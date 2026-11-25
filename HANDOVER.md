# HANDOVER.md — central AI handover

Generated 2026-11-18. Source snapshot: no Git repository — identified by file + timestamp;
source inventory 614 files / 1624 internal edges (`graph/repo-graph.json`).

## Current project state

StudyPalaceHub: MBBS-abroad consultancy website + admin CMS. Next.js 16 App Router, React 19,
TypeScript 5, Tailwind v4, PostgreSQL + Drizzle (37 tables). 67 public/admin page routes,
81 API route files, RBAC-protected CMS covering homepage/navbar/footer/site-pages, countries,
universities page builder, country posts, blogs (review workflow + scheduled publishing),
events (+ registrations), gallery, media library, leads (with email outbox), audit logging.
**Not production-ready**: SMTP, S3, HTTPS host, backups, monitoring and some owner content
remain blocked (see [PROGRESS.md](PROGRESS.md)).

## Completed work (last recorded sessions)

- 2026-11-14 hardening: T1–T10 of `CLAUDE.md` §5 — regression suites PASS on final source;
  `work/production-readiness/FINAL_PRODUCTION_AUDIT.md`.
- 2026-11-16/17: blog CMS permanent deletion (+ durable deletion marker, fail-closed
  suppression), blog admin UI/workspace/browser suites PASS; deletion-marker failure tests 5/5.
- Earlier: Codex QA fixes (homepage first paint, 404 cards, security headers, fresh migration
  chain 0004_1, university content cleanup). Details: `work/production-readiness/QA_FIX_SUMMARY.md`.

## Recent file changes (as reported by sessions; verify timestamps yourself)

Blog module: `lib/cms/blogs/store.ts` (`getPermanentlyDeletedLegacySlugs`),
`lib/cms/blogs/legacy.ts`, `app/api/admin/blogs/permanent-delete/route.ts`,
`components/cms/records/blog/BlogDashboard.tsx`, `scripts/test-blog-permanent-delete.mjs`,
`scripts/test-blog-deletion-marker-failure.mjs`, `scripts/lib/asset-register.mjs`.
Documentation set (this task, 2026-11-18): `AGENTS.md`, `CODEBASE_MAP.md`, `DATABASE_MAP.md`,
`API_MAP.md`, `COMPONENT_MAP.md`, `CMS_WORKFLOW.md`, `TESTING_MAP.md`, `DEPENDENCY_GRAPH.md`,
`PROGRESS.md`, `HANDOVER.md`, `KNOWN_ISSUES.md`, `DOCUMENTATION_INDEX.md`, banners in
`details.md`/`architecture.md`. `CLAUDE.md` untouched. No application code changed.

## Pending assignments

1. Fresh independent Codex audit (recommended next step).
2. Merge Collections Overview work from `StudyPalaceHub-collections-work` by hand (files:
   `lib/cms/homepage/content.ts`, `scripts/test-website-pages.mjs`, `package.json`) + re-run tests.
3. Owner decisions: test-university cleanup; approved copy/brochures/videos/images;
   source-backed university fact review; SMTP, S3, DB roles/backups, HTTPS host, monitoring.
4. Remaining `CLAUDE.md` §5 task items (T1 hydration wait, T4 content) — see `PROGRESS.md`.

## Architectural decisions

Logged in `decisions.md` (D-001…) — read it and append new decisions there. Key conventions:
`app/` routes stay thin; components per feature with `DEFAULT_CONTENT` + field specs;
lib never imports app/components; no module-level mutable state in server code; public CMS
readers fall back to built-in content; audit rows written inside workflow transactions.

## Known risks

- 2 tolerated import cycles (`ui/NavDropdown ⇄ Navbar`, `homepage/GloballyRecognizedUniversities ⇄ univCard`).
- Highest blast-radius files: `lib/cms/auth.ts` (106 importers), `drizzle/schema.ts` (191 transitive), `ui/OptionalImage.tsx` (64).
- 4 shared-state/race-hazard spots (see `graph/repo-graph.md` §Hazards).
- No production scheduler for the 3 internal cron endpoints.
- No admin user/role management UI; roles seeded directly in DB.
- `cms_audit_logs.action` has no index (deletion-marker lookups scan; perf unmeasured at production scale).

## Database safety rules (must know before touching anything)

See [AGENTS.md](AGENTS.md) §4 and [DATABASE_MAP.md](DATABASE_MAP.md) (cascade rules!).
Summary: tests only on `studypalace_test` via guard `scripts/lib/test-safety.mjs` (advisory lock
+ marker table + server proof); never reset/force-push real DBs; never delete genuine records
(incl. the two keyboard-test universities) without administrator approval; never expose
credentials or personal data.

## Latest reported test results

Snapshot results in `work/production-readiness/PROGRESS.md` and its session log (regression
34/34 PASS on 2026-11-14 source; blog suites 51+5 PASS on 2026-11-17). These are historical;
re-run per [TESTING_MAP.md](TESTING_MAP.md) before trusting them for current source.

## Important documentation locations

[DOCUMENTATION_INDEX.md](DOCUMENTATION_INDEX.md) is the entry point. Canonical docs:
`AGENTS.md`, `CODEBASE_MAP.md`, `architecture.md` (this repo's ARCHITECTURE.md on
case-insensitive filesystems), `DATABASE_MAP.md`, `API_MAP.md`, `COMPONENT_MAP.md`,
`CMS_WORKFLOW.md`, `TESTING_MAP.md`, `DEPENDENCY_GRAPH.md` + `graph/repo-graph.*`,
`PROGRESS.md`, `KNOWN_ISSUES.md`, `decisions.md`, per-folder `AGENT_CONTEXT.md`,
`CLAUDE.md` (protected), `work/production-readiness/*` (evidence).

## How to take over safely (Claude / Codex / ZCode / Hermes)

1. Follow the 8-step workflow in [AGENTS.md](AGENTS.md) §10 — do not re-derive project knowledge
   from scratch and do not redo verified work unless the code changed.
2. Check `work/production-readiness/PROGRESS.md` session log first; resume the first unresolved
   item relevant to your task.
3. Treat current code + freshly executed tests as the authority; historical reports are
   snapshot evidence.
4. Before editing any file: `npm run graph -- --file <path>`; respect the parallel-agent rules.
5. Finish with: documentation updates, `npm run graph`, `npm run graph:check`, `npm run build`,
   and a new entry in `work/production-readiness/PROGRESS.md`.
