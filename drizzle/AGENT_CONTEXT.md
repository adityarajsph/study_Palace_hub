# Directory: drizzle

PostgreSQL schema definitions and Drizzle migrations for the application.

## Posts CMS schema

- `schema.ts` models the existing normalized `cms_pages`, `cms_sections`, `cms_seo`, `cms_page_versions`, and `cms_audit_logs` tables. Posts are rows in `cms_pages` with `content_type = 'post'`; CMS sections and SEO/version records remain normalized.
- Migration `0005_striped_stark_industries.sql` is additive: it adds `country_id`, `featured_image`, and `content_type` to the existing `cms_pages`, adds the content-type check/FK/indexes, and creates only the `cms_page_universities` relation table. It does not drop, truncate, or recreate existing tables.
- `cms_page_universities` links to existing country-related university rows and enforces one relation per page/university pair.
- `meta/0005_snapshot.json` uses the live PostgreSQL constraint names. `npm run db:generate` has been verified to report “No schema changes, nothing to migrate”. A generated 0006 draft that only renamed legacy constraints was removed before application; there is no pending 0006 migration.
- Keep SQL additive and compare constraint/index names with the live database before adding future migrations.
- Migration `0008_premium_princess_powerful.sql` is additive: it creates only `cms_component_templates` (approved reusable university components; FK `created_by`/`approved_by` to `admin_users` ON DELETE SET NULL, check `section_type <> 'hero'`, unique `(section_type, name)`). Applied to the local database on 2026-11-12.

## Migrations: fresh installation (2026-11-14)

- `migrations/0004_1_cms_core_tables.sql` creates the ten CMS/RBAC tables (`admin_roles`, `admin_permissions`, `admin_role_permissions`, `admin_user_roles`, `cms_audit_logs`, `cms_media`, `cms_pages`, `cms_sections`, `cms_seo`, `cms_page_versions`) that every existing database had before 0005 but no migration created, and aligns `admin_users` (full_name, is_active, varchar email, nullable timestamps) and three unique-constraint names with existing databases. Before it, `drizzle-kit migrate` on an empty database failed in 0005 (`relation "public.cms_pages" does not exist`) and, because 0004/0005 contain their own `BEGIN;`/`COMMIT;`, left a half-migrated database.
- Its journal timestamp lies between 0004 and 0005: Drizzle applies only migrations newer than the newest recorded one, so databases already at 0005+ never run it; files 0000–0009 and their hashes are unchanged (only the journal `idx` numbering moved). All statements are idempotent.
- Verified: `npm run test:migrations` (empty DB → real `drizzle-kit migrate` → 11 migrations, second run no-op, 441 schema items identical to an existing DB; two CHECK texts from 0005/0006 are deparsed differently with identical logic) and an upgrade of a full copy of an existing DB (ledger, data and schema unchanged). Fresh install: create an empty database, set `DATABASE_URL`, run `npm run db:migrate`; if it fails part-way, drop and recreate the database before retrying (0004/0005 commit early).
- Never use `drizzle-kit push` on real data. New migrations: `npm run db:generate` as before.
- `migrations/0010_cms_media_image_metadata.sql` (2026-11-14): additive, idempotent — nullable `cms_media.width`, `height`, `original_size`, `original_mime_type`, `optimization` (jsonb) plus `cms_media_dimensions_check`. Written by the upload optimiser (`lib/cms/image-optimizer.ts`); existing rows keep NULL. Applied to the isolated test DB (`npm run test:db:migrate`); other databases need `npm run db:migrate` before the new media API is used against them.
- `migrations/0015_cms_media_cloudinary_provider.sql` (2026-11-24; APPLIED to Neon production 2026-11-24 10:41 UTC — ledger 16; not applied to `studypalace_test`): drops and recreates `cms_media_storage_provider_check` as `IN ('local', 's3', 'cloudinary')`. Only widens the check; no column/row/index change; existing rows stay valid; brief lock on `cms_media` while the 31-row check validates. Required before `CMS_STORAGE_DRIVER=cloudinary` can save rows (otherwise uploads fail with 500 and the route removes the Cloudinary files). Needs the table owner (`postgres`): the app role cannot run DDL on `studypalace_test` or create databases, so `test:db:migrate` and `test:migrations` currently fail with permission errors. Rollback while no row uses `cloudinary`: recreate the check with `IN ('local', 's3')`.
- 0015 isolated verification (2026-11-24, throwaway PostgreSQL 18 cluster, real `drizzle-kit migrate`): upgrade of the full Neon/production backup applies only 0015 (ledger 15→16, `cms_media` rows byte-identical, constraint validated, `local`/`s3`/`cloudinary` accepted, others refused, re-run no-op, documented rollback valid); fresh install applies all 17 entries and its schema equals the upgraded one. Still not applied to Neon or `studypalace_test`.
- `index.ts` `getDb()` (2026-11-24): when `DATABASE_URL` is Neon's pooled host (`-pooler.`, PgBouncer transaction mode, used on Vercel) the client sets `prepare: false` and `idle_timeout: 20`; direct and local URLs keep postgres.js defaults. Use the pooled URL for the app and the direct URL for migrations/backups.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 2 source file(s) in `drizzle/`. Paths are repo-relative; `(type)` = `import type` only.

### `index.ts`
- Runtime: server · Kind: module
- Dependencies: `drizzle/schema.ts`
- Packages: `drizzle-orm/postgres-js`, `postgres`
- Consumers (78): `app/admin/dashboard/page-builder/page.tsx`, `app/api/admin/blog-redirects/route.ts`, `app/api/admin/blog-team/route.ts`, `app/api/admin/blog-templates/[id]/route.ts`, `app/api/admin/blog-templates/route.ts`, `app/api/admin/blogs/[id]/archive/route.ts`, `app/api/admin/blogs/[id]/duplicate/route.ts`, `app/api/admin/blogs/[id]/publish/route.ts`, `app/api/admin/blogs/[id]/route.ts`, `app/api/admin/blogs/[id]/unpublish/route.ts`, `app/api/admin/blogs/[id]/versions/route.ts`, `app/api/admin/blogs/[id]/workflow/route.ts`, `app/api/admin/blogs/permanent-delete/route.ts`, `app/api/admin/blogs/route.ts`, `app/api/admin/component-templates/[id]/route.ts`, `app/api/admin/component-templates/route.ts`, `app/api/admin/content/[id]/route.ts`, `app/api/admin/content/[id]/top/route.ts`, `app/api/admin/content/route.ts`, `app/api/admin/countries/[id]/page/route.ts`, ... (+58 more; `npm run graph -- --file drizzle/index.ts`)
- Hazards: global-singleton (line 36): process-wide `globalThis.__spDb` assignment

### `schema.ts`
- Runtime: shared · Kind: module
- Packages: `drizzle-orm`, `drizzle-orm/pg-core`
- Consumers (68): `app/admin/dashboard/page-builder/page.tsx`, `app/api/admin/blog-redirects/route.ts`, `app/api/admin/blog-team/route.ts`, `app/api/admin/blog-templates/[id]/route.ts`, `app/api/admin/blog-templates/route.ts`, `app/api/admin/blogs/[id]/archive/route.ts`, `app/api/admin/blogs/[id]/duplicate/route.ts`, `app/api/admin/blogs/[id]/publish/route.ts`, `app/api/admin/blogs/[id]/route.ts`, `app/api/admin/blogs/[id]/unpublish/route.ts`, `app/api/admin/blogs/[id]/versions/route.ts`, `app/api/admin/blogs/[id]/workflow/route.ts`, `app/api/admin/blogs/permanent-delete/route.ts`, `app/api/admin/blogs/route.ts`, `app/api/admin/component-templates/[id]/route.ts`, `app/api/admin/component-templates/route.ts`, `app/api/admin/content/[id]/route.ts`, `app/api/admin/content/[id]/top/route.ts`, `app/api/admin/content/route.ts`, `app/api/admin/countries/[id]/page/route.ts`, ... (+48 more; `npm run graph -- --file drizzle/schema.ts`)

<!-- graph:generated:end -->
