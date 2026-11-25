BEGIN;

CREATE TABLE IF NOT EXISTS public.countries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL,
  country_code text,
  flag text,
  description text,
  short_description text,
  featured_image text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  seo_title text,
  seo_description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS countries_slug_unique_idx
  ON public.countries (slug);
CREATE INDEX IF NOT EXISTS countries_active_sort_order_idx
  ON public.countries (is_active, sort_order, name);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'countries_country_code_format') THEN
    ALTER TABLE public.countries ADD CONSTRAINT countries_country_code_format
      CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$');
  END IF;
END $$;

-- Seed only country names, URL slugs, and ISO flags already visible in the site.
-- Existing rows win on conflict; the rerun never overwrites edited content/order.
INSERT INTO public.countries (name, slug, country_code, flag, sort_order)
VALUES
  ('Russia', 'mbbs-in-russia', 'RU', 'https://flagcdn.com/w320/ru.png', 1),
  ('India', 'mbbs-in-india', 'IN', 'https://flagcdn.com/w320/in.png', 2),
  ('China', 'mbbs-in-china', 'CN', 'https://flagcdn.com/w320/cn.png', 3),
  ('Ukraine', 'mbbs-in-ukraine', 'UA', 'https://flagcdn.com/w320/ua.png', 4),
  ('Philippines', 'mbbs-in-philippines', 'PH', 'https://flagcdn.com/w320/ph.png', 5),
  ('Bangladesh', 'mbbs-in-bangladesh', 'BD', 'https://flagcdn.com/w320/bd.png', 6),
  ('Kyrgyzstan', 'mbbs-in-kyrgyzstan', 'KG', 'https://flagcdn.com/w320/kg.png', 7),
  ('Nepal', 'mbbs-in-nepal', 'NP', 'https://flagcdn.com/w320/np.png', 8),
  ('Georgia', 'mbbs-in-georgia', 'GE', 'https://flagcdn.com/w320/ge.png', 9),
  ('Armenia', 'mbbs-in-armenia', 'AM', 'https://flagcdn.com/w320/am.png', 10),
  ('Uzbekistan', 'mbbs-in-uzbekistan', 'UZ', 'https://flagcdn.com/w320/uz.png', 11),
  ('Kazakhstan', 'mbbs-in-kazakhstan', 'KZ', 'https://flagcdn.com/w320/kz.png', 12),
  ('Tajikistan', 'mbbs-in-tajikistan', 'TJ', 'https://flagcdn.com/w320/tj.png', 13),
  ('Canada', 'canada', 'CA', 'https://flagcdn.com/w320/ca.png', 14),
  ('Australia', 'australia', 'AU', 'https://flagcdn.com/w320/au.png', 15),
  ('Germany', 'germany', 'DE', 'https://flagcdn.com/w320/de.png', 16),
  ('Japan', 'japan', 'JP', 'https://flagcdn.com/w320/jp.png', 17),
  ('France', 'france', 'FR', 'https://flagcdn.com/w320/fr.png', 18),
  ('Belarus', 'belarus', 'BY', 'https://flagcdn.com/w320/by.png', 19)
ON CONFLICT (slug) DO UPDATE SET
  country_code = COALESCE(countries.country_code, EXCLUDED.country_code),
  flag = COALESCE(countries.flag, EXCLUDED.flag);

ALTER TABLE public.universities
  ADD COLUMN IF NOT EXISTS country_id uuid,
  ADD COLUMN IF NOT EXISTS featured_image text,
  ADD COLUMN IF NOT EXISTS university_type text,
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS seo_title text,
  ADD COLUMN IF NOT EXISTS seo_description text;

-- Preserve any legacy country labels that were not in the visible country catalog.
INSERT INTO public.countries (name, slug, is_active)
SELECT DISTINCT normalized.name,
       trim(both '-' from regexp_replace(lower(normalized.name), '[^a-z0-9]+', '-', 'g')),
       true
FROM (
  SELECT trim(regexp_replace(trim(country), '^MBBS[[:space:]]+in[[:space:]]+', '', 'i')) AS name
  FROM public.universities
) normalized
WHERE normalized.name <> ''
  AND NOT EXISTS (
    SELECT 1 FROM public.countries c WHERE lower(c.name) = lower(normalized.name)
  )
ON CONFLICT (slug) DO NOTHING;

UPDATE public.universities u
SET country_id = c.id
FROM public.countries c
WHERE u.country_id IS NULL
  AND lower(c.name) = lower(trim(regexp_replace(trim(u.country), '^MBBS[[:space:]]+in[[:space:]]+', '', 'i')));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.universities WHERE country_id IS NULL) THEN
    RAISE EXCEPTION 'Country migration stopped: one or more university country labels could not be mapped.';
  END IF;
END $$;

ALTER TABLE public.universities ALTER COLUMN country_id SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'universities_country_id_countries_id_fk') THEN
    ALTER TABLE public.universities
      ADD CONSTRAINT universities_country_id_countries_id_fk
      FOREIGN KEY (country_id) REFERENCES public.countries(id)
      ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS universities_country_active_sort_idx
  ON public.universities (country_id, published, sort_order, name);

COMMIT;


