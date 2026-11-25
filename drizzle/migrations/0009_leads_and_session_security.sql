CREATE TABLE "admin_login_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email_hash" varchar(64) NOT NULL,
	"ip_hash" varchar(64),
	"succeeded" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "lead_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"channel" varchar(20) DEFAULT 'email' NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" varchar(300),
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"message_id" varchar(300),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lead_notifications_lead_channel_key" UNIQUE("lead_id","channel"),
	CONSTRAINT "lead_notifications_status_check" CHECK ("lead_notifications"."status" in ('pending', 'sending', 'sent', 'failed', 'dead', 'not_configured'))
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_number" bigint GENERATED ALWAYS AS IDENTITY (sequence name "leads_lead_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"lead_type" varchar(30) NOT NULL,
	"form_key" varchar(50) NOT NULL,
	"source_label" varchar(200),
	"source_page" varchar(500),
	"full_name" varchar(200),
	"email" varchar(254),
	"phone" varchar(40),
	"interested_country" varchar(150),
	"interested_university" varchar(250),
	"course" varchar(150),
	"message" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" varchar(20) DEFAULT 'new' NOT NULL,
	"admin_notes" text,
	"assigned_to" uuid,
	"idempotency_key" uuid NOT NULL,
	"ip_hash" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leads_lead_number_key" UNIQUE("lead_number"),
	CONSTRAINT "leads_idempotency_key_key" UNIQUE("idempotency_key"),
	CONSTRAINT "leads_status_check" CHECK ("leads"."status" in ('new', 'contacted', 'in_progress', 'converted', 'closed')),
	CONSTRAINT "leads_type_check" CHECK ("leads"."lead_type" in ('contact', 'counselling', 'application', 'partnership', 'newsletter'))
);
--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "public"."admin_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_notifications" ADD CONSTRAINT "lead_notifications_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_login_attempts_email_idx" ON "admin_login_attempts" USING btree ("email_hash","created_at");--> statement-breakpoint
CREATE INDEX "admin_login_attempts_ip_idx" ON "admin_login_attempts" USING btree ("ip_hash","created_at");--> statement-breakpoint
CREATE INDEX "admin_sessions_admin_idx" ON "admin_sessions" USING btree ("admin_id");--> statement-breakpoint
CREATE INDEX "lead_notifications_due_idx" ON "lead_notifications" USING btree ("status","next_attempt_at");--> statement-breakpoint
CREATE INDEX "leads_created_at_idx" ON "leads" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "leads_status_idx" ON "leads" USING btree ("status");--> statement-breakpoint
CREATE INDEX "leads_type_idx" ON "leads" USING btree ("lead_type");--> statement-breakpoint
CREATE INDEX "leads_ip_hash_created_idx" ON "leads" USING btree ("ip_hash","created_at");--> statement-breakpoint
-- Lead management permissions. Additive and idempotent: existing permissions, roles and role
-- assignments are not changed. The existing content_admin role gains lead access; lead_manager is
-- a new role for staff who should see leads but not edit website content.
INSERT INTO "admin_permissions" ("permission_key", "description") VALUES
  ('leads.read', 'View website leads (enquiries and applications) including the personal details visitors submitted.'),
  ('leads.update', 'Change lead status, notes and assignment, and retry lead email notifications.')
ON CONFLICT ("permission_key") DO NOTHING;--> statement-breakpoint
INSERT INTO "admin_roles" ("name", "description") VALUES
  ('lead_manager', 'Lead management only: view and update website leads.')
ON CONFLICT ("name") DO NOTHING;--> statement-breakpoint
INSERT INTO "admin_role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "admin_roles" r CROSS JOIN "admin_permissions" p
WHERE (r."name" IN ('content_admin', 'lead_manager') AND p."permission_key" IN ('leads.read', 'leads.update'))
   OR (r."name" = 'lead_manager' AND p."permission_key" = 'cms.dashboard.view')
ON CONFLICT DO NOTHING;
