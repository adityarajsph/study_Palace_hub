-- Fresh installations only: the CMS core and admin RBAC tables.
--
-- These ten tables existed in every database before migration 0005 ("Reuse the existing normalized CMS page,
-- section, SEO, and version tables") but no migration ever created them, so the migration chain failed on an
-- empty database at 0005 (relation "public.cms_pages" does not exist). This migration creates them in the shape
-- 0005-0009 expect (taken from an existing database, minus the columns, constraints and indexes those later
-- migrations add), so running all migrations on an empty database reproduces existing databases exactly.
--
-- admin_users is aligned too: existing databases (and drizzle/schema.ts) have full_name, is_active, a varchar(255)
-- email with the unique constraint admin_users_email_key and nullable timestamps, whereas 0002 created a narrower
-- table; 0006 already relies on admin_users.is_active.
--
-- Ordering: its journal timestamp lies between 0004 and 0005. Drizzle applies only migrations newer than the last
-- one recorded in a database, so databases already at 0005 or later never run it (their history and the files of
-- 0000-0009 are unchanged). Every statement is idempotent as an extra safeguard.
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS full_name character varying(150);
--> statement-breakpoint
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true;
--> statement-breakpoint
ALTER TABLE public.admin_users ALTER COLUMN email TYPE character varying(255);
--> statement-breakpoint
ALTER TABLE public.admin_users ALTER COLUMN created_at DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE public.admin_users ALTER COLUMN updated_at DROP NOT NULL;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_users_email_unique' AND conrelid = 'public.admin_users'::regclass)
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_users_email_key' AND conrelid = 'public.admin_users'::regclass) THEN
    ALTER TABLE public.admin_users RENAME CONSTRAINT admin_users_email_unique TO admin_users_email_key;
  END IF;
  -- 0000/0001 named these unique constraints *_unique; existing databases and drizzle/schema.ts use *_key.
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'universities_slug_unique' AND conrelid = 'public.universities'::regclass)
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'universities_slug_key' AND conrelid = 'public.universities'::regclass) THEN
    ALTER TABLE public.universities RENAME CONSTRAINT universities_slug_unique TO universities_slug_key;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_email_unique' AND conrelid = 'public.users'::regclass)
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_email_key' AND conrelid = 'public.users'::regclass) THEN
    ALTER TABLE public.users RENAME CONSTRAINT users_email_unique TO users_email_key;
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.admin_roles (
	id uuid DEFAULT gen_random_uuid() NOT NULL,
	name character varying(100) NOT NULL,
	description text,
	created_at timestamp with time zone DEFAULT now(),
	CONSTRAINT admin_roles_pkey PRIMARY KEY (id),
	CONSTRAINT admin_roles_name_key UNIQUE (name)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.admin_permissions (
	id uuid DEFAULT gen_random_uuid() NOT NULL,
	permission_key character varying(150) NOT NULL,
	description text,
	CONSTRAINT admin_permissions_pkey PRIMARY KEY (id),
	CONSTRAINT admin_permissions_permission_key_key UNIQUE (permission_key)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.admin_role_permissions (
	role_id uuid NOT NULL,
	permission_id uuid NOT NULL,
	CONSTRAINT admin_role_permissions_pkey PRIMARY KEY (role_id, permission_id),
	CONSTRAINT admin_role_permissions_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.admin_roles(id) ON DELETE CASCADE,
	CONSTRAINT admin_role_permissions_permission_id_fkey FOREIGN KEY (permission_id) REFERENCES public.admin_permissions(id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.admin_user_roles (
	user_id uuid NOT NULL,
	role_id uuid NOT NULL,
	CONSTRAINT admin_user_roles_pkey PRIMARY KEY (user_id, role_id),
	CONSTRAINT admin_user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.admin_users(id) ON DELETE CASCADE,
	CONSTRAINT admin_user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.admin_roles(id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.cms_audit_logs (
	id uuid DEFAULT gen_random_uuid() NOT NULL,
	admin_id uuid,
	action character varying(100) NOT NULL,
	entity_type character varying(100),
	entity_id uuid,
	old_values jsonb,
	new_values jsonb,
	ip_address inet,
	created_at timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT cms_audit_logs_pkey PRIMARY KEY (id),
	CONSTRAINT cms_audit_logs_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES public.admin_users(id) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_cms_audit_admin ON public.cms_audit_logs USING btree (admin_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_cms_audit_created ON public.cms_audit_logs USING btree (created_at DESC);
--> statement-breakpoint
-- Base media table; 0006 adds original_name, alt_text, caption, folder, storage_key, storage_provider, updated_at,
-- the size/provider checks and the folder/storage-key indexes.
CREATE TABLE IF NOT EXISTS public.cms_media (
	id uuid DEFAULT gen_random_uuid() NOT NULL,
	file_name character varying(255) NOT NULL,
	file_url text NOT NULL,
	mime_type character varying(100),
	file_size bigint,
	uploaded_by uuid,
	created_at timestamp with time zone DEFAULT now(),
	CONSTRAINT cms_media_pkey PRIMARY KEY (id),
	CONSTRAINT cms_media_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.admin_users(id)
);
--> statement-breakpoint
-- Base page table; 0005 adds country_id, featured_image, content_type (+ check, FK, indexes) and 0007 adds
-- university_id (+ FK, unique index, check). 0007 is not idempotent, so those must not exist here.
CREATE TABLE IF NOT EXISTS public.cms_pages (
	id uuid DEFAULT gen_random_uuid() NOT NULL,
	title character varying(255) NOT NULL,
	slug character varying(255) NOT NULL,
	description text,
	status character varying(20) DEFAULT 'draft'::character varying NOT NULL,
	created_by uuid,
	updated_by uuid,
	published_at timestamp with time zone,
	created_at timestamp with time zone DEFAULT now() NOT NULL,
	updated_at timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT cms_pages_pkey PRIMARY KEY (id),
	CONSTRAINT cms_pages_slug_key UNIQUE (slug),
	CONSTRAINT cms_pages_status_check CHECK (((status)::text = ANY (ARRAY[('draft'::character varying)::text, ('published'::character varying)::text, ('archived'::character varying)::text]))),
	CONSTRAINT cms_pages_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.admin_users(id) ON DELETE SET NULL,
	CONSTRAINT cms_pages_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.admin_users(id) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.cms_sections (
	id uuid DEFAULT gen_random_uuid() NOT NULL,
	page_id uuid NOT NULL,
	section_type character varying(100) NOT NULL,
	section_name character varying(150),
	content jsonb DEFAULT '{}'::jsonb NOT NULL,
	sort_order integer DEFAULT 0 NOT NULL,
	is_visible boolean DEFAULT true NOT NULL,
	created_at timestamp with time zone DEFAULT now() NOT NULL,
	updated_at timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT cms_sections_pkey PRIMARY KEY (id),
	CONSTRAINT cms_sections_page_id_fkey FOREIGN KEY (page_id) REFERENCES public.cms_pages(id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_cms_sections_page ON public.cms_sections USING btree (page_id, sort_order);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.cms_seo (
	id uuid DEFAULT gen_random_uuid() NOT NULL,
	page_id uuid NOT NULL,
	meta_title character varying(255),
	meta_description text,
	meta_keywords text,
	canonical_url text,
	og_image text,
	updated_at timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT cms_seo_pkey PRIMARY KEY (id),
	CONSTRAINT cms_seo_page_id_key UNIQUE (page_id),
	CONSTRAINT cms_seo_page_id_fkey FOREIGN KEY (page_id) REFERENCES public.cms_pages(id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.cms_page_versions (
	id uuid DEFAULT gen_random_uuid() NOT NULL,
	page_id uuid NOT NULL,
	version_number integer NOT NULL,
	snapshot jsonb NOT NULL,
	created_by uuid,
	created_at timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT cms_page_versions_pkey PRIMARY KEY (id),
	CONSTRAINT cms_page_versions_page_id_version_number_key UNIQUE (page_id, version_number),
	CONSTRAINT cms_page_versions_page_id_fkey FOREIGN KEY (page_id) REFERENCES public.cms_pages(id) ON DELETE CASCADE,
	CONSTRAINT cms_page_versions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.admin_users(id) ON DELETE SET NULL
);
