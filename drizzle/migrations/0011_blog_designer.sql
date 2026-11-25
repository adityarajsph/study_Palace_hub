CREATE TABLE IF NOT EXISTS "cms_blog_posts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "slug" varchar(160) NOT NULL UNIQUE,
  "title" varchar(255) NOT NULL,
  "category" varchar(120) NOT NULL DEFAULT '',
  "author" varchar(200) NOT NULL DEFAULT '',
  "subtitle" text NOT NULL DEFAULT '',
  "featured_image" text NOT NULL DEFAULT '',
  "status" varchar(20) NOT NULL DEFAULT 'draft',
  "draft" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "published" jsonb,
  "draft_version" integer NOT NULL DEFAULT 1,
  "published_version" integer,
  "seo" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "published_at" timestamptz,
  CONSTRAINT "cms_blog_posts_status_check" CHECK ("status" IN ('draft','published','archived'))
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_blog_posts_status_updated_idx" ON "cms_blog_posts" ("status", "updated_at" DESC);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cms_blog_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "post_id" uuid NOT NULL REFERENCES "cms_blog_posts"("id") ON DELETE CASCADE,
  "version" integer NOT NULL,
  "snapshot" jsonb NOT NULL,
  "created_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "cms_blog_versions_post_version_idx" UNIQUE ("post_id", "version")
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cms_blog_templates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" varchar(160) NOT NULL UNIQUE,
  "components" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
