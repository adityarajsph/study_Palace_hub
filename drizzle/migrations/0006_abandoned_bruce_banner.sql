CREATE TABLE IF NOT EXISTS public."cms_page_redirects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"old_path" text NOT NULL,
	"new_path" text NOT NULL,
	"page_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cms_page_redirects_old_path_key" UNIQUE("old_path"),
	CONSTRAINT "cms_page_redirects_paths_check" CHECK ("cms_page_redirects"."old_path" LIKE '/%' AND "cms_page_redirects"."old_path" NOT LIKE '//%' AND position(chr(92) in "cms_page_redirects"."old_path") = 0 AND "cms_page_redirects"."new_path" LIKE '/%' AND "cms_page_redirects"."new_path" NOT LIKE '//%' AND position(chr(92) in "cms_page_redirects"."new_path") = 0)
);
--> statement-breakpoint
ALTER TABLE public.cms_media ADD COLUMN IF NOT EXISTS original_name varchar(255);--> statement-breakpoint
ALTER TABLE public.cms_media ADD COLUMN IF NOT EXISTS alt_text text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE public.cms_media ADD COLUMN IF NOT EXISTS caption text;--> statement-breakpoint
ALTER TABLE public.cms_media ADD COLUMN IF NOT EXISTS folder varchar(255) NOT NULL DEFAULT '/';--> statement-breakpoint
ALTER TABLE public.cms_media ADD COLUMN IF NOT EXISTS storage_key text;--> statement-breakpoint
ALTER TABLE public.cms_media ADD COLUMN IF NOT EXISTS storage_provider varchar(20) NOT NULL DEFAULT 'local';--> statement-breakpoint
ALTER TABLE public.cms_media ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cms_page_redirects_page_id_fkey') THEN
    ALTER TABLE public.cms_page_redirects ADD CONSTRAINT cms_page_redirects_page_id_fkey FOREIGN KEY (page_id) REFERENCES public.cms_pages(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cms_page_redirects_created_by_fkey') THEN
    ALTER TABLE public.cms_page_redirects ADD CONSTRAINT cms_page_redirects_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.admin_users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cms_media_size_check') THEN
    ALTER TABLE public.cms_media ADD CONSTRAINT cms_media_size_check CHECK (file_size IS NULL OR file_size >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cms_media_storage_provider_check') THEN
    ALTER TABLE public.cms_media ADD CONSTRAINT cms_media_storage_provider_check CHECK (storage_provider IN ('local', 's3'));
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cms_page_redirects_page_idx ON public.cms_page_redirects USING btree (page_id);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cms_media_folder_created_idx ON public.cms_media USING btree (folder, created_at);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS cms_media_storage_key_idx ON public.cms_media USING btree (storage_provider, storage_key);--> statement-breakpoint

INSERT INTO public.admin_roles (name, description)
VALUES ('content_admin', 'Manage CMS posts, database records, page content, and media.')
ON CONFLICT (name) DO NOTHING;--> statement-breakpoint
INSERT INTO public.admin_permissions (permission_key, description) VALUES
  ('cms.dashboard.view', 'View the CMS dashboard and overview.'),
  ('cms.posts.read', 'Read and preview CMS posts.'),
  ('cms.posts.write', 'Create, edit, publish, and delete CMS posts.'),
  ('cms.media.read', 'Browse the CMS media library.'),
  ('cms.media.write', 'Upload, update, and delete unused CMS media.'),
  ('cms.countries.write', 'Manage canonical country records and country pages.'),
  ('cms.universities.write', 'Manage canonical university records and post associations.'),
  ('cms.pages.write', 'Manage built-in page overrides.')
ON CONFLICT (permission_key) DO NOTHING;--> statement-breakpoint
INSERT INTO public.admin_role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM public.admin_roles role
CROSS JOIN public.admin_permissions permission
WHERE role.name = 'content_admin'
  AND permission.permission_key IN (
    'cms.dashboard.view', 'cms.posts.read', 'cms.posts.write',
    'cms.media.read', 'cms.media.write', 'cms.countries.write',
    'cms.universities.write', 'cms.pages.write'
  )
ON CONFLICT (role_id, permission_id) DO NOTHING;--> statement-breakpoint
INSERT INTO public.admin_user_roles (user_id, role_id)
SELECT admin.id, role.id
FROM public.admin_users admin
CROSS JOIN public.admin_roles role
WHERE role.name = 'content_admin' AND coalesce(admin.is_active, true)
ON CONFLICT (user_id, role_id) DO NOTHING;
