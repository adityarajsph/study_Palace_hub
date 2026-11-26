# CODEBASE_MAP.md — project navigation map

Generated 2026-11-18 from source snapshot 614 files / 1624 internal edges (see
`graph/repo-graph.json` summary). Purpose: find the right file without reading the tree.
Per-file detail lives in the `AGENT_CONTEXT.md` of each folder; system behaviour in
[architecture.md](architecture.md).

## Folder responsibilities

| Folder | Responsibility |
|---|---|
| `app/(site)/` | Public pages (route group, no URL segment). Thin page files composing `components/<feature>`. |
| `app/(auth)/` | Legacy visitor login/signup (`/login`, `/signup` — legacy `lib/auth.ts`, not admin auth). |
| `app/admin/` | Admin login + dashboard routes (each page server-side auth-gated via `lib/cms/auth.ts`). |
| `app/api/` | 81 route handler files (4 public, 74 admin, 3 internal scheduler). See [API_MAP.md](API_MAP.md). |
| `app/layout.tsx`, `app/globals.css` | Root shell, fonts, global CSS. |
| `components/<feature>/` | Public page sections + renderers (homepage, site-pages, countries, universities, events, gallery, blog-details, collections, contact-us, about-us, career, services, partner-with-us, brochures, images, videos, web-stories, seo, leads); `components/universities/UniversityNavigationLink.tsx` adds link-scoped pending feedback for public university detail navigation. |
| `components/ui/` | Shared primitives: `OptionalImage` (64 importers — highest fan-in), `Button` (37), `PageBanner` (17), `Navbar`, `Footer`, `Faq`, `searchbar`, carousels. |
| `components/cms/` | Admin editors. `AdminFeedbackProvider.tsx` = shared toast+confirm (29 consumers). Subfolders mirror CMS modules (homepage, pages, global, records, events, gallery, media, leads, blog under records/blog). |
| `lib/cms/` | CMS engine: `auth.ts` (RBAC/sessions, 106 importers), `homepage/store.ts` (generic document engine for `cms_pages`), per-feature stores (`blogs/`, `events/`, `gallery/`, `country-pages.ts`, `university-pages.ts`, `posts.ts`, `media.ts`, `storage.ts`, `revalidate.ts`, `validation.ts`). |
| `lib/openapi/` | API documentation layer (no business logic): `endpoints.ts` (verified 128-op registry), `spec.ts` (OpenAPI builder + environment gating `apiDocsState()`). Serves `/api/docs` (Swagger UI) and `/api/openapi.json`. |
| `lib/leads/` | Public lead capture: schema, store, email, notifications (outbox), admin queries. |
| `lib/seo/` | Sitemap + JSON-LD helpers. |
| `lib/auth.ts` | Legacy visitor auth (orphan — no current API uses it). |
| `lib/constants.tsx`, `lib/utils.ts`, `lib/image-source.ts` | Shared constants, `cn()`, image URL resolution. |
| `drizzle/` | `schema.ts` (37 tables — single source of truth), `index.ts` (pooled client), `migrations/`. |
| `store/cmsStore.ts` | Zustand preview-session state (FE-only, legacy live-preview editor). |
| `types/` | `types.ts`, `index.ts` — shared interfaces. |
| `scripts/` | Test/seed/audit tooling; `scripts/lib/test-safety.mjs` = isolation guard. See [TESTING_MAP.md](TESTING_MAP.md). |
| `tools/` | `graph.mjs` (dependency graph + AGENT_CONTEXT generator), `search.sh`. |
| `graph/` | GENERATED: `repo-graph.json` (machine-readable), `repo-graph.md` (human-readable). |
| `public/` | 204 assets; `public/AGENT_CONTEXT.md` = per-image blueprint. |
| `work/` | Test evidence, reports, progress (`work/production-readiness/PROGRESS.md`). Append-only evidence; do not overwrite independent QA reports. |

## Entry points

| Entry | File | Notes |
|---|---|---|
| Public site shell | `app/(site)/layout.tsx` | mounts `ui/Navbar.tsx` + `ui/Footer.tsx` (CMS-published, fallback defaults in `ui/navbarContent.ts` / `ui/footerContent.ts`) |
| Homepage | `app/(site)/page.tsx` → `getPublishedHomepage()` → `components/homepage/HomePageRenderer.tsx` |
| Admin dashboard | `app/admin/dashboard/page.tsx`; login `app/admin/login/page.tsx`; shell `components/cms/dashboardClient.tsx` + `AdminSidebar.tsx` |
| API handlers | `app/api/**/route.ts` (see API_MAP) — docs: `/api/docs` (Swagger UI), `/api/openapi.json` (spec; production-disabled by default, mutations only in the verified test env) |
| Test server | `npm run test:server` → localhost:3200, build dir `.next-test` |

## Route inventory (pages: 67, handlers: 81)

The authoritative, always-current list is GENERATED in `graph/repo-graph.md` §Routes.
Summary of groups (2026-11-18):

- **Public:** `/{slug}` (root-level detail page of every university, country, country post, Blog article, event and Gallery album — `app/(site)/[slug]/page.tsx`, `lib/cms/root-slugs/`; the nested routes below 308 there), `/`, `/about-us`(+career, services, partner-with-us), `/collections`(+blog, blog/[slug], blog/author/[slug], brochures, events, events/[slug], upcoming-event), `/contact-us`, `/countries`+[slug], `/gallery`(+images, images/[slug], videos), `/mbbs-abroad`+[slug]+[universitySlug], `/posts`+[slug], `/universities`+[slug], `/privacy-policy`, `/refund-policy`, `/social-awareness`, `/web-stories`.
- **Admin:** `/admin`, `/admin/login`, `/admin/dashboard` + `blogs`(+[id], authors, categories, tags, import, redirects, blog-templates), `countries`(+[id], edit-page), `events`(+[id], new, registrations), `gallery`(+[id], categories, new), `global/footer`, `global/navbar`, `leads`, `main-page`, `media`, `page-builder`, `pages/[page]`, `posts`(+[id]), `universities`(+[id]/builder).
- **Auth:** `/login`, `/signup` (legacy).

## Key shared modules — when to inspect

| File | Responsibility | Inspect when… |
|---|---|---|
| `lib/cms/auth.ts` | Sessions, RBAC `authorizeAdmin`, CSRF Origin check | touching any admin route/page auth |
| `lib/cms/homepage/store.ts` | Generic CMS document engine (drafts/versions/publish for `cms_pages`) | touching homepage/navbar/footer/site-pages/country/university page editors |
| `lib/cms/validation.ts` | Zod schemas incl. university 16-section allowlist | touching university/country page structure |
| `lib/cms/revalidate.ts` | `revalidatePublicPage` path mapping | changing a public route slug |
| `lib/cms/storage.ts`, `media.ts`, `media-references.ts` | Media storage + reference blocking | touching uploads/images |
| `lib/cms/blogs/store.ts`, `workflow.ts`, `scheduler.ts` | Blog CMS, review workflow, scheduled publishing | touching blog module or schedulers |
| `lib/leads/store.ts`, `notifications.ts`, `email.ts` | Leads + outbox/retries | touching lead forms/emails |
| `components/cms/AdminFeedbackProvider.tsx` | Shared toast/confirm (29 consumers) | any admin UI feedback |
| `components/ui/OptionalImage.tsx`, `Button.tsx` | Highest fan-in primitives | only with full importer re-check |
| `drizzle/schema.ts` + `index.ts` | All tables + DB pool | any DB access |
| `scripts/lib/test-safety.mjs` | Test isolation guard | running/writing tests |

## Excluded from this map (generated / irrelevant)

`.next*` build dirs, `node_modules/`, `storage/` binaries, `tsconfig.tsbuildinfo`, `debug.log`,
`test-results/`, `work/` screenshots and logs (evidence, not source), `public/` binary assets
(see `public/AGENT_CONTEXT.md`).
