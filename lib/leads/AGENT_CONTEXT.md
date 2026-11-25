# Directory: lib/leads

Primary Purpose: Website leads (enquiries, counselling requests, applications, partnership and newsletter sign-ups): validation, storage in PostgreSQL, the email notification outbox and the admin queries.

Permissions/Auth: Server only (except `forms.ts` and `schema.ts`, which are pure). Callers enforce access: `/api/leads` is public (Origin check + rate limit), `/api/admin/leads*` require `leads.read` / `leads.update`, `/api/internal/lead-notifications` requires `LEADS_CRON_SECRET`. Email settings come only from server environment variables (never `NEXT_PUBLIC_*`, never hardcoded).

### `forms.ts` (pure)
Lead types, statuses, notification statuses and their labels; `LEAD_FORMS` (form key → lead type + admin label); `formatLeadReference` (`SPH-000123`).

### `schema.ts` (pure)
Strict zod schema per form (unknown fields refused, control characters stripped, bounded lengths, email/phone checks) and the submission envelope (`form`, `idempotencyKey`, `formPage`, `ctaLabel`, `ctaPage`, `fields`). `parseLeadFields` returns field messages without echoing values.

### `store.ts`
`createLead` inserts the lead and its notification row in one transaction, idempotent on `idempotency_key` (same key → same lead, nothing new queued). Enriches the interested university/country from the form or CTA page (`/universities/<slug>`, `/mbbs-abroad/<country>/<university>`, `/countries/<slug>`) or an "MBBS in X" hint. `leadRateLimited`: 20 leads per hashed IP per hour (no limit when no client IP header is present).

### `email.ts`
`getLeadEmailConfig` (LEADS_NOTIFICATION_EMAIL, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM, SMTP_SECURE; null = not configured), `buildLeadEmail` (escaped HTML + text), `sendLeadEmail` (nodemailer; succeeds only when every recipient is accepted; stable Message-ID per lead).

### `notifications.ts`
Outbox processor: claims due rows with `FOR UPDATE SKIP LOCKED` (never two senders for one lead), marks `sent` only after the server accepted the message, otherwise `failed` with backoff 1/5/30/120/720 minutes and `dead` after 5 attempts. Without configuration rows stay `not_configured` (or move there) and are sent once configuration exists. Stored errors are short and contain no addresses. `requeueLeadNotification` (admin "Retry email").

### `admin.ts`
List/search/filter/paginate queries with statistics, lead detail, update schema (status, notes, assignee, `expectedUpdatedAt` for 409 conflicts) and the assignee list (admins with `leads.update`).

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 6 source file(s) in `lib/leads/`. Paths are repo-relative; `(type)` = `import type` only.

### `admin.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `lib/leads/forms.ts`
- Packages: `drizzle-orm`, `zod`
- Consumers (4): `app/api/admin/leads/[id]/notify/route.ts`, `app/api/admin/leads/[id]/route.ts`, `app/api/admin/leads/route.ts`, `lib/openapi/spec.ts`

### `email.ts`
- Runtime: server · Kind: module
- Dependencies: `lib/leads/forms.ts`
- Packages: `nodemailer`
- Consumers (5): `app/api/admin/leads/route.ts`, `app/api/events/[slug]/register/route.ts`, `lib/leads/notifications.ts`, `lib/leads/store.ts`, `scripts/test-lead-notifications.mts`

### `forms.ts`
- Runtime: shared · Kind: module
- Consumers (9): `app/api/events/[slug]/register/route.ts`, `app/api/leads/route.ts`, `components/cms/leads/LeadsClient.tsx`, `components/leads/useLeadSubmit.ts` (type), `lib/leads/admin.ts`, `lib/leads/email.ts`, `lib/leads/notifications.ts`, `lib/leads/schema.ts`, `lib/leads/store.ts`

### `notifications.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `lib/leads/email.ts`, `lib/leads/forms.ts`
- Packages: `drizzle-orm`
- Consumers (5): `app/api/admin/leads/[id]/notify/route.ts`, `app/api/events/[slug]/register/route.ts`, `app/api/internal/lead-notifications/route.ts`, `app/api/leads/route.ts`, `scripts/test-lead-notifications.mts`

### `schema.ts`
- Runtime: shared · Kind: module
- Dependencies: `lib/leads/forms.ts`
- Packages: `zod`
- Consumers (2): `app/api/leads/route.ts`, `lib/openapi/spec.ts`

### `store.ts`
- Runtime: shared · Kind: module
- Dependencies: `drizzle/index.ts`, `lib/cms/records.ts`, `lib/leads/email.ts`, `lib/leads/forms.ts`
- Packages: `drizzle-orm`
- Consumers (2): `app/api/leads/route.ts`, `scripts/test-lead-notifications.mts`

<!-- graph:generated:end -->
