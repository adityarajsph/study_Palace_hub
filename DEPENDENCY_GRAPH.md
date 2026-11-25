# DEPENDENCY_GRAPH.md — dependency graph guide

The actual graph is **generated, never hand-edited**, by the existing tool `tools/graph.mjs`:

```bash
npm run graph                        # rebuild graph/repo-graph.{json,md} + refresh AGENT_CONTEXT.md generated blocks
npm run graph -- --file <path>       # one file: imports, importers (direct+transitive), assets, fetched APIs, hazards
npm run graph:check                  # exit 1 if stale — run before finishing any task
```

- **Machine-readable graph:** `graph/repo-graph.json` (file paths, imports, imported-by, exports, edges, cycles, hazards, routes, unresolved fetches/imports, missing assets). There is exactly one JSON graph; do not create duplicates.
- **Human-readable graph:** `graph/repo-graph.md` (routes, folder mermaid diagram, highest fan-in, orphans, cycles, hazards).

**Legend:** verified static imports (the JSON graph). Runtime relationships (fetch calls, DB
access, revalidation) are documented manually in [API_MAP.md](API_MAP.md) and
[CMS_WORKFLOW.md](CMS_WORKFLOW.md) — they are marked as such there and only recorded where
verified against the source.

Snapshot (2026-11-18): 614 source files, 1624 internal edges (145 type-only), 67 pages,
81 route handlers, 41 external packages, 2 cycles, 4 hazards, 0 unresolved fetches,
0 client→server-only leaks, 1 unresolved import, 8 missing assets, 21 orphans.

## Verified import cycles (2)

1. `components/homepage/GloballyRecognizedUniversities.tsx` ⇄ `components/homepage/univCard.tsx`
2. `components/ui/NavDropdown.tsx` ⇄ `components/ui/Navbar.tsx`

Do not add new cycles (`npm run graph` reports them); these two are known and tolerated.

## Highest fan-in (reverse-dependency blast radius — "who breaks if I change this")

| File | Direct importers | Transitive |
|---|---|---|
| `lib/cms/auth.ts` | 106 | 115 |
| `drizzle/index.ts` | 71 | 190 |
| `drizzle/schema.ts` | 65 | 191 |
| `components/ui/OptionalImage.tsx` | 64 | 148 |
| `lib/cms/homepage-fields.ts` | 59 | 175 |
| `scripts/lib/test-safety.mjs` | 44 | 45 |
| `components/ui/Button.tsx` | 38 | 103 |
| `components/cms/AdminFeedbackProvider.tsx` | 29 | 69 |
| `lib/cms/blogs/public.ts` | 27 | 79 |
| `lib/cms/validation.ts` | 25 | 140 |
| `lib/cms/homepage/content.ts` | 22 | 95 |
| `lib/constants.tsx` | 20 | 49 |
| `types/types.ts` | 18 | 70 |
| `lib/cms/media-references.ts` | 19 | 23 |
| `components/ui/PageBanner.tsx` | 17 | 32 |
| `components/cms/records/UniversityWorkspaceShell.tsx` | 16 | 16 |

Full table: `graph/repo-graph.md` §Highest fan-in. Rule: do not change an exported signature
without updating every direct importer; never edit two overlapping files in parallel agents.

## Module-level impact map (forward → reverse)

| Shared module | Forward (it uses) | Reverse (affected when it changes) |
|---|---|---|
| `lib/cms/auth.ts` | drizzle, password.ts | **every admin API route + admin page** (106 importers); permission-key changes affect RBAC repo-wide |
| `drizzle/schema.ts` + `index.ts` | postgres | **all services + all routes** (190 transitive); column changes ripple to validation schemas + public readers |
| `lib/cms/homepage/store.ts` | drizzle, revalidate | homepage/navbar/footer/site-pages/country/university page editors and their public renderers |
| `lib/cms/validation.ts` | zod | university/country page editors, 16-section allowlist, posts routes |
| `components/cms/AdminFeedbackProvider.tsx` | React context | all 29 admin editor clients (toast/confirm API) |
| `components/ui/OptionalImage.tsx` | next/image | 64 components — any prop change is repo-wide |
| `components/ui/Navbar.tsx` / `Footer.tsx` | navbar/footer content, CMS readers | every public page (rendered in `(site)/layout.tsx`); ⚠ cycle with NavDropdown |
| `lib/cms/blogs/{store,workflow,public}.ts` | drizzle, audit, redirects | blog admin UI, public blog pages, sitemap, legacy import, scheduler |
| `lib/leads/{store,notifications,email}.ts` | drizzle, nodemailer | all public lead forms, leads admin UI, `/api/internal/lead-notifications` |
| `lib/cms/media-references.ts` | drizzle | all CMS editors that embed media; media delete blocking |
| `lib/cms/revalidate.ts` | next/cache | public page freshness for every CMS publish path |
| `scripts/lib/test-safety.mjs` | pg | 44 test scripts — never weaken guard assertions |

Example dependency chain (verified statically):

```
BlogDashboard.tsx (components/cms/records/blog/)
    → blogApi.ts → /api/admin/blogs/* route handlers
    → lib/cms/blogs/workflow.ts → drizzle/schema.ts (cms_blog_posts, cms_blog_versions, cms_audit_logs)
    → publish → revalidatePath("/collections/blog")
    → app/(site)/collections/blog/[slug]/page.tsx ← lib/cms/blogs/public.ts
```

## Unresolved / known gaps (do not fix by editing docs; report)

- **1 unresolved import:** `scripts/test-latest-blogs-validation.mjs:17` → `./lib/cms/homepage/content.ts` does not resolve.
- **8 missing local assets** referenced by path strings (placeholder defaults): see `graph/repo-graph.md` §Missing local assets (e.g. `/countries/russia/hero.webp` in dashboard clients, `/bd-doctor.jpg` in PageBanner).
- **21 orphan files** (no importers) — verify against config/string references before deleting (`graph/repo-graph.md` §Orphans).
- **14 dynamic `fetch` URLs** not statically checkable.
- **52 unreferenced public assets** (candidates, not proof of dead files).

## Machine-readable schema notes

`graph/repo-graph.json` top-level keys: `generator`, `scanRoots`, `hazardRoots`, `summary`,
`routes` (pages/handlers), folder graph, per-file records (imports incl. `typeOnly` edges,
importers, exports, hazards, fetched APIs), cycles, hazards, orphans, unresolved entries,
public assets. Regenerate only with `npm run graph`; `npm run graph:check` fails if stale.
