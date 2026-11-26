# Deploying StudyPalaceHub to Vercel

For the person deploying from their own GitHub and Vercel accounts. No secrets are in this file: request the values
from the project owner and enter them only in Vercel → Project → Settings → Environment Variables.

## Architecture

### Current launch profile: existing media only (2026-11-25)

This preparation does not authorize deployment. Use `CMS_STORAGE_DRIVER=disabled` and retain
`CLOUDINARY_CLOUD_NAME` as a **non-secret delivery allow-list** at both build and runtime.
Do not configure `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` or `CLOUDINARY_URL` for this profile.
Existing public Cloudinary images and Media Library selections work without upload credentials.
New authenticated uploads return an actionable HTTP 503 before file processing/storage. Local uploads
remain forbidden in production; do not use `/tmp` as a substitute for persistent storage.

Keep all tracked `public/` assets, including the remaining brochure PDF. Do not migrate/delete media.
Text editing and publishing existing valid image references remain available. Cloudinary media deletion
requires API credentials and is intentionally unavailable in this profile. A failed homepage database
read now fails the request instead of displaying old built-in content; an absent/unpublished homepage
still uses the intentional original composition.

Readiness evidence: `work/production-readiness/VERCEL_NEON_MEDIA_AUDIT.md` (local, not committed).

| Part | Service | Notes |
|---|---|---|
| Website, Admin CMS, API routes | Vercel (Next.js 16, Node.js runtime) | `npm run build` / default Next.js preset |
| Database | Neon PostgreSQL, database `studypalace`, region Singapore (ap-southeast-1) | Already migrated (16 migrations incl. `0015_cms_media_cloudinary_provider`) and populated. **Do not run migrations or seeds during build or deploy.** |
| CMS media | Existing Cloudinary delivery (`CMS_STORAGE_DRIVER=disabled`) | 30 of the 31 existing media records were migrated to Cloudinary on 2026-11-24 (Neon references updated). The brochure PDF stays at `/uploads/cms/…` (committed under `public/uploads/`) because Cloudinary Free blocks PDF delivery |

## 1. Import the project

1. Vercel → Add New → Project → import the GitHub repository (branch with this commit).
2. Framework preset: **Next.js**. Build command `npm run build`, install `npm ci` (lockfile v3), output default.
   Do **not** add a migrate step.
3. Vercel region for functions: **Singapore (sin1)**, next to the Neon database. Set in the committed `vercel.json`
   (`"regions": ["sin1"]`); the project default was `iad1` (Washington, D.C.) before this change. Route-level
   `preferredRegion` is deprecated in Next.js and must not be used for this. Do not change it in the dashboard.
4. `.vercelignore` keeps private originals (`storage/`), env files, dumps, `db-seed/` and local reports out of the
   deployment. Check the deployment's Source tab once to confirm `storage/` is absent.

## 2. Environment variables

Set for **Production**. For **Preview**, do NOT give the production `DATABASE_URL` (use a Neon branch or leave the
database unset); never let preview deployments write to production.

| Variable | Value | Required |
|---|---|---|
| `DATABASE_URL` | Neon **pooled** connection string (host contains `-pooler`), database `studypalace`, `?sslmode=require&channel_binding=require`. `drizzle/index.ts` detects the pooler and disables prepared statements. Never the direct URL. | yes |
| `CMS_SESSION_SECRET` | New random value, ≥ 32 characters, used only in production (`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`). A new value invalidates every development login cookie. | yes |
| `NEXT_PUBLIC_SITE_URL` | Final `https://` URL (first deploy: the `*.vercel.app` URL, then redeploy with the real domain). HSTS and canonical URLs depend on it. | yes |
| `CMS_STORAGE_DRIVER` | `disabled` for this launch profile | yes (production refuses `local`) |
| `CLOUDINARY_CLOUD_NAME` | Existing account name from the stored public URLs; non-secret, set at build and runtime | yes for existing Cloudinary delivery and validation |
| `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_URL` | Leave unset; only needed if uploads/deletions are enabled later | no |
| `LEADS_NOTIFICATION_EMAIL` | `admission@studypalacehub.com` (or the owner's choice) | recommended |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE` | Owner's mail provider. Without them leads are still stored; emails wait as "not configured". | for email |
| `LEADS_CRON_SECRET`, `BLOG_SCHEDULER_SECRET`, `EVENT_SCHEDULER_SECRET` | Random, ≥ 32 characters each. Each internal endpoint returns 404 without its secret. | for schedulers |
| `API_DOCS_ENABLED` | leave unset | no |

`.env.example` documents every variable.

## 3. Scheduled jobs

`POST /api/internal/lead-notifications`, `/api/internal/blog-scheduler`, `/api/internal/event-scheduler`, each with
`Authorization: Bearer <its secret>`. They accept **POST only**; Vercel Cron sends GET, so use an external scheduler
(e.g. cron-job.org or a GitHub Actions schedule), every 5–15 minutes. Hobby-plan Vercel Cron (once a day) is not used.

## 4. After the first deploy — smoke test

1. `/` (homepage, navbar, footer, hero search suggestions), `/countries`, a university at `/<slug>`, `/collections/blog`,
   `/collections/events`, `/gallery`, `/contact-us` (form submit stores a lead).
2. `/admin/login` → sign in with an existing admin → dashboard loads; Media Library lists the existing 31 items.
3. Verify existing Media Library images load and remain selectable. With uploads disabled, an authorized upload
   attempt must return 503 explaining how to select existing media or configure persistent storage. Do not upload
   or delete real media as a deployment check.
4. Response headers on `/` include `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy` and, with an
   `https://` `NEXT_PUBLIC_SITE_URL`, `Strict-Transport-Security`.
5. Vercel → Logs: no `DATABASE_URL`/storage configuration errors.

### Troubleshooting the first deployment (observed 2026-11-25)

| Symptom | Cause | Fix |
|---|---|---|
| `Minified React error #441` in the browser; HTTP 500 on `/`, university pages, `/gallery/images`, `/sitemap.xml`; APIs answer 503 (`Public catalog unavailable`) | The Server Components render failed because the database could not be read. #441 is only the browser-side placeholder; the cause is in Vercel → Logs as `[public-data] <loader> failed: <Error> [<code>]` | Check `DATABASE_URL` in the **Production** scope: pooled host (`-pooler`), database `studypalace` (Neon's Vercel integration defaults to `neondb`), no quotes or `psql` prefix. Codes: `28P01` wrong password, `3D000` unknown database, `42P01` missing table (wrong database), `ENOTFOUND` wrong host. Redeploy afterwards: prerendered pages are built with it. |
| Aeroplane and other CMS images missing; `/_next/image?url=https://res.cloudinary.com/…` answers `400 INVALID_IMAGE_OPTIMIZE_REQUEST`; CSP `img-src` has no Cloudinary entry | `CLOUDINARY_CLOUD_NAME` was not set when the build ran (`next.config.ts` reads it for `images.remotePatterns` and the CSP) | Set it for Production (cloud name only, non-secret) and **redeploy**. |
| `/mbbs-in-<country>` answers 404 while `/countries/<slug>` works | The slug is shared by a country and a country post (any status), so the root URL is deliberately unresolved | Owner decision: rename or remove the colliding post (`npm run audit:root-slugs`). |

## 5. Known limitations

- **Upload size:** Vercel rejects request bodies over 4.5 MB before the route runs; the CMS shows "Upload failed (413)"
  and stores nothing. The upload hint still says 10 MB.
- **Existing media:** 30 of 31 records (74 files: 30 images, 29 thumbnails, 15 private originals) now live on
  Cloudinary and every content reference points there. The one brochure PDF is still served from
  `/uploads/cms/…` (keep `public/uploads/` in the deployment). Deleting that PDF in production keeps the record
  (read-only file system → "Stored file could not be deleted"). To move it later: enable PDF delivery in Cloudinary,
  then run `scripts/migrate-media-to-cloudinary.mts` (`--upload-only`, then `--apply`) for that one id.
- **Cloudinary Free** blocks PDF delivery unless "Allow delivery of PDF and ZIP files" is enabled; new PDF uploads
  are affected.
- **Hobby plan:** Vercel's Hobby terms cover non-commercial use only; Pro is required for a commercial site.

## 6. Owner actions before launch

- Reset the development admin passwords; deactivate the role-less test admin; remove test leads, old sessions and
  login attempts (review list: `work/production-readiness/NEON_RESTORE_REPORT.md` on the owner's machine).
- Configure SMTP, the external scheduler and Neon backups/PITR. Cloudinary upload credentials are not required
  for the current existing-media-only profile.

## 7. Rollback

- Application: Vercel → Deployments → promote the previous deployment.
- Database: Neon recovery branches `pre-0015-backup-20261124` (before migration 0015) and the verified dump
  `studypalace_neon_backup_20261124_153827.dump` (owner's backup folder). This deployment changes no data by itself.

## 8. Full Cloudinary CMS profile (planned, not active)

Use this profile only after the owner approves migration 0016 on Neon and it has been verified (section 8.3). Until then,
keep the launch profile in sections 2 and 5. Do not enter any value below in Vercel before that approval. Values come
from the owner and are entered only in Vercel → Project → Settings → Environment Variables.

### 8.1 Environment variables (Production)

| Variable | Value | Notes |
|---|---|---|
| `CMS_STORAGE_DRIVER` | `cloudinary` | Replaces `disabled`. Production refuses `local`. |
| `CLOUDINARY_CLOUD_NAME` | account cloud name | Non-secret. Set at build and runtime (`next.config.ts` reads it for image domains and the CSP). |
| `CLOUDINARY_API_KEY` | API key | Secret. Required for signed uploads, staging cleanup and permanent deletion. |
| `CLOUDINARY_API_SECRET` | API secret | Secret. Mark as sensitive in Vercel. Never commit or print it. |
| `CLOUDINARY_URL` | leave unset | Not a credential source. It is read only to override the API origin in tests. |
| `DATABASE_URL` | Neon pooled URL, unchanged | Must be the application runtime role, not the migration owner (see 8.3). |

### 8.2 Runtime behaviour

- **Direct uploads:** the browser uploads straight to Cloudinary using a server-issued signed authorisation recorded in
  `cms_media_upload_intents`. Each is single use, short-lived, bound to the requesting admin, and uses a server-generated
  staging public_id. The server verifies the upload before creating the `cms_media` row. Signed uploads cannot restrict
  size at signing time, so the server enforces size after upload. Real Cloudinary size and format limits are not yet verified.
- **Rate limits:** fixed-window counters in `cms_rate_limits`, shared by all serverless instances. A database error
  answers 503; the limit is never skipped.
- **Authorisation:** every active, signed-in admin has full media access (`authorizeAdminSession`). The sidebar shows
  Media Library to all active admins. Sessions are still checked on every request.
- **Trash, Restore, Permanent Delete:** Trash keeps the stored file and can be undone with Restore. Permanent Delete
  first sets `status = 'purging'`, then removes the Cloudinary asset. A failure is recorded in `purge_error`. Media still
  referenced by CMS content cannot be deleted (409).
- **Replacement:** the old file is trashed and `replaced_by` points at the new row. The replacement can be reverted only
  while the old file is still in Trash.

### 8.3 Migration procedure (owner only; Neon)

1. Approval: the owner approves the Neon step in writing. No migration runs during a build or deploy.
2. Recovery point: create a Neon recovery branch from production before 0016 and record its identifier. Confirm it is
   not the main branch. Record the ledger row count (expected: 16) and the count of `cms_media` rows by `storage_provider`
   and `status` (expected: 31 rows; 30 `cloudinary`, 1 `local`).
3. Dry run: apply `drizzle/migrations/0016_cms_media_full_cloudinary.sql` to the recovery branch only, using the
   owner/migrator connection string supplied for that step (never written to a file). Confirm the host is the branch
   before running. Expected ledger rows after apply: 17, with the 0016 hash matching the file.
4. Verify on the branch: `cms_media.status` has no NULL values and every existing row is `active`; provider counts
   are unchanged; the new columns, `cms_media_status_check`, `cms_media_upload_intents`, `cms_rate_limits` and the
   foreign keys exist; no roles or grants changed. Confirm the runtime role has SELECT, INSERT, UPDATE and DELETE on
   the two new tables. The migration grants nothing, so the owner adds this only if the runtime role is not the owner.
5. Production: only after steps 1–4 pass and the owner approves, apply 0016 to the `main` branch with the same
   procedure. Then re-run the verification queries from step 4.
6. Deploy: set the variables in 8.1 for Production and redeploy. Do not set them for Preview.

Rollback: the migration is additive. The previous application code ignores the new columns and tables. Roll back the
application by promoting the previous deployment (section 7). Do not drop the new columns or tables on a database that
has media lifecycle data; restore from the recovery branch instead, and only with owner approval.

### 8.4 Smoke test after switching the profile

1. Media Library lists all 31 existing items; existing Cloudinary images and the brochure PDF still load.
2. Upload one small disposable test image and one small disposable PDF, then trash, restore and permanently delete them
   only after the owner approves a real Cloudinary test. Real uploads and deletions are not part of this document's
   checks.
3. A referenced image cannot be permanently deleted (409). An anonymous request to the media API must answer 401.
