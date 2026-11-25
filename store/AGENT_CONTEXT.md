# Directory: store

Primary Purpose: Client-side state shared between the admin CMS dashboard components (zustand). Nothing here is persisted or read on the server.

## Files

- `cmsStore.ts`: the `useCmsStore` zustand hook for the CMS dashboard preview — which country or university is being previewed (selecting one clears the other), the section currently being edited (`activeSection`, keyed `"u:<slug>:<sectionType>"` / `"c:<slug>:<sectionType>"`; every click bumps `editRequest` so the dashboard switches panes), and front-end-only section `overrides` (`setOverride` merges, `clearOverride`, `resetPageOverrides(pageKey)`). `getOverride(key)` reads one override outside React. Overrides are never saved; persistence goes through the `/api/admin/*` routes. The store is a module-level singleton, so import it only from `"use client"` components (current consumers all are) — on the server it would be shared across requests.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 1 source file(s) in `store/`. Paths are repo-relative; `(type)` = `import type` only.

### `cmsStore.ts`
- Runtime: shared · Kind: module
- Packages: `zustand`
- Consumers (4): `components/cms/dashboardClient.tsx`, `components/cms/liveSectionEditor.tsx`, `components/cms/previewSection.tsx`, `components/cms/sectionHitbox.tsx`

<!-- graph:generated:end -->
