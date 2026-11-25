# architecture.md — how this project is built

System-level map of the Study Palace Hub website. For *where files live* read
[CODEBASE_MAP.md](CODEBASE_MAP.md) (supersedes `details.md`, which is partially
stale); for *per-file implementation detail* open the
`AGENT_CONTEXT.md` in the folder you are about to touch. This file consolidates
and supersedes the previous `Architecture.md` (renamed), verified against the
working tree at the time of writing. On a case-insensitive filesystem
`ARCHITECTURE.md` resolves to this file. Sections 1–11 were written 2026-11-14;
§0 (added 2026-11-18) is the current-state summary.

## 0. Current-state summary (2026-11-18) — see §1–11 for the full narrative

| Concern | Implementation (verified in source) |
|---|---|
| Framework | Next.js 16 App Router (Turbopack), React 19, TypeScript 5 strict; SSR/RSC for all pages |
| Database | PostgreSQL + Drizzle, 37 tables (`drizzle/schema.ts`) — [DATABASE_MAP.md](DATABASE_MAP.md) |
| API | 81 route files: 4 public, 74 admin, 3 internal scheduler — [API_MAP.md](API_MAP.md) |
| CMS engine | `lib/cms/homepage/store.ts`: `cms_pages` documents, versioned drafts, transactional publish with per-document advisory lock + `expectedVersion` optimistic concurrency — [CMS_WORKFLOW.md](CMS_WORKFLOW.md) |
| Auth | DB-backed admin sessions (`admin_sessions`), scrypt hashes, brute-force lockout (`admin_login_attempts`), RBAC permission checks + Origin/CSRF on mutations (`lib/cms/auth.ts`) |
| Media | `lib/cms/storage.ts` adapter: local (dev) / S3-compatible (prod); metadata + optimizer data in `cms_media`; delete blocked while referenced |
| Notifications | Admin toast/confirm: `components/cms/AdminFeedbackProvider.tsx`; email: `lead_notifications` DB outbox, row-lock claiming, backoff retries |
| Caching | `lib/cms/revalidate.ts` — `revalidatePath` per publish path |
| Scheduled jobs | `/api/internal/blog-scheduler`, `event-scheduler`, `lead-notifications` (Bearer cron endpoints; **no in-repo production scheduler** — deployment gap) |
| Audit | `cms_audit_logs` written inside every workflow transaction, incl. durable blog deletion markers |
| Error handling | Public readers fall back to built-in content on DB failure; blog legacy-visibility marker reads fail closed |

```mermaid
flowchart LR
    Browser --> NextRSC["Next.js App Router (RSC)"]
    NextRSC --> PublicPages["app/(site)/* public pages"]
    NextRSC --> AdminPages["app/admin/* dashboard"]
    NextRSC --> ApiRoutes["app/api/* route handlers"]
    PublicPages --> CmsReaders["lib/cms readers (published + fallback)"]
    AdminPages --> AdminAuth["lib/cms/auth.ts (session + RBAC)"]
    ApiRoutes --> AdminAuth
    ApiRoutes --> Services["lib/cms + lib/leads services"]
    Services --> Drizzle["Drizzle ORM"] --> PG[("PostgreSQL")]
    Cron["External cron (missing in prod)"] -->|Bearer token| ApiRoutes
    Services --> Storage["Media storage (local / S3)"]
    Services --> Outbox["lead_notifications outbox → SMTP"]
```

Not implemented (do not describe as implemented): admin user/role management UI (seed in DB),
web-stories CMS module (hardcoded), global SEO settings screen, production scheduler/cron,
custom error boundary. Known gaps in §11 predate the Blog/Events/Gallery CMS and must be
re-verified against current source before acting on them.

## 1. Overview

Study Palace Hub is a content-heavy marketing website for an MBBS-abroad
admissions consultancy. The existing admin system now manages canonical
countries and universities, built-in page overrides, hierarchical country
posts, reusable page sections, SEO metadata, and media — plus the Collections
Blog CMS (drafts, review workflow, scheduled publishing, permanent deletion
markers), Events (with registrations), Image Gallery albums, Leads (with an
email outbox) and the Website Pages editors. Brochures, web stories, team and
testimonial *content* remain code-defined; web stories have no CMS module at
all. The Russia and Kyrgyzstan built-in routes remain separate from authored
CMS posts. See `app/api/AGENT_CONTEXT.md` for protected endpoints and setup.

- **Framework:** Next.js 16.3.8 (App Router, Turbopack), React 19.2.8.
- **Language:** TypeScript 5, `strict: true`, path alias `@/*` → repo root.
- **Styling:** Tailwind CSS v4 (`@tailwindcss/postcss`), utility classes plus
  inline styles copied from Figma values; global CSS in `app/globals.css`.
- **UI libs:** `lucide-react` icons, `class-variance-authority`, `clsx`,
  `tailwind-merge` (wrapped by `lib/utils.ts#cn`).
- **Backend:** PostgreSQL via Drizzle; signed admin sessions and per-permission
  role checks protect the authoring API. Media files use local development
  storage or configured persistent S3-compatible production storage.
- **Tooling:** ESLint (`eslint-config-next`), npm scripts (see §10). A
  dependency-graph generator (`npm run graph`, `tools/graph.mjs`) writes `graph/`
  and the generated block of every `AGENT_CONTEXT.md`.

> Next.js 16 has breaking changes. Read the bundled docs in
> `node_modules/next/dist/docs/` before writing Next-specific code.

## 2. Directory responsibilities

```
app/                 Next.js routes, metadata and request composition.
  layout.tsx         Root layout: Geist fonts, Navbar, <main>, Footer (wraps admin too)
  page.tsx           "/" — stacks components/homepage sections
  globals.css        Tailwind import, Google-font @import, theme tokens, body bg
  (site)/            Route group (no URL segment): all public pages
  admin/             Authenticated CMS dashboard and content workspaces
  api/               Authenticated admin APIs and public read APIs
components/          All UI, one folder per feature (86 .tsx files, 16 folders)
  ui/                Shared primitives: Navbar, NavDropdown, Footer, PageBanner, Button, form, ...
  homepage/          19+ sections of "/"; some reused by other pages
  about-us, services, contact-us, career, partner-with-us, collections,
  brochures, blogs, blog-details, images, videos, countries(+mbbs-russia), admin
lib/                 Shared CMS readers, validation, auth, media and storage
drizzle/             Drizzle schema and 11 additive/reconciled migrations (fresh install verified: npm run test:migrations)
types/index.ts       Shared application interfaces
scripts/             Admin, idempotent seed and rollback-only CMS tests
tools/               search.sh (npm run find); graph.mjs (npm run graph / graph:check)
public/              196 static assets; public/AGENT_CONTEXT.md is the asset blueprint
```

## 3. Layering

```mermaid
flowchart TD
  A["app/** routes (server components)"] --> B["components/** (client + server UI)"]
  A --> T["types/index.ts"]
  B --> T
  A --> L["lib/** (shared utilities/data)"]
  N["app/(site)/layout.tsx"] --> U["components/ui Navbar + Footer"]
```

Rules implied by the implementation:

- `app/**` may import `components/**`, `lib/**`, `types/**`.
- `components/**` may import the framework-free helpers in `lib/**`.
- `lib/**` imports nothing from `app/` or `components/`.
- No import cycles are intended. Known exception:
  `components/ui/Navbar.tsx ↔ NavDropdown.tsx` (NavDropdown imports `bgColor`
  from Navbar).
- Cross-feature reuse exists and is easy to break:
  `about-us/ContactSection` ← contact page, `about-us/lastsection` ←
  partner-with-us, `homepage/ExpertCounsellingSection` ← about-us,
  `homepage/MeetOurTeam` ← about-us, `images/EventContactForm` ← Russia page.

## 4. Routing and rendering

`app/(site)` is a route group: it contributes no URL segment and owns the
public Navbar/Footer/main shell. The root layout only supplies the document,
fonts, and global styles, so auth and admin routes do not receive site chrome.

| Area | Routes | Rendering |
|---|---|---|
| Public | Existing marketing routes, `/countries`, `/countries/[slug]`, `/mbbs-abroad`, `/mbbs-abroad/[slug]`, `/mbbs-abroad/[slug]/[universitySlug]`, plus legacy `/posts` routes | Public CMS readers use PostgreSQL published records only; drafts, archived entries, inactive countries, and future-scheduled posts stay private. |
| Admin | `/admin/login`, `/admin/dashboard`, `/admin/dashboard/posts`, `/admin/dashboard/posts/[id]`, `/admin/dashboard/media`, `/admin/dashboard/page-builder`, `/admin/dashboard/countries`, `/admin/dashboard/universities` | Server pages verify the session; APIs also check the required permission and same-site mutation origin. |

Details verified in the tree:

- `/about-us` is special: `app/(site)/about-us/page.tsx` re-exports the default
  export and metadata from `components/about-us/page.tsx`.
- Metadata is exported per page, but `/` (homepage) falls back to the root
  layout title; `/countries`, `/collections/blog/[slug]`,
  `/gallery/images/[slug]` and the redirecting `/gallery` export none.
- Dynamic routes: `blog/[slug]` awaits `params` (Next 16 async params) but
  renders one hard-coded article for every slug; `gallery/images/[slug]`
  accepts any slug and does not pass it to the section components.
- `/gallery` calls `redirect()` (307) to `/gallery/images`.
- Missing routes referenced by UI: `/countries/mbbs-in-<slug>` (12 of 13),
  `/colleges/<slug>`, `/admin`.

### Public request lifecycle

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as Next.js (App Router)
  participant L as app/layout.tsx + app/(site)/layout.tsx
  participant P as page.tsx
  participant C as components/<feature>
  B->>N: GET /path
  N->>L: render root document layout
  N->>L: render site layout (Navbar, main, Footer)
  N->>P: render route segment
  P->>C: compose sections (server + client components)
  C-->>B: HTML + RSC payload; client components hydrate
```

## 5. Data architecture

- **Canonical records:** `countries` and `universities`; a university references
  one country and can be related to more than one country post through the
  `cms_page_universities` junction table.
- **Posts:** `cms_pages` stores country post identity and publication state;
  `cms_sections` stores allowlisted structured content in JSONB; `cms_seo`,
  `cms_page_versions`, and `cms_page_redirects` store metadata, snapshots,
  and old-path redirects. `cms_content` remains the separate built-in
  country/university page override/composition store.
- **Media:** `cms_media` stores metadata and storage keys. Binary data stays
  outside PostgreSQL in local development storage or an S3-compatible bucket.
- **Import:** only source-verified detailed Russia and Kyrgyzstan copy is
  imported as publishable content. Each of the other 17 countries has an empty
  draft shell; the CMS does not seed fabricated article facts.
- **Static areas:** blogs, brochures, events, videos, jobs, testimonials, team
  members, and gallery items remain code-defined and are outside this CMS
  implementation.

## 6. Concurrency and shared state

Next.js serves many requests from one Node process and hot-reloads modules in
development, so module scope is shared.

- Layouts do not re-render on client-side navigation: auth checks must live in
  every page/server action, never only in a layout.
- Do not add module-level mutable singletons in `components/**` or `lib/**`;
  per-request data must come from props, `cookies()`, or the database.
- Prefer atomic DB updates (`$inc`, `$set`) over read-modify-write.

## 7. Presentation conventions

- One section per file, default export, PascalCase `.tsx`, kebab-case folders.
- Most sections are `"use client"` (57 of 86 components) because they use
  state, effects or hover handlers; purely presentational ones remain server
  components.
- Styling is a mix of Tailwind utilities and inline `style` objects carrying
  Figma values (`clamp()` typography, gradient text via
  `backgroundClip: "text"`). Google fonts are loaded with a CSS `@import` in
  `app/globals.css`; `app/layout.tsx` loads Geist through `next/font` but the
  theme actually uses Inter.
- Images: local files under `public/` referenced as `/folder/file.ext`, plus
  remote hosts allow-listed in `next.config.ts` (unsplash, flagcdn, figma).
  Image inventory and per-file usage: `public/AGENT_CONTEXT.md`.

## 8. Configuration and entry points

| Entry point | Role |
|---|---|
| `app/layout.tsx` | Root document layout and `<html>`/`<body>` |
| `app/(site)/layout.tsx` | Public Navbar, main shell and Footer |
| `app/(site)/page.tsx` | Homepage composition |
| `app/(site)/**/page.tsx` | Public routes |
| `app/admin/**` | Authenticated CMS pages |
| `app/api/admin/**` | Permission-checked admin APIs |
| `app/api/content/**` | Published-only public data APIs |
| `drizzle/schema.ts` | PostgreSQL schema used by the CMS |

Configuration files: `next.config.ts` (image hosts, including configured CMS
S3 host), `tsconfig.json` (`@/*`), `eslint.config.mjs`, `postcss.config.mjs`,
`.env.example` (database, session, and CMS media provider configuration).

## 9. Tooling

| Command | State | What |
|---|---|---|
| `npm run dev` / `build` / `start` | works | Next scripts; `build` is the de-facto type-check |
| `npm run lint` | works | ESLint |
| `npm run find -- <name>` | works | `tools/search.sh`, case-insensitive filename search |
| `npm run graph` | works | `tools/graph.mjs`: rebuilds `graph/repo-graph.{json,md}` and the generated block of every `AGENT_CONTEXT.md` |
| `npm run graph:check` | works | exit 1 when `graph/` or a generated block is stale |
| `npm run test:migrations` | available | Empty disposable DB → real `drizzle-kit migrate` → schema compared with the test DB; DB dropped afterwards |
| `npm run test:security-headers` | available | Response headers + browser CSP sweep (public pages at 390/1440 px, admin screens) |
| `npm run measure:mobile-interactivity` | available | Mobile Navbar tap readiness on a local production build (read-only) |
| `npm run test:qa-regressions` | available | Read-only checks for the 2026-11-13 Codex QA findings (homepage first paint, former 404 cards, Navbar at 7 widths) |
| `npm run test:cms-posts` | available | Zod validation and safe-component unit checks |
| `npm run test:cms-ordering` | available | PostgreSQL rollback-only ordering and lock integration checks |
| `npm run test:db:setup` | available | Recreates the isolated `*_test` database as a copy of the dev database (admin logins disabled) and writes `.env.test` |
| `npm run test:server` | available | Test server on :3200 using only the test database, build dir `.next-test`, tsconfig `tsconfig.test.json` |
| `npm run test:security` / `test:safety` / `test:content-accuracy` | available | Security regression suite; isolation-guard tests; content-accuracy detector tests |
| `npm run test:db:cleanup` | available | Removes fixtures left by a killed test run (test database only, fixture patterns only) |
| `npm run audit:university-content` | available | Read-only audit of every university page for other-university / sample facts (`work/university-content-audit.*`) |

All database/browser tests go through `scripts/lib/test-safety.mjs`: they connect only to `TEST_DATABASE_URL` (local, `*_test`, marker table present, never the app database), hold a PostgreSQL advisory lock for the whole run (parallel runs queue), and verify the HTTP server reads the test database before any mutation.

`AGENT_CONTEXT.md` prose is hand-maintained; `npm run graph` regenerates only the
marked block (runtime, dependencies, consumers, assets, fetches, hazards). After
adding/moving/renaming a source file, run `npm run graph` and describe the file in prose.

## 11. Known gaps and risks (verified in the working tree)

1. Blog system is display-only: all card links are `#`, `[slug]` ignores the
   slug, no `generateStaticParams`, no `notFound()`.
2. `Gallery images/[slug]` is a soft 404: any slug renders the same content.
3. Brochures have `fileUrl: "#"`; no downloads work.
4. Many CTAs/buttons have no `href`/`onClick` (homepage, career, partner pages).
8. `PageBanner` default image `/bd-doctor.jpg` does not exist (call sites pass
   their own).
9. Stale/invalid Tailwind utilities appear in places (`h-[60]`, `sm:75`,
   `insert-0`, dynamic `h-${size}` classes) and silently do nothing.
10. `components/ui/Faq.tsx` and `lib/constants.ts#gradientTextStyle` are unused;
    several `public/` assets are unreferenced (see `public/AGENT_CONTEXT.md`).
11. CMS authoring and public post routes are covered, but blog, brochure, event,
    homepage and gallery content remains static. Production media uploads require
    valid S3-compatible configuration; local filesystem uploads are development-only.
12. Lead email notifications need `LEADS_NOTIFICATION_EMAIL` and `SMTP_*` (server env).
    Until configured, leads are stored and their email waits as "not configured"; a
    scheduler calling `/api/internal/lead-notifications` (with `LEADS_CRON_SECRET`) is
    needed for retries when no new lead arrives to trigger processing.
13. Privacy Policy / Refund Policy / Social Awareness have no approved wording yet: the
    routes show a "being prepared" notice until an admin publishes real content.

## 12. Documentation map

Start at [DOCUMENTATION_INDEX.md](DOCUMENTATION_INDEX.md). Key documents:

- [CODEBASE_MAP.md](CODEBASE_MAP.md): project navigation map (supersedes `details.md`).
- [DATABASE_MAP.md](DATABASE_MAP.md) / [API_MAP.md](API_MAP.md) / [COMPONENT_MAP.md](COMPONENT_MAP.md) / [CMS_WORKFLOW.md](CMS_WORKFLOW.md) / [TESTING_MAP.md](TESTING_MAP.md) / [DEPENDENCY_GRAPH.md](DEPENDENCY_GRAPH.md).
- [AGENTS.md](AGENTS.md): agent rules + workflow. [CLAUDE.md](CLAUDE.md): protected persistent backlog.
- `details.md`: legacy folder tree (partially stale). `decisions.md`: decision log (D-001…).
- `*/AGENT_CONTEXT.md`: file-by-file notes (generated dependency blocks via `npm run graph`).
- [PROGRESS.md](PROGRESS.md) / [HANDOVER.md](HANDOVER.md) / [KNOWN_ISSUES.md](KNOWN_ISSUES.md).
