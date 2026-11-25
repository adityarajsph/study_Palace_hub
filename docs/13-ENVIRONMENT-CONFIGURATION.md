# ENVIRONMENT CONFIGURATION

[Documentation index](README.md) ? Source audit: 2026-11-21

The inventory below lists statically referenced environment names and their consumers without copying values. DATABASE_URL is required for DB operations; CMS_SESSION_SECRET must be at least 32 characters for admin sessions. CMS_STORAGE_DRIVER defaults to local in development and s3 in production; production rejects local. S3 requires bucket, region, access credentials and HTTPS public base, with optional endpoint. SMTP and scheduler variables are conditional on enabling those integrations. Test settings must point only to the guarded test environment. Consumer code remains authoritative for defaults and requiredness.

Canonical detail/source: [lib/cms/storage.ts](../lib/cms/storage.ts).

This static inventory may miss computed environment access; per-variable requiredness beyond the core settings above still needs detailed review.

| Variable | Consumers |
|---|---|
| ADMIN_EMAIL | [scripts/create-admin.mjs](../scripts/create-admin.mjs) |
| ADMIN_NAV_DEBUG | [scripts/test-admin-navigation.mjs](../scripts/test-admin-navigation.mjs) |
| ADMIN_PASSWORD | [scripts/create-admin.mjs](../scripts/create-admin.mjs) |
| API_DOCS_ENABLED | [lib/openapi/spec.ts](../lib/openapi/spec.ts) |
| AUTH_SECRET | [lib/auth.ts](../lib/auth.ts) |
| BLOG_SCHEDULER_SECRET | [app/api/internal/blog-scheduler/route.ts](../app/api/internal/blog-scheduler/route.ts), [scripts/test-blog-cms.mjs](../scripts/test-blog-cms.mjs) |
| CMS_S3_ACCESS_KEY_ID | [lib/cms/storage.ts](../lib/cms/storage.ts) |
| CMS_S3_BUCKET | [lib/cms/storage.ts](../lib/cms/storage.ts) |
| CMS_S3_ENDPOINT | [lib/cms/storage.ts](../lib/cms/storage.ts) |
| CMS_S3_PUBLIC_BASE_URL | [lib/cms/media.ts](../lib/cms/media.ts), [lib/cms/storage.ts](../lib/cms/storage.ts), [lib/cms/validation.ts](../lib/cms/validation.ts), [next.config.ts](../next.config.ts) |
| CMS_S3_REGION | [lib/cms/storage.ts](../lib/cms/storage.ts) |
| CMS_S3_SECRET_ACCESS_KEY | [lib/cms/storage.ts](../lib/cms/storage.ts) |
| CMS_SESSION_SECRET | [lib/cms/auth.ts](../lib/cms/auth.ts), [scripts/test-auth-security.mjs](../scripts/test-auth-security.mjs) |
| CMS_STORAGE_DRIVER | [lib/cms/storage.ts](../lib/cms/storage.ts) |
| CMS_TEST_URL | [lib/openapi/spec.ts](../lib/openapi/spec.ts), [scripts/audit-site-links.mjs](../scripts/audit-site-links.mjs), [scripts/homepage-baseline.mjs](../scripts/homepage-baseline.mjs), [scripts/navbar-baseline.mjs](../scripts/navbar-baseline.mjs) |
| COUNTRY_PAGES_DEBUG | [scripts/test-country-pages.mjs](../scripts/test-country-pages.mjs) |
| COUNTRY_PAGES_ONLY | [scripts/test-country-pages.mjs](../scripts/test-country-pages.mjs) |
| DATABASE_URL | [lib/cms/db.ts](../lib/cms/db.ts), [lib/openapi/spec.ts](../lib/openapi/spec.ts), [drizzle/index.ts](../drizzle/index.ts), [scripts/create-admin.mjs](../scripts/create-admin.mjs), [scripts/import-samara-university-draft.mjs](../scripts/import-samara-university-draft.mjs), [scripts/seed-country-data.mjs](../scripts/seed-country-data.mjs), [scripts/seed-country-post-drafts.mjs](../scripts/seed-country-post-drafts.mjs), [scripts/seed-legacy-posts.mjs](../scripts/seed-legacy-posts.mjs), [scripts/test-blog-deletion-marker-failure.mjs](../scripts/test-blog-deletion-marker-failure.mjs), [scripts/test-lead-notifications.mts](../scripts/test-lead-notifications.mts), [scripts/university-source-inventory.mjs](../scripts/university-source-inventory.mjs), [drizzle.config.ts](../drizzle.config.ts) |
| EVENT_SCHEDULER_SECRET | [app/api/internal/event-scheduler/route.ts](../app/api/internal/event-scheduler/route.ts) |
| HOMEPAGE_CMS_DEBUG | [scripts/test-homepage-cms.mjs](../scripts/test-homepage-cms.mjs) |
| LEADS_CRON_SECRET | [app/api/internal/lead-notifications/route.ts](../app/api/internal/lead-notifications/route.ts) |
| LEADS_NOTIFICATION_EMAIL | [scripts/test-lead-notifications.mts](../scripts/test-lead-notifications.mts) |
| MAIN_PAGE_DEBUG | [scripts/test-main-page-fixes.mjs](../scripts/test-main-page-fixes.mjs) |
| NEXT_DIST_DIR | [next.config.ts](../next.config.ts) |
| NEXT_PUBLIC_API_URL | [app/(site)/collections/brochures/page.tsx](../app/(site)/collections/brochures/page.tsx) |
| NEXT_PUBLIC_SITE_URL | [app/(site)/countries/[slug]/page.tsx](../app/(site)/countries/[slug]/page.tsx), [app/(site)/mbbs-abroad/[slug]/page.tsx](../app/(site)/mbbs-abroad/[slug]/page.tsx), [app/(site)/mbbs-abroad/[slug]/[universitySlug]/page.tsx](../app/(site)/mbbs-abroad/[slug]/[universitySlug]/page.tsx), [app/(site)/posts/page.tsx](../app/(site)/posts/page.tsx), [app/(site)/posts/[slug]/page.tsx](../app/(site)/posts/[slug]/page.tsx), [app/(site)/universities/[slug]/page.tsx](../app/(site)/universities/[slug]/page.tsx), [components/cms/records/blog/BlogSeoPanel.tsx](../components/cms/records/blog/BlogSeoPanel.tsx), [lib/cms/auth.ts](../lib/cms/auth.ts), [lib/cms/blogs/seo.ts](../lib/cms/blogs/seo.ts), [lib/cms/validation.ts](../lib/cms/validation.ts), [scripts/test-security-headers.mjs](../scripts/test-security-headers.mjs), [next.config.ts](../next.config.ts) |
| NODE_ENV | [app/api/admin/login/route.ts](../app/api/admin/login/route.ts), [app/api/admin/logout/route.ts](../app/api/admin/logout/route.ts), [lib/auth.ts](../lib/auth.ts), [lib/cms/blogs/seo.ts](../lib/cms/blogs/seo.ts), [lib/cms/storage.ts](../lib/cms/storage.ts), [lib/openapi/spec.ts](../lib/openapi/spec.ts), [next.config.ts](../next.config.ts) |
| QA_MOBILE_WIDTHS | [scripts/test-qa-regressions.mjs](../scripts/test-qa-regressions.mjs) |
| SETTLE_MS | [scripts/measure-homepage-network.mjs](../scripts/measure-homepage-network.mjs) |
| SMTP_FROM | [scripts/test-lead-notifications.mts](../scripts/test-lead-notifications.mts) |
| SMTP_HOST | [scripts/test-lead-notifications.mts](../scripts/test-lead-notifications.mts) |
| SMTP_PORT | [scripts/test-lead-notifications.mts](../scripts/test-lead-notifications.mts) |
| STUDYPALACE_TEST_LOCK_HELD_BY_PARENT | [scripts/lib/test-safety.mjs](../scripts/lib/test-safety.mjs) |
| TAP_MODE | [scripts/measure-mobile-interactivity.mjs](../scripts/measure-mobile-interactivity.mjs) |
| TEST_DATABASE_URL | [lib/openapi/spec.ts](../lib/openapi/spec.ts), [scripts/test-latest-blogs-fix.mjs](../scripts/test-latest-blogs-fix.mjs), [scripts/test-latest-blogs-validation.mjs](../scripts/test-latest-blogs-validation.mjs), [scripts/test-safety-guards.mjs](../scripts/test-safety-guards.mjs) |
| TEST_DEBUG | [scripts/lib/test-admins.mjs](../scripts/lib/test-admins.mjs) |
| TEST_NEXT_DIST_DIR | [scripts/start-test-server.mjs](../scripts/start-test-server.mjs) |
| TEST_SERVER_LOG | [scripts/test-auth-security.mjs](../scripts/test-auth-security.mjs) |
| WEBSITE_PAGES_DEBUG | [scripts/test-website-pages.mjs](../scripts/test-website-pages.mjs) |
