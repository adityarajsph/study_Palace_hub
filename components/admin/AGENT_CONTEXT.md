# Directory: components/admin

`LoginForm.tsx` is the admin-only login presentation used by
`app/admin/login/page.tsx`. It intentionally posts to the separate
`/api/admin/login` endpoint, which is reserved for the future admin backend
and is not shared with the public `/api/auth/*` flow.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 1 source file(s) in `components/admin/`. Paths are repo-relative; `(type)` = `import type` only.

### `LoginForm.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/Button.tsx`
- Packages: `react`
- Consumers (1): `app/admin/login/page.tsx`
- Fetches: `POST /api/admin/login` -> `app/api/admin/login/route.ts`

<!-- graph:generated:end -->
