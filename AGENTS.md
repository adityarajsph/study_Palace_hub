<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md — central instructions for all AI coding agents

Project: **StudyPalaceHub** — a single-organization MBBS-abroad education consultancy
website and Admin CMS. Repository: `C:\Users\hkhar\OFFICE\StudyPalaceHub` (no Git;
changes are identified by file + timestamp).

## 1. Technology stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack), React 19 |
| Language | TypeScript 5, `strict: true`, alias `@/*` → repo root |
| Styling | Tailwind CSS v4 + inline Figma-derived styles |
| Database | PostgreSQL via Drizzle ORM (`drizzle/schema.ts`, 37 tables) |
| Admin auth | DB-backed sessions (`admin_sessions`), scrypt passwords, RBAC permissions |
| Media | Local storage (dev) / S3-compatible storage (prod), `lib/cms/storage.ts` |
| Email | Nodemailer with DB-backed outbox + retries (`lib/leads/*`) |
| Rich text | Tiptap editors, JSON content |
| State | Zustand (`store/cmsStore.ts`, preview-session only) |
| Validation | Zod schemas per feature (`lib/cms/*/validation.ts`, `lib/leads/schema.ts`) |
| Testing | Node/Playwright suites in `scripts/` against an isolated test DB + server |

Next.js 16 has breaking changes vs. older training data — read
`node_modules/next/dist/docs/` before writing Next-specific code.

## 2. Directory structure

Read [CODEBASE_MAP.md](CODEBASE_MAP.md) for the full map. Quick reference:

```
app/            Routes: app/(site)/ public pages, app/admin/ dashboard, app/api/ route handlers
components/     All UI. components/<feature>/ = public sections + renderers; components/cms/ = admin editors
lib/            Server infrastructure: lib/cms/ (CMS engine per feature), lib/leads/, lib/seo/, auth.ts (legacy)
drizzle/        schema.ts (all tables) + migrations/ — the only DB schema definition
store/          Zustand (CMS preview state)
scripts/        ~60 test/seed/audit scripts; isolation guard in scripts/lib/test-safety.mjs
graph/          GENERATED dependency graph (repo-graph.json/.md) — never edit by hand
types/          Shared TS types
public/         Static assets; public/AGENT_CONTEXT.md is a per-image blueprint
work/           Test/verification evidence and progress reports (mostly append-only)
```

## 3. Development commands

```bash
npm run dev              # dev server (dev DB)
npm run build            # production build
npm run lint             # ESLint
npm run graph            # rebuild graph/ + refresh every AGENT_CONTEXT.md generated block
npm run graph:check      # exit 1 if graph/ or AGENT_CONTEXT.md blocks are stale — run before finishing
npm run graph -- --file <path>   # one file: imports, importers, hazards
npm run find             # bash tools/search.sh
npm run test:db:setup    # one-time: create studypalace_test DB from dev DB (pg_dump) + .env.test
npm run test:server      # isolated test server on localhost:3200 (test DB, .next-test build dir)
npm test                 # = test:country-posts (full suite list: see TESTING_MAP.md)
```

No test runs against the dev/production database or the :3000 dev server. Never modify test
scripts, `.env*` files, or add dependencies as part of a task.

## 4. Database safety rules (non-negotiable)

1. All mutation-based tests use the isolated test database `studypalace_test` (name must
   end in `_test`, verified by marker table + advisory lock; see `scripts/lib/test-safety.mjs`).
2. Never run a database reset, destructive migration, or `drizzle-kit push --force` on real data.
3. Create unique synthetic fixtures; clean up only records your run created (including on failure).
4. Never delete, archive or unpublish genuine records without explicit administrator approval
   (in particular the two keyboard-test universities — see `work/production-readiness/TEST_UNIVERSITY_RECORDS.md`).
5. Never expose credentials or real personal data (leads, registrations) in reports.
6. No schema changes or new migrations without owner approval.

## 5. Security requirements

- Never disable validation, bypass authorization (`lib/cms/auth.ts` `authorizeAdmin`),
  hide an actual error, or weaken a test to obtain a passing result.
- Auth checks belong in every protected page and server action, not only in a layout.
- CSRF: mutations go through the Origin check in `authorizeAdmin`; do not bypass it.
- Do not log secrets; do not print env values.

## 6. Testing rules

- Discover actual scripts from `package.json` (`TESTING_MAP.md`); do not assume historical commands.
- Browser/HTTP suites require `npm run test:server` (localhost:3200); `test:blog-cms` needs the
  scheduler-enabled runner `node --env-file=.env.test work/run-blog-cms-with-scheduler.mjs`.
- Serialize test-DB operations via the existing advisory-lock guard; do not start/stop another
  agent's servers or edit their workspace.
- Report exact commands, exit codes, counts, failures; never count skipped/blocked tests as passed.

## 7. Minimum file modification policy

- Keep changes narrowly scoped to the user's assigned task. No reformatting, refactoring or
  reorganizing unrelated files.
- Do not change an exported signature without updating every direct importer (check with
  `npm run graph -- --file <path>`).
- Do not rebuild a working module; reuse shared components (`components/ui/*`, `AdminFeedbackProvider`,
  `MediaPicker`) instead of duplicating them.

## 8. Production-readiness requirements

- Never declare the project production-ready solely because build/lint/tests pass. Real SMTP,
  S3, HTTPS/HSTS, backups and monitoring remain owner-side blockers — see
  `work/production-readiness/PRODUCTION_CONFIG_TEMPLATE.md` and `FINAL_PRODUCTION_AUDIT.md`.
- Preserve existing designs, section order, CMS workflows, saved data and access controls.

## 9. Documentation update requirements

- After adding, moving, renaming or deleting any file: run `npm run graph` and write a real
  description for any `TODO:` it marks in an `AGENT_CONTEXT.md` (only the description and
  `Permissions/Auth` lines are hand-written; the generated block will be overwritten).
- Update the relevant module `AGENT_CONTEXT.md` and the matching map document
  (`CODEBASE_MAP.md`, `DATABASE_MAP.md`, `API_MAP.md`, `COMPONENT_MAP.md`, `CMS_WORKFLOW.md`,
  `TESTING_MAP.md`) when behavior you changed makes them stale.
- Log architecture-level decisions in `decisions.md`.
- Never edit anything between `<!-- graph:generated:start -->` and
  `<!-- graph:generated:end -->` markers, or anything in `graph/`.

## 10. How to start a task (workflow for every AI agent)

1. **Read `AGENTS.md`** (this file). Read `CLAUDE.md` only for the persistent backlog and
   QA-evidence rules — it is protected and must not be overwritten.
2. **Read `CODEBASE_MAP.md`** to locate the module.
3. Identify the relevant module; open its **`AGENT_CONTEXT.md`** (per-folder).
4. Inspect the **dependency graph** entry for the files involved — run
   `npm run graph -- --file <path>`; check `graph/repo-graph.md` for fan-in/cycles. Do this
   **before** reading source code broadly.
5. Read **only the affected source files** (paths from the map + graph importers list).
6. Identify regression impact (everything under "impacted if changed" must be re-checked).
7. Run the relevant tests (per `TESTING_MAP.md`) in the isolated environment.
8. Refresh documentation and the graph: `npm run graph`, then `npm run graph:check`, `npm run build`.

**Parallel agents:** do not edit two files whose "impacted" sets overlap at the same time; edit
shared files (`components/ui/*`, `lib/cms/auth.ts`, `lib/cms/validation.ts`, `types/*`) alone and
first. Never add module-level mutable state in `app/`, `components/`, `lib/` (race hazards —
`architecture.md` §6). Do not introduce import cycles (`npm run graph` reports them).

## 11. Documentation map

Start at [DOCUMENTATION_INDEX.md](DOCUMENTATION_INDEX.md). Canonical docs:
`CODEBASE_MAP.md` (navigation), `architecture.md` (system architecture),
`DATABASE_MAP.md`, `API_MAP.md`, `COMPONENT_MAP.md`, `CMS_WORKFLOW.md`, `TESTING_MAP.md`,
`DEPENDENCY_GRAPH.md` + `graph/repo-graph.md` (generated), `PROGRESS.md`,
`HANDOVER.md`, `KNOWN_ISSUES.md`, `details.md` (legacy orientation, superseded by
CODEBASE_MAP.md), `decisions.md` (decision log).
