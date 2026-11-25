# Directory: components/auth

`AuthForm.tsx` is the shared client form for `/login` and `/signup`. It owns
the polished auth presentation, inline SVG artwork, password visibility toggle,
request state, and redirects after a successful API response.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 1 source file(s) in `components/auth/`. Paths are repo-relative; `(type)` = `import type` only.

### `AuthForm.tsx`
- Runtime: client · Kind: module
- Packages: `next/link`, `next/navigation`, `react`
- Consumers (2): `app/(auth)/login/page.tsx`, `app/(auth)/signup/page.tsx`
- Fetches: `POST /api/admin/login` -> `app/api/admin/login/route.ts`

<!-- graph:generated:end -->
