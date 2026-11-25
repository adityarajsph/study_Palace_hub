# CMS post import inventory

Source inspection for the Posts CMS import, verified against the current project files and PostgreSQL records.

## Country content found

`lib/constants.tsx` exports detailed `COUNTRY_CONTENT` entries for only `russia` and `kyrgyzstan`. Both include source-backed hero copy, introduction, reasons to study, eligibility, course duration, documents, admission steps, country information, language/currency values, and SEO title/description. The import stores this text in normalized `cms_pages`, `cms_sections`, and `cms_seo` records. React child text is extracted without running or storing HTML/JavaScript.

The generic `DEFAULT_COUNTRY_CONTENT` is fallback copy rather than country-specific article content. It is not imported as a country post. The shared `Faq` component and contact/lead-generation components remain on the existing country routes; their page designs and URLs are not changed by the Posts CMS.

The repository contains 19 country catalogue records in `lib/cms/legacy-catalog.json` and 100 existing PostgreSQL university records. The detailed country article source contains two entries, not 19. The other 17 destinations have catalogue/card data and candidate university names, but no detailed country article in `COUNTRY_CONTENT`; no article copy is inferred for them. The separate idempotent `scripts/seed-country-post-drafts.mjs` creates empty draft shells so every canonical country can be opened in the Posts workspace without publishing placeholder copy. A read-only database check on 2026-11-11 found 19 country rows, 100 university rows, 19 posts (2 published and 17 drafts), and no archived posts.

## Imported records and links

| CMS post | Source route kept intact | Existing university records linked |
| --- | --- | ---: |
| `mbbs-in-russia` | `/countries/mbbs-in-russia` | 5 |
| `mbbs-in-kyrgyzstan` | `/countries/mbbs-in-kyrgyzstan` | 6 |

The Russia selection is the first five universities named in the project catalogue and requested as the Russia example: Kazan Federal, Bashkir State Medical, Kursk State Medical, Crimea Federal, and Altai State Medical. Kyrgyzstan links its six existing catalogue records. All 11 links reference rows already present in `universities`; no country or university records were copied or created by this import.

The existing `/countries/...` pages continue using their current built-in rendering/override flow. The database-backed Posts CMS is served at `/mbbs-abroad` and `/mbbs-abroad/[slug]`, with nested university pages under `/mbbs-abroad/[slug]/[universitySlug]`; public post reads filter to published content. The legacy `/posts/[slug]` route remains available for compatibility and canonicalizes to the current route. This preserves the existing country URLs and visual layouts while exposing authored posts independently.

## Intentionally not imported

- Generic FAQ, consultation forms, and other reusable UI behavior remain code-defined on the existing country pages. They are not country-specific article copy in `COUNTRY_CONTENT`.
- No separate country FAQ or SEO keywords/social image/canonical URL were present in the country source objects; those CMS fields remain empty.
- The remaining 17 catalogue destinations have only empty, unpublished draft shells. Their descriptions, eligibility, fees, university facts and SEO remain blank until a content owner supplies verified information.
- The source contains repeated Russia-derived values in the Kyrgyzstan entry (including course duration and country facts). The import preserves those existing source values rather than silently substituting researched or invented facts. They should be reviewed by a content owner before further publication edits.

## Import safety

`scripts/seed-legacy-posts.mjs` runs in a PostgreSQL transaction, creates posts only when the slug does not exist, and resolves university names to existing rows. A one-time repair is allowed only for an unchanged importer-created row with its original version marker, no admin authors, and unchanged timestamps; it adds missing source-backed sections/links and records a new version. Edited or otherwise unmatched rows are skipped. Re-running the seed after repair reports zero inserts and zero repairs. `scripts/seed-country-post-drafts.mjs` also runs in a transaction, locks post slug generation, finds each country by its existing ID, and skips countries that already have a post; it does not update any existing post, section, SEO row, or university association.
