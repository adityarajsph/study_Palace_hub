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
3. Vercel region for functions: **Singapore (sin1)**, next to the Neon database.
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
