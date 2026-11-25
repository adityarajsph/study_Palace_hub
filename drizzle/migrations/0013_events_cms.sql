-- Events CMS: independent Upcoming Events records (mirrors the Blog CMS architecture).
-- Additive and idempotent: new tables, new permissions/role grants. No existing table or row is changed.

CREATE TABLE IF NOT EXISTS "cms_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(160) NOT NULL,
	"title" varchar(255) NOT NULL,
	"subtitle" text DEFAULT '' NOT NULL,
	"category" varchar(120) DEFAULT '' NOT NULL,
	"city" varchar(120) DEFAULT '' NOT NULL,
	"state" varchar(120) DEFAULT '' NOT NULL,
	"country" varchar(120) DEFAULT 'India' NOT NULL,
	"venue_name" varchar(200) DEFAULT '' NOT NULL,
	"venue_address" text DEFAULT '' NOT NULL,
	"start_at" timestamp with time zone,
	"end_at" timestamp with time zone,
	"timezone" varchar(60) DEFAULT 'Asia/Kolkata' NOT NULL,
	"featured_image" text DEFAULT '' NOT NULL,
	"event_mode" varchar(20) DEFAULT 'offline' NOT NULL,
	"registration_open" boolean DEFAULT true NOT NULL,
	"lifecycle_override" varchar(20) DEFAULT 'none' NOT NULL,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"draft" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"published" jsonb,
	"draft_version" integer DEFAULT 1 NOT NULL,
	"published_version" integer,
	"seo" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"scheduled_for" timestamp with time zone,
	"scheduled_version" integer,
	"scheduled_by" uuid,
	"schedule_error" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "cms_events_status_check" CHECK ("cms_events"."status" IN ('draft','published','archived')),
	CONSTRAINT "cms_events_mode_check" CHECK ("cms_events"."event_mode" IN ('offline','online','hybrid')),
	CONSTRAINT "cms_events_lifecycle_check" CHECK ("cms_events"."lifecycle_override" IN ('none','cancelled','postponed')),
	CONSTRAINT "cms_events_window_check" CHECK ("cms_events"."start_at" IS NULL OR "cms_events"."end_at" IS NULL OR "cms_events"."end_at" > "cms_events"."start_at"),
	CONSTRAINT "cms_events_schedule_check" CHECK (("cms_events"."scheduled_for" IS NULL) = ("cms_events"."scheduled_version" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "cms_events_slug_unique_idx" ON "cms_events" ("slug");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_events_status_updated_idx" ON "cms_events" ("status","updated_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_events_start_at_idx" ON "cms_events" ("start_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_events_city_idx" ON "cms_events" ("city");--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "cms_events" ADD CONSTRAINT "cms_events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "admin_users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms_events" ADD CONSTRAINT "cms_events_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "admin_users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms_events" ADD CONSTRAINT "cms_events_scheduled_by_fkey" FOREIGN KEY ("scheduled_by") REFERENCES "admin_users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cms_event_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "cms_event_versions" ADD CONSTRAINT "cms_event_versions_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "cms_events"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms_event_versions" ADD CONSTRAINT "cms_event_versions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "admin_users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "cms_event_versions_event_version_idx" ON "cms_event_versions" ("event_id","version");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cms_event_review_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"admin_id" uuid,
	"action" varchar(40) NOT NULL,
	"from_status" varchar(30),
	"to_status" varchar(30),
	"version" integer,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "cms_event_review_events" ADD CONSTRAINT "cms_event_review_events_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "cms_events"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms_event_review_events" ADD CONSTRAINT "cms_event_review_events_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admin_users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_event_review_events_event_idx" ON "cms_event_review_events" ("event_id","created_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cms_event_registrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"full_name" varchar(200) NOT NULL,
	"email" varchar(254) NOT NULL,
	"phone" varchar(40) NOT NULL,
	"city" varchar(120) DEFAULT '' NOT NULL,
	"course_interest" varchar(150) DEFAULT '' NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"status" varchar(20) DEFAULT 'new' NOT NULL,
	"consent" boolean DEFAULT false NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"ip_hash" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cms_event_registrations_status_check" CHECK ("cms_event_registrations"."status" IN ('new','contacted','confirmed','attended','cancelled'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "cms_event_registrations_idempotency_key" ON "cms_event_registrations" ("idempotency_key");--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "cms_event_registrations" ADD CONSTRAINT "cms_event_registrations_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "cms_events"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_event_registrations_event_idx" ON "cms_event_registrations" ("event_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_event_registrations_status_idx" ON "cms_event_registrations" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_event_registrations_ip_hash_created_idx" ON "cms_event_registrations" ("ip_hash","created_at");--> statement-breakpoint
-- Events permissions (same convention as cms.blog.* in 0012), granted to the existing content_admin role.
INSERT INTO "admin_permissions" ("permission_key", "description") VALUES
  ('cms.events.write', 'Create and edit Events drafts in the Event Page Builder.'),
  ('cms.events.publish', 'Publish, schedule, unpublish, cancel and archive Events.'),
  ('cms.events.registrations.read', 'View event registrations (personal data).'),
  ('cms.events.registrations.update', 'Update the status of event registrations.')
ON CONFLICT ("permission_key") DO NOTHING;--> statement-breakpoint
INSERT INTO "admin_role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "admin_roles" r CROSS JOIN "admin_permissions" p
WHERE r."name" = 'content_admin' AND p."permission_key" IN ('cms.events.write', 'cms.events.publish', 'cms.events.registrations.read', 'cms.events.registrations.update')
ON CONFLICT DO NOTHING;
