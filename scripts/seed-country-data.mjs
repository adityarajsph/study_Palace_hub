import { readFile } from "node:fs/promises";
import postgres from "postgres";

const catalogUrl = new URL("../lib/cms/legacy-catalog.json", import.meta.url);
const catalog = JSON.parse((await readFile(catalogUrl, "utf8")).replace(/^\uFEFF/, ""));
const slugify = (value) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");

const countryBySlug = new Map(catalog.countries.map((country) => [country.slug, country]));
const russianCardOrder = [
  "Lomonosov Moscow State University", "Saint Petersburg State University", "Novosibirsk State University", "Kazan Federal University", "Far Eastern Federal University", "Siberian State Medical University", "North Ossetian State Medical Academy", "Privolzhsky Research Medical University", "Russian National Research Medical University", "Pirogov Russian National Research Medical University", "Volgograd State Medical University", "Tver State Medical University", "Bashkir State Medical University", "Stavropol State Medical University", "Omsk State Medical University", "Chuvash State University", "First Moscow State Medical University", "Volga Region State University of Service", "Smolensk State Medical University", "North Caucasus Federal University", "A.I. Evdokimov Moscow State University of Medicine and Dentistry", "Yaroslavl State Medical University", "Vitebsk State Medical University", "Orel State University", "Kemerovo State Medical University",
];
const cardImages = ["/svg/card-image.png", "/svg/card-image2.png", "/svg/card-image3.png", "/svg/card-image4.png"];
const cardImageByName = new Map(russianCardOrder.map((name, index) => [name, cardImages[index % cardImages.length]]));
const universityCatalog = new Map();
for (const [countrySlug, names] of Object.entries(catalog.universitiesByCountry)) {
  if (!countryBySlug.has(countrySlug)) throw new Error(`Unknown catalog country: ${countrySlug}`);
  for (const name of names) {
    const slug = slugify(name);
    const existing = universityCatalog.get(slug);
    if (existing && existing.countrySlug !== countrySlug) throw new Error(`University slug collision across countries: ${name}`);
    if (!existing) universityCatalog.set(slug, { name, slug, countrySlug });
  }
}

const sql = postgres(connectionString, { max: 1 });
try {
  const result = await sql.begin(async (tx) => {
    let insertedCountries = 0;
    const existingCountrySlugs = new Set((await tx`select slug from public.countries`).map((country) => country.slug));
    for (const [index, country] of catalog.countries.entries()) {
      const rows = await tx`
        insert into public.countries (name, slug, country_code, flag, featured_image, is_active, sort_order)
        values (${country.name}, ${country.slug}, ${country.countryCode}, ${country.flag}, ${country.featuredImage ?? null}, true, ${index + 1})
        on conflict (slug) do update set
          country_code = coalesce(countries.country_code, excluded.country_code),
          flag = coalesce(countries.flag, excluded.flag),
          featured_image = coalesce(countries.featured_image, excluded.featured_image)
        returning id
      `;
      if (rows.length && !existingCountrySlugs.has(country.slug)) insertedCountries += 1;
    }

    const countryRows = await tx`select id, name, slug from public.countries`;
    const countries = new Map(countryRows.map((country) => [country.slug, country]));
    const existingRows = await tx`select slug, country_id from public.universities`;
    const existing = new Map(existingRows.map((row) => [row.slug, row]));
    const mismatches = [];
    for (const university of universityCatalog.values()) {
      const country = countries.get(university.countrySlug);
      if (!country) throw new Error(`Missing database country ${university.countrySlug}`);
      const row = existing.get(university.slug);
      if (row && row.country_id !== country.id) mismatches.push({ slug: university.slug, expectedCountry: university.countrySlug });
    }
    if (mismatches.length) throw new Error(`Existing university/country assignments conflict with source data: ${JSON.stringify(mismatches)}`);

    let insertedUniversities = 0;
    for (const university of universityCatalog.values()) {
      const country = countries.get(university.countrySlug);
      const featuredImage = cardImageByName.get(university.name) ?? null;
      const rows = await tx`
        insert into public.universities (name, slug, country, country_id, published, sort_order, featured_image)
        values (
          ${university.name}, ${university.slug}, ${country.name}, ${country.id}, true,
          (select coalesce(max(sort_order), 0) + 1 from public.universities where country_id = ${country.id}),
          ${featuredImage}
        )
        on conflict (slug) do nothing returning id
      `;
      insertedUniversities += rows.length;
      if (featuredImage) {
        await tx`update public.universities set featured_image = coalesce(featured_image, ${featuredImage}) where slug = ${university.slug}`;
      }
    }
    const [counts] = await tx`select (select count(*)::int from public.countries) as total_countries, (select count(*)::int from public.universities) as total_universities`;
    return { insertedCountries, insertedUniversities, totalCountries: counts.total_countries, totalUniversities: counts.total_universities };
  });
  console.log(JSON.stringify({ ...result, distinctSourceUniversities: universityCatalog.size }, null, 2));
  console.log("Only names, country relationships, flags, and source card assets were migrated. Missing descriptions, city, type, website, tuition, and university SEO remain blank for admin completion.");
} finally {
  await sql.end();
}
