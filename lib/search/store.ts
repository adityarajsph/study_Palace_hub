import { sql, type SQL } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { isRootCanonical } from "@/lib/cms/root-slugs/registry";
import { publicPathFor, ROOT_SLUG_PATTERN, RESERVED_ROOT_SLUGS, type RootSlugType } from "@/lib/cms/root-slugs/rules";
import { normalizeSearch, searchConcepts, type SearchResult } from "./keywords";

// Prefix matching at word boundaries, with only normalized literal ASCII in parameters.
const matches = (field: SQL, alternatives: string[]) => sql`(${sql.join(alternatives.map((term) => sql`${field} ~ ${`\\m${term.replace(/ /g, "[[:space:]]+")}`}`), sql` or `)})`;

/** Read published snapshots only. JSON traversal stays in PostgreSQL: no documents leave the DB. */
export async function searchPublicContent(query: string): Promise<SearchResult[]> {
  const concepts = searchConcepts(query);
  if (normalizeSearch(query).length < 2 || !concepts.length) return [];
  const weight = (field: SQL, points: number) => sql.join(concepts.map((group) => sql`case when ${matches(field, group)} then ${points} else 0 end`), sql` + `);
  const score = sql`(case when trim(title_text) = ${normalizeSearch(query)} then 10000 else 0 end
      + ${weight(sql`title_text`, 200)} + ${weight(sql`slug_text`, 120)} + ${weight(sql`context_text`, 300)}
      + ${weight(sql`heading_text`, 20)} + ${weight(sql`description_text`, 10)} + ${weight(sql`body_text`, 1)})`;
  const rows = await getDb().execute(sql`
    with recursive sections as (
      select p.id, p.university_id, p.country_id, p.slug,
        jsonb_agg(s.content order by s.sort_order, s.id) as document
      from cms_pages p join cms_sections s on s.page_id = p.id and s.is_visible
      where p.status = 'published' and (p.published_at is null or p.published_at <= now())
      group by p.id
    ), documents as (
      select 'university'::text as type, u.id, u.slug, u.name as title,
        coalesce(u.description, '') as description, c.name as context, coalesce(s.document, '[]'::jsonb) as document
      from universities u join countries c on c.id = u.country_id and c.is_active
      left join sections s on s.university_id = u.id where u.published
      union all
      select 'country', c.id, c.slug, c.name, concat_ws(' ', c.short_description, c.description), '', coalesce(s.document, '[]'::jsonb)
      from countries c left join sections s on s.slug = 'country-' || c.id::text and s.country_id = c.id and s.university_id is null where c.is_active
      union all
      select 'country-post', p.id, p.slug, p.title, coalesce(p.description, ''), c.name, coalesce(s.document, '[]'::jsonb)
      from cms_pages p join countries c on c.id = p.country_id and c.is_active left join sections s on s.id = p.id
      where p.content_type = 'post' and p.status = 'published' and (p.published_at is null or p.published_at <= now())
      union all
      select 'blog', id, slug, published->>'title', coalesce(published->>'excerpt', ''), '', published
      from cms_blog_posts where status = 'published' and published is not null
      union all
      select 'event', id, slug, published->>'title', coalesce(published->>'shortDescription', ''), '', published
      from cms_events where status = 'published' and published is not null
      union all
      select 'gallery-album', a.id, a.slug, a.published->>'title', coalesce(a.published->>'shortDescription', ''), '', a.published
      from cms_gallery_albums a join cms_gallery_categories c on c.id = a.category_id and c.is_visible
      where a.status = 'published' and a.published is not null and a.published_version is not null
    ), nodes(type, id, key, value, heading) as (
      select type, id, ''::text, document, false from documents
      union all
      select n.type, n.id, child.key, child.value,
        n.heading or child.key in ('heading','title','subtitle','question') or n.value->>'type' = 'heading'
      from nodes n cross join lateral (
        select key, value from jsonb_each(case when jsonb_typeof(n.value) = 'object' then n.value else '{}'::jsonb end)
        union all
        select n.key, value from jsonb_array_elements(case when jsonb_typeof(n.value) = 'array' then n.value else '[]'::jsonb end)
      ) child
      where coalesce(n.value->>'visible', 'true') <> 'false'
        and coalesce(n.value->>'isVisible', 'true') <> 'false'
        and coalesce(n.value->>'enabled', 'true') <> 'false'
        and child.key not in ('seo','settings','attrs','style','styles','registration','draft')
    ), text_content as (
      select type, id,
        string_agg(value #>> '{}', ' ') filter (where heading) as headings,
        string_agg(value #>> '{}', ' ') as body
      from nodes where jsonb_typeof(value) = 'string'
        and key in ('title','heading','subtitle','description','shortDescription','excerpt','text','body','content','label','question','answer','name','caption','value','paragraph','paragraphs','items','bullets')
      group by type, id
    ), searchable as (
      select d.*, lower(regexp_replace(d.title, '[^a-zA-Z0-9]+', ' ', 'g')) as title_text,
        lower(regexp_replace(d.context, '[^a-zA-Z0-9]+', ' ', 'g')) as context_text,
lower(replace(d.slug, '-', ' ')) as slug_text,
        lower(regexp_replace(coalesce(t.headings, ''), '<[^>]*>', ' ', 'g')) as heading_text,
        lower(regexp_replace(d.description, '<[^>]*>', ' ', 'g')) as description_text,
        lower(regexp_replace(concat_ws(' ', d.context, t.body), '<[^>]*>', ' ', 'g')) as body_text
      from documents d left join text_content t on t.type = d.type and t.id = d.id
      where coalesce(d.title, '') <> ''
    )
    select type, id, slug, title, left(regexp_replace(description, '<[^>]*>', ' ', 'g'), 200) as description,
      ${score} as score
    from searchable
    where ${sql.join(concepts.map((group) => matches(sql`concat_ws(' ', title_text, slug_text, heading_text, description_text, body_text)`, group)), sql` and `)}
    order by score desc,
      title, type, id limit 8
  `);
  const results: SearchResult[] = [];
  for (const row of rows) {
    const slug = String(row.slug);
    if (!ROOT_SLUG_PATTERN.test(slug) || RESERVED_ROOT_SLUGS.has(slug)) continue;
    const type = row.type as RootSlugType;
    // Reuse the authoritative resolver, including legacy-blog collisions and reserved words.
    const canonical = await isRootCanonical(slug, type, String(row.id));
    const url = publicPathFor(type, slug, canonical ? undefined : new Set([slug]));
    if (!results.some((result) => result.url === url)) results.push({ title: String(row.title), description: String(row.description), type, url, score: Number(row.score) });
  }
  return results;
}
