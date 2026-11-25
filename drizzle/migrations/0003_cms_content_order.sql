DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'cms_content'
      AND column_name = 'sort_order'
  ) THEN
    ALTER TABLE public.cms_content
      ADD COLUMN sort_order integer NOT NULL DEFAULT 0;

    WITH ranked AS (
      SELECT id,
        ROW_NUMBER() OVER (
          PARTITION BY type
          ORDER BY created_at ASC, id ASC
        ) AS position
      FROM public.cms_content
    )
    UPDATE public.cms_content AS content
    SET sort_order = ranked.position
    FROM ranked
    WHERE content.id = ranked.id;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cms_content_type_status_sort_order_idx
  ON public.cms_content USING btree (type, status, sort_order, created_at, id);
