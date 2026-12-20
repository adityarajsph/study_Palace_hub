import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("seed-country-post-drafts: DATABASE_URL is not set.");
  process.exit(1);
}

const slugify = (value) => value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 250);
const db = postgres(databaseUrl, { max: 1 });

try {
  const result = await db.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('cms_posts_slug'), 1)`;
    const countries = await tx`select id, name from public.countries order by sort_order asc, name asc, id asc`;
    const existing = await tx`select country_id, slug from public.cms_pages where content_type = 'post'`;
    const slugs = new Set((await tx`select slug from public.cms_pages`).map((row) => row.slug));
    // A country owns its root URL /{slug}: never create a post whose slug a country record already holds.
    const countrySlugs = new Set((await tx`select slug from public.countries`).map((row) => row.slug));
    for (const slug of countrySlugs) slugs.add(slug);
    const existingCountries = new Set(existing.map((row) => row.country_id).filter(Boolean));
    const added = [];
    const skipped = [];

    for (const country of countries) {
      if (existingCountries.has(country.id)) {
        skipped.push({ country: country.name, reason: "post already exists" });
        continue;
      }
      const title = `MBBS in ${country.name}`;
      const slug = slugify(title);
      if (!slug || slugs.has(slug)) {
        skipped.push({ country: country.name, reason: "derived slug is empty, already used, or owned by a country root URL" });
        continue;
      }
      const [post] = await tx`
        insert into public.cms_pages (title, slug, status, country_id, content_type)
        values (${title}, ${slug}, 'draft', ${country.id}, 'post')
        returning id, title, slug, status
      `;
      added.push(post);
      existingCountries.add(country.id);
      slugs.add(slug);
    }
    return { countries: countries.length, added, skipped };
  });
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error("seed-country-post-drafts failed", error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
} finally {
  await db.end();
}
