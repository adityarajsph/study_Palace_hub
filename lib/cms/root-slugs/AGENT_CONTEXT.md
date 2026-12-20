# Directory: lib/cms/root-slugs

Purpose: One root-level public URL `/{slug}` for every individual record (universities, countries, country posts, Blog articles, events, Gallery albums). Rendered by `app/(site)/[slug]/page.tsx`; the legacy routes 308 there once the root URL is verified. Decision: `decisions.md` D-ROOT-SLUGS; evidence: `work/root-slug-migration/`.

- `rules.ts`: dependency-free (also loaded by Node scripts): content types, slug format, the reserved first-segment list (must cover every `app/` route folder and `public/` entry — enforced by `scripts/test-root-slugs.mjs`), `rootPath`, legacy paths, `publicPathFor`.
- `registry.ts`: ownership derived from the existing slug columns (no registry table). `claimRootSlug` must be called inside every slug-writing transaction (per-slug advisory lock); `resolveRootSlug` renders only an unambiguous public owner; `recordRootSlugChange` writes `/old → /new` without chains or loops; `typedRootRedirect` keeps legacy routes from redirecting to unrelated records.
- `check.ts`: read-only availability for the CMS URL panel (`components/cms/RootUrlPanel.tsx`, `GET /api/admin/root-slugs`); advisory only — writes re-check with `claimRootSlug`.

Permissions/Auth: no auth of its own. Write paths call it after `authorizeAdmin`; `GET /api/admin/root-slugs` requires a signed-in administrator. Public resolution only returns published/active records.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 3 source file(s) in `lib/cms/root-slugs/`. Paths are repo-relative; `(type)` = `import type` only.

### `check.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `lib/cms/blogs/live.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/root-slugs/rules.ts`
- Packages: `drizzle-orm`
- Consumers (1): `app/api/admin/root-slugs/route.ts`

### `registry.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `lib/cms/blogs/live.ts`, `lib/cms/public-data.ts`, `lib/cms/root-slugs/rules.ts`
- Packages: `drizzle-orm`
- Consumers (32): `app/(site)/[slug]/page.tsx`, `app/(site)/collections/blog/[slug]/page.tsx`, `app/(site)/collections/blog/sitemap.ts`, `app/(site)/collections/events/[slug]/page.tsx`, `app/(site)/collections/events/sitemap.ts`, `app/(site)/countries/[slug]/page.tsx`, `app/(site)/gallery/images/[slug]/page.tsx`, `app/(site)/gallery/images/sitemap.ts`, `app/(site)/mbbs-abroad/[slug]/[universitySlug]/page.tsx`, `app/(site)/mbbs-abroad/[slug]/page.tsx`, `app/(site)/posts/[slug]/page.tsx`, `app/(site)/universities/[slug]/page.tsx`, `app/api/admin/countries/[id]/page/route.ts`, `app/api/admin/countries/[id]/route.ts`, `app/api/admin/countries/route.ts`, `app/api/admin/internal-link-search/route.ts`, `app/api/admin/posts/[id]/duplicate/route.ts`, `app/api/admin/posts/[id]/route.ts`, `app/api/admin/posts/route.ts`, `app/api/admin/universities/[id]/page/route.ts`, ... (+12 more; `npm run graph -- --file lib/cms/root-slugs/registry.ts`)

### `rules.ts`
- Runtime: shared · Kind: module
- Consumers (19): `app/(site)/[slug]/page.tsx`, `app/(site)/collections/events/[slug]/page.tsx`, `app/(site)/collections/events/sitemap.ts`, `app/(site)/gallery/images/[slug]/page.tsx`, `app/(site)/gallery/images/sitemap.ts`, `app/api/admin/countries/[id]/page/route.ts`, `app/api/admin/internal-link-search/route.ts`, `app/api/admin/root-slugs/route.ts`, `components/cms/RootUrlPanel.tsx`, `components/cms/records/UniversityPageBuilderClient.tsx`, `lib/cms/events/workflow.ts`, `lib/cms/gallery/workflow.ts`, `lib/cms/root-slugs/check.ts`, `lib/cms/root-slugs/registry.ts`, `lib/cms/site-pages/countries-data.ts`, `lib/search/store.ts`, `lib/seo/site-sitemap.ts`, `scripts/audit-root-slugs.mjs`, `scripts/test-root-slugs.mjs`

<!-- graph:generated:end -->
