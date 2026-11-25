BEGIN;

-- Reuse the existing normalized CMS page, section, SEO, and version tables.
-- The added page columns are nullable or have safe defaults; existing records remain intact.
ALTER TABLE public.cms_pages
  ADD COLUMN IF NOT EXISTS country_id uuid,
  ADD COLUMN IF NOT EXISTS featured_image text,
  ADD COLUMN IF NOT EXISTS content_type varchar(20) NOT NULL DEFAULT 'post';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cms_pages_content_type_check') THEN
    ALTER TABLE public.cms_pages ADD CONSTRAINT cms_pages_content_type_check
      CHECK (content_type IN ('post', 'page'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cms_pages_country_id_countries_id_fk') THEN
    ALTER TABLE public.cms_pages ADD CONSTRAINT cms_pages_country_id_countries_id_fk
      FOREIGN KEY (country_id) REFERENCES public.countries(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS cms_pages_type_status_updated_idx
  ON public.cms_pages (content_type, status, updated_at);
CREATE INDEX IF NOT EXISTS cms_pages_country_idx
  ON public.cms_pages (country_id);

-- Many-to-many link to existing university rows. Deleting a linked university is restricted.
CREATE TABLE IF NOT EXISTS public.cms_page_universities (
  page_id uuid NOT NULL REFERENCES public.cms_pages(id) ON DELETE CASCADE,
  university_id uuid NOT NULL REFERENCES public.universities(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0,
  CONSTRAINT cms_page_universities_pkey PRIMARY KEY (page_id, university_id)
);
CREATE INDEX IF NOT EXISTS cms_page_universities_university_idx
  ON public.cms_page_universities (university_id);

COMMIT;