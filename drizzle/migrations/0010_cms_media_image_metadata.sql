-- Image metadata written by the CMS upload optimiser (lib/cms/image-optimizer.ts).
-- Additive and idempotent: nullable columns only; existing rows (PDFs, earlier uploads) keep NULL.
ALTER TABLE "cms_media" ADD COLUMN IF NOT EXISTS "width" integer;--> statement-breakpoint
ALTER TABLE "cms_media" ADD COLUMN IF NOT EXISTS "height" integer;--> statement-breakpoint
ALTER TABLE "cms_media" ADD COLUMN IF NOT EXISTS "original_size" bigint;--> statement-breakpoint
ALTER TABLE "cms_media" ADD COLUMN IF NOT EXISTS "original_mime_type" varchar(100);--> statement-breakpoint
ALTER TABLE "cms_media" ADD COLUMN IF NOT EXISTS "optimization" jsonb;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cms_media_dimensions_check') THEN
    ALTER TABLE "cms_media" ADD CONSTRAINT "cms_media_dimensions_check"
      CHECK (("width" IS NULL OR "width" > 0) AND ("height" IS NULL OR "height" > 0));
  END IF;
END $$;
