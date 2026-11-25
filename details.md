# details.md - folder structure of the repo

> ⚠ **STATUS 2026-11-18: superseded.** This file predates the admin CMS, blog/events/gallery
> modules and much of the current stack. For the current project map read
> [CODEBASE_MAP.md](CODEBASE_MAP.md) instead; for architecture read [architecture.md](architecture.md)
> (§0 current-state summary). Kept for historical context only — do not act on its stale claims
> (e.g. "no CMS/DB", "no environment variables required").

Read this first to know **where things live**. For *how the pieces fit together* read [architecture.md](architecture.md). For per-file detail (purpose, imports, importers, auth) open the `AGENT_CONTEXT.md` inside the folder you are about to touch.

Project: **Study Palace Hub** - marketing site for an MBBS-abroad admissions consultancy (Next.js 16 App Router, React 19, Tailwind v4, TypeScript 5).

## Tree

```
studypalacehub-website/
├── AGENTS.md              Agent rules + the graph command (READ FIRST). CLAUDE.md just @-includes it.
├── architecture.md        How the project is built (layers, rendering, auth, conventions, gaps)
├── details.md             This file
├── decisions.md           Decision log (D-001..). Agents must read it and log new decisions there
├── README.md              Stock create-next-app readme (not project specific)
├── package.json           Scripts: dev, build, start, lint, find, graph, graph:check
├── next.config.ts         Remote image hosts allow-list (unsplash, flagcdn, figma); devIndicators off
├── tsconfig.json          strict TS, alias  @/*  ->  repo root
├── eslint.config.mjs      eslint-config-next (core-web-vitals + typescript)
├── postcss.config.mjs     Tailwind v4 postcss plugin
├── .env.example         No environment variables are currently required
│
├── app/                   Next.js App Router (routes only; keep pages thin)
│   ├── layout.tsx         Root layout: fonts + document shell only
│   ├── globals.css        Tailwind import, Google-font @import, body background
│   ├── (site)/            Route group (not in URL): public pages + Navbar/Footer layout
│   │   ├── layout.tsx           Public site shell
│   │   ├── page.tsx             Homepage "/"
│   │   ├── about-us/            /about-us (+ career, partner-with-us, services)
│   │   ├── collections/         /collections (+ blog, blog/[slug], brochures, upcoming-event)
│   │   ├── contact-us/          /contact-us
│   │   ├── countries/mbbs-in-russia/   /countries/mbbs-in-russia
│   │   ├── gallery/             /gallery -> redirects to /gallery/images (+ images, images/[slug], videos)
│   │   └── web-stories/         /web-stories (placeholder)
│
├── components/            All UI. One folder per page/feature; flat files inside
│   ├── common/            Navbar, NavDropdown, Footer, PageBanner (used by 12 pages), Faq (unused)
│   ├── homepage/          19 sections of "/" (all client components); also reused by other pages
│   ├── about-us/          About page sections; ALSO page.tsx here = the real /about-us page (re-exported by app)
│   ├── career/ services/ partner-with-us/ collections/ brochures/ contact-us/ blogs/ blog-details/
│   ├── images/ videos/    Gallery pages
│   ├── countries/mbbs-russia/   Russia country page sections
│   ├── admin/             Admin LoginForm
│   └── auth/              Shared login/signup AuthForm
│
├── lib/                   Server-only infrastructure
│   ├── blogPosts.ts       Shared blog registry
│   ├── constants.ts       Shared constants
│   └── utils.ts           Shared UI utilities
│
├── types/                 Shared TS interfaces (types.ts, interfaces.ts - mostly unused so far)
├── tools/                 search.sh (npm run find); graph.mjs (npm run graph / graph:check)
└── public/                196 static assets (images/SVG). public/AGENT_CONTEXT.md = per-image blueprint
    ├── (root)             logo (study_ph_logo.png), bg-doctor.jpg, contact illustration, default next/vercel svgs
    ├── home/              homepage + footer + nav assets; home/partner/ = university logos/card backgrounds
    ├── about-us/          city office photos (+ career/welcome.webp)
    ├── contact-us/  countries/russia/  svg/
```

## Where do I change X?

| Task | Go to |
|---|---|
| Edit a public page's content | `components/<feature>/...` (page file in `app/(site)/...` only composes) |
| Add a new public route | new folder with `page.tsx` under `app/(site)/`; add menu link in `components/ui/Navbar.tsx` (and Footer) |
| Site-wide header/footer | `components/ui/Navbar.tsx`, `Footer.tsx`; mounted in `app/layout.tsx` |
| Shared page hero | `components/ui/PageBanner.tsx` (blast radius: 12 importers) |
| Blog / brochure / event data | currently hard-coded inside the page or component files (no CMS/DB) |
| New image | put it in `public/<feature>/`, reference as `"/feature/file.ext"`, then `npm run graph` |
| Shared types | `types/types.ts` |

## Per-folder docs

Each folder that contains source has an `AGENT_CONTEXT.md` with: purpose, and for every file its runtime, props, state/effects, handlers, functions, constants/types, data flow, dependencies, consumers and auth requirement. Their prose is hand-written; the block between `<!-- graph:generated:start -->` and `<!-- graph:generated:end -->` is regenerated by `npm run graph` (run it after adding, moving or renaming a file).

`app/`, `app/(site)/`, `app/admin/`, `components/` (+ each subfolder), `lib/`, `lib/models/`, `types/`, `scripts_ts/`, `tools/`, `public/`.

## Naming conventions

- Components: PascalCase `.tsx`, default export, one per file; folders kebab-case.
- Routes: folder name = URL segment; `[slug]` = dynamic; `(group)` = no URL segment.
- Import alias `@/` = repo root (e.g. `@/components/ui/Navbar`).
- Fonts are loaded in `app/layout.tsx` (next/font) - do not add `@import url(...)` inside components.
