// Regression test for the University Page Builder save failure reported on university
// ff4363a9-b6b1-4d0c-a313-040d7733bb5c ("Invalid university page" 400 on every save after an empty
// "Add detail" row). Runs against the isolated test database copy of that university, which is
// snapshotted first and restored exactly afterwards.   npm run test:builder-save
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const universityId = "ff4363a9-b6b1-4d0c-a313-040d7733bb5c";
const adminId = randomUUID();
const password = randomBytes(24).toString("hex");
const run = randomUUID().slice(0, 8);
const checks = [];
let browser;
let snapshot;
let restored = false;
const check = (name, fn) => { fn(); checks.push(name); console.log("PASS", name); };
const state = async () => (await db`select
  (select to_jsonb(u) from universities u where u.id = ${universityId}) university,
  (select to_jsonb(p) from cms_pages p where p.university_id = ${universityId}) page,
  (select coalesce(jsonb_agg(to_jsonb(s) order by s.sort_order, s.id), '[]'::jsonb) from cms_sections s join cms_pages p on p.id = s.page_id where p.university_id = ${universityId}) sections,
  (select coalesce(jsonb_agg(to_jsonb(seo)), '[]'::jsonb) from cms_seo seo join cms_pages p on p.id = seo.page_id where p.university_id = ${universityId}) seo,
  (select coalesce(jsonb_agg(to_jsonb(v) order by v.version_number), '[]'::jsonb) from cms_page_versions v join cms_pages p on p.id = v.page_id where p.university_id = ${universityId}) versions,
  (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from cms_page_redirects r join cms_pages p on p.id = r.page_id where p.university_id = ${universityId}) redirects`)[0];

try {
  await assertServerUsesTestDatabase(db, base);
  snapshot = await state();
  assert.ok(snapshot.university && snapshot.page, "Run npm run test:db:setup so the test copy contains the affected university");
  const pagePath = `/api/admin/universities/${universityId}/page`;
  const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${adminId}, ${`${adminId}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id, role_id) select ${adminId}, id from admin_roles where name = 'content_admin'`;
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", (dialog) => void dialog.accept());
  const puts = [];
  page.on("response", (response) => { if (response.request().method() === "PUT" && response.url().endsWith(pagePath)) puts.push(response.status()); });
  const putsDuring = async (fn, settleMs = 2500) => { const start = puts.length; await fn(); await page.waitForTimeout(settleMs); return puts.slice(start); };

  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(`${adminId}@test.invalid`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL("**/admin/dashboard");

  // 1. Original failure, at the API: an empty item title is still rejected (strict validation kept),
  //    now with a field-level message instead of the bare "Invalid university page".
  const loaded = (await (await context.request.get(base + pagePath)).json()).data;
  const accreditation = loaded.sections.find((section) => section.type === "accreditation");
  const invalid = await context.request.put(base + pagePath, {
    headers: { origin: base },
    data: { status: "draft", expectedVersion: loaded.version, university: { name: loaded.university.name, slug: loaded.university.slug, description: loaded.university.description ?? "", featuredImage: loaded.university.featuredImage ?? "", logo: "", city: loaded.university.city ?? "", establishedYear: null, website: "" }, seo: loaded.seo,
      sections: loaded.sections.map((section) => section.id === accreditation.id ? { ...section, data: { items: [{ title: "", description: "" }] } } : section) },
  });
  const invalidBody = await invalid.json();
  check("the server still rejects an empty item title, now with a readable field message", () => {
    assert.equal(invalid.status(), 400);
    assert.deepEqual(invalidBody.error.fieldErrors, ["Accreditation › item 1 › Title is required"]);
    assert.equal(invalidBody.error.message, "Please fix this field before saving.");
  });

  // 2. The affected university loads and shows its existing content.
  const builderUrl = `${base}/admin/dashboard/universities/${universityId}/builder`;
  const response = await page.goto(builderUrl);
  await page.getByText("Page components", { exact: true }).waitFor();
  // Builder layout: components are listed on the left; selecting one shows its settings panel.
  const cards = page.locator("ol[aria-label='Page components'] > li");
  const card = async (name) => { await page.locator(`li[data-component-name="${name}"]`).first().locator("button").first().click(); return page.getByTestId("component-settings"); };
  const details = () => page.getByRole("button", { name: "University details" }).click();
  check("the affected university's builder loads with its existing content (no 404)", () => {
    assert.equal(response.status(), 200);
  });
  assert.equal(await page.getByLabel("University Name *").inputValue(), snapshot.university.name);
  assert.equal(await page.getByLabel("City").inputValue(), snapshot.university.city);
  assert.equal(await cards.count(), snapshot.sections.length);

  // 3. The user's flow: an empty "Add detail" row plus a real edit now saves in one request.
  const heroTitle = `Graphic Era Hill University ${run}`;
  await (await card("Accreditation")).getByRole("button", { name: "Add detail" }).click();
  await (await card("Hero")).getByLabel(/^Hero title/).fill(heroTitle);
  const firstSave = await putsDuring(() => page.getByRole("button", { name: "Save Draft" }).click());
  await page.getByText("Draft saved. Your preview is updated.").waitFor();
  const accreditationRowsAfterSave = await (await card("Accreditation")).getByLabel(/^Title/).count();
  await page.reload();
  await page.getByText("Page components", { exact: true }).waitFor();
  const reloadedTitle = await (await card("Hero")).getByLabel(/^Hero title/).inputValue();
  const versionsAfterSave = (await state()).versions.length;
  check("an untouched empty row no longer blocks saving; the draft saves in exactly one request and reloads", () => {
    assert.deepEqual(firstSave, [200], "exactly one successful PUT");
    assert.equal(accreditationRowsAfterSave, 0, "the empty placeholder row was not saved");
    assert.equal(reloadedTitle, heroTitle, "edit persists after reload");
    assert.equal(versionsAfterSave, snapshot.versions.length + 1);
  });

  // 4. A partly filled row is reported in the editor without sending a request; nothing is lost.
  await (await card("Accreditation")).getByRole("button", { name: "Add detail" }).click();
  await (await card("Accreditation")).getByLabel(/^Description/).fill(`Recognition details ${run}`);
  const blocked = await putsDuring(() => page.getByRole("button", { name: "Save Draft" }).click(), 1200);
  const blockedErrors = await page.getByTestId("save-errors").innerText();
  const keptDescription = await (await card("Accreditation")).getByLabel(/^Description/).inputValue();
  check("a missing required title is explained in the editor, no request is sent, and the content stays", () => {
    assert.deepEqual(blocked, []);
    assert.match(blockedErrors, /Accreditation › item 1 › Title is required/);
    assert.equal(keptDescription, `Recognition details ${run}`);
  });
  await (await card("Accreditation")).getByLabel(/^Title/).fill(`WHO listed ${run}`);
  assert.deepEqual(await putsDuring(() => page.getByRole("button", { name: "Save Draft" }).click()), [200]);

  // 5. A server-side rejection is shown once, never retried, and the typed value stays.
  await details();
  await page.getByLabel("Official Website").fill("http://insecure.example");
  const rejected = await putsDuring(() => page.getByRole("button", { name: "Save Draft" }).click(), 4000);
  const serverErrors = await page.getByTestId("save-errors").innerText();
  check("a rejected save is sent once, explained per field and not retried; unsaved content remains", () => {
    assert.deepEqual(rejected, [400], "one request, no automatic retries");
    assert.match(serverErrors, /University details › Website › Use an HTTPS website URL/);
  });
  assert.equal(await page.getByLabel("Official Website").inputValue(), "http://insecure.example");
  await page.getByLabel("Official Website").fill("");

  // 6. Rapid double-click sends a single save.
  await (await card("Hero")).getByLabel(/^Hero title/).fill(`${heroTitle} v2`);
  const doubleClick = await putsDuring(() => page.getByRole("button", { name: "Save Draft" }).dblclick());
  check("double-clicking Save sends exactly one request", () => assert.deepEqual(doubleClick, [200]));

  // 7. Full-screen preview of the saved draft, then publish and the public page.
  const previewPromise = context.waitForEvent("page");
  await page.getByRole("button", { name: "Preview Page" }).click();
  const preview = await previewPromise;
  await preview.waitForURL(/builder\?preview=1/);
  await preview.getByText("Private draft preview", { exact: false }).waitFor();
  const previewHasTitle = await preview.getByText(`${heroTitle} v2`).count();
  await preview.close();
  const publish = await putsDuring(async () => {
    await page.getByRole("button", { name: "Publish Page" }).click();
    await page.getByText("University page published.", { exact: false }).waitFor();
  });
  const [{ slug: countrySlug }] = await db`select slug from countries where id = ${snapshot.university.country_id}`;
  const publicPage = await context.request.get(`${base}/mbbs-abroad/${countrySlug}/${snapshot.university.slug}`);
  check("the full-screen preview shows the saved draft and publishing succeeds", () => {
    assert.ok(previewHasTitle >= 1);
    assert.deepEqual(publish, [200]);
    assert.equal(publicPage.status(), 200);
  });
  assert.deepEqual(errors, [], `Browser errors: ${errors.join(" | ")}`);
} finally {
  if (browser) await browser.close();
  try {
    if (snapshot) {
      await db.begin(async (tx) => {
        await tx`update universities u set name = r.name, slug = r.slug, country = r.country, country_id = r.country_id, description = r.description, featured_image = r.featured_image, logo = r.logo, established_year = r.established_year, university_type = r.university_type, city = r.city, website = r.website, tuition_fee = r.tuition_fee, published = r.published, sort_order = r.sort_order, seo_title = r.seo_title, seo_description = r.seo_description, created_at = r.created_at, updated_at = r.updated_at from jsonb_populate_record(null::universities, ${tx.json(snapshot.university)}) r where u.id = r.id`;
        await tx`update cms_pages p set title = r.title, slug = r.slug, description = r.description, status = r.status, created_by = r.created_by, updated_by = r.updated_by, published_at = r.published_at, created_at = r.created_at, updated_at = r.updated_at, country_id = r.country_id, featured_image = r.featured_image, content_type = r.content_type, university_id = r.university_id from jsonb_populate_record(null::cms_pages, ${tx.json(snapshot.page)}) r where p.id = r.id`;
        await tx`delete from cms_sections where page_id = ${snapshot.page.id}`;
        if (snapshot.sections.length) await tx`insert into cms_sections select * from jsonb_populate_recordset(null::cms_sections, ${tx.json(snapshot.sections)})`;
        await tx`delete from cms_seo where page_id = ${snapshot.page.id}`;
        if (snapshot.seo.length) await tx`insert into cms_seo select * from jsonb_populate_recordset(null::cms_seo, ${tx.json(snapshot.seo)})`;
        await tx`delete from cms_page_redirects where page_id = ${snapshot.page.id}`;
        if (snapshot.redirects.length) await tx`insert into cms_page_redirects select * from jsonb_populate_recordset(null::cms_page_redirects, ${tx.json(snapshot.redirects)})`;
        await tx`delete from cms_page_versions where page_id = ${snapshot.page.id}`;
        if (snapshot.versions.length) await tx`insert into cms_page_versions select * from jsonb_populate_recordset(null::cms_page_versions, ${tx.json(snapshot.versions)})`;
      });
      restored = JSON.stringify(await state()) === JSON.stringify(snapshot);
    }
  } finally {
    await db`delete from cms_audit_logs where admin_id = ${adminId}`;
    await db`delete from admin_user_roles where user_id = ${adminId}`;
    await db`delete from admin_users where id = ${adminId}`;
    await release();
  }
  await writeFile("work/builder-save-regression-results.json", JSON.stringify({ universityId, checks, restoredExactly: restored }, null, 2));
  console.log(JSON.stringify({ universityId, passed: checks.length, restoredExactly: restored }, null, 2));
  assert.ok(!snapshot || restored, "The test copy of the university must be restored exactly");
}
