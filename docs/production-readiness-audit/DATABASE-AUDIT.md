# DATABASE-AUDIT.md — Production-Readiness Audit (2026-11-22)

All integrity checks ran **read-only** against the isolated `studypalace_test` database
(verified by name and marker table before any query; the genuine `studypalace` database was
never written to). Schema facts come from `drizzle/schema.ts` (declared) compared with
`information_schema` (actual).

## 1. Schema inventory

- **38 declared tables** in a single schema file (`drizzle/schema.ts`, 778 lines) — matches the
  database exactly (39th table is the test-only `studypalace_test_database_marker`). No drift.
- **54 named `foreignKey` blocks + 1 inline `.references()`**; 55 referential constraints present
  in the database. No orphaned rows possible through FK-enforced paths.
- **No `relations()` declarations** — all querying uses explicit joins (consistent style).
- Latest migration: `0014_gallery_cms.sql` (2026-11-16). Migrations 0010+ are hand-written,
  additive and idempotent (no drizzle-kit snapshots, noted for future generator conflicts).
- Content trees cascade correctly (`cms_sections/seo/page_versions → cms_pages`,
  `cms_blog_* → posts`, `cms_event_* → events`, `cms_gallery_versions → albums`);
  canonical records restrict (`cms_event_registrations.event_id`, `cms_page_universities.university_id`,
  `cms_gallery_albums.category_id`).

## 2. Application-managed references (no DB FK — verified orphan-free)

| Reference | Enforcement | Audit result |
|---|---|---|
| `cms_content.type+slug` → countries/universities slugs | application (`lib/cms` guards) | **0 orphans** |
| `cms_page_overrides.type+slug` | application | **0 orphans** |
| `cms_events.country` (text label) | display only | N/A (not an entity reference) |
| `cms_blog_posts.category`/`.author` text mirrors | mirrors of draft FKs | consistent |
| Media URLs embedded in JSON content | `cmsMediaReferencesExist()` advisory-locked check | shared-media preservation verified by suites |

## 3. Integrity audit results (read-only SQL, this audit)

| Check | Result |
|---|---|
| Duplicate slugs (countries, universities, posts, events, albums) | **none** |
| Published-state consistency (`status='published'` requires published jsonb + version) | blog/events/albums clean; **2 `cms_pages` legacy seed posts** (`mbbs-in-russia`, `mbbs-in-kyrgyzstan`, created 2026-11-11) are published with `published_at IS NULL` |
| `cms_page_universities` orphans | 0 |
| `lead_notifications` orphans | 0 |
| Sitemap impact of NULL `published_at` | none — both posts appear in `/sitemap.xml` (verified on the production build) |

**DB-1 (P4):** backfill `published_at` for the two legacy seed posts — owner-side action on the
genuine database (data hygiene; current behaviour falls back gracefully).

## 4. Index coverage

- All hot query paths declared: slug uniques, status/updated composites, featured ordering,
  lead status/type/date, notification due-queue, session/login-attempt lookups.
- **APP-006 re-verified:** `cms_audit_logs` has **no** index on `action` (deletion-marker
  lookups scan; fine at test scale, unmeasured at production scale) and `cms_blog_posts` has no
  index on `country_id`. Both are P3/P4 schema changes requiring owner approval.
- Join tables rely on composite PKs (appropriate).

## 5. Transactions (exercised by suites)

- Media upload: DB row + audit entry in one transaction; file writes roll back on failure.
- Blog permanent deletion: durable deletion marker, fail-closed suppression on marker-read
  failure (deletion-marker failure tests 5/5, from the 2026-11-16/17 session).
- Events: 30/30 lifecycle checks; the deliberate rollback-failure simulation is BLOCKED because
  the least-privileged test role cannot create a trigger (documented; the equivalent guard is
  exercised elsewhere).
- Concurrent same-version saves: exactly one winner (409 for stale editors).

## 6. Connections and pools

Two pools per server process, both cached on `globalThis`: Drizzle/postgres-js (`max: 5`) and
node-pg (`max: 5`) → ~10 connections per instance. No per-request clients anywhere; scripts use
`max: 1` and always `.end()`. Notes: no statement/idle timeouts configured; `lib/cms/db.ts` has
no Pool error handler (idle-client errors surface as unhandled). **P4 recommendations.**

## 7. Backup and recovery (INF-005 — owner-side)

- No automated backups/retention/PITR exist yet — PostgreSQL 17 runs in Docker
  (`docker-compose.yml`, named volume). This is the single largest data risk and is BLOCKED on
  owner infrastructure.
- Migration rollback strategy: forward-only idempotent SQL; staging must run `npm run db:migrate`
  before production (CFG-004; fresh-install chain verified by `test:migrations` — see
  TEST-MATRIX.md for this audit's run).
- Restore rehearsal could not be performed (no backup artifact exists yet).

## 8. Least-privilege verification (positive finding)

The application role `studypalace_app` used by the audit connection could **not** read the
`drizzle.__drizzle_migrations` journal (permission denied) — the test/app roles are genuinely
least-privileged. Production should use an equivalently restricted role (INF-005).
