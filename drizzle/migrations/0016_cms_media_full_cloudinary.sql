-- Full Cloudinary CMS media (see work/production-readiness/CLOUDINARY_FULL_CMS_READINESS.md).
-- PENDING on Neon production (last applied: 0015). Apply only with owner approval, after a verified backup or recovery branch.
--
-- 1. Recoverable deletion: cms_media.status = 'active' | 'trashed' | 'purging'. A trashed file keeps its stored
--    bytes and can be restored; "purging" marks a permanent delete whose storage removal is in progress or failed.
--    Existing rows become 'active' (default) and nothing else about them changes.
-- 2. Replacement bookkeeping: replaced_by points at the newer media row (no foreign key: history must survive).
-- 3. Direct signed uploads: cms_media_upload_intents records each server-issued upload authorisation (single use,
--    short-lived, bound to one admin, one server-generated staging public_id and one optional media to replace).
-- 4. Shared rate limits (fixed window) so limits hold across serverless instances.
-- 5. Permissions: none. Single-admin CMS (see work/production-readiness/SINGLE_ADMIN_MEDIA_AUTHZ_REPORT.md).
ALTER TABLE public.cms_media ADD COLUMN IF NOT EXISTS status varchar(20) NOT NULL DEFAULT 'active';--> statement-breakpoint
ALTER TABLE public.cms_media ADD COLUMN IF NOT EXISTS deleted_at timestamptz;--> statement-breakpoint
ALTER TABLE public.cms_media ADD COLUMN IF NOT EXISTS deleted_by uuid;--> statement-breakpoint
ALTER TABLE public.cms_media ADD COLUMN IF NOT EXISTS purge_error varchar(120);--> statement-breakpoint
ALTER TABLE public.cms_media ADD COLUMN IF NOT EXISTS replaced_by uuid;--> statement-breakpoint
ALTER TABLE public.cms_media DROP CONSTRAINT IF EXISTS cms_media_status_check;--> statement-breakpoint
ALTER TABLE public.cms_media ADD CONSTRAINT cms_media_status_check CHECK (status IN ('active', 'trashed', 'purging'));--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cms_media_deleted_by_fkey') THEN
    ALTER TABLE public.cms_media ADD CONSTRAINT cms_media_deleted_by_fkey FOREIGN KEY (deleted_by) REFERENCES public.admin_users(id);
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cms_media_status_created_idx ON public.cms_media (status, created_at);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.cms_media_upload_intents (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	admin_id uuid NOT NULL REFERENCES public.admin_users(id) ON DELETE CASCADE,
	public_id text NOT NULL UNIQUE,
	resource_type varchar(10) NOT NULL,
	mime_type varchar(100) NOT NULL,
	byte_size bigint NOT NULL,
	folder varchar(255) NOT NULL,
	usage varchar(40) NOT NULL,
	replace_media_id uuid,
	expires_at timestamptz NOT NULL,
	claimed_at timestamptz,
	staging_removed_at timestamptz,
	created_at timestamptz NOT NULL DEFAULT now(),
	CONSTRAINT cms_media_upload_intents_resource_check CHECK (resource_type IN ('image', 'raw')),
	CONSTRAINT cms_media_upload_intents_size_check CHECK (byte_size > 0)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cms_media_upload_intents_admin_idx ON public.cms_media_upload_intents (admin_id, created_at);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.cms_rate_limits (
	bucket text PRIMARY KEY,
	window_start timestamptz NOT NULL,
	hits integer NOT NULL DEFAULT 0
);
-- No permission rows: media routes require a signed-in, active admin (authorizeAdminSession). No role assignment is
-- changed. This file contains no GRANT: the application's runtime database role must already be allowed to read and
-- write cms_media_upload_intents and cms_rate_limits (verify after applying; see DEPLOYMENT_VERCEL.md section 8).
