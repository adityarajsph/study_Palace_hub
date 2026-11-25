-- Image Gallery CMS: database-backed photo albums and album categories (mirrors the Events/Blog draft/published model).
-- Additive and idempotent: new tables, indexes, the three existing categories as rows, and new permissions/role grants.
-- No existing table or row is changed. Photographs are stored in cms_media (referenced by id/url), never in these tables.

CREATE TABLE IF NOT EXISTS "cms_gallery_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"slug" varchar(120) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_visible" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cms_gallery_categories_sort_check" CHECK ("sort_order" >= 0),
	CONSTRAINT "cms_gallery_categories_slug_check" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "cms_gallery_categories_slug_idx" ON "cms_gallery_categories" ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "cms_gallery_categories_name_idx" ON "cms_gallery_categories" (lower("name"));--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_gallery_categories_order_idx" ON "cms_gallery_categories" ("sort_order", "name");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "cms_gallery_albums" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(160) NOT NULL,
	"title" varchar(255) NOT NULL,
	"category_id" uuid NOT NULL,
	"album_date" date,
	"location" varchar(200) DEFAULT '' NOT NULL,
	"cover_url" text DEFAULT '' NOT NULL,
	"photo_count" integer DEFAULT 0 NOT NULL,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"draft" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"published" jsonb,
	"draft_version" integer DEFAULT 1 NOT NULL,
	"published_version" integer,
	"seo" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "cms_gallery_albums_status_check" CHECK ("status" IN ('draft','published','archived')),
	CONSTRAINT "cms_gallery_albums_photo_count_check" CHECK ("photo_count" >= 0),
	CONSTRAINT "cms_gallery_albums_version_check" CHECK ("draft_version" >= 1 AND ("published_version" IS NULL OR "published_version" >= 1)),
	CONSTRAINT "cms_gallery_albums_category_fkey" FOREIGN KEY ("category_id") REFERENCES "cms_gallery_categories"("id") ON DELETE RESTRICT,
	CONSTRAINT "cms_gallery_albums_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "admin_users"("id") ON DELETE SET NULL,
	CONSTRAINT "cms_gallery_albums_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "admin_users"("id") ON DELETE SET NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "cms_gallery_albums_slug_idx" ON "cms_gallery_albums" ("slug");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_gallery_albums_status_idx" ON "cms_gallery_albums" ("status", "updated_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_gallery_albums_category_idx" ON "cms_gallery_albums" ("category_id", "status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_gallery_albums_date_idx" ON "cms_gallery_albums" ("album_date");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "cms_gallery_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"album_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"content" jsonb NOT NULL,
	"seo" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cms_gallery_versions_number_check" CHECK ("version_number" >= 1),
	CONSTRAINT "cms_gallery_versions_album_fkey" FOREIGN KEY ("album_id") REFERENCES "cms_gallery_albums"("id") ON DELETE CASCADE,
	CONSTRAINT "cms_gallery_versions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "admin_users"("id") ON DELETE SET NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "cms_gallery_versions_album_number_idx" ON "cms_gallery_versions" ("album_id", "version_number");--> statement-breakpoint

-- The three categories the public Gallery already had (rows only; no albums are created).
INSERT INTO "cms_gallery_categories" ("name", "slug", "description", "sort_order", "is_visible") VALUES
  ('Medical Seminars', 'medical-seminars', '', 1, true),
  ('Academic Fests', 'academic-fests', '', 2, true),
  ('Workshops', 'workshops', '', 3, true)
ON CONFLICT DO NOTHING;--> statement-breakpoint

-- Gallery permissions (same convention as cms.events.* in 0013), granted to the existing content_admin role.
INSERT INTO "admin_permissions" ("permission_key", "description") VALUES
  ('cms.gallery.write', 'Create and edit Image Gallery albums (drafts), archive and delete them.'),
  ('cms.gallery.publish', 'Publish, update and unpublish Image Gallery albums.'),
  ('cms.gallery.categories.manage', 'Create, edit, reorder and delete Image Gallery categories.')
ON CONFLICT ("permission_key") DO NOTHING;--> statement-breakpoint
INSERT INTO "admin_role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "admin_roles" r CROSS JOIN "admin_permissions" p
WHERE r."name" = 'content_admin' AND p."permission_key" IN ('cms.gallery.write', 'cms.gallery.publish', 'cms.gallery.categories.manage')
ON CONFLICT DO NOTHING;
