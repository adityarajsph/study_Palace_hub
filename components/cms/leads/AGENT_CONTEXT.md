# Directory: components/cms/leads

Primary Purpose: Admin › Lead Management screen.

Permissions/Auth: Rendered by `app/admin/dashboard/leads/page.tsx` only for admins with `leads.read` (others are redirected). Data comes from `/api/admin/leads` (`leads.read`); saving and "Retry email" call `/api/admin/leads/[id]` (PATCH) and `/api/admin/leads/[id]/notify`, which require `leads.update` and a same-origin request. Controls for updating are shown only when the API reports `canUpdate`.

### `LeadsClient.tsx`

Statistics cards (`data-lead-stat` = total / new / contact / application / counselling), "email not configured" banner (`data-testid="email-not-configured"`), debounced search (name, email, phone, university, `SPH-000123` reference), Status / Type / Email filters, pagination (25 per page, "Previous page" / "Next page"), list rows (`data-lead-id`), and the "Lead details" panel (all submitted fields, source CTA and page, email status `data-testid="lead-notification-status"`, status, assignee, admin notes, Save changes with optimistic concurrency, Retry email). `?lead=<id>` opens a lead directly. Never deletes leads.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 1 source file(s) in `components/cms/leads/`. Paths are repo-relative; `(type)` = `import type` only.

### `LeadsClient.tsx`
- Runtime: client · Kind: module
- Dependencies: `lib/leads/forms.ts`
- Packages: `lucide-react`, `next/navigation`, `react`
- Consumers (1): `app/admin/dashboard/leads/page.tsx`
- Fetches: `GET /api/admin/leads` -> `app/api/admin/leads/route.ts`; `GET /api/admin/leads/:param` -> `app/api/admin/leads/[id]/route.ts`; `PATCH /api/admin/leads/:param` -> `app/api/admin/leads/[id]/route.ts`; `POST /api/admin/leads/:param/notify` -> `app/api/admin/leads/[id]/notify/route.ts`

<!-- graph:generated:end -->
