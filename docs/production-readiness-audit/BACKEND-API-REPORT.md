# BACKEND-API-REPORT.md — Production-Readiness Audit (2026-11-22)

Evidence-based inventory and verification of every API route. Counts and guards were derived
from source by this audit (not from historical reports).

## 1. Inventory (verified from source, 2026-11-22)

| Metric | Value |
|---|---|
| Route files under `app/api/` | **84** `route.ts` files |
| Exported HTTP handlers | **131** (GET 42, POST 40, PUT 12, PATCH 10, DELETE 15, +12 via 6 taxonomy factory re-exports) |
| Middleware (`middleware.ts`) | none — every route enforces its own guard (by design) |

### Guard architecture (`lib/cms/auth.ts`)

- `verifyAdmin()` (auth.ts:101) — validates signed `sp_admin_session` cookie against the
  server-side `admin_sessions` table (not revoked, not expired, admin active). 8-hour cookie,
  HMAC-SHA256-signed payload `{sub, sid, exp}`, secret `CMS_SESSION_SECRET` ≥32 chars.
- `hasAdminPermission(adminId, permission)` (auth.ts:154) — RBAC join
  `admin_user_roles → admin_role_permissions → admin_permissions`.
- `authorizeAdmin(request, { mutating, permission })` (auth.ts:224) — the shared gate:
  Origin/CSRF check when `mutating:true` → `verifyAdmin` → `hasAdminPermission`.
  Every mutating admin handler passes `mutating: true`.
- `originIsValid(request)` (auth.ts:193) — Origin must match `Host`/`X-Forwarded-Host`/
  `NEXT_PUBLIC_SITE_URL` (CSRF defence for cookie-authenticated mutations).
- `readJsonBody(request, maxBytes)` (lib/cms/request.ts:5) — streaming body reader with hard
  size caps (20 KB leads, 10 KB event registrations, 10 MB + 256 KB multipart for media).

### Route classes and their protection

| Class | Routes | Protection (verified) |
|---|---|---|
| Admin CRUD (`/api/admin/**`) | 74 files | `authorizeAdmin` with per-module permissions (`cms.pages.write`, `cms.countries.write`, `cms.universities.write`, `cms.blog.write`, `cms.blog.publish`, `cms.events.write`, `cms.events.publish`, `cms.events.registrations.read/update`, `cms.gallery.write/publish`, `cms.gallery.categories.manage`, `cms.media.read/write`, `cms.posts.read/write`, `leads.read/update`) |
| Login | `/api/admin/login` | public by design; Origin check + per-account (5/15 min) and per-IP (30/15 min) brute-force limits via `admin_login_attempts` (hashed email/IP), 429 + Retry-After |
| Logout | `/api/admin/logout` | Origin check + session revoked server-side |
| Signup | `/api/admin/signup` | **disabled — always 404** (historic plaintext-password hole removed) |
| Public reads | `/api/content/[type]`, `/api/content/countries/[slug]/universities` | public read-only summaries of active/published records |
| Public forms | `/api/leads`, `/api/events/[slug]/register` | Origin check, body caps, honeypot (events), per-IP limits (leads 20/h, registrations 10/h), IP HMAC-hashed, idempotency keys |
| Internal cron | `/api/internal/{blog-scheduler,event-scheduler,lead-notifications}` | Bearer secret ≥32 chars, constant-time compare, 404 when unset |
| API docs | `/api/docs`, `/api/openapi.json`, `/api/docs/static/[...file]` | disabled unless `API_DOCS_ENABLED=true`; in production additionally requires an admin session; static assets served from a 4-file allow-list (no traversal) |

### Routes with no auth (all intentional, none unguarded-by-omission)

The two public content reads, the two public forms, login/logout, the disabled signup, the
docs static allow-list, and `/api/admin/me` (returns only the caller's own identity — has
`verifyAdmin` but intentionally no permission check).

## 2. Contract verification executed (this audit)

Executed against the isolated production build (:3300) and dev-mode test server (:3400),
database `studypalace_test`:

| Area | Suite | Result |
|---|---|---|
| Auth/session/RBAC/CSRF/error hygiene | `test:auth-security` | **12/12 PASS** |
| Builder/template/media APIs: 401/403/400/unsafe-URL/upload rules/concurrency | `test:security` | **11/11 PASS** (dev server); production build additionally verified to **fail closed** on media uploads without S3 (`lib/cms/storage.ts:26-28` throws "Production CMS media must use persistent S3-compatible storage" → generic 500) |
| Leads RBAC, search, filters, pagination, stale-edit 409, retry email | `test:leads` | **17/17 PASS** |
| Website-pages API security (auth, permission, CSRF, unknown page, unsafe links/slugs/files, stale saves) | `test:website-pages` | PASS (within **26/26**) |
| Information pages publish workflow | `test:information-pages` | **7/7 PASS** |
| Homepage CMS document API | `test:homepage-cms` | **16/16 PASS** |
| Country page APIs (all 19 real countries) | `test:country-pages` | **19/19 PASS** (after R-001) |
| Admin navigation (all sidebar destinations) | `test:admin-navigation` | **6/6 PASS** (after R-003) |
| Events lifecycle incl. permanent delete + rollback guard | `test:event-permanent-delete` | **30/30 PASS**, 1 BLOCKED (test role may not create the failure-injection trigger — deliberate least-privilege guard, documented limitation) |
| Gallery albums: publish/update/delete | `test:gallery-youtube`, `test:gallery-permanent-delete` | **9/9** and **6/6 PASS** |
| University HTTP contracts, builder save, builder components | `test:university-http`, `test:builder-save`, `test:builder-components` | PASS (exit 0; cleanup counts match; `restoredExactly: true`) |

## 3. Error handling and response hygiene (verified)

- Invalid sessions → 401; valid session without permission → 403; invalid input → 400 with
  field-level messages; stale concurrent saves → 409; unknown routes → 404.
- Error bodies are generic and uncached; no stack traces, SQL or internal config values leak
  (verified by `test:auth-security` and `test:security` suites, including log scans).
- Password hashes never appear in any response; login errors are identical for unknown accounts
  and wrong passwords (no account enumeration).

## 4. Findings

| ID | Severity | Finding | Status |
|---|---|---|---|
| AUD-011 | P3 (test only) | `scripts/test-country-pages.mjs` crashed on inactive countries and leaked fixtures — fixed (R-001) | CLOSED |
| AUD-012 | P2→P0 risk if unaddressed at deploy | Production media upload requires S3 configuration; without it every upload 500s (fail-closed, generic message) | DOCUMENTED — deployment prerequisite (INF-002) |
| AUD-013 | P4 | `/api/admin/me` returns the caller's own permission list without a permission check — intentional and safe (own identity only) | NOTED |
| — | P3 | 21 ESLint errors in blog/internal-link module (APP-009, re-verified) — code-quality debt, no runtime impact found | OPEN |
| CFG-003 | P4 | `/api/admin/blog-templates*` has no frontend caller (orphaned API) | OPEN (owner decision) |

## 5. Untested / not executed

- `test:blog-cms` (requires the scheduler-enabled runner and `BLOG_SCHEDULER_SECRET`; TEST-001).
  Blog admin UI/workspace suites were run instead (see TEST-MATRIX.md).
- Destructive-failure rollback for events is BLOCKED by the test role's privileges (the app's
  own transaction rollback is exercised for gallery/media and blog deletion markers instead).
- No load/flood testing (out of scope per authorization rules; rate limits were verified
  functionally at small bounded counts).
