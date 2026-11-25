# Verification status

| Area | Source inspected | Status | Evidence | Remaining gaps |
|---|---|---|---|---|
| API inventory | app/api/**/route.ts (static export scan), API_MAP.md | PARTIAL | 84 route files; 113 exported handler declarations; distinct templates 75; method/path pairs 113 | Full per-handler schemas, statuses, services and tables not reconciled |
| Database | drizzle/schema.ts, migrations directory, DATABASE_MAP.md | PARTIAL | Schema declares 38 pgTable names | Migration and live catalog reconciliation not performed |
| Authentication | lib/cms/auth.ts, password.ts, login/logout routes | VERIFIED in source | Signed cookie, DB session, RBAC, Origin and login throttles reviewed earlier | Runtime/browser behavior not tested this pass |
| CMS workflows | CMS_WORKFLOW.md and selected source | PARTIAL | Existing matrix reused | Button-level review/browser verification incomplete |
| Environment | static process.env scan, configuration files | PARTIAL | Prior inventory reported 39 names | Purpose/validation for every variable incomplete |
| Testing/deployment | package.json, TESTING_MAP.md, next.config.ts, docker-compose.yml | PARTIAL | Scripts/config inspected | Procedures not executed; infrastructure unavailable |
| PostgreSQL runtime | No live metadata session | NOT VERIFIED | None | Access unavailable without escalation (not requested) |

No mutation tests, deployment, database writes, or environment value reads occurred. Historical build results are not fresh evidence.

## Incremental source-tracing log

| Batch | Handler identifiers | Source status | Runtime status | Evidence / unresolved |
|---|---|---|---|---|
| 1 | GET, POST, DELETE `/api/admin/blog-redirects` | 3 SOURCE VERIFIED | NOT VERIFIED | Direct route and auth helper inspected. Redirect and audit writes are not transactional. POST catch conflates insert/audit failures. |

Remaining inventory handlers: 110 untraced. Next three: GET `/api/admin/blog-team`, GET `/api/admin/blog-templates`, POST `/api/admin/blog-templates`. No unresolved imported service for batch 1; shared auth and UUID helper were followed to implementation. DB runtime state was not inspected.

| Batch | Handler identifiers | Source files followed | Status | Transaction/side effects | Unresolved evidence |
|---|---|---|---|---|---|
| 2 | GET `/api/admin/blog-team` | route, auth, schema | SOURCE VERIFIED | Single SELECT; no audit | Runtime DB behavior not tested |
| 2 | GET `/api/admin/blog-templates` | route, auth, starter-templates, schema | SOURCE VERIFIED | Single SELECT; no audit | Runtime DB behavior not tested |
| 2 | POST `/api/admin/blog-templates` | route, auth, validation, media-references, media, rich-text, schema | SOURCE VERIFIED | Transaction with advisory lock; media check + template and audit INSERT; rollback on thrown error | Broad catch labels any thrown failure as duplicate-name 409; runtime not tested |

Cumulative source-verified contracts: 6 (the first three Blog Redirects plus these three). Remaining untraced inventory handlers: 107 of 113. Next three by inventory order: DELETE `/api/admin/blog-templates/[id]`, PUT `/api/admin/blog-templates/[id]`, GET `/api/admin/blogs/import-legacy`. No contract is runtime verified.

| Batch | Handlers | Inspected source | Status | Transaction/error findings |
|---|---|---|---|---|
| 3 | DELETE `/api/admin/blog-templates/[id]` | route, auth, UUID helper, schema | SOURCE VERIFIED | No transaction; permanent delete precedes separate audit insert; audit failure may follow deletion. |
| 3 | PUT `/api/admin/blog-templates/[id]` | route, auth, UUID helper, component validation, media reference collector, rich-text image extraction, schema | SOURCE VERIFIED | Advisory-locked transaction covers media check/update/audit; broad catch mislabels failures as duplicate-name 409; no version check. |
| 3 | GET `/api/admin/blogs/import-legacy` | route, auth, legacy plan, marker reader, site-page helper, schema consumers | SOURCE VERIFIED | Read-only, no transaction; fail-closed marker read maps to 503; other errors rethrow. |

Cumulative source-verified contracts: 9 (batches 1–3). Untraced: 104 of 113. No runtime verification was performed. Next three inventory entries: POST `/api/admin/blogs/import-legacy`, GET `/api/admin/blogs/listing`, POST `/api/admin/blogs/permanent-delete`.

| Handler | Source files traced | Status | Key evidence / unresolved |
|---|---|---|---|
| POST `/api/admin/blogs/import-legacy` | route, legacy.ts (`sourcePosts`, `toArticle`, `taxonomyId`, `importLegacyBlogs`), store.ts (`readDeletionMarkers`), workflow.ts (`recordEvent`), site-pages/page.ts, auth.ts, schema.ts | SOURCE VERIFIED | Per-article transactions and advisory lock; later failure does not roll back earlier articles. No runtime test. |

Cumulative source-verified contracts: 10; remaining untraced: 103 of 113. Next handlers: GET `/api/admin/blogs/listing`, POST `/api/admin/blogs/permanent-delete`, GET `/api/admin/blogs`.

| Batch | Handlers | Sources traced | Status | Important findings |
|---|---|---|---|---|
| 4 | GET `/api/admin/blogs/listing` | listing route, blogs/store.ts, blogs/public.ts, site-pages/blog.ts, auth.ts | SOURCE VERIFIED | Parallel read snapshots; published reader swallows DB failures as empty list; visibility failure returns 503. |
| 4 | POST `/api/admin/blogs/permanent-delete` | route, auth.ts, blogs/api.ts, blogs/seo.ts, schema.ts, blogs/store.ts | SOURCE VERIFIED | Atomic DB deletion + audit markers; post-commit revalidation is outside transaction. Deletes inbound redirects by destination; keeps media and taxonomy. |
| 4 | GET `/api/admin/blogs` | route, auth.ts, blogs/api.ts, schema.ts | SOURCE VERIFIED | Three parallel queries, no shared snapshot/transaction; unsupported sort falls back to updated. |

Cumulative source-verified contracts: 13; remaining untraced: 100 of 113. Runtime verified: 0. Next three inventory entries: POST `/api/admin/blogs`, POST `/api/admin/blogs/[id]/archive`, POST `/api/admin/blogs/[id]/duplicate`.

| Batch | Handlers | Status | Source / transaction evidence |
|---|---|---|---|
| 5 | POST `/api/admin/blogs` | SOURCE VERIFIED | route, articleSchema, slugProblem, mediaReferences, rich-text, syncArticleRelations, recordEvent, schema, auth; atomic transaction with advisory media lock. |
| 5 | POST `/api/admin/blogs/[id]/archive` | SOURCE VERIFIED | route, UUID helper, recordEvent, auth, schema; row-locked update+audit+event transaction; revalidation after commit. |
| 5 | POST `/api/admin/blogs/[id]/duplicate` | SOURCE VERIFIED | route, UUID helper, syncArticleRelations, recordEvent, auth, schema; copied draft+relations/version/audit/event in transaction; broad catch maps failures to 409. |

Cumulative SOURCE VERIFIED: 16; remaining untraced: 97 of 113; RUNTIME VERIFIED: 0. Next inventory handlers: GET `/api/admin/blogs/[id]`, PUT `/api/admin/blogs/[id]`, DELETE `/api/admin/blogs/[id]`.

| Batch | Handlers | Source evidence | Status | Transaction/version finding |
|---|---|---|---|---|
| 6 | GET `/api/admin/blogs/[id]` | route, auth, UUID helper, schema | SOURCE VERIFIED | Returns row containing draft and published state plus independently-read history; no snapshot transaction. |
| 6 | PUT `/api/admin/blogs/[id]` | route, articleSchema, slug/media/relation helpers, workflow, schema, auth | SOURCE VERIFIED | Advisory-locked transaction; optimistic draftVersion check; creates draft snapshot/audit and optional review event; published payload untouched. |
| 6 | DELETE `/api/admin/blogs/[id]` | route, auth, UUID/permission helpers, schema, bulk-delete route comparison | SOURCE VERIFIED | Draft-only permanent delete; audit + deletion atomic; schema cascades dependent versions/review/tag links; media/taxonomy retained. |

Cumulative SOURCE VERIFIED: 19; remaining untraced: 94 of 113; RUNTIME VERIFIED: 0. Next inventory handlers: GET `/api/admin/blogs/[id]/unpublish`, GET `/api/admin/blogs/[id]/versions`, POST `/api/admin/blogs/[id]/workflow` (confirm methods from inventory before tracing).

| Batch | Handlers | Source files traced | Status | Key findings |
|---|---|---|---|---|
| 7 | POST `/api/admin/blogs/[id]/unpublish` | route, auth, UUID, event/path helpers, schema | SOURCE VERIFIED | Atomic row update+audit+event; clears published/schedule state but preserves draft/revisions; revalidation after commit. |
| 7 | GET `/api/admin/blogs/[id]/versions` | route, auth, schema | SOURCE VERIFIED | All snapshots returned newest-first without limit; no post existence/UUID check; Blog-write access reveals historical snapshots. |
| 7 | POST `/api/admin/blogs/[id]/workflow` | route, auth, validation, TRANSITIONS/relations/events/snapshot helpers, schema | SOURCE VERIFIED | Row-locked transaction; review transitions are metadata only, distinct from publication; actions have differing permission/version requirements. |

Cumulative SOURCE VERIFIED: 22; remaining untraced: 91 of 113; RUNTIME VERIFIED: 0. Next inventory entries: POST `/api/admin/component-templates`, GET `/api/admin/component-templates`, DELETE `/api/admin/component-templates/[id]` (verify exact inventory order before next batch).
Next unverified inventory handlers (exact order): GET `/api/admin/component-templates`, POST `/api/admin/component-templates`, DELETE `/api/admin/component-templates/[id]`.
