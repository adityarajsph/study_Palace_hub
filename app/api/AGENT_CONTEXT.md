# CMS API slice - Universities and Countries

All admin routes share `lib/cms/auth.ts#authorizeAdmin`: a valid signed `sp_admin_session` cookie (admin row must still exist) and, for POST/PUT/PATCH/DELETE, an `Origin` header matching this site. DB access is Drizzle (`getDb()` from `@/drizzle`).

## Endpoints
- `POST /api/admin/login` - email + password -> sets the session cookie (origin-checked, constant-ish timing)
- `POST /api/admin/logout` - clears the cookie
- `GET /api/admin/me` - current admin
- `POST /api/admin/signup` - DISABLED (404); admins are created with `npm run admin:create`
- `GET/POST /api/admin/content?type=universities|countries` - composed CMS entries (`cms_content`); protected GET accepts status, title/slug query, recent-update window, sort mode, and page/pageSize; returns database status counts and country component totals
- `PATCH/DELETE /api/admin/content/:id` - country ordering changes run under the shared transaction advisory lock; publishing draft entries moves them to position 1 and deletion compacts published positions
- `PATCH /api/admin/content/:id/top` - transactional Move to Top for a country; persists updated positions under the shared ordering lock
- `GET/PUT/DELETE /api/admin/pages?type=&slug=` - saved text edits for the existing code-defined pages (`cms_page_overrides`); PUT replaces, empty overrides deletes
- `GET/POST /api/admin/countries` and `GET/PATCH/DELETE /api/admin/countries/:id` - protected relational country CRUD with server validation, filters, pagination, counts, and order locking; `POST /api/admin/countries/:id/top` moves a country to the top transactionally.
- `GET/POST /api/admin/universities` and `GET/PATCH/DELETE /api/admin/universities/:id` - protected relational university CRUD; country assignments are checked against `countries.id` in the transaction.
- `GET/PUT /api/admin/universities/:id/page` - protected University Page Builder endpoint. GET returns the latest private draft snapshot (when one exists) and the current public version separately; PUT runs under a per-university advisory lock (last save wins since 2026-12-31: a newer version is not a conflict, every save adds a version; publishing needs no content review), validates component and media data, snapshots draft saves without changing published rows, applies publish changes transactionally, or unpublishes the CMS page only (the canonical `universities.published` flag is never changed by unpublishing, so the university stays in listings and its standard `/universities/[slug]` route). University section instance IDs, component order, SEO, content and inherited-legacy source attribution are versioned in PostgreSQL.
- `GET /api/admin/overview` - dashboard statistics and recent country/university records from PostgreSQL.
- `GET /api/content/countries|universities` - public relational summaries from active countries and published universities only, including current country relations and order. The Navbar, country listing, university listing, and selected homepage showcases consume this API.
- `GET /api/content/countries/:slug/universities` - published university names for the selected active country, used by the mega-menu detail panel.

Every save calls `revalidatePublicPage` (`lib/cms/revalidate.ts`) so `/universities/<slug>` and `/countries/<slug>` refresh immediately. Public country summaries are sorted by persisted `sort_order`; drafts are excluded.

## Setup
`.env.local` (see `.env.example`): `DATABASE_URL`, `CMS_SESSION_SECRET` (32+ chars). Then `npm run db:generate`, `npm run db:migrate`, `ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run admin:create`.

## Posts CMS API
- `GET/POST /api/admin/posts` provides authenticated Postgres list/create with search, status/country filters, ordering, pagination, status counts, Zod validation, transactional related rows, audit entries, and public path revalidation.
- `GET/PATCH/DELETE /api/admin/posts/:id` reads/updates/removes one post. Update replaces section and university relations atomically, saves a version snapshot, and validates country/university ownership. Create/update validation failures include administrator-readable `fieldErrors` from `describePostIssues` while preserving strict Zod rejection and raw issues for diagnostics.
- `POST /api/admin/posts/:id/duplicate` creates a draft copy with independent sections, SEO row, version, and university relations. It uses the shared advisory slug lock.
- Mutations use `authorizeAdmin` (signed active admin plus same-site `Origin`). The public reader is in `lib/cms/posts.ts` and filters by published status, active country, and publication time.
- University filters use Drizzle `inArray` to bind UUID IDs safely. Do not replace this with hand-built SQL array interpolation.
- `/api/admin/posts/:id/universities` and its `/:universityId` child manage post associations. Creating a canonical university and linking it are one transaction; removing a relation never deletes the global university.
- `/api/admin/posts/:id/status` checks publication prerequisites and writes audit/revalidation records.
- `/api/admin/media` lists/uploads images after permission checks, byte-signature validation, and size limits. `/api/admin/media/:id` edits metadata and only deletes unreferenced files while holding the shared media-reference advisory lock.
- Media binaries are kept out of PostgreSQL. Local storage is development-only; production requires configured S3-compatible storage.
- `GET/POST /api/admin/component-templates` and `DELETE /api/admin/component-templates/:id` - approved reusable university components (`cms_component_templates`). GET needs `cms.dashboard.view`; POST/DELETE need `cms.universities.write` plus same-site origin. POST validates one strict university section (never Hero), requires `confirmedGeneric: true`, rejects content that names the source university, checks media references, and writes an audit row. Templates are only copied into a page's editor state; saving or deleting a template never changes any page or draft. `/api/admin/media/:id` DELETE treats template references as in use.
- University page PUT (2026-11-12): body capped at 1 MB; inherited attribution is server-owned (kept from the previous version even if the client sends null); publishing inherited or flagged content returns 409 `{ reviewRequired, flags }` unless `inheritedReviewConfirmed: true`, and the confirming admin/time is stored in the version snapshot (`review`). GET returns `otherUniversityNames` and the stored `contentSource` for published pages. Template POST body capped at 256 KB. Media POST refuses uploads without a numeric Content-Length (411). `/admin` and `/api/admin` send X-Frame-Options DENY, CSP frame-ancestors 'none', nosniff and same-origin Referrer-Policy (next.config.ts).
- University page PUT validation failures return 400 with `fieldErrors` (e.g. "Accreditation › item 1 › Title is required", built by `describeUniversityPageIssues` in lib/cms/validation.ts) alongside the raw `issues`; the schema itself is unchanged.
- `GET/PUT /api/admin/countries/:id/page` (permission `cms.countries.write`, Origin-checked, 1 MB body cap, per-country advisory lock, `expectedVersion` concurrency, Media Library references checked): GET returns the country, page status, latest saved snapshot, built-in overrides and country names; PUT `action` = `draft` (new version only; the public page is unchanged), `publish` (requires an active country and a hero title; 409 `reviewRequired` with flags when text mentions another country until `reviewConfirmed`), `unpublish`, `archive`, `restore` (status changes keep content and history). Never modifies the country record, universities, posts or other pages; revalidates `/countries/<slug>` (+ alias) and `/countries`. Audit actions `country_page.*`.
- `GET/PUT /api/admin/homepage` (permission `cms.pages.write`, Origin-checked, 2 MB cap, advisory lock, `expectedVersion` concurrency, Media Library references checked, unknown component types/keys and unsafe links rejected with `fieldErrors`): GET returns status/latest snapshot (`?versions` history, `?version=N` one snapshot); PUT `action` = `draft` (never changes the live page), `publish` (atomic replace of `cms_sections`; refuses an all-hidden page), `unpublish` (back to the original homepage). Audit actions `homepage.*`; revalidates `/`.
- `GET/PUT /api/admin/footer` (2026-11-13): the shared site footer, same contract and safeguards as `/api/admin/homepage` (both built by `createCmsDocumentHandlers` in `lib/cms/homepage/store.ts`; the homepage route's behaviour and messages are unchanged). The document must be exactly one visible `footer` component; publish/unpublish revalidate `/` as a layout (every public page). Audit actions `footer.*`, entity `cms_footer`, slug `__footer`.

## Update 2026-11-13: leads, navbar, sessions

- `leads/route.ts` (public POST): Origin check, 20 KB body cap, strict per-form validation (400 + field messages), 20 leads/hour per hashed IP (429 + Retry-After), idempotent create (201 new / 200 existing), response = `{ data: { reference } }` only; the email is sent after the response (`after`) through the outbox.
- `admin/leads/route.ts` (GET, `leads.read`), `admin/leads/[id]/route.ts` (GET `leads.read`; PATCH `leads.update`, Origin, `expectedUpdatedAt` → 409, audit `lead.updated` without note text), `admin/leads/[id]/notify/route.ts` (POST `leads.update`; requeue + send; audit `lead.notification_retried`; never reports an unsent email as sent).
- `internal/lead-notifications/route.ts` (POST): processes due notifications for a scheduler; requires `Authorization: Bearer $LEADS_CRON_SECRET` (≥ 32 chars, constant-time compare); 404 when the secret is not configured.
- `admin/navbar/route.ts`: Global Navbar document (`__navbar`) via `createCmsDocumentHandlers` (`cms.pages.write`); refuses admin/API/build paths, non-path/https links, hiding the navbar or every link; publish/unpublish revalidates the root layout.
- `admin/site-pages/[page]/route.ts`: publishing is refused while any visible component contains "[TO BE PROVIDED" (draft saves allowed).
- `admin/login`: Origin check, 5 failures per account / 30 per IP in 15 minutes → 429 (hashed identifiers in `admin_login_attempts`), server-side session row (`admin_sessions`); `admin/logout` revokes the row; `admin/me` includes the admin's permission keys.

## Blog CMS routes (hand-written)

Permissions/Auth: read = `cms.blog.write`; publish/unpublish/archive/schedule/approve, taxonomy writes, redirects writes, legacy import, team list = `cms.blog.publish`. Mutations require same-origin (CSRF).

- `admin/blogs/route.ts` (list with counts/filters/pagination; create), `admin/blogs/[id]/route.ts` (get with versions/events; save with optimistic version; delete never-published drafts), `[id]/publish|unpublish|archive|duplicate|versions`, `[id]/workflow/route.ts` (submit/request changes/approve/schedule/cancel/assign/restore/restore revision), `admin/blogs/import-legacy/route.ts` (GET dry run, POST import).
- `admin/events/[id]/route.ts` DELETE: permanent deletion of any event with all its registrations (owner-approved; registrations never block). Permission: never-published drafts need `cms.events.write`; any other event needs `cms.events.write` + `cms.events.publish`. One transaction (`deleteEvent`): lock the event, delete its registrations, clear the optional Gallery album link (draft and live copy), remove its redirects, delete the event (versions and review history cascade), write `event.permanently_deleted`. Leads, universities, media and Gallery albums are never deleted. Revalidates the Event, Gallery and homepage pages.
- `admin/blog-authors`, `admin/blog-categories`, `admin/blog-tags` (+ `[id]`): taxonomy CRUD via `lib/cms/blogs/taxonomy.ts`.
- `admin/blog-redirects/route.ts`: Blog-only 301 redirects in `cms_page_redirects`.
- `admin/blog-team/route.ts`: active admins holding `cms.blog.write` (assignment list).
- `admin/blog-templates/route.ts` (+ `[id]`): built-in (read-only, `builtin:<key>`) and custom templates.
- `internal/blog-scheduler/route.ts`: scheduler trigger for cron; Bearer secret only.

- `admin/blogs/listing/route.ts`: published Blog articles + listing cards for the Listing Page Designer (any signed-in admin; published content only).

## API documentation layer (Swagger UI / OpenAPI) — hand-written, 2026-11-18

Permissions/Auth: the documentation routes are not business endpoints. `openapi.json/route.ts` and `docs/route.ts` are disabled (404) in production unless `API_DOCS_ENABLED=true` (then a valid admin session is required via `verifyAdmin`). In development/test they are enabled; the docs UI runs same-origin so the real HttpOnly `sp_admin_session` cookie is sent automatically — no auth is bypassed and no secrets are exposed.

- `openapi.json/route.ts` — GET returns the OpenAPI 3.0.3 spec (all 128 implemented operations) built per request from `lib/openapi/spec.ts`; `Cache-Control: no-store`. Spec body schemas are converted from the same zod schemas the routes validate (no duplicated validation logic).
- `docs/route.ts` — GET returns the Swagger UI page (self-hosted `swagger-ui-dist` assets, inline initializer; `robots: noindex`). Interactive `Try it out` is gated by `apiDocsState()`: all methods on the verified isolated test environment (`CMS_TEST_URL` + `TEST_DATABASE_URL` set and `DATABASE_URL` identical to it), GET-only elsewhere, never available in production.
- `docs/static/[...file]/route.ts` — serves an exact allow-list of `node_modules/swagger-ui-dist` files (bundle JS, CSS, favicons) with no path traversal; 1-day cache, `nosniff`.

Do not add endpoints to the spec by hand without verifying the route; the registry lives in `lib/openapi/endpoints.ts` and must stay in sync with `app/api/**` (compare with `graph/repo-graph.json` `routes.handlers`).


### Media upload availability (2026-11-25)
`POST /api/admin/media` checks storage readiness after authorization/Origin checks and before buffering/optimizing the upload. Disabled or unconfigured persistent storage returns 503 with an actionable message. GET/metadata/publishing behavior is unchanged.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 91 source file(s) in `app/api/` and its subfolders that have no AGENT_CONTEXT.md of their own. Paths are repo-relative; `(type)` = `import type` only.

### `admin/blog-authors/[id]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blog-authors/[id]` (entry point)
- Dependencies: `lib/cms/blogs/taxonomy.ts`
- Consumers: none

### `admin/blog-authors/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blog-authors` (entry point)
- Dependencies: `lib/cms/blogs/taxonomy.ts`
- Consumers: none

### `admin/blog-categories/[id]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blog-categories/[id]` (entry point)
- Dependencies: `lib/cms/blogs/taxonomy.ts`
- Consumers: none

### `admin/blog-categories/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blog-categories` (entry point)
- Dependencies: `lib/cms/blogs/taxonomy.ts`
- Consumers: none

### `admin/blog-redirects/route.ts`
- Runtime: server · Kind: route `/api/admin/blog-redirects` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/blogs/api.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers: none

### `admin/blog-tags/[id]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blog-tags/[id]` (entry point)
- Dependencies: `lib/cms/blogs/taxonomy.ts`
- Consumers: none

### `admin/blog-tags/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blog-tags` (entry point)
- Dependencies: `lib/cms/blogs/taxonomy.ts`
- Consumers: none

### `admin/blog-team/route.ts`
- Runtime: server · Kind: route `/api/admin/blog-team` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/blog-templates/[id]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blog-templates/[id]` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/blogs/api.ts`, `lib/cms/blogs/rich-text.ts`, `lib/cms/blogs/validation.ts`, `lib/cms/media-references.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers: none

### `admin/blog-templates/route.ts`
- Runtime: server · Kind: route `/api/admin/blog-templates` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/blogs/rich-text.ts`, `lib/cms/blogs/starter-templates.ts`, `lib/cms/blogs/validation.ts`, `lib/cms/media-references.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers: none

### `admin/blogs/[id]/archive/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blogs/[id]/archive` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/blogs/api.ts`, `lib/cms/blogs/seo.ts`, `lib/cms/blogs/workflow.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`
- Consumers: none

### `admin/blogs/[id]/duplicate/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blogs/[id]/duplicate` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/blogs/api.ts`, `lib/cms/blogs/public.ts` (type), `lib/cms/blogs/workflow.ts`
- Packages: `drizzle-orm`, `next/server`, `node:crypto`
- Consumers: none

### `admin/blogs/[id]/publish/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blogs/[id]/publish` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/blogs/api.ts`, `lib/cms/blogs/public.ts` (type), `lib/cms/blogs/rich-text.ts`, `lib/cms/blogs/seo.ts`, `lib/cms/blogs/validation.ts`, `lib/cms/blogs/workflow.ts`, `lib/cms/media-references.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`
- Consumers: none

### `admin/blogs/[id]/route.ts`
- Runtime: server · Kind: route `/api/admin/blogs/[id]` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/blogs/api.ts`, `lib/cms/blogs/public.ts` (type), `lib/cms/blogs/rich-text.ts`, `lib/cms/blogs/validation.ts`, `lib/cms/blogs/workflow.ts`, `lib/cms/media-references.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/blogs/[id]/unpublish/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blogs/[id]/unpublish` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/blogs/api.ts`, `lib/cms/blogs/seo.ts`, `lib/cms/blogs/workflow.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`
- Consumers: none

### `admin/blogs/[id]/versions/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blogs/[id]/versions` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/blogs/[id]/workflow/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blogs/[id]/workflow` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/blogs/api.ts`, `lib/cms/blogs/public.ts` (type), `lib/cms/blogs/validation.ts`, `lib/cms/blogs/workflow.ts`, `lib/cms/scheduling.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers: none

### `admin/blogs/import-legacy/route.ts`
- Runtime: server · Kind: route `/api/admin/blogs/import-legacy` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/blogs/legacy.ts`, `lib/cms/blogs/store.ts`
- Packages: `next/cache`, `next/server`
- Consumers: none

### `admin/blogs/listing/route.ts`
- Runtime: server · Kind: route `/api/admin/blogs/listing` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/blogs/public.ts`, `lib/cms/blogs/store.ts`, `lib/cms/site-pages/blog.ts`
- Packages: `next/server`
- Consumers: none

### `admin/blogs/permanent-delete/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/blogs/permanent-delete` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/blogs/api.ts`, `lib/cms/blogs/seo.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`
- Consumers: none

### `admin/blogs/route.ts`
- Runtime: server · Kind: route `/api/admin/blogs` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/blogs/api.ts`, `lib/cms/blogs/public.ts` (type), `lib/cms/blogs/rich-text.ts`, `lib/cms/blogs/validation.ts`, `lib/cms/blogs/workflow.ts`, `lib/cms/media-references.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/component-templates/[id]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/component-templates/[id]` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers: none

### `admin/component-templates/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/component-templates` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/media-references.ts`, `lib/cms/request.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/content/[id]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/content/[id]` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/media-references.ts`, `lib/cms/revalidate.ts`, `lib/cms/validation.ts`, `types/types.ts` (type)
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/content/[id]/top/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/content/[id]/top` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/revalidate.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/content/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/content` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/media-references.ts`, `lib/cms/revalidate.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/countries/[id]/page/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/countries/[id]/page` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/country-page-schema.ts`, `lib/cms/country-page-seo.ts`, `lib/cms/country-pages.ts`, `lib/cms/media-references.ts`, `lib/cms/request.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/root-slugs/rules.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`
- Consumers: none

### `admin/countries/[id]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/countries/[id]` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/media-references.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`
- Consumers: none

### `admin/countries/[id]/top/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/countries/[id]/top` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/countries/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/countries` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/media-references.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/events/[id]/archive/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/events/[id]/archive` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/events/api.ts`, `lib/cms/events/workflow.ts`
- Consumers: none

### `admin/events/[id]/cancel/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/events/[id]/cancel` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/events/api.ts`, `lib/cms/events/workflow.ts`
- Consumers: none

### `admin/events/[id]/duplicate/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/events/[id]/duplicate` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/events/api.ts`, `lib/cms/events/workflow.ts`
- Consumers: none

### `admin/events/[id]/publish/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/events/[id]/publish` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/events/api.ts`, `lib/cms/events/workflow.ts`
- Consumers: none

### `admin/events/[id]/route.ts`
- Runtime: server · Kind: route `/api/admin/events/[id]` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/events/api.ts`, `lib/cms/events/dates.ts`, `lib/cms/events/public.ts`, `lib/cms/events/store.ts`, `lib/cms/events/workflow.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`
- Consumers: none

### `admin/events/[id]/schedule/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/events/[id]/schedule` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/events/api.ts`, `lib/cms/events/workflow.ts`
- Packages: `next/server`
- Consumers: none

### `admin/events/[id]/unpublish/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/events/[id]/unpublish` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/events/api.ts`, `lib/cms/events/workflow.ts`
- Consumers: none

### `admin/events/registrations/[id]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/events/registrations/[id]` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/events/api.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/events/registrations/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/events/registrations` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/events/api.ts`, `lib/cms/events/store.ts`
- Packages: `next/server`
- Consumers: none

### `admin/events/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/events` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/events/api.ts`, `lib/cms/events/dates.ts` (type), `lib/cms/events/store.ts`, `lib/cms/events/workflow.ts`
- Packages: `next/server`
- Consumers: none

### `admin/footer/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/footer` (entry point)
- Dependencies: `lib/cms/homepage/content.ts`, `lib/cms/homepage/registry.ts`, `lib/cms/homepage/store.ts`
- Packages: `next/cache`
- Consumers: none

### `admin/gallery/albums/[id]/[action]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/gallery/albums/[id]/[action]` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/gallery/api.ts`, `lib/cms/gallery/workflow.ts`
- Consumers: none

### `admin/gallery/albums/[id]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/gallery/albums/[id]` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/gallery/api.ts`, `lib/cms/gallery/model.ts`, `lib/cms/gallery/store.ts`, `lib/cms/gallery/workflow.ts`
- Packages: `next/server`
- Consumers: none

### `admin/gallery/albums/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/gallery/albums` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/gallery/api.ts`, `lib/cms/gallery/store.ts`, `lib/cms/gallery/workflow.ts`
- Packages: `next/server`
- Consumers: none

### `admin/gallery/categories/[id]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/gallery/categories/[id]` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/gallery/api.ts`, `lib/cms/gallery/workflow.ts`
- Packages: `next/server`
- Consumers: none

### `admin/gallery/categories/reorder/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/gallery/categories/reorder` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/gallery/api.ts`, `lib/cms/gallery/workflow.ts`
- Packages: `next/server`
- Consumers: none

### `admin/gallery/categories/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/gallery/categories` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/gallery/api.ts`, `lib/cms/gallery/store.ts`, `lib/cms/gallery/workflow.ts`
- Packages: `next/server`
- Consumers: none

### `admin/gallery/events/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/gallery/events` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/gallery/store.ts`
- Packages: `next/server`
- Consumers: none

### `admin/homepage/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/homepage` (entry point)
- Dependencies: `lib/cms/homepage/content.ts`, `lib/cms/homepage/registry.ts`, `lib/cms/homepage/store.ts`
- Packages: `next/cache`
- Consumers: none

### `admin/internal-link-search/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/internal-link-search` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/root-slugs/rules.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/leads/[id]/notify/route.ts`
- Runtime: server · Kind: route `/api/admin/leads/[id]/notify` (entry point)
- Dependencies: `drizzle/index.ts`, `lib/cms/auth.ts`, `lib/leads/admin.ts`, `lib/leads/notifications.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers: none

### `admin/leads/[id]/route.ts`
- Runtime: server · Kind: route `/api/admin/leads/[id]` (entry point)
- Dependencies: `drizzle/index.ts`, `lib/cms/auth.ts`, `lib/cms/request.ts`, `lib/leads/admin.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers: none

### `admin/leads/route.ts`
- Runtime: server · Kind: route `/api/admin/leads` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/leads/admin.ts`, `lib/leads/email.ts`
- Packages: `next/server`
- Consumers: none

### `admin/login/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/login` (entry point)
- Dependencies: `drizzle/index.ts`, `lib/cms/auth.ts`, `lib/cms/password.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/logout/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/logout` (entry point)
- Dependencies: `drizzle/index.ts`, `lib/cms/auth.ts`
- Packages: `drizzle-orm`, `next/headers`, `next/server`
- Consumers: none

### `admin/me/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/me` (entry point)
- Dependencies: `lib/cms/auth.ts`
- Packages: `next/server`
- Consumers: none

### `admin/media/[id]/purge/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/media/[id]/purge` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/media-service.ts`
- Packages: `next/server`, `zod`
- Consumers: none

### `admin/media/[id]/restore/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/media/[id]/restore` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/media-service.ts`
- Packages: `next/server`, `zod`
- Consumers: none

### `admin/media/[id]/revert-replacement/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/media/[id]/revert-replacement` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/media-service.ts`
- Packages: `next/server`, `zod`
- Consumers: none

### `admin/media/[id]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/media/[id]` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/media-service.ts`, `lib/cms/media.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers: none

### `admin/media/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/media` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/image-optimizer.ts`, `lib/cms/media-service.ts`, `lib/cms/media.ts`, `lib/cms/rate-limit.ts`, `lib/cms/storage.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/media/upload-authorization/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/media/upload-authorization` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/cloudinary-direct.ts`, `lib/cms/image-optimizer.ts`, `lib/cms/media-references.ts`, `lib/cms/media-service.ts`, `lib/cms/media.ts`, `lib/cms/rate-limit.ts`, `lib/cms/storage.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers: none

### `admin/media/upload-registration/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/media/upload-registration` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/cloudinary-direct.ts`, `lib/cms/image-optimizer.ts`, `lib/cms/media-service.ts`, `lib/cms/media.ts`, `lib/cms/rate-limit.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers: none

### `admin/navbar/route.ts`
- Runtime: server · Kind: route `/api/admin/navbar` (entry point)
- Dependencies: `lib/cms/homepage/content.ts`, `lib/cms/homepage/registry.ts`, `lib/cms/homepage/store.ts`
- Packages: `next/cache`
- Consumers: none

### `admin/overview/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/overview` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/pages/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/pages` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/media-references.ts`, `lib/cms/revalidate.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/posts/[id]/duplicate/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/posts/[id]/duplicate` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/posts.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers: none

### `admin/posts/[id]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/posts/[id]` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/media-references.ts`, `lib/cms/posts.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`
- Consumers: none

### `admin/posts/[id]/status/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/posts/[id]/status` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`, `zod`
- Consumers: none

### `admin/posts/[id]/universities/[universityId]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/posts/[id]/universities/[universityId]` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`, `zod`
- Consumers: none

### `admin/posts/[id]/universities/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/posts/[id]/universities` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/media-references.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`, `zod`
- Consumers: none

### `admin/posts/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/posts` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/media-references.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`
- Consumers: none

### `admin/root-slugs/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/root-slugs` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/root-slugs/check.ts`, `lib/cms/root-slugs/rules.ts`
- Packages: `next/server`
- Consumers: none

### `admin/signup/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/signup` (entry point)
- Packages: `next/server`
- Consumers: none

### `admin/site-pages/[page]/route.ts`
- Runtime: server · Kind: route `/api/admin/site-pages/[page]` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/homepage/store.ts`, `lib/cms/site-pages/registry.ts`
- Packages: `next/cache`
- Consumers: none

### `admin/universities/[id]/page/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/universities/[id]/page` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/media-references.ts`, `lib/cms/request.ts`, `lib/cms/revalidate.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/university-verification.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`
- Consumers: none

### `admin/universities/[id]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/universities/[id]` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/media-references.ts`, `lib/cms/revalidate.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/cache`, `next/server`
- Consumers: none

### `admin/universities/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/universities` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/media-references.ts`, `lib/cms/revalidate.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/university-template.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/university-workspace/countries/[countryId]/universities/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/university-workspace/countries/[countryId]/universities` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `admin/university-workspace/countries/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/admin/university-workspace/countries` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `content/[type]/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/content/[type]` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/validation.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `content/countries/[slug]/universities/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/content/countries/[slug]/universities` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/records.ts`
- Packages: `drizzle-orm`, `next/server`
- Consumers: none

### `docs/route.ts`
- Runtime: server · Kind: route `/api/docs` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/openapi/spec.ts`
- Packages: `next/server`
- Consumers: none

### `docs/static/[...file]/route.ts`
- Runtime: server · Kind: route `/api/docs/static/[...file]` (entry point)
- Dependencies: `lib/cms/auth.ts` (dynamic), `lib/openapi/spec.ts`
- Packages: `next/server`, `node:fs`, `node:path`, `node:stream`
- Consumers: none

### `events/[slug]/register/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/events/[slug]/register` (entry point)
- Dependencies: `drizzle/index.ts`, `drizzle/schema.ts`, `lib/cms/auth.ts`, `lib/cms/events/dates.ts`, `lib/cms/events/public.ts`, `lib/cms/request.ts`, `lib/leads/email.ts`, `lib/leads/forms.ts`, `lib/leads/notifications.ts`
- Packages: `drizzle-orm`, `next/server`, `zod`
- Consumers: none

### `internal/blog-scheduler/route.ts`
- Runtime: server · Kind: route `/api/internal/blog-scheduler` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/blogs/scheduler.ts`, `lib/cms/scheduling.ts`
- Packages: `next/server`, `node:crypto`
- Consumers: none

### `internal/event-scheduler/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/internal/event-scheduler` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/events/api.ts`, `lib/cms/events/workflow.ts`, `lib/cms/scheduling.ts`
- Packages: `next/server`, `node:crypto`
- Consumers: none

### `internal/lead-notifications/route.ts`
- Runtime: server · Kind: route `/api/internal/lead-notifications` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/leads/notifications.ts`
- Packages: `next/server`, `node:crypto`
- Consumers: none

### `leads/route.ts`
- Runtime: server · Kind: route `/api/leads` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/cms/request.ts`, `lib/leads/forms.ts`, `lib/leads/notifications.ts`, `lib/leads/schema.ts`, `lib/leads/store.ts`
- Packages: `next/server`
- Consumers: none

### `openapi.json/route.ts`
- Runtime: server · Kind: route `/api/openapi.json` (entry point)
- Dependencies: `lib/cms/auth.ts`, `lib/openapi/spec.ts`
- Packages: `next/server`
- Consumers: none

### `search/route.ts` _(not described above)_
- Runtime: server · Kind: route `/api/search` (entry point)
- Dependencies: `lib/search/store.ts`
- Consumers: none

<!-- graph:generated:end -->
