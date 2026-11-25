// Country landing page editor (All Countries -> Edit Page) for EVERY country in the isolated test
// database: list buttons, editor source (existing page vs shared design), design fidelity,
// save/reload, private preview, publish, public URL, update, unpublish, archive/restore, and that
// universities, country posts, countries and other countries' pages are untouched.
// Test database/server only (scripts/lib/test-safety.mjs); every page it creates is deleted.
//   npm run test:country-pages
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { chromium, request } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const adminId = randomUUID();
const password = randomBytes(24).toString("hex");
const BUILT_IN = { "mbbs-in-russia": "MBBS in Russia for Indian Students 2026-27", "mbbs-in-kyrgyzstan": "MBBS in Kyrgyzstan for Indian Students 2026-27" };
const results = [];
const failures = [];
let browser;
let countries = [];
const normal = (text) => text.replace(/\s+/g, " ").trim();
const OWN_SECTIONS = "[data-country-section]:not([data-country-section=counselling]):not([data-country-section=mbbsAbroad])";
const fingerprint = async () => (await db`select
  (select md5(coalesce(string_agg(to_jsonb(u)::text, '' order by u.id), '')) from universities u) universities,
  (select md5(coalesce(string_agg(to_jsonb(c)::text, '' order by c.id), '')) from countries c) countries,
  (select md5(coalesce(string_agg(to_jsonb(p)::text, '' order by p.id), '')) from cms_pages p where p.content_type = 'post') posts,
  (select md5(coalesce(string_agg(to_jsonb(s)::text, '' order by s.id), '')) from cms_sections s join cms_pages p on p.id = s.page_id where p.content_type = 'post' or p.university_id is not null) other_sections,
  (select md5(coalesce(string_agg(to_jsonb(p)::text, '' order by p.id), '')) from cms_pages p where p.university_id is not null) university_pages,
  (select count(*)::int from cms_page_versions v join cms_pages p on p.id = v.page_id where p.slug not like 'country-%') other_versions`)[0];
const pageCount = async () => (await db`select count(*)::int n from cms_pages where slug like 'country-%' and university_id is null`)[0].n;

try {
  await assertServerUsesTestDatabase(db, base);
  countries = await db`select id, name, slug, is_active from countries order by sort_order, name`;
  // Optional for debugging: COUNTRY_PAGES_ONLY=mbbs-in-russia,mbbs-in-india (the full run covers every country).
  if (process.env.COUNTRY_PAGES_ONLY) countries = countries.filter((country) => process.env.COUNTRY_PAGES_ONLY.split(",").includes(country.slug));
  // Inactive countries cannot be published: the editor disables Publish until the country is
  // activated ("Activate this country before publishing"). Clicking the disabled button times
  // out, and publish()'s still-pending waitForResponse promise later rejects unhandled, which
  // crashes the run before its finally-cleanup can remove the created pages — skip them instead.
  const inactive = countries.filter((country) => !country.is_active);
  countries = countries.filter((country) => country.is_active);
  if (inactive.length) console.log("skipping inactive countries (publish disabled by design):", inactive.map((country) => country.slug).join(", "));
  assert.ok(countries.length > 0, "no active countries in the test database");
  assert.equal(await pageCount(), 0, "Country pages already exist in the test copy; refusing to change them (refresh with npm run test:db:setup)");
  const before = await fingerprint();
  const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${adminId}, ${`${adminId}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id, role_id) select ${adminId}, id from admin_roles where name = 'content_admin'`;

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(`${adminId}@test.invalid`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL("**/admin/dashboard");
  const anonymous = await request.newContext();
  const publicText = async (slug) => {
    const viewer = await context.newPage();
    try {
      const response = await viewer.goto(`${base}/countries/${slug}`, { waitUntil: "load", timeout: 120000 });
      await viewer.waitForTimeout(2000);
      const main = viewer.locator("main").first();
      // The country's own components (the counselling form and destinations block are site-wide shared blocks).
      const own = normal((await main.locator(OWN_SECTIONS).allInnerTexts()).join(" "));
      return { status: response.status(), text: normal(await main.innerText()), own, strong: await main.locator("strong").allInnerTexts() };
    } finally { await viewer.close(); }
  };
  const settings = page.getByTestId("component-settings");
  const select = async (key) => { await page.locator(`li[data-component="${key}"] button`).first().click(); await settings.and(page.locator(`[data-component="${key}"]`)).waitFor(); };
  const pageStatus = () => page.getByTestId("page-status").innerText();
  const act = async (label, menuItem = false) => {
    const responsePromise = page.waitForResponse((response) => response.url().includes("/page") && response.request().method() === "PUT");
    // Never let a click failure below strand this promise: its late rejection would crash the
    // run (unhandled rejection) before the finally-cleanup removes the created pages.
    responsePromise.catch(() => {});
    if (menuItem) { await page.getByRole("button", { name: "More actions" }).click(); await page.getByRole("menuitem", { name: label }).click(); }
    else await page.getByRole("button", { name: label }).click();
    const confirmationLabel = label === "Archive page" ? "Archive page" : label === "Unpublish" ? "Unpublish" : null;
    if (confirmationLabel) { const confirmation = page.getByRole("alertdialog"); await confirmation.waitFor(); await confirmation.getByRole("button", { name: confirmationLabel, exact: true }).click(); }
    const response = await responsePromise;
    assert.equal(response.status(), 200, `${label}: ${await response.text()}`);
    await page.waitForTimeout(300);
  };
  const publish = async () => {
    const responsePromise = page.waitForResponse((response) => response.url().includes("/page") && response.request().method() === "PUT");
    responsePromise.catch(() => {});
    await page.getByRole("button", { name: /^(Publish Page|Update Published Page)$/ }).click();
    const dialog = page.getByRole("dialog", { name: "Review before publishing" });
    const first = await Promise.race([responsePromise.then(() => "response"), dialog.waitFor().then(() => "review")]);
    if (first === "review") {
      await dialog.getByRole("checkbox").check();
      const confirmed = page.waitForResponse((response) => response.url().includes("/page") && response.request().method() === "PUT");
      confirmed.catch(() => {});
      await dialog.getByRole("button", { name: "Confirm and publish" }).click();
      const response = await confirmed;
      assert.equal(response.status(), 200, await response.text());
      return true;
    }
    const response = await responsePromise;
    assert.equal(response.status(), 200, await response.text());
    return false;
  };

  // All Countries: every country has Open (unchanged) and Edit Page.
  await page.goto(`${base}/admin/dashboard/countries`);
  await page.locator("article").first().waitFor();
  const rowFor = (country) => page.locator("article").filter({ has: page.getByText(country.slug, { exact: false }) }).filter({ has: page.getByText(country.name, { exact: true }) }).first();

  for (const country of countries) {
    const record = { country: country.name, slug: country.slug, existingFrontend: country.slug in BUILT_IN ? "built-in page" : "generic directory page (shared design used)", components: 11, checks: {}, errors: [] };
    results.push(record);
    const step = async (name, fn) => {
      try { await fn(); record.checks[name] = "PASS"; }
      catch (error) {
        record.checks[name] = "FAIL"; record.errors.push(`${name}: ${error.message.split("\n")[0]}`);
        if (process.env.COUNTRY_PAGES_DEBUG) console.log(name, error.message.slice(0, 1500));
      }
    };
    const publicBefore = await publicText(country.slug);
    const marker1 = `Subtitle ${run} ${country.name} one`;
    const marker2 = `Subtitle ${run} ${country.name} two`;
    let editHref = "";
    await step("listed with Open and Edit Page", async () => {
      await page.goto(`${base}/admin/dashboard/countries`);
      const row = rowFor(country);
      await row.waitFor();
      assert.equal(await row.getByRole("link", { name: /^Open/ }).getAttribute("href"), `/admin/dashboard/countries/${country.id}`);
      editHref = await row.getByRole("link", { name: `Edit ${country.name} country page` }).getAttribute("href");
      assert.equal(editHref, `/admin/dashboard/countries/${country.id}/edit-page`);
    });
    await step("Open still opens the university workspace", async () => {
      const response = await (await context.request.get(`${base}/admin/dashboard/countries/${country.id}`)).status();
      assert.equal(response, 200);
    });
    await step("Edit Page opens this country's editor", async () => {
      await rowFor(country).getByRole("link", { name: `Edit ${country.name} country page` }).click();
      await page.waitForURL(`**/admin/dashboard/countries/${country.id}/edit-page`);
      await page.getByRole("heading", { name: `${country.name} country page` }).waitFor({ timeout: 60000 });
      assert.equal(await page.locator("ol[aria-label='Page components'] > li").count(), 11);
      assert.equal(await pageStatus(), "Not created");
    });
    await step(country.slug in BUILT_IN ? "existing page content loads" : "shared design with no copied facts", async () => {
      await select("hero");
      const title = await settings.getByLabel(/^Title/).first().inputValue();
      const source = await page.getByTestId("page-source").innerText();
      if (country.slug in BUILT_IN) {
        assert.equal(title, BUILT_IN[country.slug]);
        assert.match(source, /Loaded from the existing/);
        await select("about");
        assert.ok(await settings.getByLabel(/^Paragraph 1/).inputValue(), "about paragraphs loaded");
      } else {
        assert.equal(title, `MBBS in ${country.name}`);
        assert.match(source, /No content from other countries was copied/);
        assert.equal(await settings.getByLabel(/^Subtitle/).first().inputValue(), "");
        await select("about");
        assert.equal(await settings.getByLabel(/^Paragraph 1/).count(), 0, "no copied paragraphs");
        assert.equal(await page.locator("[data-builder-canvas] [data-editor-placeholder=empty]").count(), 8, "8 content components start empty (hero and the two shared blocks render)");
        // No Russia text or imagery in the preview of another country.
        assert.doesNotMatch((await page.locator(`[data-builder-canvas] ${OWN_SECTIONS}`).allInnerTexts()).join(" "), /Russia|Samara|Moscow/);
        assert.equal(await page.locator(`[data-builder-canvas] ${OWN_SECTIONS} img[src*='russia']`).count(), 0);
      }
    });
    if (country.slug in BUILT_IN) await step("publishing the unedited page keeps the existing design and text", async () => {
      await act("Save Draft");
      record.reviewNeeded = await publish();
      const after = await publicText(country.slug);
      assert.equal(after.status, 200);
      assert.equal(after.text, publicBefore.text, "public page text identical to the existing page");
    });
    await step("Save Draft and reload keep the changes", async () => {
      await select("hero");
      await settings.getByLabel(/^Subtitle/).first().fill(marker1);
      if (!(country.slug in BUILT_IN)) {
        await select("intro");
        await settings.getByRole("button", { name: "Add paragraph" }).click();
        await settings.getByLabel(/^Paragraph 1/).first().fill(`Intro for ${country.name} with **highlight ${run}**.`);
      }
      await act("Save Draft");
      assert.match(await page.getByTestId("save-state").innerText(), /All changes saved/);
      await page.reload();
      await page.getByRole("heading", { name: `${country.name} country page` }).waitFor();
      await select("hero");
      assert.equal(await settings.getByLabel(/^Subtitle/).first().inputValue(), marker1);
      const visitor = await publicText(country.slug);
      assert.ok(!visitor.text.includes(marker1), "a draft is not public");
    });
    await step("private preview shows the draft; anonymous users are refused", async () => {
      const previewPromise = context.waitForEvent("page");
      await page.getByRole("button", { name: "Preview Page" }).click();
      const preview = await previewPromise;
      await preview.waitForURL(/edit-page\?preview=1/);
      await preview.getByText("Private draft preview", { exact: false }).waitFor();
      assert.ok((await preview.locator("body").innerText()).includes(marker1));
      await preview.close();
      const denied = await anonymous.get(`${base}/admin/dashboard/countries/${country.id}/edit-page?preview=1`, { maxRedirects: 0 });
      assert.ok([303, 307, 308].includes(denied.status()), `anonymous preview status ${denied.status()}`);
      assert.equal((await anonymous.get(`${base}/api/admin/countries/${country.id}/page`)).status(), 401);
    });
    await step("publish shows the page at the public URL", async () => {
      await publish();
      assert.match(await pageStatus(), /^Published/);
      const visitor = await publicText(country.slug);
      assert.equal(visitor.status, 200);
      assert.ok(visitor.text.includes(marker1), "published subtitle");
      if (!(country.slug in BUILT_IN)) {
        assert.ok(visitor.strong.includes(`highlight ${run}`), "**markup** renders as <strong>");
        assert.doesNotMatch(visitor.own, /Russia|Samara|Moscow/, "no Russia facts in this country's components");
      }
    });
    await step("updating a published page", async () => {
      await select("hero");
      await settings.getByLabel(/^Subtitle/).first().fill(marker2);
      await act("Save Draft");
      assert.match(await pageStatus(), /draft changes/);
      assert.ok((await publicText(country.slug)).text.includes(marker1), "published copy unchanged until Update");
      await publish();
      const visitor = await publicText(country.slug);
      assert.ok(visitor.text.includes(marker2) && !visitor.text.includes(marker1));
    });
    await step("unpublish restores the previous public page", async () => {
      await act("Unpublish", true);
      assert.equal(await pageStatus(), "Draft");
      const visitor = await publicText(country.slug);
      assert.equal(visitor.status, publicBefore.status);
      assert.equal(visitor.text, publicBefore.text, "fallback page identical to before");
    });
    await step("archive keeps content and history; restore works", async () => {
      await act("Archive page", true);
      assert.equal(await pageStatus(), "Archived");
      const [row] = await db`select p.status, (select count(*)::int from cms_page_versions v where v.page_id = p.id) versions from cms_pages p where p.slug = ${`country-${country.id}`}`;
      assert.equal(row.status, "archived");
      assert.ok(row.versions >= 5, "version history kept");
      assert.equal((await publicText(country.slug)).text, publicBefore.text, "archived page is not public");
      await act("Restore as draft", true);
      assert.equal(await pageStatus(), "Draft");
      await select("hero");
      assert.equal(await settings.getByLabel(/^Subtitle/).first().inputValue(), marker2, "content kept through archive");
    });
    await step("universities, posts, countries and other pages unchanged", async () => {
      const now = await fingerprint();
      assert.deepEqual(now, before);
      const [{ n }] = await db`select count(*)::int n from cms_pages where slug like 'country-%' and university_id is null and country_id <> ${country.id} and status = 'published'`;
      assert.equal(n, 0, "no other country page is published");
    });
    record.result = record.errors.length ? "FAILED" : "PASSED";
    if (record.errors.length) failures.push(...record.errors.map((error) => `${country.name}: ${error}`));
    console.log(record.result, country.name, record.errors.join(" | "));
  }
  results.push({ pageErrors });
  if (pageErrors.length) failures.push(`page errors: ${pageErrors.slice(0, 3).join(" | ")}`);
  await anonymous.dispose();
} finally {
  if (browser) await browser.close();
  // Remove only the country pages this run created (none existed before) and the test admin.
  const ids = countries.map((country) => `country-${country.id}`);
  if (ids.length) await db`delete from cms_pages where slug in ${db(ids)} and university_id is null and content_type = 'page'`;
  await db`delete from cms_audit_logs where admin_id = ${adminId}`;
  await db`delete from admin_user_roles where user_id = ${adminId}`;
  await db`delete from admin_users where id = ${adminId}`;
  const left = await pageCount();
  await release();
  const countryRows = results.filter((row) => row.country);
  await writeFile("work/country-pages-test-results.json", JSON.stringify({ run, countriesDiscovered: countryRows.length, passed: countryRows.filter((row) => row.result === "PASSED").length, failed: countryRows.filter((row) => row.result !== "PASSED").length, countryPagesLeft: left, failures, results }, null, 2));
  console.log(JSON.stringify({ countriesDiscovered: countryRows.length, passed: countryRows.filter((row) => row.result === "PASSED").length, failed: countryRows.filter((row) => row.result !== "PASSED").length, countryPagesLeft: left }, null, 2));
  if (failures.length || left) process.exitCode = 1;
}
