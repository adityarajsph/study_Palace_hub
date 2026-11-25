// Read-only inventory of every individual public content record and its root-level ("/{slug}") URL readiness.
//
//   node --env-file=.env.local scripts/audit-root-slugs.mjs            (development database, DATABASE_URL)
//   node --env-file=.env.test  scripts/audit-root-slugs.mjs --test     (isolated test database, TEST_DATABASE_URL)
//
// Runs inside a READ ONLY transaction that is always rolled back: it cannot change any row.
// Writes work/root-slug-migration/ROUTE_INVENTORY.{json,md} (or *_TEST.* with --test).
// Reports titles and slugs only — no draft bodies, lead data or personal information.
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { RESERVED_ROOT_SLUGS, rootSlugProblem } from "../lib/cms/root-slugs/rules.ts";

const useTest = process.argv.includes("--test");
const url = useTest ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
if (!url) throw new Error(useTest ? "TEST_DATABASE_URL is not set" : "DATABASE_URL is not set");
const OUT = path.join("work", "root-slug-migration");
const suffix = useTest ? "_TEST" : "";

// ── Reserved routes discovered from the source tree (must all be in RESERVED_ROOT_SLUGS) ──────────────────────
function topLevelSegments(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (/^\(.*\)$/.test(entry.name)) out.push(...topLevelSegments(path.join(dir, entry.name)));
    else if (!entry.name.startsWith("[") && !entry.name.startsWith("_")) out.push(entry.name);
  }
  return out;
}
const discoveredRoutes = [...new Set(topLevelSegments("app"))].sort();
const discoveredPublic = fs.readdirSync("public").filter((name) => !name.endsWith(".md")).map((name) => name.toLowerCase()).sort();
const unlistedReserved = [...discoveredRoutes, ...discoveredPublic.filter((name) => !name.includes("."))].filter((name) => !RESERVED_ROOT_SLUGS.has(name));

// ── Built-in (code-defined) content still served by the legacy routes ────────────────────────────────────────
const builtInBlogSlugs = [...fs.readFileSync("lib/blogPosts.ts", "utf8").matchAll(/slug: "([^"]+)"/g)].map((match) => match[1]);

const client = new pg.Client({ connectionString: url });
await client.connect();
const records = [];
let redirects = [];
let database = "";
try {
  await client.query("BEGIN READ ONLY");
  database = (await client.query("select current_database() as name")).rows[0].name;
  const q = async (sql) => (await client.query(sql)).rows;

  for (const row of await q(`
    select u.id, u.name as title, u.slug, u.published, u.created_at, c.slug as country_slug, c.is_active as country_active,
           p.status as page_status, s.canonical_url
    from universities u join countries c on c.id = u.country_id
    left join cms_pages p on p.university_id = u.id and p.content_type = 'page'
    left join cms_seo s on s.page_id = p.id
    order by u.name`)) {
    const isPublic = row.published && row.country_active;
    const cmsPage = isPublic && row.page_status === "published";
    records.push({
      type: "university", id: row.id, title: row.title, slug: row.slug,
      status: `${row.published ? "published" : "unpublished"}${row.country_active ? "" : " (country inactive)"}${row.page_status ? `; CMS page ${row.page_status}` : ""}`,
      isPublic,
      currentUrls: isPublic ? (cmsPage ? [`/mbbs-abroad/${row.country_slug}/${row.slug}`, `/universities/${row.slug}`] : [`/universities/${row.slug}`]) : [],
      currentCanonical: isPublic ? (cmsPage ? row.canonical_url || `/mbbs-abroad/${row.country_slug}/${row.slug}` : `/universities/${row.slug}`) : null,
      customCanonical: Boolean(cmsPage && row.canonical_url),
    });
  }
  for (const row of await q(`select id, name as title, slug, is_active from countries order by sort_order, name`)) {
    records.push({ type: "country", id: row.id, title: row.title, slug: row.slug, status: row.is_active ? "active" : "inactive",
      isPublic: row.is_active, currentUrls: row.is_active ? [`/countries/${row.slug}`] : [], currentCanonical: row.is_active ? `/countries/${row.slug}` : null });
  }
  for (const row of await q(`
    select p.id, p.title, p.slug, p.status, p.published_at, c.is_active as country_active, s.canonical_url
    from cms_pages p left join countries c on c.id = p.country_id left join cms_seo s on s.page_id = p.id
    where p.content_type = 'post' order by p.title`)) {
    const isPublic = row.status === "published" && row.country_active === true && (!row.published_at || row.published_at <= new Date());
    records.push({ type: "country-post", id: row.id, title: row.title, slug: row.slug, status: row.status, isPublic,
      currentUrls: isPublic ? [`/mbbs-abroad/${row.slug}`, `/posts/${row.slug}`] : [],
      currentCanonical: isPublic ? row.canonical_url || `/mbbs-abroad/${row.slug}` : null, customCanonical: Boolean(row.canonical_url) });
  }
  for (const row of await q(`select id, title, slug, status, legacy_key, seo->>'canonical' as canonical from cms_blog_posts order by title`)) {
    const isPublic = row.status === "published";
    records.push({ type: "blog", id: row.id, title: row.title, slug: row.slug, status: `${row.status}${row.legacy_key ? " (imported built-in)" : ""}`, isPublic,
      currentUrls: isPublic ? [`/collections/blog/${row.slug}`] : [], currentCanonical: isPublic ? row.canonical || `/collections/blog/${row.slug}` : null, customCanonical: Boolean(row.canonical) });
  }
  const takenBuiltIns = new Set((await q(`select slug, legacy_key from cms_blog_posts`)).flatMap((row) => [row.slug, row.legacy_key]).filter(Boolean));
  for (const slug of builtInBlogSlugs) {
    if (takenBuiltIns.has(slug)) continue; // taken over by a Blog CMS record (listed above)
    records.push({ type: "blog-built-in", id: `built-in:${slug}`, title: "(code-defined article)", slug, status: "built-in (visible unless a deletion marker hides it)",
      isPublic: true, currentUrls: [`/collections/blog/${slug}`], currentCanonical: `/collections/blog/${slug}` });
  }
  for (const row of await q(`select id, title, slug, status, seo->>'canonical' as canonical from cms_events order by title`)) {
    const isPublic = row.status === "published";
    records.push({ type: "event", id: row.id, title: row.title, slug: row.slug, status: row.status, isPublic,
      currentUrls: isPublic ? [`/collections/events/${row.slug}`] : [], currentCanonical: isPublic ? row.canonical || `/collections/events/${row.slug}` : null, customCanonical: Boolean(row.canonical) });
  }
  for (const row of await q(`
    select a.id, a.title, a.slug, a.status, c.is_visible, a.seo->>'canonical' as canonical
    from cms_gallery_albums a join cms_gallery_categories c on c.id = a.category_id order by a.title`)) {
    const isPublic = row.status === "published" && row.is_visible;
    records.push({ type: "gallery-album", id: row.id, title: row.title, slug: row.slug, status: `${row.status}${row.is_visible ? "" : " (category hidden)"}`, isPublic,
      currentUrls: isPublic ? [`/gallery/images/${row.slug}`] : [], currentCanonical: isPublic ? row.canonical || `/gallery/images/${row.slug}` : null, customCanonical: Boolean(row.canonical) });
  }
  redirects = await q(`select old_path, new_path from cms_page_redirects order by old_path`);
} finally {
  await client.query("ROLLBACK").catch(() => {});
  await client.end();
}

// ── Collision analysis (all statuses: a draft reserves its slug) ───────────────────────────────────────────────
const bySlug = new Map();
for (const record of records) {
  const key = record.slug.toLowerCase();
  bySlug.set(key, [...(bySlug.get(key) ?? []), record]);
}
const redirectOldPaths = new Set(redirects.map((row) => row.old_path));
for (const record of records) {
  const owners = bySlug.get(record.slug.toLowerCase());
  const problem = rootSlugProblem(record.slug);
  const others = owners.filter((other) => other !== record);
  const conflicts = [];
  if (problem) conflicts.push(RESERVED_ROOT_SLUGS.has(record.slug) ? "reserved route" : "invalid format");
  if (others.length) conflicts.push(`shared with ${others.map((other) => `${other.type} ${other.id}`).join(", ")}`);
  if (redirectOldPaths.has(`/${record.slug}`)) conflicts.push("an existing redirect uses this root path");
  record.proposedCanonical = `/${record.slug}`;
  record.collision = conflicts.length ? conflicts.join("; ") : "available";
  record.migrationAction = conflicts.length
    ? "MANUAL RESOLUTION — keep current URL; no root route, no redirect until an administrator chooses a unique slug"
    : !record.isPublic ? "Reserve slug; root URL becomes live when published (no redirect needed now)"
    : record.customCanonical ? "Root route + 308 from old URL(s); stored custom canonical kept (review: it overrides the root canonical)"
    : "Root route + 308 from old URL(s)";
}

const collisions = [...bySlug.entries()].filter(([, owners]) => owners.length > 1)
  .map(([slug, owners]) => ({ slug, owners: owners.map(({ type, id, title, status }) => ({ type, id, title, status })) }));
const reservedHits = records.filter((record) => RESERVED_ROOT_SLUGS.has(record.slug)).map(({ type, id, slug }) => ({ type, id, slug }));
const invalid = records.filter((record) => rootSlugProblem(record.slug) && !RESERVED_ROOT_SLUGS.has(record.slug)).map(({ type, id, slug }) => ({ type, id, slug }));
const count = (filter) => records.filter(filter).length;
const types = [...new Set(records.map((record) => record.type))];
const summary = {
  generatedAt: new Date().toISOString(), database, readOnly: true,
  recordsAudited: records.length,
  byType: Object.fromEntries(types.map((type) => [type, { total: count((r) => r.type === type), public: count((r) => r.type === type && r.isPublic) }])),
  publicRecords: count((r) => r.isPublic),
  existingPublicUrlsMapped: records.reduce((sum, record) => sum + record.currentUrls.length, 0),
  rootReadyPublic: count((r) => r.isPublic && r.collision === "available"),
  collisions: collisions.length, reservedHits: reservedHits.length, invalidFormat: invalid.length,
  existingRedirects: redirects.length,
  reservedCoverage: { discoveredRoutes, discoveredPublic, unlistedReserved },
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, `ROUTE_INVENTORY${suffix}.json`), JSON.stringify({ summary, collisions, reservedHits, invalid, redirects, records }, null, 2));

const esc = (value) => String(value ?? "").replace(/\|/g, "\\|");
const lines = [
  `# Root-level URL inventory${useTest ? " (isolated test database)" : ""}`, "",
  `Generated ${summary.generatedAt} by \`scripts/audit-root-slugs.mjs\` against database \`${database}\` inside a READ ONLY transaction (rolled back; no data changed).`,
  "Titles and slugs only; no draft bodies or personal data.", "",
  "## Summary", "",
  `| Measure | Value |`, `|---|---|`,
  `| Records audited | ${summary.recordsAudited} |`,
  ...types.map((type) => `| ${type} (total / public) | ${summary.byType[type].total} / ${summary.byType[type].public} |`),
  `| Existing public URLs mapped | ${summary.existingPublicUrlsMapped} |`,
  `| Public records whose slug is free at the root | ${summary.rootReadyPublic} / ${summary.publicRecords} |`,
  `| Cross-type slug collisions | ${summary.collisions} |`,
  `| Slugs equal to a reserved route | ${summary.reservedHits} |`,
  `| Slugs with an invalid format | ${summary.invalidFormat} |`,
  `| Stored redirects (cms_page_redirects) | ${summary.existingRedirects} |`,
  `| Discovered top-level routes / public entries not in the reserved list | ${unlistedReserved.length ? unlistedReserved.join(", ") : "none"} |`, "",
  "## Collisions", "",
  ...(collisions.length ? collisions.flatMap(({ slug, owners }) => [`- \`/${slug}\`: ${owners.map((o) => `${o.type} “${esc(o.title)}” (${o.id}, ${o.status})`).join(" · ")}`]) : ["None."]), "",
  "## Reserved-route conflicts", "",
  ...(reservedHits.length ? reservedHits.map((r) => `- ${r.type} ${r.id}: \`${r.slug}\``) : ["None."]), "",
  "## Invalid slug formats", "",
  ...(invalid.length ? invalid.map((r) => `- ${r.type} ${r.id}: \`${r.slug}\``) : ["None."]), "",
  "## Records", "",
  "| Content ID | Type | Title | Current slug | Current public URL(s) | Proposed canonical | Status | Collision | Migration action |",
  "|---|---|---|---|---|---|---|---|---|",
  ...records.map((r) => `| ${r.id} | ${r.type} | ${esc(r.title)} | \`${r.slug}\` | ${r.currentUrls.map((u) => `\`${u}\``).join("<br>") || "— (not public)"} | \`${r.proposedCanonical}\` | ${esc(r.status)} | ${esc(r.collision)} | ${r.migrationAction} |`),
];
fs.writeFileSync(path.join(OUT, `ROUTE_INVENTORY${suffix}.md`), `${lines.join("\n")}\n`);
console.log(JSON.stringify({ ...summary, reservedCoverage: { unlistedReserved } }, null, 2));
