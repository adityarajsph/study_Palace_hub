// Runs test-samara-draft-browser.mjs (which saves one real Samara draft revision) and then
// restores every Samara row exactly as it was: university, CMS page, sections, SEO, the full
// version history (including authorship/timestamps) and redirects. The restore is verified.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { openTestDatabase } from "./lib/test-safety.mjs";

const universityId = "43ea280d-e3ac-4ac7-b1a6-5b8b5ed4a576";
// Guarded connection to the isolated *_test database; holds the run-wide test lock.
const { db, release: releaseTestDatabase } = await openTestDatabase();
const state = async () => (await db`select
  (select to_jsonb(u) from universities u where u.id = ${universityId}) university,
  (select to_jsonb(p) from cms_pages p where p.university_id = ${universityId}) page,
  (select coalesce(jsonb_agg(to_jsonb(s) order by s.sort_order, s.id), '[]'::jsonb) from cms_sections s join cms_pages p on p.id = s.page_id where p.university_id = ${universityId}) sections,
  (select coalesce(jsonb_agg(to_jsonb(seo) order by seo.id), '[]'::jsonb) from cms_seo seo join cms_pages p on p.id = seo.page_id where p.university_id = ${universityId}) seo,
  (select coalesce(jsonb_agg(to_jsonb(v) order by v.version_number), '[]'::jsonb) from cms_page_versions v join cms_pages p on p.id = v.page_id where p.university_id = ${universityId}) versions,
  (select coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]'::jsonb) from cms_page_redirects r join cms_pages p on p.id = r.page_id where p.university_id = ${universityId}) redirects`)[0];

const before = await state();
assert.ok(before.university && before.page, "Samara university and CMS page must exist");
const result = spawnSync(process.execPath, ["scripts/test-samara-draft-browser.mjs"], { stdio: "inherit", env: { ...process.env, STUDYPALACE_TEST_LOCK_HELD_BY_PARENT: "1" } });
let restored = false;
let restoreError = null;
try {
  const afterTest = await state();
  if (JSON.stringify(afterTest) !== JSON.stringify(before)) {
    await db.begin(async (tx) => {
      const pageId = before.page.id;
      await tx`update universities u set name = r.name, slug = r.slug, country = r.country, country_id = r.country_id, description = r.description, featured_image = r.featured_image, logo = r.logo, established_year = r.established_year, university_type = r.university_type, city = r.city, website = r.website, tuition_fee = r.tuition_fee, published = r.published, sort_order = r.sort_order, seo_title = r.seo_title, seo_description = r.seo_description, created_at = r.created_at, updated_at = r.updated_at from jsonb_populate_record(null::universities, ${tx.json(before.university)}) r where u.id = r.id`;
      await tx`update cms_pages p set title = r.title, slug = r.slug, description = r.description, status = r.status, created_by = r.created_by, updated_by = r.updated_by, published_at = r.published_at, created_at = r.created_at, updated_at = r.updated_at, country_id = r.country_id, featured_image = r.featured_image, content_type = r.content_type, university_id = r.university_id from jsonb_populate_record(null::cms_pages, ${tx.json(before.page)}) r where p.id = r.id`;
      await tx`delete from cms_sections where page_id = ${pageId}`;
      if (before.sections.length) await tx`insert into cms_sections select * from jsonb_populate_recordset(null::cms_sections, ${tx.json(before.sections)})`;
      await tx`delete from cms_seo where page_id = ${pageId}`;
      if (before.seo.length) await tx`insert into cms_seo select * from jsonb_populate_recordset(null::cms_seo, ${tx.json(before.seo)})`;
      await tx`delete from cms_page_redirects where page_id = ${pageId}`;
      if (before.redirects.length) await tx`insert into cms_page_redirects select * from jsonb_populate_recordset(null::cms_page_redirects, ${tx.json(before.redirects)})`;
      await tx`delete from cms_page_versions where page_id = ${pageId}`;
      if (before.versions.length) await tx`insert into cms_page_versions select * from jsonb_populate_recordset(null::cms_page_versions, ${tx.json(before.versions)})`;
    });
  }
  restored = JSON.stringify(await state()) === JSON.stringify(before);
} catch (error) {
  restoreError = error instanceof Error ? error.message : String(error);
} finally {
  await releaseTestDatabase();
}
console.log(JSON.stringify({ samaraTestExit: result.status, samaraRestoredExactly: restored, versionsBefore: before.versions.length, restoreError }, null, 2));
if (!restored) process.exit(1);
process.exit(result.status ?? 1);
