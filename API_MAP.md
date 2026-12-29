# API_MAP.md — implemented API routes

Generated 2026-11-18. 81 route files, ~175 exported HTTP method handlers, verified against
`app/api/**/route.ts` and `graph/repo-graph.md` §Route handlers. No credentials included.
Related database tables: [DATABASE_MAP.md](DATABASE_MAP.md).

## Interactive documentation (Swagger UI / OpenAPI)

| URL | What |
|---|---|
| `/api/docs` | Swagger UI (self-hosted `swagger-ui-dist`, same-origin assets; `script-src 'self'` CSP preserved, no CDN, no external validators) |
| `/api/openapi.json` | OpenAPI 3.0.3 spec for **all 128 implemented operations** (request bodies generated from the SAME zod schemas the routes validate — `z.toJSONSchema`, no duplicated validation) |

Implementation (documentation layer only, no business logic changed):
- `lib/openapi/endpoints.ts` — verified endpoint registry (128 ops: method, path, tag, params, body, real status codes, permission).
- `lib/openapi/spec.ts` — spec builder + **access gating** (`apiDocsState()`):
  - **Production:** disabled (404) by default; if `API_DOCS_ENABLED=true`, an admin session is required to view; Try-it-out always disabled.
  - **Dev/test:** enabled; mutations via the UI only on the **verified isolated test environment** (`CMS_TEST_URL` + `TEST_DATABASE_URL` set and `DATABASE_URL` identical to it — i.e. `npm run test:server`); everywhere else the UI is **GET-only** (`supportedSubmitMethods: ['get']`). Fail-closed.
- `app/api/openapi.json/route.ts`, `app/api/docs/route.ts`, `app/api/docs/static/[...file]/route.ts` — spec + UI + allow-listed static assets (exact file whitelist from `node_modules/swagger-ui-dist`, path-traversal-safe).
- Authentication: same-origin UI automatically sends the real HttpOnly `sp_admin_session` cookie — sign in at `/admin/login` in the same browser first. No JWT/Bearer was introduced; no cookies/secrets are displayed or stored by the UI.
- New dependency: `swagger-ui-dist@5.35.0` (MIT, framework-free static bundle; 0 vulnerabilities at install).

## Auth model (verified)

- All admin routes use `lib/cms/auth.ts`: DB-backed session cookie checked via
  `verifyAdmin()`/`requireAdmin()`; fine-grained RBAC via
  `authorizeAdmin(request, { mutating, permission })` — which also performs the Origin/CSRF
  check on mutations. Permissions come from `admin_roles`/`admin_permissions` join tables.
- `lib/auth.ts` (legacy visitor auth) is used by **no** route under `app/api/`.
- Internal scheduler routes use a Bearer token (`timingSafeEqual`); they 404 when the secret
  env is unset, and the secret must be ≥ 32 chars.
- Public POST routes enforce Origin check + per-IP rate limits (+ idempotency keys).

## PUBLIC (no session; Origin check + rate limits on POST)

| Method | Path | Purpose | Route file | Validation | Service / DB tables |
|---|---|---|---|---|---|
| GET | `/api/content/[type]` | Public summaries (type=countries/universities) | `app/api/content/[type]/route.ts` | `contentTypeSchema` | `countries`, `universities` |
| GET | `/api/content/countries/[slug]/universities` | Published universities for a country | `app/api/content/countries/[slug]/universities/route.ts` | — | `countries`, `universities` |
| GET | `/api/search?q=` | Public keyword search; `q` is limited to 160 characters and returns up to eight published Countries, Universities, Country Posts, Blogs, Events and visible Gallery Albums with relevance scores. English words are ANDed; a small Roman-Hindi dictionary expands fees/cost, affordability, requirements, admission process and college/university terms. Draft and archived rows are excluded; root-slug collisions use existing legacy paths. | `app/api/search/route.ts` | query length + deterministic normalization | published CMS tables and snapshots |
| POST | `/api/events/[slug]/register` | Public event registration (idempotent; creates lead + outbox row) | `app/api/events/[slug]/register/route.ts` | `registrationSchema` (inline) | `cms_events`, `cms_event_registrations`, leads + outbox |
| POST | `/api/leads` | Public lead submission (all enquiry forms) | `app/api/leads/route.ts` | `leadSubmissionSchema` + `parseLeadFields` (`lib/leads/schema.ts`) | `leads` (+ `lead_notifications`) |
| GET | `/sitemap.xml` | Generated sitemap | `app/sitemap.ts` | — | `lib/seo/site-sitemap.ts` |

Frontend callers of public endpoints: `components/leads/useLeadSubmit.ts`,
`components/cms/events/` public registration form, `lib/cms` public readers.

## ADMIN (session + permission required; CSRF Origin check on mutations)

### Auth / session

| Method | Path | Purpose | Permission | Notes |
|---|---|---|---|---|
| POST | `/api/admin/login` | Login (brute-force protection) | public, rate-limited | `loginSchema`; touches `admin_sessions`, `admin_login_attempts`, audit |
| POST | `/api/admin/logout` | Revoke session | session | best-effort revoke |
| GET | `/api/admin/me` | Current admin + permission keys | session | dashboard shell |
| POST | `/api/admin/signup` | **Disabled stub — always 404** | — | intentionally dead |
| GET | `/api/admin/overview` | Dashboard counts | any session | `countries`, `universities`, `cms_content` |

### Generic CMS documents (homepage/navbar/footer/site-pages/pages)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/PUT | `/api/admin/homepage` | `cms.pages.write` | registry component validation; tables `cms_pages`(`__homepage`), `cms_page_versions`, `cms_sections`, `cms_seo`, audit |
| GET/PUT | `/api/admin/navbar` | `cms.pages.write` | doc `__navbar`; inline href guards |
| GET/PUT | `/api/admin/footer` | `cms.pages.write` | doc `__footer` |
| GET/PUT/DELETE | `/api/admin/pages` | PUT/DELETE `cms.pages.write` | live-route page overrides → `cms_page_overrides` |
| GET/PUT/DELETE | `/api/admin/site-pages/[page]` | `cms.pages.write` | per-key website-page documents; placeholder guard |

All publish paths in this group revalidate via `lib/cms/revalidate.ts`.

### Countries / Universities / Component templates

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST | `/api/admin/countries` | POST `cms.countries.write` | `countryCreateSchema`; `countries`, media refs; audit `country.created`. Optional `template` (`blank` / `russia`): created inactive and last; `russia` also saves a draft country page (version 1) in the same transaction |
| PATCH/DELETE | `/api/admin/countries/[id]` | `cms.countries.write` | `countries`; a body of exactly `{ isActive }` changes only the status (`countryStatusSchema`); a body of exactly `{ move: "up" \| "down" }` moves it one place in the shared order (`countryMoveSchema`); audit `country.reordered` / `country.updated` / `country.activated` / `country.deactivated`, `country.deleted` |
| GET/PUT | `/api/admin/countries/[id]/page` | `cms.countries.write` | country page builder; `countryPageSaveSchema` (`lib/cms/country-page-schema.ts`); `cms_pages`(`country-<id>`) + versions/sections/seo |
| POST | `/api/admin/countries/[id]/top` | `cms.countries.write` | Move-to-Top ordering |
| GET/POST | `/api/admin/universities` | POST `cms.universities.write` | inline zod |
| GET/PATCH/DELETE | `/api/admin/universities/[id]` | PATCH/DELETE `cms.universities.write` | `universities` |
| GET/PUT | `/api/admin/universities/[id]/page` | PUT `cms.universities.write` | university page builder; 16-section allowlist (`lib/cms/validation.ts`) |
| GET | `/api/admin/university-workspace/countries` (+ `.../universities`) | any session | workspace pickers |
| GET/POST/DELETE | `/api/admin/component-templates` (+`/[id]`) | `cms.universities.write` | `cms_component_templates` |
| PATCH | `/api/admin/content` (+`/[id]`, `[id]/top`) | `cms.pages.write` / `cms.countries.write` | `cms_content` entries |

### Blogs (Collections Blog CMS)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST | `/api/admin/blogs` | `cms.blog.write` | `articleSchema` (`lib/cms/blogs/validation.ts`) |
| GET/PUT/DELETE | `/api/admin/blogs/[id]` | `cms.blog.write` | read/save draft/delete |
| POST | `/api/admin/blogs/[id]/publish` / `unpublish` / `archive` | `cms.blog.publish` | publish writes versions + revalidates `/collections/blog` + article path |
| POST | `/api/admin/blogs/[id]/duplicate` | `cms.blog.write` |  |
| GET | `/api/admin/blogs/[id]/versions` | `cms.blog.write` | version history (editor normally gets versions via `GET [id]`) |
| POST | `/api/admin/blogs/[id]/workflow` | `cms.blog.write` | review transitions enforced server-side (`TRANSITIONS` in `lib/cms/blogs/workflow.ts`) |
| POST | `/api/admin/blogs/permanent-delete` | `cms.blog.publish` | bulk permanent delete; writes deletion marker in `cms_audit_logs.old_values` |
| GET | `/api/admin/blogs/listing` | any session | dashboard listing (legacy + CMS) |
| GET/POST | `/api/admin/blogs/import-legacy` | `cms.blog.publish` | legacy import plan/run; 503 when markers unavailable |
| GET/POST/DELETE | `/api/admin/blog-redirects` | POST/DELETE `cms.blog.publish` | `cms_page_redirects` |
| GET/POST/PATCH/DELETE | `/api/admin/blog-authors` (+`/[id]`) | GET `cms.blog.write`; mutations `cms.blog.publish` | `cms_blog_authors` |
| GET/POST/PATCH/DELETE | `/api/admin/blog-categories` (+`/[id]`) | same | `cms_blog_categories` |
| GET/POST/PATCH/DELETE | `/api/admin/blog-tags` (+`/[id]`) | same | `cms_blog_tags` |
| GET/POST/PUT/DELETE | `/api/admin/blog-templates` (+`/[id]`) | `cms.blog.write` | `cms_blog_templates` |
| GET | `/api/admin/blog-team` | `cms.blog.publish` | reviewer picker (admin_users + roles) |
| POST | `/api/admin/internal-link-search` | `cms.posts.read` | rich-text internal link search |

### Events

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST | `/api/admin/events` | `cms.events.write` | inline zod (`lib/cms/events`) |
| GET/PUT | `/api/admin/events/[id]` | `cms.events.write` | draft read/save |
| DELETE | `/api/admin/events/[id]` | `cms.events.write` (never-published draft); `cms.events.write` + `cms.events.publish` (any other event) | permanent delete of any event with ALL its registrations, in one transaction; clears the optional Gallery album link; audit `event.permanently_deleted` |
| POST | `/api/admin/events/[id]/publish` / `unpublish` / `archive` / `cancel` / `duplicate` | publish/unpublish/archive/cancel `cms.events.publish`; duplicate `cms.events.write` | `cms_events` + versions |
| POST/DELETE | `/api/admin/events/[id]/schedule` | `cms.events.publish` | scheduled publish / cancel |
| GET | `/api/admin/events/registrations` | `cms.events.registrations.read` | `cms_event_registrations` |
| PATCH | `/api/admin/events/registrations/[id]` | `cms.events.registrations.update` | status update + audit |

### Gallery

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST | `/api/admin/gallery/albums` | `cms.gallery.write` |  |
| GET/PUT | `/api/admin/gallery/albums/[id]` | `cms.gallery.write` | album draft + published snapshots |
| DELETE | `/api/admin/gallery/albums/[id]` | `cms.gallery.write` for never-published drafts; plus `cms.gallery.publish` for published, archived or previously published | permanent transactional deletion of album JSON, cascading versions and album-path redirects; preserves categories, Events, Media Library rows and files; audit `gallery.permanently_deleted` |
| POST | `/api/admin/gallery/albums/[id]/[action]` | per-action (`cms.gallery.*`) | publish/unpublish/archive/restore/duplicate |
| GET/POST | `/api/admin/gallery/categories` | GET `cms.gallery.write`; POST `cms.gallery.categories.manage` |  |
| PUT/DELETE | `/api/admin/gallery/categories/[id]` | `cms.gallery.categories.manage` | RESTRICT-guarded |
| POST | `/api/admin/gallery/categories/reorder` | `cms.gallery.categories.manage` |  |
| GET | `/api/admin/gallery/events` | `cms.gallery.write` | event options for album linking |

### Media / Posts (legacy workspace) / Leads

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST | `/api/admin/media` | GET `cms.media.read`; POST `cms.media.write` | upload w/ MIME sniffing; `cms_media`, storage adapter |
| PATCH/DELETE | `/api/admin/media/[id]` | `cms.media.write` | delete blocked while referenced (`lib/cms/media-references.ts`) |
| GET/POST/PATCH/DELETE | `/api/admin/posts` (+`/[id]`, `[id]/status`, `[id]/duplicate`, `[id]/universities/*`) | GET `cms.posts.read`; mutations `cms.posts.write` | legacy posts workspace; `cms_content`, `cms_page_universities` |
| GET/PATCH | `/api/admin/leads` (+`/[id]`) | GET `leads.read`; PATCH `leads.update` | `leadListQuerySchema`/`leadUpdateSchema` (`lib/leads/admin.ts`); optimistic concurrency; **no delete endpoint exists** |
| POST | `/api/admin/leads/[id]/notify` | `leads.update` | re-send notification |

## INTERNAL / SCHEDULER (Bearer token; 404 if secret unset)

| Method | Path | Auth | Service | Notes |
|---|---|---|---|---|
| POST | `/api/internal/blog-scheduler` | `Bearer $BLOG_SCHEDULER_SECRET` | `runDueBlogSchedules` (`lib/cms/blogs/scheduler.ts`) | publishes due scheduled blog revisions |
| POST | `/api/internal/event-scheduler` | `Bearer $EVENT_SCHEDULER_SECRET` | `runDueEventSchedules` + `revalidateEventPaths` | publishes due scheduled events |
| POST | `/api/internal/lead-notifications` | `Bearer $LEADS_CRON_SECRET` | `processLeadNotifications` (`lib/leads/notifications.ts`) | retries pending email outbox rows |

⚠ **Deployment gap:** no production scheduler exists in the repo — an external cron must call
these every few minutes (documented in route comments; see `work/SMTP_AND_SCHEDULED_JOBS.md`).
Test caller: `work/run-blog-cms-with-scheduler.mjs` (see [TESTING_MAP.md](TESTING_MAP.md)).

## Routes with no frontend caller (verified by grep + graph unresolved-fetch check)

- `POST /api/admin/signup` — disabled stub (intentional).
- `/api/admin/blog-templates` + `[id]` — no `fetch` found in source (orphaned or awaiting UI).
- `GET /api/admin/blogs/[id]/versions` — editor receives versions via `GET /api/admin/blogs/[id]`.
- The 3 scheduler routes — external cron only (expected).
- Graph check: **0 unresolved `fetch("/api/...")` calls** (see `graph/repo-graph.md`).

## Root-level URLs (2026-11-23)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/admin/root-slugs?slug=&type=&id=&savedSlug=` | any signed-in admin (`authorizeAdmin`, non-mutating) | Read-only availability of `/{slug}` for the CMS URL panel; writes re-check with `claimRootSlug` (`lib/cms/root-slugs`) |

Media upload availability (2026-11-25): authorized `POST /api/admin/media` returns 503 before processing when `CMS_STORAGE_DRIVER=disabled` or persistent storage is unconfigured. Authorization and CSRF checks still run first. Existing Media Library GET remains available.
