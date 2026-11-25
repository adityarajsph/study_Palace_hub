CREATE TABLE "cms_component_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(150) NOT NULL,
	"section_type" varchar(100) NOT NULL,
	"label" varchar(150) NOT NULL,
	"content" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"approved_by" uuid,
	"approved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cms_component_templates_section_type_check" CHECK ("cms_component_templates"."section_type" <> 'hero')
);
--> statement-breakpoint
ALTER TABLE "cms_component_templates" ADD CONSTRAINT "cms_component_templates_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_component_templates" ADD CONSTRAINT "cms_component_templates_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cms_component_templates_type_name_idx" ON "cms_component_templates" USING btree ("section_type","name");