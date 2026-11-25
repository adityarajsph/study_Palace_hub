// Removes fixtures left in the TEST database by a test run that was killed before its own
// `finally` cleanup could run.   npm run test:db:cleanup
// Only rows that match test-fixture patterns are deleted; seeded copies of real admins,
// universities, pages and templates are never touched. Waits for the test lock, so it never
// runs while a test is in progress.
import { unlink } from "node:fs/promises";
import { TEST_ADMIN_EMAIL, assertTestAdmins, openTestDatabase } from "./lib/test-safety.mjs";

const FIXTURE_UNIVERSITY = /^(test-[0-9a-f-]{36}-[01]|e2e-university-[0-9a-f-]{36}|zz-test-probe-[0-9a-f-]{36})$/;
const { db, release } = await openTestDatabase();
try {
  const admins = (await db`select id, email from admin_users where email like '%@test.invalid'`).filter((row) => TEST_ADMIN_EMAIL.test(row.email));
  assertTestAdmins(admins);
  const adminIds = admins.map((row) => row.id);
  const universities = (await db`select id, slug from universities where slug like 'test-%' or slug like 'e2e-university-%' or slug like 'zz-test-probe-%'`).filter((row) => FIXTURE_UNIVERSITY.test(row.slug));
  const countries = (await db`select id, slug from countries where slug like 'zz-test-probe-%'`).filter((row) => FIXTURE_UNIVERSITY.test(row.slug));
  const media = adminIds.length ? await db`select id, file_url from cms_media where uploaded_by in ${db(adminIds)}` : [];
  await db.begin(async (tx) => {
    if (universities.length) await tx`delete from universities where id in ${tx(universities.map((row) => row.id))}`;
    if (countries.length) await tx`delete from countries where id in ${tx(countries.map((row) => row.id))}`;
    if (adminIds.length) {
      await tx`delete from cms_component_templates where created_by in ${tx(adminIds)}`;
      await tx`delete from cms_media where uploaded_by in ${tx(adminIds)}`;
      await tx`delete from cms_audit_logs where admin_id in ${tx(adminIds)}`;
      await tx`delete from admin_user_roles where user_id in ${tx(adminIds)}`;
      await tx`delete from admin_users where id in ${tx(adminIds)}`;
    }
  });
  for (const row of media) {
    if (/^\/uploads\/cms\/[0-9a-f-]{36}\.png$/.test(row.file_url)) await unlink(`public${row.file_url}`).catch((error) => { if (error.code !== "ENOENT") throw error; });
  }
  console.log(JSON.stringify({ removed: { admins: adminIds.length, universities: universities.map((row) => row.slug), probeCountries: countries.length, media: media.length } }, null, 2));
} finally {
  await release();
}
