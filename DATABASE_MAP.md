# DATABASE_MAP.md — PostgreSQL database structure

Source: `drizzle/schema.ts` (37 tables), `drizzle/index.ts`, `drizzle/migrations/*.sql`.
DB client: `getDb()` in `drizzle/index.ts` (postgres-js, pool of 5, schema-bound).
**Enum types: none** — constrained value sets use `CHECK` constraints on varchar/text columns.
Generated 2026-11-18; tables match `drizzle/schema.ts` at that date. No credentials included.

## Table index

| Group | Tables |
|---|---|
| Auth & RBAC | `users`, `admin_users`, `admin_roles`, `admin_permissions`, `admin_user_roles`, `admin_role_permissions`, `admin_sessions`, `admin_login_attempts` |
| Canonical catalog | `countries`, `universities` |
| Media | `cms_media` |
| Generic CMS (legacy/overrides) | `cms_content`, `cms_page_overrides` |
| Pages | `cms_pages`, `cms_sections`, `cms_seo`, `cms_page_versions`, `cms_page_universities`, `cms_page_redirects`, `cms_component_templates`, `cms_audit_logs` |
| Blog | `cms_blog_posts`, `cms_blog_authors`, `cms_blog_categories`, `cms_blog_tags`, `cms_blog_post_tags`, `cms_blog_versions`, `cms_blog_review_events`, `cms_blog_templates` |
| Events | `cms_events`, `cms_event_versions`, `cms_event_review_events`, `cms_event_registrations` |
| Gallery | `cms_gallery_categories`, `cms_gallery_albums`, `cms_gallery_versions` |
| Leads | `leads`, `lead_notifications` |

Full column/constraint detail: read `drizzle/schema.ts` (the authoritative source). Key facts per table below.

## Auth & RBAC

- **`admin_users`** — PK `id` uuid; unique `email`; `password_hash` (`scrypt$salt$key`, `lib/cms/password.ts`); `is_active`. Referenced by ~20 FKs (mostly SET NULL; `admin_sessions` CASCADE).
- **`admin_roles`** — unique `name`. **`admin_permissions`** — unique `permission_key` (e.g. `cms.pages.write`, `cms.blog.publish`, `leads.read`).
- **`admin_user_roles` / `admin_role_permissions`** — join tables, composite PK, both FKs CASCADE.
- **`admin_sessions`** — server-side session store (cookie holds session id; logout/revocation immediate). `admin_id` CASCADE; unique-ish index on admin; `expires_at`, `revoked_at`.
- **`admin_login_attempts`** — brute-force protection; stores `email_hash`/`ip_hash` only (never passwords). Indexes on (email_hash, created_at), (ip_hash, created_at).
- **`users`** — legacy visitor signup users; only used by `lib/auth.ts` + disabled `/api/admin/signup` stub (always 404).

## Canonical catalog

- **`countries`** — unique `slug`; CHECK `country_code ~ '^[A-Z]{2}$'`; `is_active`+`sort_order` index. Referenced by `universities` (RESTRICT), `cms_pages`, `cms_blog_categories`, `cms_blog_posts` (SET NULL).
- **`universities`** — unique `slug`; `country_id` FK → countries **RESTRICT/UPDATE CASCADE** (a country with universities cannot be deleted); `published`, `sort_order`; composite index (country_id, published, sort_order, name).

## Media

- **`cms_media`** — metadata only (binaries in local/S3 storage). CHECKs on dimensions/sizes/provider `IN ('local','s3')`; **unique (storage_provider, storage_key)**; `uploaded_by` → admin_users (NO ACTION — an upload can block admin deletion); optimizer metadata in `width/height/optimization` jsonb (migration 0010).

## Generic CMS (legacy/overrides)

- **`cms_content`** — listing content entries (`type` = 'universities'|'countries'|'posts'); **unique (type, slug)**; `data` jsonb; `status`.
- **`cms_page_overrides`** — text overrides for code-defined pages; **unique (type, slug)**.

## Pages (`cms_pages` family — the generic CMS engine)

- **`cms_pages`** — documents: `__homepage`, `__footer`, `__navbar`, `country-<id>`, university-owned pages, authored posts. Unique `slug`; `status` draft/published; `content_type` CHECK `IN ('post','page')`; **partial unique `university_id`** (WHERE not null) → universities **CASCADE both ways** (deleting a university deletes its composed page — the only admin-independent cascade into CMS content).
- **`cms_sections`** — ordered sections (jsonb content), `page_id` CASCADE, index (page_id, sort_order).
- **`cms_seo`** — one row per page, `page_id` unique, CASCADE. For the 13 MBBS country pages (`lib/cms/country-page-seo.ts`) publishing also writes the custom canonical and social image here; their other Blog-parity SEO values live in the `seo` object of the `cms_page_versions` snapshot (no extra column).
- **`cms_page_versions`** — draft/revision snapshots; **unique (page_id, version_number)**; created_by SET NULL.
- **`cms_page_universities`** — page↔university M2M; composite PK; university FK RESTRICT.
- **`cms_page_redirects`** — old→new slug redirects; unique `old_path`; CHECK paths start with `/`, not `//`.
- **`cms_component_templates`** — reusable page-builder sections; unique (section_type, name); CHECK `section_type <> 'hero'`.
- **`cms_audit_logs`** — admin action trail; `admin_id` SET NULL; indexes `idx_cms_audit_admin`, `idx_cms_audit_created` (created_at DESC, migration-only). NOTE: no index on `action` — `blog.permanently_deleted` marker lookups do a sequential scan (see KNOWN_ISSUES).

## Blog

- **`cms_blog_posts`** — scalar columns mirror draft (admin filters) + published revision (public listing); `draft`/`published` jsonb; `draft_version`/`published_version`; status CHECK `IN ('draft','published','archived')`; `workflow_status` CHECK `IN ('draft','in_review','changes_requested','approved')`; schedule null-pair CHECK (scheduledFor ⇔ scheduledVersion); FKs author_id/category_id/country_id SET NULL; writer/editor/reviewer/scheduled_by SET NULL; `legacy_key` unique-nullable.
- **`cms_blog_post_tags`** — join, composite PK, both CASCADE. **`cms_blog_versions`** — unique (post_id, version), CASCADE. **`cms_blog_review_events`** — workflow log, post_id CASCADE.
- **`cms_blog_authors` / `cms_blog_categories` / `cms_blog_tags`** — unique slugs, status `IN ('active','archived')`; category `kind IN ('topic','country')`, optional country_id SET NULL.
- **`cms_blog_templates`** — reusable blog component templates; unique `name`.

## Events

- **`cms_events`** — draft/published jsonb + versions like blog; CHECK `event_mode IN ('offline','online','hybrid')`, `lifecycle_override IN ('none','cancelled','postponed')`, `end_at > start_at`, schedule null-pair; indexes status, start_at, city.
- **`cms_event_versions`** / **`cms_event_review_events`** — same pattern as blog (CASCADE / SET NULL).
- **`cms_event_registrations`** — personal data; `event_id` FK **RESTRICT** (registrations must survive event deletion); unique `idempotency_key`; status CHECK `IN ('new','contacted','confirmed','attended','cancelled')`; `ip_hash`.

## Gallery

- **`cms_gallery_categories`** — unique slug + unique `lower(name)`; slug CHECK `^[a-z0-9]+(-[a-z0-9]+)*$`; `sort_order >= 0`.
- **`cms_gallery_albums`** — `category_id` RESTRICT; status CHECK draft/published/archived; draft/published jsonb + versions; CHECK photo_count ≥ 0, versions ≥ 1.
- **`cms_gallery_versions`** — unique (album_id, version_number), CASCADE.

## Leads

- **`leads`** — `lead_number` bigint identity (human ref SPH-xxxxxx, unique); CHECK `lead_type IN ('contact','counselling','application','partnership','newsletter')`, `status IN ('new','contacted','in_progress','converted','closed')`; unique `idempotency_key`; `ip_hash`; `assigned_to` SET NULL; indexes created_at, status, type, (ip_hash, created_at).
- **`lead_notifications`** — email outbox: one row per lead+channel (**unique (lead_id, channel)**), `lead_id` CASCADE; status CHECK `IN ('pending','sending','sent','failed','dead','not_configured')`; claimed with row locks, retried with backoff (index (status, next_attempt_at)).

## ER diagram

```mermaid
erDiagram
    admin_users ||--o{ admin_user_roles : has
    admin_roles ||--o{ admin_user_roles : grants
    admin_roles ||--o{ admin_role_permissions : has
    admin_permissions ||--o{ admin_role_permissions : in
    admin_users ||--o{ admin_sessions : "owns (CASCADE)"
    admin_users ||--o{ cms_media : uploads
    admin_users ||--o{ cms_pages : "creates (SET NULL)"
    admin_users ||--o{ cms_audit_logs : "acts (SET NULL)"
    admin_users ||--o{ cms_blog_posts : "writes/edits/reviews (SET NULL)"

    countries ||--o{ universities : "RESTRICT"
    countries ||--o{ cms_pages : "SET NULL"
    countries ||--o{ cms_blog_categories : "SET NULL"
    countries ||--o{ cms_blog_posts : "SET NULL"

    universities ||--o{ cms_pages : "composed page (CASCADE)"
    cms_pages ||--o{ cms_sections : CASCADE
    cms_pages ||--o| cms_seo : CASCADE
    cms_pages ||--o{ cms_page_versions : CASCADE
    cms_pages ||--o{ cms_page_universities : CASCADE
    universities ||--o{ cms_page_universities : RESTRICT
    cms_pages ||--o{ cms_page_redirects : CASCADE

    cms_blog_authors ||--o{ cms_blog_posts : "SET NULL"
    cms_blog_categories ||--o{ cms_blog_posts : "SET NULL"
    cms_blog_posts ||--o{ cms_blog_post_tags : CASCADE
    cms_blog_tags ||--o{ cms_blog_post_tags : CASCADE
    cms_blog_posts ||--o{ cms_blog_versions : CASCADE
    cms_blog_posts ||--o{ cms_blog_review_events : CASCADE

    cms_events ||--o{ cms_event_versions : CASCADE
    cms_events ||--o{ cms_event_review_events : CASCADE
    cms_events ||--o{ cms_event_registrations : RESTRICT

    cms_gallery_categories ||--o{ cms_gallery_albums : RESTRICT
    cms_gallery_albums ||--o{ cms_gallery_versions : CASCADE

    leads ||--o{ lead_notifications : CASCADE
    admin_users ||--o{ leads : "assigned (SET NULL)"
```

Standalone tables (no FKs or nullable-only): `users`, `cms_content`, `cms_page_overrides`, `cms_blog_templates`, `cms_component_templates`, `admin_login_attempts`.

## Cascade / delete rules to know before writing mutations

1. **CASCADE wipes children**: deleting a `cms_pages` row destroys sections/seo/versions/redirects/page-universities; same for blog posts, events, gallery albums. Admin UIs route through soft-delete/status flows — direct DB deletes are destructive.
2. **RESTRICT guards**: a country with universities cannot be deleted; `cms_page_universities.university_id`, `cms_gallery_albums.category_id`, `cms_event_registrations.event_id` (registrations survive event deletion — deliberate, personal data).
3. **`cms_pages.university_id` is CASCADE both directions** — deleting a university deletes its composed page.
4. **`admin_users` FKs are SET NULL** (content/audit survive admin deletion), except `admin_sessions` (CASCADE) and `cms_media.uploaded_by` (NO ACTION — can block admin deletion).
5. **`leads` → `lead_notifications` CASCADE** — deleting a lead drops its outbox history.
6. **Migration-only indexes not in schema.ts** (drizzle pushes must not drop them): `cms_blog_posts_scheduled_idx` (partial on scheduled_for), `idx_cms_audit_admin`, `idx_cms_audit_created` (DESC).

## Service consumers (lib/** → tables)

| Group | Consumers |
|---|---|
| Admin auth/RBAC/sessions | `lib/cms/auth.ts`, `lib/cms/password.ts` |
| Countries/universities | `lib/cms/content.ts`, `lib/cms/records.ts`, `lib/cms/country-page-schema.ts` |
| Pages engine | `lib/cms/homepage/store.ts`, `lib/cms/country-pages.ts`, `lib/cms/university-pages.ts`, `lib/cms/posts.ts`, `lib/cms/homepage/{page,content}.ts`, `lib/seo/site-sitemap.ts` |
| Blog | `lib/cms/blogs/{store,workflow,taxonomy,legacy,api,scheduler,listing,public}.ts` |
| Events | `lib/cms/events/{store,workflow,dates,public}.ts` |
| Gallery | `lib/cms/gallery/{store,workflow,model}.ts` |
| Media | `lib/cms/{media,media-references,storage,image-optimizer}.ts` |
| Leads | `lib/leads/{store,notifications,email,admin,schema}.ts` |
| Audit | written inside every workflow transaction (`cms_audit_logs`) |

Related API endpoints per table: see [API_MAP.md](API_MAP.md). Associated CMS modules: see [CMS_WORKFLOW.md](CMS_WORKFLOW.md).
