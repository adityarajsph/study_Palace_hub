# Directory: components/leads

Primary Purpose: Client helpers that connect the public enquiry/application forms to `POST /api/leads` (Lead Management) without changing form markup.

Permissions/Auth: Public. Submissions are same-origin only (the API checks Origin), validated on the server and rate limited per hashed IP. Nothing here logs personal data; only a CTA label/page is kept, in sessionStorage.

### `useLeadSubmit.ts`

`useLeadSubmit(form)` → `{ submit(fields), submitting }`. One idempotency key per form fill (reset after success, so repeated clicks or retries never create duplicates), the current page as `formPage`, and the remembered CTA (when it led to this page within the last hour). Returns `{ ok, reference, message, fieldErrors }`; `leadErrorText` picks the message to show. Consumers: `components/about-us/ContactSection.tsx` (contact), `components/ui/form.tsx` (counselling), `components/images/EventContactForm.tsx` (free-counselling application), `components/partner-with-us/PartnerContactSection.tsx` (partner), `components/blog-details/NewsletterCTA.tsx` (newsletter).

### `leadCta.ts`

`writeLeadCta` / `readLeadCta`: the last call-to-action that led to a form (`{ label, page, target, at }` in sessionStorage key `sph-lead-cta`), read only for the target page and within one hour.

### `LeadSourceTracker.tsx`

Rendered once by `app/(site)/layout.tsx`; renders nothing. A capturing click listener records links to `/contact-us` and same-page links to `#free-counselling` / `#partner-contact` (label = aria-label or link text).

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 3 source file(s) in `components/leads/`. Paths are repo-relative; `(type)` = `import type` only.

### `LeadSourceTracker.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/leads/leadCta.ts`
- Packages: `react`
- Consumers (1): `app/(site)/layout.tsx`

### `leadCta.ts`
- Runtime: shared · Kind: module
- Consumers (2): `components/leads/LeadSourceTracker.tsx`, `components/leads/useLeadSubmit.ts`

### `useLeadSubmit.ts`
- Runtime: client · Kind: module
- Dependencies: `components/leads/leadCta.ts`, `lib/leads/forms.ts` (type)
- Packages: `react`
- Consumers (6): `components/about-us/ContactSection.tsx`, `components/blog-details/BlogEnquiryForm.tsx`, `components/blog-details/NewsletterCTA.tsx`, `components/images/EventContactForm.tsx`, `components/partner-with-us/PartnerContactSection.tsx`, `components/ui/form.tsx`
- Fetches: `POST /api/leads` -> `app/api/leads/route.ts`

<!-- graph:generated:end -->
