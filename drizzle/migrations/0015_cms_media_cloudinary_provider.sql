-- Cloudinary media storage (lib/cms/storage-cloudinary.ts): allow cms_media.storage_provider = 'cloudinary'.
-- Widens one CHECK constraint only. No table, column, index, row or other constraint is changed; every existing
-- 'local'/'s3' row remains valid. Re-runnable: the constraint is dropped (if present) and recreated with the wider list.
-- Rollback (only while no row uses 'cloudinary'): recreate the constraint with IN ('local', 's3').
ALTER TABLE public.cms_media DROP CONSTRAINT IF EXISTS cms_media_storage_provider_check;--> statement-breakpoint
ALTER TABLE public.cms_media ADD CONSTRAINT cms_media_storage_provider_check CHECK (storage_provider IN ('local', 's3', 'cloudinary'));
