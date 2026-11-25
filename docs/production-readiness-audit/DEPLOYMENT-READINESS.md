# DEPLOYMENT-READINESS.md — Production-Readiness Audit (2026-11-22)

Verdict up front: **the application is deployable to a properly provisioned Node host; every
remaining blocker is operator infrastructure, not application code.** A production-like
rehearsal was executed successfully in this audit (see §6).

## 1. Hosting compatibility

Stack: Next.js 16.4.6 (App Router, Turbopack build), React 19.2.8, Node ≥20 (24 used in this
audit), PostgreSQL 17, Drizzle ORM. Required host capabilities:

| Requirement | Why | Status |
|---|---|---|
| Persistent Node.js process (`next start`) | SSR + API route handlers + server-side sessions | Standard Node host required (not static hosting) |
| PostgreSQL reachable via `DATABASE_URL` | all content/auth/leads | Required (INF-005: least-privilege role, TLS) |
| **S3-compatible storage** (`CMS_STORAGE_DRIVER=s3` + `CMS_S3_*`) | media in production is enforced by code (`lib/cms/storage.ts:26-28` throws otherwise) | **BLOCKER until provisioned** (INF-002); private `cms-private/` prefix must NOT be public in the bucket policy |
| `CMS_SESSION_SECRET` ≥32 chars | session signing | Required |
| `NEXT_PUBLIC_SITE_URL` (https) | canonical URLs, CSP upgrade-insecure-requests, HSTS | Required for HTTPS posture (INF-003) |
| Cron/scheduler for 3 internal endpoints | blog scheduler, event scheduler, lead notifications (Bearer secrets) | INF-004: no production scheduler exists yet |
| SMTP (`SMTP_*`, `LEADS_NOTIFICATION_EMAIL`) | lead emails (outbox marks `not_configured` otherwise) | INF-001 |
| Shared hosting | NOT suitable — persistent process + background schedulers needed | Platform limitation |

Shared-hosting caveats do not apply: the app needs `next start` (or a supported Node platform
equivalent), not static export.

## 2. Build & start (verified)

- `npm ci` (lockfile consistent; `npm audit` shows only dev-chain advisories).
- `npm run build` — verified in an isolated dist dir (Turbopack, ~30 s compile + ~45 s type check).
- `npm run start` — verified (`next start` on :3300 in this audit): all routes served, admin
  auth works, APIs respond, static assets and uploads serve with correct headers.
- Environment validation: the app throws early when `CMS_SESSION_SECRET` is missing (<32 chars)
  and production refuses local media storage — fail-closed by design.

## 3. Database migrations

- Chain: 0000 → 0014 (latest 2026-11-16). Hand-written migrations 0010+ are additive/idempotent.
- **Rehearsal status:** the fresh-chain test (`test:migrations`) is BLOCKED in this environment
  (test role lacks CREATEDB); the chain was verified 2026-11-16 and the test DB carries the full
  applied chain. Before production: run `npm run db:migrate` against the production DB (staging
  first), with a backup taken immediately before (CFG-004).

## 4. Media persistence

- Dev/test: local disk (`public/uploads/cms/` + private `storage/cms-private/`).
- Production: S3 mandatory (driver refuses local in production). Files are content-addressed by
  UUID (immutable), so bucket-cached objects are safe. **Operator must configure the bucket +
  policy before go-live; uploads fail closed until then** (verified in this audit).

## 5. HTTPS / domain checklist (owner actions — proposed target `studypalacehub.wifrit.com`, unconfirmed)

1. DNS A/CNAME → host; 2. TLS certificate (Let's Encrypt or host-managed); 3. HTTPS redirect at
the proxy; 4. set `NEXT_PUBLIC_SITE_URL=https://…` (activates HSTS + `upgrade-insecure-requests`
+ secure cookie behaviour); 5. proxy forwards `X-Forwarded-Host`/`X-Forwarded-Proto` (Origin
checks depend on correct forwarding); 6. confirm CSP frame/external hosts still match; 7. no DNS
or domain changes were made by this audit.

## 6. Deployment rehearsal (executed in this audit — all 12 checks PASS)

Isolated production-like environment: fresh `next build` + `next start`, test database,
`CMS_STORAGE_DRIVER=local` (only media uploads behave differently from a real production host —
they fail closed, which is itself the production behaviour without S3):

1. Application builds ✓ 2. Application starts ✓ 3. PostgreSQL connects ✓ 4. Public pages load ✓
5. Admin login works with isolated test credentials ✓ (`test:auth-security` 12/12) 6. API
endpoints respond ✓ (leads 17/17, security 8/8 applicable checks) 7. CMS operations with
synthetic data ✓ (website-pages 26/26, homepage 16/16, country pages 19/19, blog 5/5 + admin UI)
8. Media URLs resolve ✓ (uploads serve with nosniff/immutable headers) 9. Security headers
present ✓ (6/6 incl. browser-level CSP) 10. Error handling works ✓ (404/401/403/409 verified)
11. **Restart cleanly** — server processes started/stopped repeatedly across suites without
residual state ✓ 12. No critical runtime errors ✓ (no page errors in any browser suite).

## 7. Production operations (gaps — owner side)

| Area | Status |
|---|---|
| Health check | No dedicated `/api/health` endpoint; a simple 200 route or monitor on `/robots.txt` suffices to start |
| Error monitoring / structured logging | None yet (Next default logging; suites scan logs) — recommend Sentry or equivalent |
| Uptime/alerting | None yet — owner prerequisite |
| Backups / PITR | **None yet — the largest operational risk** (Docker volume only); schedule `pg_dump` + test restores before real content accrues |
| Deployment + rollback plan | Historical docs referenced by KNOWN_ISSUES are absent from this checkout; keep the previous build artifact and DB backup; forward-only migrations |
| Scheduler cron | 3 internal endpoints need cron entries with their Bearer secrets (INF-004) |

## 8. Go-live blocker list (ordered)

1. Provision S3-compatible storage + private-original bucket policy; set `CMS_S3_*` env.
2. Provision PostgreSQL with least-privilege role + TLS; take first backup; test a restore.
3. Set production secrets (`CMS_SESSION_SECRET`, scheduler secrets, SMTP) — never from this repo.
4. Domain + TLS + proxy header configuration; set `NEXT_PUBLIC_SITE_URL` to the HTTPS origin.
5. Schedule the 3 cron endpoints.
6. Run `npm run db:migrate` (staging → production) after backup.
7. Smoke-test: login, publish, upload, lead submission, email outbox status.
