/**
 * Hand-maintained endpoint registry for the OpenAPI specification (documentation layer only).
 * Every entry was verified against the actual route file in app/api/**\/route.ts (see API_MAP.md).
 * 81 route files / 128 HTTP operations. Do not add invented endpoints.
 */
export type Param = { name: string; type: string; required?: boolean; description: string };
export type Body = { contentType: string; description?: string; component?: string; schema?: Record<string, unknown>; example?: unknown };
export type Resp = [number, string];
export type EndpointOp = {
  m: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  tag: string;
  summary: string;
  auth: "public" | "session" | "bearer";
  permission: string | null;
  pathParams?: Param[];
  queryParams?: Param[];
  body?: Body;
  responses: Resp[];
  note?: string;
};

const P = (name: string, description: string, type = "string"): Param => ({ name, type, required: true, description });
const Q = (name: string, description: string, type = "string", required = false): Param => ({ name, type, required, description });
const UUID = "uuid";

// Reusable response tails (exact status codes produced by the routes via lib/cms/auth.ts).
const R401: Resp = [401, "Unauthorized — no valid admin session (sp_admin_session cookie)"];
const R403 = (p: string): Resp => [403, `Forbidden — missing permission or invalid mutation origin (CSRF). Required permission: ${p}`];
const R503: Resp = [503, "Service temporarily unavailable (database error)"];
const R400: Resp = [400, "Invalid request body or query parameters (error envelope, often with fieldErrors/issues)"];
const R404: Resp = [404, "Not found (unknown id/slug or invalid id format)"];
const R409: Resp = [409, "Conflict — slug already exists, stale expectedVersion, or transition not allowed"];

const std = (ok: Resp, perm: string, extra: Resp[] = []): Resp[] => [ok, R401, R403(perm), ...extra];

export const ENDPOINTS: EndpointOp[] = [
  // ─── Authentication ─────────────────────────────────────────────────────────
  {
    m: "POST", path: "/api/admin/login", tag: "Authentication", summary: "Admin sign-in: verifies credentials and sets the HttpOnly session cookie.",
    auth: "public", permission: null,
    body: { contentType: "application/json", component: "LoginRequest", example: { email: "admin-01@example.invalid", password: "Str0ng-Passphrase!" } },
    responses: [
      [200, "Signed in — { data: { ok: true } }; sets sp_admin_session cookie (HttpOnly, SameSite=Lax, Secure in production)"],
      R400, [401, "Invalid email or password (identical message and timing for unknown email / wrong password)"],
      [403, "Invalid request origin (Origin header must match the site host)"],
      [429, "Too many failed attempts — 5 per account / 30 per IP per 15 min; Retry-After header"], R503,
    ],
    note: "Brute-force attempts are stored hashed (admin_login_attempts); successes/failures audited. Requires CMS_SESSION_SECRET (≥32 chars).",
  },
  {
    m: "POST", path: "/api/admin/logout", tag: "Authentication", summary: "Revoke the current admin session and clear the session cookie (always 200).",
    auth: "session", permission: null,
    responses: [[200, "Session revoked (when Origin valid) and cookie cleared; idempotent"]],
  },
  {
    m: "GET", path: "/api/admin/me", tag: "Authentication", summary: "Current admin (id, email) and sorted permission keys.",
    auth: "session", permission: null,
    responses: [[200, "{ data: { id, email, permissions: string[] } }"], R401],
  },
  {
    m: "GET", path: "/api/admin/overview", tag: "Authentication", summary: "Dashboard statistics: country/university counts, section component count, 5 most recent records.",
    auth: "session", permission: "cms.dashboard.view",
    responses: std([200, "Dashboard statistics object"], "cms.dashboard.view", [R503]),
    note: "Read-only: no Origin check (mutations only).",
  },
  {
    m: "POST", path: "/api/admin/signup", tag: "Authentication", summary: "Disabled endpoint (always 404).",
    auth: "public", permission: null,
    responses: [[404, "Always 'Not found' — open registration was permanently disabled; admins are created with npm run admin:create"]],
  },

  // ─── Public Content ─────────────────────────────────────────────────────────
  {
    m: "GET", path: "/api/content/{type}", tag: "Public Content", summary: "Public catalog: active countries (with published universities) or published universities.",
    auth: "public", permission: null,
    pathParams: [P("type", "'countries' or 'universities'; any other value → 404")],
    queryParams: [Q("country", "Country slug filter (only for type=universities)")],
    responses: [
      [200, "{ data: [...] } — active countries with nested university names, or published universities"],
      R404, R503,
    ],
    note: "Cache-Control: no-store (activating or deactivating a country shows immediately).",
  },
  {
    m: "GET", path: "/api/content/countries/{slug}/universities", tag: "Public Content", summary: "Published universities (id, name, slug) of one active country.",
    auth: "public", permission: null,
    pathParams: [P("slug", "Country slug (aliases russia→mbbs-in-russia, kyrgyzstan→mbbs-in-kyrgyzstan)")],
    responses: [[200, "{ data: [{ id, name, slug }] }; empty array for unknown/inactive country"], R503],
  },

  // ─── Leads (public) ─────────────────────────────────────────────────────────
  {
    m: "POST", path: "/api/leads", tag: "Leads", summary: "Public lead submission for all site enquiry forms (strict per-form validation).",
    auth: "public", permission: null,
    body: {
      contentType: "application/json", component: "LeadSubmission",
      example: { form: "contact", idempotencyKey: "9d2b7f04-1e83-4a55-b6c9-02a7d3f81c47", formPage: "/contact-us", ctaLabel: "Contact us", ctaPage: "/contact-us", fields: { firstName: "Asha", lastName: "Verma", phone: "+91 98765 43210", email: "asha.verma@example.invalid", city: "Pune", state: "Maharashtra", message: "Please share the admission timeline." } },
    },
    responses: [
      [200, "Idempotent retry (same idempotencyKey): { data: { reference: 'SPH-XXXXXX' } }"],
      [201, "Lead created: { data: { reference: 'SPH-XXXXXX' } }"],
      R400, [403, "Invalid request origin (same-site only)"],
      [413, "Body over 20,000 bytes"], [429, "More than 20 leads per hashed IP per hour (Retry-After)"], R503,
    ],
    note: "Email notification row is inserted in the same transaction ('pending' when SMTP_HOST/SMTP_FROM configured, else 'not_configured') and processed after the response; lead storage never depends on email delivery.",
  },

  // ─── Event Registrations (public) ───────────────────────────────────────────
  {
    m: "POST", path: "/api/events/{slug}/register", tag: "Event Registrations", summary: "Public registration for a published, open event (idempotent; stores registration + lead + notification).",
    auth: "public", permission: null,
    pathParams: [P("slug", "Slug of a published cms_events row")],
    body: {
      contentType: "application/json",
      schema: { type: "object", required: ["fullName", "email", "phone", "consent", "idempotencyKey"], properties: { fullName: { type: "string", minLength: 2, maxLength: 200 }, email: { type: "string", maxLength: 254 }, phone: { type: "string", minLength: 7, maxLength: 40 }, city: { type: "string", maxLength: 120 }, courseInterest: { type: "string", maxLength: 150 }, message: { type: "string", maxLength: 1000 }, consent: { const: true }, website: { type: "string", maxLength: 0, description: "Honeypot — must be empty" }, idempotencyKey: { type: "string", format: "uuid" } } },
      example: { fullName: "Jane Doe", email: "jane.doe@example.invalid", phone: "+91 98765 43210", city: "Hyderabad", courseInterest: "MBBS", message: "Interested in the open house session.", consent: true, idempotencyKey: "3f1c8a52-9b47-4c2e-8d6a-71f0b5e9a123" },
    },
    responses: [
      [200, "Idempotent retry or honeypot hit: { data: { reference: 'SPH-XXXXXX' | null } }"],
      [201, "Registration + lead created: { data: { reference, message } }"],
      R400, [403, "Invalid request origin"], R404, [409, "Registration closed (registrationOpen=false, cancelled/completed) or idempotencyKey reused for a different event"],
      [413, "Body over 10,000 bytes"], [429, "More than 10 registrations per hashed IP per hour (Retry-After)"], R503,
    ],
  },

  // ─── Internal Schedulers ────────────────────────────────────────────────────
  {
    m: "POST", path: "/api/internal/blog-scheduler", tag: "Internal Schedulers", summary: "Cron: publish due scheduled blog revisions (≤25 per call) and revalidate blog paths.",
    auth: "bearer", permission: null,
    responses: [[200, "{ data: { processed, outcomes: [{ id, slug, result, error? }] } }"], [401, "Missing/mismatching Bearer token (timing-safe compare)"], [404, "BLOG_SCHEDULER_SECRET unset or <32 chars — route disabled"], [500, "Processing failed"]],
    note: "Call only from an external scheduler with the configured secret. Never execute casually — publishing is a real mutation.",
  },
  {
    m: "POST", path: "/api/internal/event-scheduler", tag: "Internal Schedulers", summary: "Cron: publish due scheduled events (≤25 per call) and revalidate event pages.",
    auth: "bearer", permission: null,
    responses: [[200, "{ data: { processed, published, outcomes: [...] } }"], [401, "Missing/mismatching Bearer token"], [404, "EVENT_SCHEDULER_SECRET unset or <32 chars — route disabled"], [500, "Processing failed"]],
  },
  {
    m: "POST", path: "/api/internal/lead-notifications", tag: "Internal Schedulers", summary: "Cron: retry/send due lead email notifications (≤25 per run).",
    auth: "bearer", permission: null,
    responses: [[200, "{ data: { claimed, sent, failed, configured } }"], [401, "Missing/mismatching Bearer token"], [404, "LEADS_CRON_SECRET unset or <32 chars — route disabled"], [500, "Processing failed"]],
    note: "Rows are claimed with locks; a row is 'sent' only after SMTP accepted every recipient; exhausted retries become 'dead'.",
  },

  // ─── Homepage / Navbar / Footer / Website Pages (shared document engine) ────
  {
    m: "GET", path: "/api/admin/homepage", tag: "Homepage", summary: "Homepage CMS document: status, latest saved snapshot, version (?versions / ?version=N supported).",
    auth: "session", permission: "cms.pages.write",
    queryParams: [Q("versions", "Any value → version history (last 50)"), Q("version", "Specific version number ≥1 → one snapshot")],
    responses: std([200, "{ data: { page, version, saved, hasUnpublishedChanges } }"], "cms.pages.write", [R503]),
  },
  {
    m: "PUT", path: "/api/admin/homepage", tag: "Homepage", summary: "Save draft / publish / unpublish the homepage (optimistic expectedVersion; publish requires ≥1 visible section).",
    auth: "session", permission: "cms.pages.write",
    body: { contentType: "application/json", component: "NavbarFooterPageSave", example: { action: "draft", expectedVersion: 4, sections: [{ id: "0f8f1d2a-3b4c-4d5e-8f90-1a2b3c4d5e6f", type: "hero-banner", visible: true, data: { headingStart: "Study In", headingAccent: "Abroad", primaryCtaHref: "/contact-us" } }] } },
    responses: std([200, "{ data: { status, version } }"], "cms.pages.write", [R400, R409, [413, "Body exceeds 2,000,000 bytes"], [500, "Unable to save the homepage"]]),
    note: "Section types must be registry components (lib/cms/homepage/registry.ts); images must exist in the Media Library; publish revalidates '/'.",
  },
  {
    m: "GET", path: "/api/admin/navbar", tag: "Navbar", summary: "Global navbar CMS document (same shape/modes as homepage).",
    auth: "session", permission: "cms.pages.write",
    queryParams: [Q("versions", "Any value → version history (last 50)"), Q("version", "Specific version ≥1")],
    responses: std([200, "{ data: { page, version, saved, hasUnpublishedChanges } }"], "cms.pages.write", [R503]),
  },
  {
    m: "PUT", path: "/api/admin/navbar", tag: "Navbar", summary: "Save/publish/unpublish the global navbar (exactly one visible 'navbar' component; href guards block admin/api/_next paths).",
    auth: "session", permission: "cms.pages.write",
    body: { contentType: "application/json", component: "NavbarFooterPageSave", example: { action: "publish", expectedVersion: 2, sections: [{ id: "c0ffee00-1234-4abc-9def-567890abcdef", type: "navbar", visible: true, data: { logoAlt: "Study Palace Hub", links: [{ label: "About Us", href: "/about-us", hidden: false }], contactHref: "/contact-us" } }] } },
    responses: std([200, "{ data: { status, version } }"], "cms.pages.write", [R400, R409, [413, "Body exceeds 2,000,000 bytes"], [500, "Unable to save the navbar"]]),
    note: "Publishing revalidates the root layout; unpublish restores the built-in navbar.",
  },
  {
    m: "GET", path: "/api/admin/footer", tag: "Footer", summary: "Global footer CMS document (same shape/modes as homepage).",
    auth: "session", permission: "cms.pages.write",
    queryParams: [Q("versions", "Any value → version history (last 50)"), Q("version", "Specific version ≥1")],
    responses: std([200, "{ data: { page, version, saved, hasUnpublishedChanges } }"], "cms.pages.write", [R503]),
  },
  {
    m: "PUT", path: "/api/admin/footer", tag: "Footer", summary: "Save/publish/unpublish the global footer (exactly one visible 'footer' component).",
    auth: "session", permission: "cms.pages.write",
    body: { contentType: "application/json", component: "NavbarFooterPageSave", example: { action: "draft", expectedVersion: 1, sections: [{ id: "d4e5f6a7-b8c9-4d0e-8f1a-2b3c4d5e6f70", type: "footer", visible: true, data: { brandName: "Study Palace Hub", searchTags: [{ label: "MBBS in Russia", href: "/countries" }] } }] } },
    responses: std([200, "{ data: { status, version } }"], "cms.pages.write", [R400, R409, [413, "Body exceeds 2,000,000 bytes"], [500, "Unable to save the footer"]]),
  },
  {
    m: "GET", path: "/api/admin/site-pages/{page}", tag: "Website Pages", summary: "One Website Page CMS document (registry key) with ?versions / ?version modes.",
    auth: "session", permission: "cms.pages.write",
    pathParams: [P("page", "Registry page key: about-us, services, career, partner-with-us, collections, blog, upcoming-events, brochures, web-stories, gallery-images, gallery-videos, contact-us, countries, privacy-policy, refund-policy, social-awareness")],
    queryParams: [Q("versions", "Any value → version history (last 50)"), Q("version", "Specific version ≥1")],
    responses: std([200, "{ data: { page, version, saved, hasUnpublishedChanges } }"], "cms.pages.write", [R404, R503]),
  },
  {
    m: "PUT", path: "/api/admin/site-pages/{page}", tag: "Website Pages", summary: "Save/publish/unpublish one Website Page (per-page component registry; placeholders block publishing).",
    auth: "session", permission: "cms.pages.write",
    pathParams: [P("page", "Registry page key (see GET)")],
    body: { contentType: "application/json", component: "NavbarFooterPageSave", example: { action: "publish", expectedVersion: 3, sections: [{ id: "1b3d5f79-8ace-4b0d-9e2f-3a4b5c6d7e8f", type: "page-banner", visible: true, data: { title: "About Us", subtitle: "Learn more about who we are", overlayOpacity: 0.5 } }] } },
    responses: std([200, "{ data: { status, version } }"], "cms.pages.write", [R400, R404, R409, [413, "Body exceeds 2,000,000 bytes"], [500, "Unable to save the page"]]),
    note: "Publishing fails while any visible section still contains a '[TO BE PROVIDED' placeholder.",
  },
  {
    m: "GET", path: "/api/admin/pages", tag: "Website Pages", summary: "Saved live-route text overrides for a universities/countries page (cms_page_overrides).",
    auth: "session", permission: "cms.dashboard.view",
    queryParams: [Q("type", "'universities' or 'countries'", "string", true), Q("slug", "Record slug (kebab-case)", "string", true)],
    responses: std([200, "{ data: { overrides } } — empty object when none"], "cms.dashboard.view", [R400, R503]),
  },
  {
    m: "PUT", path: "/api/admin/pages", tag: "Website Pages", summary: "Upsert live-route overrides for a universities/countries page (empty overrides resets the page).",
    auth: "session", permission: "cms.pages.write",
    body: { contentType: "application/json", component: "ContentEntry", example: { type: "universities", slug: "example-university", overrides: { hero: { title: "Example University" } } } },
    responses: std([200, "{ data: { ok: true } }"], "cms.pages.write", [R400, [500, "Unable to save page edits"]]),
    note: "All image URLs must exist in the Media Library (cms_media_references advisory lock); revalidates the public page.",
  },
  {
    m: "DELETE", path: "/api/admin/pages", tag: "Website Pages", summary: "Reset a universities/countries page to its built-in content (deletes the overrides row).",
    auth: "session", permission: "cms.pages.write",
    queryParams: [Q("type", "'universities' or 'countries'", "string", true), Q("slug", "Record slug", "string", true)],
    responses: std([200, "{ data: { ok: true } }"], "cms.pages.write", [R400, [500, "Unable to reset page"]]),
  },
  {
    m: "GET", path: "/api/admin/component-templates", tag: "CMS Component Templates", summary: "List approved reusable university page components.",
    auth: "session", permission: "cms.dashboard.view",
    responses: std([200, "{ data: [{ id, name, type, label, data, approvedAt }] }"], "cms.dashboard.view", [R503]),
  },
  {
    m: "POST", path: "/api/admin/component-templates", tag: "CMS Component Templates", summary: "Save a university component as an approved reusable template (hero rejected; university-specific wording rejected).",
    auth: "session", permission: "cms.universities.write",
    body: { contentType: "application/json", component: "ComponentTemplateSave", example: { name: "Standard overview block", sourceUniversityId: "9f1e8d7c-6b5a-4c3d-8e2f-1a2b3c4d5e6f", confirmedGeneric: true, section: { id: "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d", type: "overview", label: "Overview", visible: true, data: { heading: "About the university", paragraphs: ["Modern campus with internationally recognised programmes."] } } } },
    responses: std([201, "{ data: { id, name, type, label, data, approvedAt } }"], "cms.universities.write", [R400, R404, R409, [413, "Component template is too large (>256,000 bytes)"], [500, "Unable to save component template"]]),
  },
  {
    m: "DELETE", path: "/api/admin/component-templates/{id}", tag: "CMS Component Templates", summary: "Delete an approved reusable component template.",
    auth: "session", permission: "cms.universities.write",
    pathParams: [P("id", "Template id", UUID)],
    responses: std([200, "{ success: true }"], "cms.universities.write", [R404, [500, "Unable to delete component template"]]),
  },

  // ─── Countries ──────────────────────────────────────────────────────────────
  {
    m: "GET", path: "/api/admin/countries", tag: "Countries", summary: "List countries with search, status filter, pagination, sort and university-count stats.",
    auth: "session", permission: null,
    queryParams: [Q("q", "Search against name/slug/countryCode (≤120)"), Q("status", "all | active | inactive"), Q("page", "1-based page", "integer"), Q("pageSize", "1–100 (default 25)", "integer"), Q("sort", "order | name | newest | updated | universities")],
    responses: std([200, "{ data, pagination, stats } — rows include universityCount"], "any admin session", [R400, R503]),
  },
  {
    m: "POST", path: "/api/admin/countries", tag: "Countries", summary: "Create a country (inserted at the requested sort position).",
    auth: "session", permission: "cms.countries.write",
    body: { contentType: "application/json", component: "CountryCreate", example: { name: "Russia", slug: "russia", countryCode: "RU", isActive: true, sortOrder: 1, shortDescription: "Study MBBS at top Russian universities." } },
    responses: std([201, "{ data: Country } created"], "cms.countries.write", [R400, R409, [500, "Unable to create country"]]),
    note: "Images (flag/featuredImage) must exist in the Media Library; ordering runs under the countries_order advisory lock. Optional template (blank | russia): the country is created inactive and last in the order; russia also saves a draft country page (version 1) in the same transaction.",
  },
  {
    m: "PATCH", path: "/api/admin/countries/{id}", tag: "Countries", summary: "Fully update a country record (full replace) and reorder siblings when sortOrder changes.",
    auth: "session", permission: "cms.countries.write",
    pathParams: [P("id", "Country id", UUID)],
    body: { contentType: "application/json", component: "CountryRecord", example: { name: "Russia", slug: "mbbs-in-russia", countryCode: "RU", isActive: true, sortOrder: 2 } },
    responses: std([200, "{ data: Country } updated"], "cms.countries.write", [R400, R404, R409, [500, "Unable to update country"]]),
    note: "A body of exactly { isActive } only activates or deactivates the country (order and all other fields are kept) and revalidates the public country, university, country-post and sitemap paths. A body of exactly { move: \"up\" | \"down\" } swaps the country with its neighbour in the shared order (nothing else is written) and returns { data: { order: [country ids] } }. A full body revalidates /countries and /countries/{slug} (plus legacy slug aliases).",
  },
  {
    m: "DELETE", path: "/api/admin/countries/{id}", tag: "Countries", summary: "Delete a country — blocked while universities or a composed CMS country page still reference it.",
    auth: "session", permission: "cms.countries.write",
    pathParams: [P("id", "Country id", UUID)],
    responses: std([200, "{ success: true }"], "cms.countries.write", [R404, [409, "Country still has universities (payload includes universityCount) or a cms_content countries page exists"], [500, "Unable to delete country"]]),
  },
  {
    m: "GET", path: "/api/admin/countries/{id}/page", tag: "Countries", summary: "Country landing-page editor state (country, page status, saved content+seo snapshot, overrides).",
    auth: "session", permission: "cms.countries.write",
    pathParams: [P("id", "Country id", UUID)],
    responses: std([200, "{ data: { country, page, version, saved, hasUnpublishedChanges, overrides, countryNames, publicPath } }"], "cms.countries.write", [R404, R503]),
  },
  {
    m: "PUT", path: "/api/admin/countries/{id}/page", tag: "Countries", summary: "Save/publish/unpublish/archive/restore the country landing page (optimistic version check; other-country mentions need reviewConfirmed).",
    auth: "session", permission: "cms.countries.write",
    pathParams: [P("id", "Country id", UUID)],
    body: { contentType: "application/json", component: "CountryPageSave" },
    responses: std([200, "{ data: { status: draft|published|archived, version } }"], "cms.countries.write", [R400, R404, R409, [413, "Body exceeds 1,000,000 bytes"], [500, "Unable to save country page"]]),
    note: "action: draft | publish | unpublish | archive | restore. Publish requires an active country and reviewConfirmed when content or SEO names another country; unresolved Russia Template samples (not replaced and not listed in checkedSamples), unfinished template items and, for a page that is not live yet, a missing SEO title or description return 400 with fieldErrors.",
  },
  {
    m: "POST", path: "/api/admin/countries/{id}/top", tag: "Countries", summary: "Move a country to the top of the ordering (sortOrder 1).",
    auth: "session", permission: "cms.countries.write",
    pathParams: [P("id", "Country id", UUID)],
    responses: std([200, "{ data: Country } with updated sortOrder"], "cms.countries.write", [R404, [500, "Unable to move country to the top"]]),
  },

  // ─── Universities ───────────────────────────────────────────────────────────
  {
    m: "GET", path: "/api/admin/universities", tag: "Universities", summary: "List universities with search, filters, pagination, sort, stats and country options.",
    auth: "session", permission: null,
    queryParams: [Q("q", "Search against name/slug/city (≤120)"), Q("status", "all | active | inactive"), Q("countryId", "Country UUID filter", UUID), Q("type", "universityType filter"), Q("page", "1-based page", "integer"), Q("pageSize", "1–100 (default 25)", "integer"), Q("sort", "order | name | newest | updated")],
    responses: std([200, "{ data, countries, pagination, stats }"], "any admin session", [R400, R503]),
  },
  {
    m: "POST", path: "/api/admin/universities", tag: "Universities", summary: "Create a university (always unpublished) plus a draft CMS page with the 16-section template.",
    auth: "session", permission: "cms.universities.write",
    body: { contentType: "application/json", component: "UniversityRecord", example: { name: "Example State Medical University", slug: "example-state-medical-university", countryId: "7f6b9f1e-2a3c-4d5e-8f90-1a2b3c4d5e6f", featuredImage: "/cms/media/example-hero.webp", published: false, sortOrder: 1, city: "Example City", establishedYear: 1950 } },
    responses: std([201, "{ data: University } created"], "cms.universities.write", [R400, R409, [500, "Unable to create university"]]),
  },
  {
    m: "GET", path: "/api/admin/universities/{id}", tag: "Universities", summary: "Fetch one university record by id.",
    auth: "session", permission: null,
    pathParams: [P("id", "University id", UUID)],
    responses: std([200, "{ data: University }"], "any admin session", [R404, R503]),
  },
  {
    m: "PATCH", path: "/api/admin/universities/{id}", tag: "Universities", summary: "Fully update a university record; slug change creates redirects; country change is blocked while posts link it.",
    auth: "session", permission: "cms.universities.write",
    pathParams: [P("id", "University id", UUID)],
    body: { contentType: "application/json", component: "UniversityRecord", example: { name: "Example State Medical University", slug: "example-state-medical-university", countryId: "7f6b9f1e-2a3c-4d5e-8f90-1a2b3c4d5e6f", featuredImage: "/cms/media/example-hero.webp", published: true, sortOrder: 3 } },
    responses: std([200, "{ data: University } updated"], "cms.universities.write", [R400, R404, R409, [500, "Unable to update university"]]),
  },
  {
    m: "DELETE", path: "/api/admin/universities/{id}", tag: "Universities", summary: "Delete a university (its composed CMS page is removed by the database CASCADE — destructive).",
    auth: "session", permission: "cms.universities.write",
    pathParams: [P("id", "University id", UUID)],
    responses: std([200, "{ success: true }"], "cms.universities.write", [R404, [409, "The university is linked to existing pages and cannot be deleted until those links are removed."], [500, "An unexpected error occurred while deleting the university."]]),
  },
  {
    m: "GET", path: "/api/admin/universities/{id}/page", tag: "Universities", summary: "University page-builder editor state (sections, SEO, version, other university names for mention review).",
    auth: "session", permission: null,
    pathParams: [P("id", "University id", UUID)],
    responses: std([200, "{ data: { university, sections, seo, hasDraft, contentSource, version, otherUniversityNames } }"], "any admin session", [R404, R503]),
  },
  {
    m: "PUT", path: "/api/admin/universities/{id}/page", tag: "Universities", summary: "Save draft / publish / unpublish the university page (16-section allowlist; the last save wins and every save adds a version).",
    auth: "session", permission: "cms.universities.write",
    pathParams: [P("id", "University id", UUID)],
    body: { contentType: "application/json", component: "UniversityPageSave" },
    responses: std([200, "{ data: { university, page, status, version, ... } }"], "cms.universities.write", [R400, R404, R409, [413, "Body exceeds 1,000,000 bytes"], [500, "Unable to save university page"]]),
    note: "status: draft | published | unpublished. Publish requires ≥1 visible section and a featured image; no content review is required. expectedVersion is accepted but a newer saved version is not a conflict.",
  },
  {
    m: "GET", path: "/api/admin/university-workspace/countries", tag: "Universities", summary: "Workspace overview: every country with university and page-publish counts.",
    auth: "session", permission: null,
    queryParams: [Q("q", "Search against country name/slug (≤120)")],
    responses: std([200, "{ data: [{ id, name, slug, flag, isActive, universityCount, publishedPageCount, draftPageCount }] }"], "any admin session", [R503]),
  },
  {
    m: "GET", path: "/api/admin/university-workspace/countries/{countryId}/universities", tag: "Universities", summary: "List a country's universities with page publish status (workspace drill-down).",
    auth: "session", permission: null,
    pathParams: [P("countryId", "Country id", UUID)],
    queryParams: [Q("q", "Search (≤120)"), Q("status", "all | published | draft")],
    responses: std([200, "{ country, data: [...] }"], "any admin session", [R400, R404, R503]),
  },

  // ─── CMS Content Entries ────────────────────────────────────────────────────
  {
    m: "GET", path: "/api/admin/content", tag: "CMS Content Entries", summary: "List cms_content entries (countries/universities) with filters, pagination, sort, stats.",
    auth: "session", permission: null,
    queryParams: [Q("type", "'countries' | 'universities'", "string", true), Q("status", "draft | published | archived"), Q("q", "Search (≤120)"), Q("page", "1-based page", "integer"), Q("pageSize", "1–100 (default 50)", "integer"), Q("sort", "order | newest | oldest | title | updated"), Q("recent", "Entries updated within N days (1–365)", "integer")],
    responses: std([200, "{ data, pagination, stats }"], "any admin session", [R400, [500, "CMS database unavailable or malformed stored content"]]),
  },
  {
    m: "POST", path: "/api/admin/content", tag: "CMS Content Entries", summary: "Create a cms_content entry (composed country page entry or legacy universities entry).",
    auth: "session", permission: "cms.pages.write",
    body: { contentType: "application/json", component: "ContentEntry", example: { type: "countries", slug: "russia", title: "MBBS in Russia", status: "draft", data: { description: "Example country entry.", sections: [] } } },
    responses: std([201, "{ data: cmsContent row } created"], "cms.pages.write", [R400, R409, [500, "Unable to create content"]]),
    note: "Revalidates the public page via revalidatePublicPage(type, slug).",
  },
  {
    m: "PATCH", path: "/api/admin/content/{id}", tag: "CMS Content Entries", summary: "Fully replace a cms_content entry.",
    auth: "session", permission: "cms.pages.write",
    pathParams: [P("id", "cms_content entry id", UUID)],
    body: { contentType: "application/json", component: "ContentEntry" },
    responses: std([200, "{ data: cmsContent row } updated"], "cms.pages.write", [R400, R404, R409, [500, "Update failures map to 409"]]),
  },
  {
    m: "DELETE", path: "/api/admin/content/{id}", tag: "CMS Content Entries", summary: "Delete a cms_content entry.",
    auth: "session", permission: "cms.pages.write",
    pathParams: [P("id", "cms_content entry id", UUID)],
    responses: std([200, "{ data: { id } } deleted"], "cms.pages.write", [R404, [500, "Unable to delete content"]]),
  },
  {
    m: "PATCH", path: "/api/admin/content/{id}/top", tag: "CMS Content Entries", summary: "Move a countries-type entry to the top of the public ordering.",
    auth: "session", permission: "cms.countries.write",
    pathParams: [P("id", "cms_content entry id (countries type only)", UUID)],
    responses: std([200, "{ data: cmsContent row } with sortOrder=1"], "cms.countries.write", [R404, [500, "Unable to move country to the top"]]),
  },

  // ─── CMS Posts (legacy posts workspace) ─────────────────────────────────────
  {
    m: "GET", path: "/api/admin/posts", tag: "CMS Posts", summary: "List CMS posts with search, status/country filters, pagination, sort, stats.",
    auth: "session", permission: "cms.posts.read",
    queryParams: [Q("q", "Search (≤120)"), Q("status", "all | draft | published | archived"), Q("countryId", "Country UUID filter", UUID), Q("sort", "updated | title | newest | oldest"), Q("page", "1-based page", "integer"), Q("pageSize", "1–100 (default 25)", "integer")],
    responses: std([200, "{ data, countries, stats, pagination }"], "cms.posts.read", [R400, R503]),
  },
  {
    m: "POST", path: "/api/admin/posts", tag: "CMS Posts", summary: "Create a CMS post page with sections, university links and SEO.",
    auth: "session", permission: "cms.posts.write",
    body: { contentType: "application/json", component: "CmsPost" },
    responses: std([201, "{ data: cmsPage row } created"], "cms.posts.write", [R400, R409, [500, "Unable to create post"]]),
    note: "Publishing requires an active country and published linked universities. Body ≤500 KB.",
  },
  {
    m: "GET", path: "/api/admin/posts/{id}", tag: "CMS Posts", summary: "Full admin editor payload for one post (page, sections, university links, SEO, versions).",
    auth: "session", permission: "cms.posts.read",
    pathParams: [P("id", "Post (cmsPage) id", UUID)],
    responses: std([200, "{ data: post editor payload }"], "cms.posts.read", [R404, R503]),
  },
  {
    m: "PATCH", path: "/api/admin/posts/{id}", tag: "CMS Posts", summary: "Fully update a post (sections/links/SEO replaced in one transaction; slug change creates redirects).",
    auth: "session", permission: "cms.posts.write",
    pathParams: [P("id", "Post (cmsPage) id", UUID)],
    body: { contentType: "application/json", component: "CmsPost" },
    responses: std([200, "{ data: cmsPage row } updated"], "cms.posts.write", [R400, R404, R409, [500, "Unable to update post"]]),
  },
  {
    m: "DELETE", path: "/api/admin/posts/{id}", tag: "CMS Posts", summary: "Delete a CMS post page (database CASCADE removes sections/links/SEO/versions).",
    auth: "session", permission: "cms.posts.write",
    pathParams: [P("id", "Post (cmsPage) id", UUID)],
    responses: std([200, "{ success: true }"], "cms.posts.write", [R404, [500, "Unable to delete post"]]),
  },
  {
    m: "POST", path: "/api/admin/posts/{id}/duplicate", tag: "CMS Posts", summary: "Duplicate a post as a new draft titled \"{title} (Copy)\".",
    auth: "session", permission: "cms.posts.write",
    pathParams: [P("id", "Source post id", UUID)],
    body: { contentType: "application/json", component: "PostDuplicate", example: { slug: "mbbs-in-russia-guide-copy" } },
    responses: std([201, "{ data: new cmsPage row } (status=draft)"], "cms.posts.write", [R400, R404, [500, "Unable to duplicate post"]]),
  },
  {
    m: "PATCH", path: "/api/admin/posts/{id}/status", tag: "CMS Posts", summary: "Change only the post's status (draft/published/archived).",
    auth: "session", permission: "cms.posts.write",
    pathParams: [P("id", "Post id", UUID)],
    body: { contentType: "application/json", component: "PostStatus", example: { status: "published" } },
    responses: std([200, "{ data: updated cmsPage row }"], "cms.posts.write", [R400, R404, [500, "Unable to change post status"]]),
  },
  {
    m: "GET", path: "/api/admin/posts/{id}/universities", tag: "CMS Posts", summary: "List universities linked to a post in link order.",
    auth: "session", permission: "cms.posts.read",
    pathParams: [P("id", "Post id", UUID)],
    responses: std([200, "{ data: [linked universities] }"], "cms.posts.read", [R404, R503]),
  },
  {
    m: "POST", path: "/api/admin/posts/{id}/universities", tag: "CMS Posts", summary: "Link a university to a post (existing catalog university or inline-created).",
    auth: "session", permission: "cms.posts.write",
    pathParams: [P("id", "Post id", UUID)],
    body: { contentType: "application/json", component: "PostUniversityLink", example: { mode: "existing", universityId: "9c8b7a65-4321-4fed-0ba9-887766554433" } },
    responses: std([201, "{ data: { id, name, slug, city, published, sortOrder } }"], "cms.posts.write", [R400, R404, R409, [500, "Unable to add university"]]),
  },
  {
    m: "PATCH", path: "/api/admin/posts/{id}/universities", tag: "CMS Posts", summary: "Reorder all universities linked to a post (full order replace; 409 when the list changed).",
    auth: "session", permission: "cms.posts.write",
    pathParams: [P("id", "Post id", UUID)],
    body: { contentType: "application/json", component: "PostUniversityReorder", example: { universityIds: ["9c8b7a65-4321-4fed-0ba9-887766554433"] } },
    responses: std([200, "{ success: true }"], "cms.posts.write", [R400, R404, R409, [500, "Unable to reorder universities"]]),
  },
  {
    m: "DELETE", path: "/api/admin/posts/{id}/universities/{universityId}", tag: "CMS Posts", summary: "Unlink a university from a post.",
    auth: "session", permission: "cms.posts.write",
    pathParams: [P("id", "Post id", UUID), P("universityId", "University id", UUID)],
    responses: std([200, "{ success: true }"], "cms.posts.write", [R404, [500, "Unable to remove university from post"]]),
  },

  // ─── Blog Posts ─────────────────────────────────────────────────────────────
  {
    m: "GET", path: "/api/admin/blogs", tag: "Blog Posts", summary: "List Blog articles with search, status/taxonomy filters, sort, pagination and dashboard counts.",
    auth: "session", permission: "cms.blog.write",
    queryParams: [Q("status", "all | draft | published | scheduled | in_review | archived"), Q("q", "Search on title/slug (≤120)"), Q("categoryId", "Category UUID or 'none'", UUID), Q("authorId", "Author UUID or 'none'", UUID), Q("countryId", "Country UUID or 'none'", UUID), Q("tagId", "Tag UUID", UUID), Q("sort", "updated | published | title"), Q("page", "1-based page", "integer"), Q("pageSize", "1–100 (default 20)", "integer")],
    responses: std([200, "{ data, counts, pagination }"], "cms.blog.write", [R400, R503]),
  },
  {
    m: "POST", path: "/api/admin/blogs", tag: "Blog Posts", summary: "Create a Blog article draft (version 1).",
    auth: "session", permission: "cms.blog.write",
    body: { contentType: "application/json", component: "BlogArticle" },
    responses: std([201, "{ data: cmsBlogPosts row }"], "cms.blog.write", [R400, R409, [503, "Database unavailable (fail-closed)"]]),
    note: "All image references must exist in the Media Library. legacySource is server-owned (forced empty on create).",
  },
  {
    m: "GET", path: "/api/admin/blogs/{id}", tag: "Blog Posts", summary: "Fetch one Blog article with versions and review workflow events.",
    auth: "session", permission: "cms.blog.write",
    pathParams: [P("id", "Blog article id", UUID)],
    responses: std([200, "{ data: row + versions[] + events[] }"], "cms.blog.write", [R404]),
  },
  {
    m: "PUT", path: "/api/admin/blogs/{id}", tag: "Blog Posts", summary: "Save a new draft revision of a Blog article (optimistic concurrency).",
    auth: "session", permission: "cms.blog.write",
    pathParams: [P("id", "Blog article id", UUID)],
    body: { contentType: "application/json", component: "BlogSaveRevision" },
    responses: std([200, "{ data: row } with incremented draftVersion"], "cms.blog.write", [R400, R404, R409]),
    note: "Editing an approved article resets workflowStatus to draft (approval_reset_by_edit).",
  },
  {
    m: "DELETE", path: "/api/admin/blogs/{id}", tag: "Blog Posts", summary: "Delete a never-published draft article (published/archived/imported articles are refused).",
    auth: "session", permission: "cms.blog.write",
    pathParams: [P("id", "Blog article id", UUID)],
    responses: std([200, "{ data: { deleted: true } }"], "cms.blog.write", [R404, [409, "Article is published or is an imported legacy article"]]),
  },
  {
    m: "POST", path: "/api/admin/blogs/{id}/publish", tag: "Blog Posts", summary: "Publish the current draft immediately (publishers only).",
    auth: "session", permission: "cms.blog.publish",
    pathParams: [P("id", "Blog article id", UUID)],
    body: { contentType: "application/json", component: "BlogExpectedVersion", example: { expectedVersion: 7 } },
    responses: std([200, "{ data: published article }"], "cms.blog.publish", [R400, R404, R409]),
    note: "Re-validates the draft, writes the published revision, creates an automatic 301 redirect on slug change, revalidates /collections/blog and the article path.",
  },
  {
    m: "POST", path: "/api/admin/blogs/{id}/unpublish", tag: "Blog Posts", summary: "Take a published article off the public site (draft and revisions kept, schedule cancelled).",
    auth: "session", permission: "cms.blog.publish",
    pathParams: [P("id", "Blog article id", UUID)],
    responses: std([200, "{ data: row } with status draft"], "cms.blog.publish", [R404]),
  },
  {
    m: "POST", path: "/api/admin/blogs/{id}/archive", tag: "Blog Posts", summary: "Archive an article (removed from the public site, kept with revisions).",
    auth: "session", permission: "cms.blog.publish",
    pathParams: [P("id", "Blog article id", UUID)],
    responses: std([200, "{ data: row } with status archived"], "cms.blog.publish", [R404]),
    note: "Restore via POST /api/admin/blogs/{id}/workflow { action: 'restore' }.",
  },
  {
    m: "POST", path: "/api/admin/blogs/{id}/duplicate", tag: "Blog Posts", summary: "Create an independent copy of the article's current draft (no body).",
    auth: "session", permission: "cms.blog.write",
    pathParams: [P("id", "Source Blog article id", UUID)],
    responses: std([201, "{ data: new row }"], "cms.blog.write", [R404, R409]),
  },
  {
    m: "GET", path: "/api/admin/blogs/{id}/versions", tag: "Blog Posts", summary: "List all saved revisions of a Blog article (newest first).",
    auth: "session", permission: "cms.blog.write",
    pathParams: [P("id", "Blog article id", UUID)],
    responses: std([200, "{ data: [version rows] }"], "cms.blog.write"),
    note: "Does not 404 for an unknown id (returns an empty array).",
  },
  {
    m: "POST", path: "/api/admin/blogs/{id}/workflow", tag: "Blog Posts", summary: "Review workflow actions, scheduling, assignment, archive restore and revision restore.",
    auth: "session", permission: "cms.blog.write",
    pathParams: [P("id", "Blog article id", UUID)],
    body: { contentType: "application/json", component: "BlogWorkflow", example: { action: "schedule", scheduledFor: "2026-04-01T09:00:00+01:00", expectedVersion: 7, timezone: "Europe/London" } },
    responses: std([200, "{ data: updated row }"], "cms.blog.write (schedule/cancel_schedule/assign/restore/request_changes/approve need cms.blog.publish)", [R400, R404, R409]),
    note: "Server-enforced TRANSITIONS (lib/cms/blogs/workflow.ts); schedule validates the exact current draft.",
  },
  {
    m: "GET", path: "/api/admin/blogs/listing", tag: "Blog Posts", summary: "Published Blog articles + rendered cards for the Listing Page Designer.",
    auth: "session", permission: "cms.dashboard.view",
    responses: std([200, "{ data: { articles, cards, suppressed, legacyRemaining } }"], "cms.dashboard.view", [R503]),
  },
  {
    m: "GET", path: "/api/admin/blogs/import-legacy", tag: "Blog Posts", summary: "Dry-run plan for importing built-in Blog articles into the Blog CMS (nothing written).",
    auth: "session", permission: "cms.blog.publish",
    responses: std([200, "{ data: [{ slug, title, action: import|skip, reason?, status, legacyBody, featured }] }"], "cms.blog.publish", [R503]),
    note: "503 (fail-closed) when deletion markers cannot be verified.",
  },
  {
    m: "POST", path: "/api/admin/blogs/import-legacy", tag: "Blog Posts", summary: "Import built-in Blog articles that are not yet Blog CMS records (idempotent, no body).",
    auth: "session", permission: "cms.blog.publish",
    responses: std([200, "{ data: [import plan results] }"], "cms.blog.publish", [[500, "Import failed; nothing partially imported"], [503, "Deletion markers unverifiable — nothing imported (fail-closed)"]]),
    note: "Permanently deleted originals are never re-imported (durable legacyKey marker).",
  },
  {
    m: "GET", path: "/api/admin/blog-team", tag: "Blog Posts", summary: "Active admins eligible for writer/editor/reviewer assignment.",
    auth: "session", permission: "cms.blog.publish",
    responses: std([200, "{ data: [{ id, email, roles: string[] }] }"], "cms.blog.publish"),
  },
  {
    m: "POST", path: "/api/admin/internal-link-search", tag: "Other", summary: "Search link targets by title: universities, countries, published blog articles, published events, homepage.",
    auth: "session", permission: "cms.posts.read",
    body: { contentType: "application/json", component: "InternalLinkSearch", example: { query: "london", limit: 10 } },
    responses: std([200, "Bare JSON array [{ title, url, type, slug }] (no {data} wrapper)"], "cms.posts.read", [[500, "Search failed"]]),
    note: "Falsy query returns 200 with []. Read-only: no origin check.",
  },
  // ─── Blog Permanent Deletion ────────────────────────────────────────────────
  {
    m: "POST", path: "/api/admin/blogs/permanent-delete", tag: "Blog Permanent Deletion", summary: "Permanently delete selected Blog articles with revisions, review history, tag links and redirects (all-or-nothing).",
    auth: "session", permission: "cms.blog.publish",
    body: { contentType: "application/json", component: "BlogPermanentDelete", example: { ids: ["9f1d2c3b-4a5e-4f60-8a71-2b3c4d5e6f70"] } },
    responses: std([200, "{ data: { deleted, publishedDeleted, redirectsRemoved } }"], "cms.blog.publish", [R400, [404, "One or more articles no longer exist — NOTHING deleted; reload the list"]]),
    note: "DESTRUCTIVE and irreversible: writes the durable blog.permanently_deleted legacyKey marker so originals are never re-imported. Test only with synthetic records.",
  },

  // ─── Blog Authors / Categories / Tags / Redirects / Templates ───────────────
  {
    m: "GET", path: "/api/admin/blog-authors", tag: "Blog Authors", summary: "List/search Blog author profiles with article usage counts.",
    auth: "session", permission: "cms.blog.write",
    queryParams: [Q("q", "Search on name/slug (≤120)")],
    responses: std([200, "{ data: [authors + usage] } (max 500)"], "cms.blog.write"),
  },
  {
    m: "POST", path: "/api/admin/blog-authors", tag: "Blog Authors", summary: "Create a Blog author profile.",
    auth: "session", permission: "cms.blog.publish",
    body: { contentType: "application/json", component: "BlogTaxonomyAuthor", example: { name: "Aisha Rahman", slug: "aisha-rahman", designation: "Senior Counsellor", status: "active", social: { linkedin: "", twitter: "", website: "" } } },
    responses: std([201, "{ data: row }"], "cms.blog.publish", [R400, R409]),
  },
  {
    m: "PATCH", path: "/api/admin/blog-authors/{id}", tag: "Blog Authors", summary: "Update a Blog author (full replace — send every field).",
    auth: "session", permission: "cms.blog.publish",
    pathParams: [P("id", "Author id", UUID)],
    body: { contentType: "application/json", component: "BlogTaxonomyAuthor" },
    responses: std([200, "{ data: updated row }"], "cms.blog.publish", [R400, R404, R409]),
  },
  {
    m: "DELETE", path: "/api/admin/blog-authors/{id}", tag: "Blog Authors", summary: "Delete an unused Blog author (refused while articles reference it).",
    auth: "session", permission: "cms.blog.publish",
    pathParams: [P("id", "Author id", UUID)],
    responses: std([200, "{ data: { deleted: true } }"], "cms.blog.publish", [R404, [409, "Author used by N article(s)"]]),
  },
  {
    m: "GET", path: "/api/admin/blog-categories", tag: "Blog Categories", summary: "List/search Blog categories with usage counts and country names.",
    auth: "session", permission: "cms.blog.write",
    queryParams: [Q("q", "Search on name/slug (≤120)")],
    responses: std([200, "{ data: [categories + usage + countryName] } (max 500)"], "cms.blog.write"),
  },
  {
    m: "POST", path: "/api/admin/blog-categories", tag: "Blog Categories", summary: "Create a Blog category (topic or country; countryId required for kind=country).",
    auth: "session", permission: "cms.blog.publish",
    body: { contentType: "application/json", component: "BlogTaxonomyCategory", example: { name: "Scholarships", slug: "scholarships", kind: "topic", status: "active", sortOrder: 0 } },
    responses: std([201, "{ data: row }"], "cms.blog.publish", [R400, R409]),
  },
  {
    m: "PATCH", path: "/api/admin/blog-categories/{id}", tag: "Blog Categories", summary: "Update a Blog category (full replace).",
    auth: "session", permission: "cms.blog.publish",
    pathParams: [P("id", "Category id", UUID)],
    body: { contentType: "application/json", component: "BlogTaxonomyCategory" },
    responses: std([200, "{ data: updated row }"], "cms.blog.publish", [R400, R404, R409]),
  },
  {
    m: "DELETE", path: "/api/admin/blog-categories/{id}", tag: "Blog Categories", summary: "Delete an unused Blog category (refused while articles reference it).",
    auth: "session", permission: "cms.blog.publish",
    pathParams: [P("id", "Category id", UUID)],
    responses: std([200, "{ data: { deleted: true } }"], "cms.blog.publish", [R404, [409, "Category used by N article(s)"]]),
  },
  {
    m: "GET", path: "/api/admin/blog-tags", tag: "Blog Tags", summary: "List/search Blog tags with usage counts.",
    auth: "session", permission: "cms.blog.write",
    queryParams: [Q("q", "Search on name/slug (≤120)")],
    responses: std([200, "{ data: [tags + usage] } (max 500)"], "cms.blog.write"),
  },
  {
    m: "POST", path: "/api/admin/blog-tags", tag: "Blog Tags", summary: "Create a Blog tag.",
    auth: "session", permission: "cms.blog.publish",
    body: { contentType: "application/json", component: "BlogTaxonomyTag", example: { name: "Scholarships", slug: "scholarships", status: "active" } },
    responses: std([201, "{ data: row }"], "cms.blog.publish", [R400, R409]),
  },
  {
    m: "PATCH", path: "/api/admin/blog-tags/{id}", tag: "Blog Tags", summary: "Update a Blog tag (full replace).",
    auth: "session", permission: "cms.blog.publish",
    pathParams: [P("id", "Tag id", UUID)],
    body: { contentType: "application/json", component: "BlogTaxonomyTag" },
    responses: std([200, "{ data: updated row }"], "cms.blog.publish", [R400, R404, R409]),
  },
  {
    m: "DELETE", path: "/api/admin/blog-tags/{id}", tag: "Blog Tags", summary: "Delete an unused Blog tag (refused while articles link it).",
    auth: "session", permission: "cms.blog.publish",
    pathParams: [P("id", "Tag id", UUID)],
    responses: std([200, "{ data: { deleted: true } }"], "cms.blog.publish", [R404, [409, "Tag used by N article(s)"]]),
  },
  {
    m: "GET", path: "/api/admin/blog-redirects", tag: "Blog Redirects", summary: "List Blog article 301 redirects (only /collections/blog/* sources).",
    auth: "session", permission: "cms.blog.write",
    responses: std([200, "{ data: [redirect rows + type: 301] } (max 500)"], "cms.blog.write"),
  },
  {
    m: "POST", path: "/api/admin/blog-redirects", tag: "Blog Redirects", summary: "Create a permanent 301 redirect from a retired Blog article path.",
    auth: "session", permission: "cms.blog.publish",
    body: { contentType: "application/json", schema: { type: "object", required: ["oldPath", "newPath"], properties: { oldPath: { type: "string", maxLength: 500, description: "Must be /collections/blog/<slug>" }, newPath: { type: "string", maxLength: 500, description: "Local site path only (no external URLs)" } } }, example: { oldPath: "/collections/blog/old-uk-visa-guide", newPath: "/collections/blog/uk-visa-step-by-step-guide" } },
    responses: std([201, "{ data: row }"], "cms.blog.publish", [R400, R409]),
  },
  {
    m: "DELETE", path: "/api/admin/blog-redirects", tag: "Blog Redirects", summary: "Delete a Blog redirect by id (query parameter).",
    auth: "session", permission: "cms.blog.publish",
    queryParams: [Q("id", "Redirect id", UUID, true)],
    responses: std([200, "{ data: { deleted: true } }"], "cms.blog.publish", [R404]),
  },
  {
    m: "GET", path: "/api/admin/blog-templates", tag: "CMS Blog Templates", summary: "List blog templates: nine built-in starter layouts plus saved custom templates.",
    auth: "session", permission: "cms.blog.write",
    responses: std([200, "{ data: [{ id, name, type, description, components, builtIn }] }"], "cms.blog.write"),
    note: "Built-in ids use the builtin: prefix and cannot be updated or deleted.",
  },
  {
    m: "POST", path: "/api/admin/blog-templates", tag: "CMS Blog Templates", summary: "Save a custom blog template (named set of article blocks).",
    auth: "session", permission: "cms.blog.write",
    body: { contentType: "application/json", schema: { type: "object", required: ["name", "components"], properties: { name: { type: "string", minLength: 1, maxLength: 160 }, components: { type: "array", maxItems: 120, description: "blogComponentSchema blocks (same block schema as article components)", items: { type: "object" } } } }, example: { name: "Country guide layout", components: [{ id: "c3d4e5f6-0003-4c4d-8e5f-9a0b1c2d3e4f", type: "blog-hero", content: { title: "Study in Example Country" }, style: {}, responsive: {}, visible: true }] } },
    responses: std([201, "{ data: row }"], "cms.blog.write", [R400, R409]),
  },
  {
    m: "PUT", path: "/api/admin/blog-templates/{id}", tag: "CMS Blog Templates", summary: "Update a custom blog template's name and components.",
    auth: "session", permission: "cms.blog.write",
    pathParams: [P("id", "Custom template id (builtin: ids rejected)", UUID)],
    body: { contentType: "application/json", schema: { type: "object", required: ["name", "components"], properties: { name: { type: "string", maxLength: 160 }, components: { type: "array", maxItems: 120, items: { type: "object" } } } } },
    responses: std([200, "{ data: updated row }"], "cms.blog.write", [R400, R404, R409]),
  },
  {
    m: "DELETE", path: "/api/admin/blog-templates/{id}", tag: "CMS Blog Templates", summary: "Delete a custom blog template.",
    auth: "session", permission: "cms.blog.write",
    pathParams: [P("id", "Custom template id", UUID)],
    responses: std([200, "{ data: { deleted: true } }"], "cms.blog.write", [R404, [409, "Built-in templates cannot be deleted"]]),
  },

  // ─── Events ─────────────────────────────────────────────────────────────────
  {
    m: "GET", path: "/api/admin/events", tag: "Events", summary: "List events with search, status/lifecycle filters, date range, pagination, sort and stats.",
    auth: "session", permission: "cms.events.write",
    queryParams: [Q("status", "all | draft | published | archived | scheduled"), Q("lifecycle", "all | upcoming | ongoing | completed | cancelled | postponed"), Q("q", "Search on title/slug/city (≤120)"), Q("category", "Category filter (≤120)"), Q("city", "City filter (≤120)"), Q("from", "Date filter from (ISO date)"), Q("to", "Date filter to (ISO date)"), Q("sort", "updated | start | title"), Q("page", "1-based page", "integer"), Q("pageSize", "1–100 (default 20)", "integer")],
    responses: std([200, "{ data, meta: { total, page, pageSize, stats } }"], "cms.events.write", [R400]),
  },
  {
    m: "POST", path: "/api/admin/events", tag: "Events", summary: "Create a new draft event.",
    auth: "session", permission: "cms.events.write",
    body: { contentType: "application/json", component: "EventSave" },
    responses: std([200, "workflowResponse result — created draft (see lib/cms/events/api.ts envelope)"], "cms.events.write", [R400]),
  },
  {
    m: "GET", path: "/api/admin/events/{id}", tag: "Events", summary: "One event for the editor: draft, published revision, lifecycle, registration count.",
    auth: "session", permission: "cms.events.write",
    pathParams: [P("id", "Event id", UUID)],
    responses: std([200, "{ data: { id, status, draftVersion, publishedVersion, slug, scheduledFor, draft, published, lifecycle, registrations } }"], "cms.events.write", [R404]),
  },
  {
    m: "PUT", path: "/api/admin/events/{id}", tag: "Events", summary: "Save the event draft ({ event, expectedVersion }). The public page is not changed by a save.",
    auth: "session", permission: "cms.events.write",
    pathParams: [P("id", "Event id", UUID)],
    body: { contentType: "application/json", schema: { type: "object", required: ["event", "expectedVersion"], properties: { event: { $ref: "#/components/schemas/EventSave" }, expectedVersion: { type: "integer" } } } },
    responses: std([200, "workflowResponse result"], "cms.events.write", [R400, R404, R409]),
  },
  {
    m: "DELETE", path: "/api/admin/events/{id}", tag: "Events",
    summary: "Permanently delete an event in any state (draft, scheduled, published, archived, cancelled, completed or upcoming) together with ALL of its registrations. Owner-approved policy: registrations never block deletion. Permission: a never-published draft needs cms.events.write; any other event needs cms.events.write and cms.events.publish. One transaction: the event row is locked, its registrations, Gallery album links (draft and live copy, optional) and redirects to its address are removed, the event is deleted (its revisions and review history cascade), and an event.permanently_deleted audit entry is written. Shared records are never touched: universities, countries, media, Gallery albums, leads, admin accounts, other events and their registrations. Deleted public event URLs return 404 and disappear from the listing, the sitemap and the homepage.",
    auth: "session", permission: "cms.events.write",
    pathParams: [P("id", "Event id", UUID)],
    responses: std([200, "{ data: { id, deleted: true, registrationsDeleted, galleryLinksCleared } }"], "cms.events.write", [R404, [403, "Missing the permission for this event (publish permission is needed unless it is a never-published draft)"], [409, "A conflicting concurrent change; nothing was deleted"], [500, "Unable to delete this event. No changes were made."]]),
  },
  {
    m: "POST", path: "/api/admin/events/{id}/publish", tag: "Events", summary: "Publish the current draft (publishers only). Body: { expectedVersion }.",
    auth: "session", permission: "cms.events.publish",
    pathParams: [P("id", "Event id", UUID)],
    body: { contentType: "application/json", component: "BlogExpectedVersion" },
    responses: std([200, "workflowResponse result"], "cms.events.publish", [R400, R404, R409]),
  },
  {
    m: "POST", path: "/api/admin/events/{id}/unpublish", tag: "Events", summary: "Unpublish a published event (no body).",
    auth: "session", permission: "cms.events.publish",
    pathParams: [P("id", "Event id", UUID)],
    responses: std([200, "workflowResponse result"], "cms.events.publish", [R404, R409]),
  },
  {
    m: "POST", path: "/api/admin/events/{id}/archive", tag: "Events", summary: "Archive an event (no body).",
    auth: "session", permission: "cms.events.publish",
    pathParams: [P("id", "Event id", UUID)],
    responses: std([200, "workflowResponse result"], "cms.events.publish", [R404, R409]),
  },
  {
    m: "POST", path: "/api/admin/events/{id}/cancel", tag: "Events", summary: "Cancel the event (draft and live page) and close its registrations. Body: { expectedVersion }.",
    auth: "session", permission: "cms.events.publish",
    pathParams: [P("id", "Event id", UUID)],
    body: { contentType: "application/json", component: "BlogExpectedVersion" },
    responses: std([200, "workflowResponse result"], "cms.events.publish", [R400, R404, R409]),
  },
  {
    m: "POST", path: "/api/admin/events/{id}/duplicate", tag: "Events", summary: "Duplicate an event as a new draft (no body).",
    auth: "session", permission: "cms.events.write",
    pathParams: [P("id", "Event id", UUID)],
    responses: std([200, "workflowResponse result"], "cms.events.write", [R404, R409]),
  },
  {
    m: "POST", path: "/api/admin/events/{id}/schedule", tag: "Events", summary: "Schedule publication of the current draft. Body: { scheduledFor, expectedVersion }.",
    auth: "session", permission: "cms.events.publish",
    pathParams: [P("id", "Event id", UUID)],
    body: { contentType: "application/json", component: "EventSchedule", example: { scheduledFor: "2026-05-01T09:00:00+05:30", expectedVersion: 3 } },
    responses: std([200, "workflowResponse result"], "cms.events.publish", [R400, R404, R409]),
  },
  {
    m: "DELETE", path: "/api/admin/events/{id}/schedule", tag: "Events", summary: "Remove a pending publication schedule (no body).",
    auth: "session", permission: "cms.events.publish",
    pathParams: [P("id", "Event id", UUID)],
    responses: std([200, "{ data: updated row }"], "cms.events.publish", [R404, R409]),
  },
  {
    m: "GET", path: "/api/admin/events/registrations", tag: "Event Registrations", summary: "Event registrations (personal data) with eventId/status filters and pagination.",
    auth: "session", permission: "cms.events.registrations.read",
    queryParams: [Q("eventId", "Event UUID filter", UUID), Q("status", "new | contacted | confirmed | attended | cancelled"), Q("q", "Search (≤120)"), Q("page", "1-based page", "integer"), Q("pageSize", "1–100 (default 20)", "integer")],
    responses: std([200, "{ data, meta: { total, page, pageSize } }"], "cms.events.registrations.read", [R400]),
    note: "Contains personal data — synthetic fixtures only in tests; never copy real data into reports.",
  },
  {
    m: "PATCH", path: "/api/admin/events/registrations/{id}", tag: "Event Registrations", summary: "Update a registration's status (+ audit log entry).",
    auth: "session", permission: "cms.events.registrations.update",
    pathParams: [P("id", "Registration id", UUID)],
    body: { contentType: "application/json", component: "RegistrationStatusPatch", example: { status: "contacted" } },
    responses: std([200, "{ data: updated registration }"], "cms.events.registrations.update", [R400, R404]),
  },

  // ─── Gallery ────────────────────────────────────────────────────────────────
  {
    m: "GET", path: "/api/admin/gallery/albums", tag: "Gallery", summary: "List gallery albums with search, status/category/date filters, sort and pagination.",
    auth: "session", permission: "cms.gallery.write",
    queryParams: [Q("status", "all | draft | published | archived"), Q("sort", "updated | date | title | newest"), Q("categoryId", "Category UUID", UUID), Q("from", "Album date from (YYYY-MM-DD)"), Q("to", "Album date to (YYYY-MM-DD)"), Q("q", "Search (≤120)"), Q("page", "1-based page", "integer"), Q("pageSize", "1–100 (default 20)", "integer")],
    responses: std([200, "{ data, meta: { total, page, pageSize, stats } }"], "cms.gallery.write", [R400]),
  },
  {
    m: "POST", path: "/api/admin/gallery/albums", tag: "Gallery", summary: "Create a new draft album from the saved component designs.",
    auth: "session", permission: "cms.gallery.write",
    body: { contentType: "application/json", component: "GalleryAlbumSave" },
    responses: std([200, "albumResponse result — created draft"], "cms.gallery.write", [R400]),
  },
  {
    m: "GET", path: "/api/admin/gallery/albums/{id}", tag: "Gallery", summary: "One album for the editor (draft and published revision).",
    auth: "session", permission: "cms.gallery.write",
    pathParams: [P("id", "Album id", UUID)],
    responses: std([200, "{ data: album detail }"], "cms.gallery.write", [R404]),
  },
  {
    m: "PUT", path: "/api/admin/gallery/albums/{id}", tag: "Gallery", summary: "Save the album draft (gallerySaveSchema).",
    auth: "session", permission: "cms.gallery.write",
    pathParams: [P("id", "Album id", UUID)],
    body: { contentType: "application/json", component: "GalleryAlbumSave" },
    responses: std([200, "albumResponse result"], "cms.gallery.write", [R400, R404, R409]),
  },
  {
    m: "DELETE", path: "/api/admin/gallery/albums/{id}", tag: "Gallery", summary: "Permanently delete a Gallery album in any state.",
    auth: "session", permission: "cms.gallery.write; also cms.gallery.publish for published, archived or previously published albums",
    pathParams: [P("id", "Album id", UUID)],
    responses: std([200, "{ data: { id, deleted: true, photoEntriesRemoved } }; album-owned JSON and versions are removed, shared Media Library assets are kept"], "cms.gallery.write; cms.gallery.publish for previously published records", [R404, [403, "Missing publish permission for a published, archived or previously published album"], [500, "Unable to delete this album. No changes were made."]]),
    note: "Direct deletion is supported for drafts, published and archived albums. Album-owned photograph entries, versions and album-path redirects are removed atomically; Media Library rows/files, categories and Events are preserved.",
  },
  {
    m: "POST", path: "/api/admin/gallery/albums/{id}/{action}", tag: "Gallery", summary: "Album state changes: publish | unpublish | archive | restore | duplicate.",
    auth: "session", permission: "cms.gallery.publish (publish/unpublish) or cms.gallery.write (archive/restore/duplicate)",
    pathParams: [P("id", "Album id", UUID), P("action", "publish | unpublish | archive | restore | duplicate; unknown value → 404")],
    body: { contentType: "application/json", component: "BlogExpectedVersion", description: "publish requires { expectedVersion }; other actions take no body" },
    responses: std([200, "albumResponse result"], "cms.gallery.*", [R400, R404, R409]),
    note: "publish publishes exactly the reviewed draft version (optimistic concurrency).",
  },
  {
    m: "GET", path: "/api/admin/gallery/categories", tag: "Gallery", summary: "List gallery categories.",
    auth: "session", permission: "cms.gallery.write",
    responses: std([200, "{ data: [categories] }"], "cms.gallery.write"),
  },
  {
    m: "POST", path: "/api/admin/gallery/categories", tag: "Gallery", summary: "Create a gallery category.",
    auth: "session", permission: "cms.gallery.categories.manage",
    body: { contentType: "application/json", component: "GalleryCategorySave", example: { name: "Campus Tours", slug: "campus-tours", sortOrder: 0, isVisible: true } },
    responses: std([201, "{ data: row }"], "cms.gallery.categories.manage", [R400, R409]),
  },
  {
    m: "PUT", path: "/api/admin/gallery/categories/{id}", tag: "Gallery", summary: "Update a gallery category.",
    auth: "session", permission: "cms.gallery.categories.manage",
    pathParams: [P("id", "Category id", UUID)],
    body: { contentType: "application/json", component: "GalleryCategorySave" },
    responses: std([200, "{ data: updated row }"], "cms.gallery.categories.manage", [R400, R404, R409]),
  },
  {
    m: "DELETE", path: "/api/admin/gallery/categories/{id}", tag: "Gallery", summary: "Delete a gallery category (refused while albums reference it — RESTRICT).",
    auth: "session", permission: "cms.gallery.categories.manage",
    pathParams: [P("id", "Category id", UUID)],
    responses: std([200, "{ data: { deleted: true } }"], "cms.gallery.categories.manage", [R404, [409, "Category still has albums"]]),
  },
  {
    m: "POST", path: "/api/admin/gallery/categories/reorder", tag: "Gallery", summary: "Reorder gallery categories.",
    auth: "session", permission: "cms.gallery.categories.manage",
    body: { contentType: "application/json", component: "GalleryReorder", example: { ids: ["5c1f2a3b-4d5e-4f60-8a71-2b3c4d5e6f70"] } },
    responses: std([200, "{ data: { ok: true } }"], "cms.gallery.categories.manage", [R400]),
  },
  {
    m: "GET", path: "/api/admin/gallery/events", tag: "Gallery", summary: "Event options (published) for album linking.",
    auth: "session", permission: "cms.gallery.write",
    responses: std([200, "{ data: [event options] }"], "cms.gallery.write"),
  },

  // ─── Media Library ──────────────────────────────────────────────────────────
  {
    m: "GET", path: "/api/admin/media", tag: "Media Library", summary: "List media with search, folder/type filters and pagination (+ folder list).",
    auth: "session", permission: "cms.media.read",
    queryParams: [Q("q", "Search against originalName/fileName/altText/caption (≤120)"), Q("folder", "Folder filter"), Q("type", "all | images | documents"), Q("page", "1-based page", "integer"), Q("pageSize", "1–100 (default 40)", "integer")],
    responses: std([200, "{ data, folders, pagination }"], "cms.media.read", [R400, R503]),
  },
  {
    m: "POST", path: "/api/admin/media", tag: "Media Library", summary: "Upload an image (JPG/PNG/WebP/AVIF/GIF/SVG) or PDF document; content-sniffed, optimised once, stored with a UUID name.",
    auth: "session", permission: "cms.media.write",
    body: { contentType: "multipart/form-data", schema: { type: "object", required: ["file"], properties: { file: { type: "string", format: "binary", description: "≤10 MB; declared Content-Length required" }, altText: { type: "string" }, caption: { type: "string" }, folder: { type: "string", description: "Default '/'" }, usage: { type: "string", description: "Image-optimisation usage hint" } } } },
    responses: std([201, "{ data: cmsMedia row, optimization: report|null }"], "cms.media.write", [R400, [411, "Upload size must be declared (Content-Length)"], [413, "Image must be 10 MB or smaller"], [415, "Unsupported file type (content sniffing)"], [422, "Image could not be processed"], [500, "Upload failed (all partial files cleaned up)"]]),
    note: "Malicious SVGs and image bombs are rejected; nothing half-stored survives a failed upload.",
  },
  {
    m: "PATCH", path: "/api/admin/media/{id}", tag: "Media Library", summary: "Update media metadata (originalName/altText/caption/folder).",
    auth: "session", permission: "cms.media.write",
    pathParams: [P("id", "Media id", UUID)],
    body: { contentType: "application/json", component: "MediaMetadata", example: { originalName: "campus-photo.webp", altText: "Example campus photo", caption: "", folder: "/" } },
    responses: std([200, "{ data: updated row }"], "cms.media.write", [R400, R404, [500, "Unable to update media details"]]),
  },
  {
    m: "DELETE", path: "/api/admin/media/{id}", tag: "Media Library", summary: "Move media to the Trash (blocked while referenced by any CMS content). Storage is removed only by the permanent-delete action (POST /api/admin/media/{id}/purge).",
    auth: "session", permission: "cms.media.write",
    pathParams: [P("id", "Media id", UUID)],
    responses: std([200, "{ success: true }"], "cms.media.write", [R404, [409, "Media is still referenced by CMS content"], [500, "Delete failed (storage cleanup issue)"]]),
  },

  // ─── Leads (admin) ──────────────────────────────────────────────────────────
  {
    m: "GET", path: "/api/admin/leads", tag: "Leads", summary: "Lead Management list: statistics, search, filters, pagination, assignees, email config flag.",
    auth: "session", permission: "leads.read",
    queryParams: [Q("q", "Search (≤120)"), Q("status", "new | contacted | in_progress | converted | closed"), Q("type", "contact | counselling | free-counselling | event-registration | partner | newsletter"), Q("notification", "Outbox status filter (pending | sending | sent | failed | dead | not_configured)"), Q("page", "1-based page (default 25/pageSize)", "integer")],
    responses: std([200, "{ data, pagination, stats, emailConfigured, canUpdate, assignees }"], "leads.read", [R400, R503]),
    note: "Contains personal data — synthetic fixtures only; never copy real lead data into reports.",
  },
  {
    m: "GET", path: "/api/admin/leads/{id}", tag: "Leads", summary: "One lead with its notification status (personal data).",
    auth: "session", permission: "leads.read",
    pathParams: [P("id", "Lead id", UUID)],
    responses: std([200, "{ data: lead detail }"], "leads.read", [R404]),
  },
  {
    m: "PATCH", path: "/api/admin/leads/{id}", tag: "Leads", summary: "Update lead status/notes/assignee with optimistic concurrency (expectedUpdatedAt); event registration status is synced for equivalent states.",
    auth: "session", permission: "leads.update",
    pathParams: [P("id", "Lead id", UUID)],
    body: { contentType: "application/json", component: "LeadPatch", example: { status: "contacted", adminNotes: "Called back.", assignedTo: null, expectedUpdatedAt: "2026-01-01T00:00:00.000Z" } },
    responses: std([200, "{ data: lead }"], "leads.update", [R400, R404, R409, [500, "Unable to update lead"]]),
    note: "Leads are never deleted — no delete endpoint exists.",
  },
  {
    m: "POST", path: "/api/admin/leads/{id}/notify", tag: "Leads", summary: "Re-send (requeue + process) the lead's email notification (409 when already sent).",
    auth: "session", permission: "leads.update",
    pathParams: [P("id", "Lead id", UUID)],
    responses: std([200, "{ data: lead with updated notification }"], "leads.update", [R404, R409, [500, "The notification could not be retried"]]),
    note: "Respects SMTP configuration; with SMTP unconfigured the notification stays 'not_configured' (no real email is sent).",
  },
];
