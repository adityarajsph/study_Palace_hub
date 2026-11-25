-- Blog CMS management (authors, categories, tags, featured placement, review workflow, scheduling, legacy import).
-- Additive and idempotent: new tables, new nullable/defaulted columns, guarded constraints, new permissions/role.
-- Nothing existing is altered, dropped or rewritten.
CREATE TABLE IF NOT EXISTS "cms_blog_authors" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "slug" varchar(160) NOT NULL UNIQUE,
  "name" varchar(200) NOT NULL,
  "designation" varchar(200) NOT NULL DEFAULT '',
  "bio" text NOT NULL DEFAULT '',
  "qualifications" text NOT NULL DEFAULT '',
  "photo" text NOT NULL DEFAULT '',
  "social" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "status" varchar(20) NOT NULL DEFAULT 'active',
  "created_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "cms_blog_authors_status_check" CHECK ("status" IN ('active','archived'))
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cms_blog_categories" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "slug" varchar(160) NOT NULL UNIQUE,
  "name" varchar(160) NOT NULL,
  "description" text NOT NULL DEFAULT '',
  "kind" varchar(20) NOT NULL DEFAULT 'topic',
  "country_id" uuid REFERENCES "countries"("id") ON DELETE SET NULL,
  "status" varchar(20) NOT NULL DEFAULT 'active',
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "cms_blog_categories_kind_check" CHECK ("kind" IN ('topic','country')),
  CONSTRAINT "cms_blog_categories_status_check" CHECK ("status" IN ('active','archived'))
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cms_blog_tags" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "slug" varchar(160) NOT NULL UNIQUE,
  "name" varchar(120) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'active',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "cms_blog_tags_status_check" CHECK ("status" IN ('active','archived'))
);--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "author_id" uuid REFERENCES "cms_blog_authors"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "category_id" uuid REFERENCES "cms_blog_categories"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "country_id" uuid REFERENCES "countries"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "featured" boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "featured_order" integer NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "workflow_status" varchar(30) NOT NULL DEFAULT 'draft';--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "writer_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "editor_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "reviewer_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "review_notes" text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "scheduled_for" timestamptz;--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "scheduled_version" integer;--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "scheduled_by" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "schedule_error" text;--> statement-breakpoint
ALTER TABLE "cms_blog_posts" ADD COLUMN IF NOT EXISTS "legacy_key" varchar(160) UNIQUE;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cms_blog_posts_workflow_check') THEN
    ALTER TABLE "cms_blog_posts" ADD CONSTRAINT "cms_blog_posts_workflow_check"
      CHECK ("workflow_status" IN ('draft','in_review','changes_requested','approved'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cms_blog_posts_schedule_check') THEN
    ALTER TABLE "cms_blog_posts" ADD CONSTRAINT "cms_blog_posts_schedule_check"
      CHECK (("scheduled_for" IS NULL) = ("scheduled_version" IS NULL));
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_blog_posts_scheduled_idx" ON "cms_blog_posts" ("scheduled_for") WHERE "scheduled_for" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_blog_posts_featured_idx" ON "cms_blog_posts" ("featured", "featured_order");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_blog_posts_author_idx" ON "cms_blog_posts" ("author_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_blog_posts_category_idx" ON "cms_blog_posts" ("category_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cms_blog_post_tags" (
  "post_id" uuid NOT NULL REFERENCES "cms_blog_posts"("id") ON DELETE CASCADE,
  "tag_id" uuid NOT NULL REFERENCES "cms_blog_tags"("id") ON DELETE CASCADE,
  PRIMARY KEY ("post_id", "tag_id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_blog_post_tags_tag_idx" ON "cms_blog_post_tags" ("tag_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cms_blog_review_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "post_id" uuid NOT NULL REFERENCES "cms_blog_posts"("id") ON DELETE CASCADE,
  "admin_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "action" varchar(40) NOT NULL,
  "from_status" varchar(30),
  "to_status" varchar(30),
  "version" integer,
  "note" text NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_blog_review_events_post_idx" ON "cms_blog_review_events" ("post_id", "created_at" DESC);--> statement-breakpoint
INSERT INTO "admin_permissions" ("permission_key", "description") VALUES
  ('cms.blog.write', 'Create and edit Blog drafts, submit them for review.'),
  ('cms.blog.publish', 'Approve, publish, schedule, unpublish and archive Blog articles.')
ON CONFLICT ("permission_key") DO NOTHING;--> statement-breakpoint
INSERT INTO "admin_roles" ("name", "description") VALUES
  ('blog_writer', 'Blog writer: drafts and review submission only (no publishing).')
ON CONFLICT ("name") DO NOTHING;--> statement-breakpoint
INSERT INTO "admin_role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "admin_roles" r CROSS JOIN "admin_permissions" p
WHERE (r."name" = 'content_admin' AND p."permission_key" IN ('cms.blog.write', 'cms.blog.publish'))
   OR (r."name" = 'blog_writer' AND p."permission_key" IN ('cms.blog.write', 'cms.dashboard.view', 'cms.media.read', 'cms.media.write'))
ON CONFLICT DO NOTHING;
