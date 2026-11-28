# SCHEDULING-DEFERRED.md — Scheduled operations deferred for this release

Decision (2026-11-28): all scheduler features are postponed. Nothing time-triggered runs automatically in this release.
Code, database columns, tables and schedule records are kept intact for future activation.

## 1. Discovered scheduled and time-triggered operations

| # | Operation | Where | Trigger | Status this release |
|---|---|---|---|---|
| S1 | Blog scheduled publication | `app/api/internal/blog-scheduler/route.ts`, `lib/cms/blogs/scheduler.ts` (`runDueBlogSchedules`) | External POST with `BLOG_SCHEDULER_SECRET` | **Disabled**: the route answers 404 unless `SCHEDULED_PUBLISHING_ENABLED=true`, before any secret is read |
| S2 | Blog schedule creation | `app/api/admin/blogs/[id]/workflow/route.ts` (`action: "schedule"`), `components/cms/records/blog/BlogPublishPanel.tsx` | Editor action | **Disabled**: returns 409 "Scheduled publishing is not available in this release". Cancel stays available |
| S3 | Event scheduled publication | `app/api/internal/event-scheduler/route.ts`, `lib/cms/events/workflow.ts` (`runDueEventSchedules`) | External POST with `EVENT_SCHEDULER_SECRET` | **Disabled** (same gate as S1) |
| S4 | Event schedule creation | `lib/cms/events/workflow.ts` (`scheduleEvent`), `app/api/admin/events/[id]/schedule/route.ts` | Editor action | **Disabled**: `scheduleEvent` returns 409. Cancel stays available |
| S5 | Lead email retry | `app/api/internal/lead-notifications/route.ts`, `lib/leads/notifications.ts` | External POST with `LEADS_CRON_SECRET` | **Not gated by this flag** (see section 3, decision D1) |
| S6 | Direct-upload staging reaper | `lib/cms/media-service.ts` (`reapStagingIntents`), called inline from `app/api/admin/media/upload-authorization/route.ts` | Runs on the next upload authorization, not on a timer | **Kept.** No timer; it is bounded work per upload request |
| S7 | Admin session expiry pruning | `app/api/admin/login/route.ts` (deletes sessions expired over one day) | On each login | **Kept** (security-relevant) |

Checks that found no other time-triggered work:
- `vercel.json` contains only `"regions": ["sin1"]`. It has **no** `crons` entries.
- No `setInterval`/cron/`node-cron` job exists in `app/` or `lib/`. The `setInterval` in `scripts/start-test-server.mjs` is a test-harness file watcher, not a product job.
- Client-side timers (`EventCountdown`, carousel, web-stories) are UI-only and do not change data.

## 2. Configuration changes

| Item | Change | Default |
|---|---|---|
| `SCHEDULED_PUBLISHING_ENABLED` | New. Only the exact value `true` enables scheduling. Read by `lib/cms/scheduling.ts` | unset = disabled |
| `.env.example` | Documents the flag as `false` for this release | — |
| `.env.test` | Adds `SCHEDULED_PUBLISHING_ENABLED=false`. **No** `BLOG_SCHEDULER_SECRET` or `EVENT_SCHEDULER_SECRET` added | disabled |
| `.env` / `.env.local` (production) | Nothing added. Do not add scheduler secrets | disabled |

Code changes (minimal, no schema change):
- `lib/cms/scheduling.ts` (new): the flag helper and the shared message.
- `app/api/internal/blog-scheduler/route.ts` and `app/api/internal/event-scheduler/route.ts`: flag check placed **before** the secret check, so a disabled endpoint never compares a secret.
- `lib/cms/events/workflow.ts` (`scheduleEvent`) and the blog workflow route (`schedule` action): refuse new schedules when disabled.

Nothing was deleted: no table, column, schedule row, or scheduler function was removed.

## 3. Decisions and manual alternatives

**D1 — Lead email retry (S5) is not gated.** It runs only when an external caller holds `LEADS_CRON_SECRET`, and no caller is configured in this repository or in `vercel.json`. Nothing runs automatically. Risk if left unattended: a failed lead email stays `failed` until someone acts. Manual alternative: the admin lead screen's notify action (`app/api/admin/leads/[id]/notify/route.ts`) re-sends one lead. **Owner decision needed:** gate it with the same flag, or keep it as a manual retry.

**Storage and integrity without timers:**
- Expired admin sessions: still rejected on every request (`verifyAdmin` checks `expires_at` and `revoked_at`). Pruning is hygiene only.
- Staging assets (S6): removed on the next direct upload. If uploads stop, abandoned staging assets remain in the authenticated `cms-staging/` folder. They are not public and cost only storage. Manual alternative: upload one file, which reaps the backlog.
- Trash and purge: already manual (purge is an explicit authorized action). Unaffected.

**Effect on editors:** a scheduled publish no longer happens automatically. Publish manually from the editor. Existing scheduled rows: **0** pending and **0** errored in the permanent database at the time of checking, so no content is waiting on a schedule.

## 4. Manual functions confirmed unaffected

Manual blog publishing, unpublish, review workflow, draft saving and revisions; manual event publish; country, university, gallery, media upload, trash/restore and authorized permanent deletion; authentication, session checks, RBAC, CSRF origin checks, rate limits, database constraints, search and public pages. None of these code paths were changed except the schedule-creation branches listed above.

## 5. Test scope

Deferred (reported as DEFERRED, never PASS):
- `scripts/test-blog-cms.mjs`: "Blog B … schedule → not public … scheduler publishes" and "schedule cancellation; featured placement deterministic". They use `deferredCheck` and run when the flag is `true`.
- `scripts/test-blog-admin-ui.mjs`: "schedule from the Publish tab, revision history listed, cancel schedule" (`deferredCheck`).

Kept and running (scheduler is not their subject):
- `scripts/test-blog-permanent-delete.mjs`, check 10b (mixed deletion). It now sets the scheduled state directly in the isolated test database, because the API refuses new schedules. The deletion assertions are unchanged.
- `scripts/test-blog-cms.mjs` and `test-blog-admin-ui.mjs`: all non-scheduler checks run.
- `scripts/test-lead-notifications.mts`: tests S5, which is not gated, so it runs.

## 6. Reactivation (future release)

1. Review the deferred checks and confirm the editor UI copy and time-zone handling.
2. Set `SCHEDULED_PUBLISHING_ENABLED=true` in the environment that should schedule (test first).
3. Generate `BLOG_SCHEDULER_SECRET` and `EVENT_SCHEDULER_SECRET` (each at least 32 random characters). Store them only in the hosting secret store.
4. Configure an external scheduler (cron or platform job) to POST `Authorization: Bearer <secret>` to `/api/internal/blog-scheduler` and `/api/internal/event-scheduler` every few minutes. Vercel Cron sends GET, so use a POST-capable scheduler.
5. Run `npm run test:blog-cms` with `BLOG_SCHEDULER_SECRET` set and `SCHEDULED_PUBLISHING_ENABLED=true`, and `npm run test:blog-admin-ui`. Both DEFERRED checks must then pass.
6. Decide D1 (lead retry) at the same time.
