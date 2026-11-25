ALTER TABLE "cms_pages" ADD COLUMN "university_id" uuid;--> statement-breakpoint
ALTER TABLE "universities" ADD COLUMN "logo" text;--> statement-breakpoint
ALTER TABLE "universities" ADD COLUMN "established_year" integer;--> statement-breakpoint
ALTER TABLE "cms_pages" ADD CONSTRAINT "cms_pages_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "cms_pages_university_id_key" ON "cms_pages" USING btree ("university_id") WHERE "cms_pages"."university_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "cms_pages" ADD CONSTRAINT "cms_pages_university_type_check" CHECK ("cms_pages"."university_id" IS NULL OR "cms_pages"."content_type" = 'page');