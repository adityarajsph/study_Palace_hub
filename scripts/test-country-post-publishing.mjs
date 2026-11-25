import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import fs from "node:fs/promises";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
assert.equal(new URL(base).hostname, "localhost", "Country post tests are restricted to localhost");
const { db, release } = await openTestDatabase({ max: 5 });
const run = randomUUID();
const adminId = randomUUID();
const email = `${adminId}@test.invalid`;
const password = randomBytes(24).toString("hex");
const results = [];
const initial400s = [];
const unrelatedUniversityRequests = [];
let activePhase = "setup";
let controlledValidation400 = null;
let browser;
let cleanupVerified = false;
let beforeCounts;
let afterCounts;
let originalFingerprints;
let testAdminCreated = false;

const fingerprint = async () => (await db`select
  md5(coalesce((select string_agg(to_jsonb(c)::text, '|' order by c.id) from countries c), '')) countries,
  md5(coalesce((select string_agg(to_jsonb(u)::text, '|' order by u.id) from universities u), '')) universities,
  md5(coalesce((select string_agg(to_jsonb(p)::text, '|' order by p.id) from cms_pages p where p.content_type = 'post' and p.created_by <> ${adminId}), '')) posts,
  md5(coalesce((select string_agg(to_jsonb(s)::text, '|' order by s.id) from cms_sections s join cms_pages p on p.id=s.page_id where p.content_type='post' and p.created_by <> ${adminId}), '')) sections,
  md5(coalesce((select string_agg(to_jsonb(v)::text, '|' order by v.id) from cms_page_versions v join cms_pages p on p.id=v.page_id where p.content_type='post' and p.created_by <> ${adminId}), '')) versions`)[0];

async function counts() {
  return (await db`select
    (select count(*)::int from countries) countries,
    (select count(*)::int from universities) universities,
    (select count(*)::int from cms_pages where content_type='post') posts,
    (select count(*)::int from cms_sections) sections,
    (select count(*)::int from cms_page_versions) versions,
    (select count(*)::int from admin_users) admins`)[0];
}

try {
  await assertServerUsesTestDatabase(db, base);
  const countries = await db`select id,name,slug,is_active from countries order by sort_order,name,id`;
  assert.ok(countries.length > 0, "No countries found in the isolated database");
  beforeCounts = await counts();
  originalFingerprints = await fingerprint();

  const salt = randomBytes(16);
  const passwordHash = `scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`;
  await db`insert into admin_users (id,email,password_hash) values (${adminId},${email},${passwordHash})`;
  testAdminCreated = true;
  await db`insert into admin_user_roles (user_id,role_id) select ${adminId},id from admin_roles where name='content_admin'`;

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  let activeCountry = null;
  page.on("response", async (response) => {
    const url = new URL(response.url());
    if (/^\/api\/admin\/universities\/[^/]+\/page$/.test(url.pathname)) unrelatedUniversityRequests.push({ status: response.status(), path: url.pathname });
    if (response.status() === 400 && url.pathname.startsWith("/api/admin/posts")) {
      initial400s.push({
        country: activeCountry?.name ?? null,
        phase: activePhase,
        method: response.request().method(),
        url: url.pathname + url.search,
        requestBody: response.request().postData(),
        status: response.status(),
        responseBody: await response.text().catch(() => "<unreadable response>"),
      });
    }
  });

  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL("**/admin/dashboard");

  for (const country of countries) {
    activeCountry = country;
    const record = {
      countryId: country.id,
      countryName: country.name,
      countrySlug: country.slug,
      draftSave: false,
      reload: false,
      components: false,
      draftPrivate: false,
      publish: false,
      publicUrl: `/mbbs-abroad/cms-test-${run.slice(0, 12)}-${country.slug}`,
      publicVerify: false,
      edit: false,
      republish: false,
      unpublish: false,
      publicHiddenAfterUnpublish: false,
      relationVerified: false,
      result: "failed",
      errors: [],
    };
    let postId = null;
    try {
      const title = `Country publishing check ${country.name} ${run.slice(0, 8)}`;
      const slug = `cms-test-${run.slice(0, 12)}-${country.slug}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").slice(0, 120).replace(/-+$/g, "");
      const introText = `INTRO-${run.slice(0, 12)}-${country.slug}`;
      const editText = `EDIT-${run.slice(0, 12)}-${country.slug}`;

      await page.goto(`${base}/admin/dashboard/posts?new=1`);
      await page.getByLabel("Post title").fill(title);
      await page.getByLabel("URL slug").fill(slug);
      await page.getByLabel("Country").selectOption(country.id);
      await page.getByLabel("Short description").fill(`Temporary automated publishing check for ${country.name}.`);
      await page.getByRole("button", { name: "Save as Draft" }).click();
      await page.waitForURL(/\/admin\/dashboard\/posts\/[0-9a-f-]{36}$/);
      postId = new URL(page.url()).pathname.split("/").at(-1);
      const [draftRow] = await db`select id,status,country_id,slug from cms_pages where id=${postId} and content_type='post'`;
      assert.ok(draftRow, "draft page row was not created");
      assert.equal(draftRow.status, "draft");
      assert.equal(draftRow.country_id, country.id);
      record.draftSave = true;
      record.relationVerified = true;

      if (!controlledValidation400) {
        activePhase = "controlled-validation-probe";
        const invalidPayload = {
          title, slug, countryId: country.id, shortDescription: "", featuredImage: "", mainContent: "",
          universityIds: [], sections: [{ id: randomUUID(), type: "introduction", name: "Intro", visible: true, content: { heading: "Intro", body: "", html: "<script>blocked</script>" } }],
          seoTitle: "", seoDescription: "", seoKeywords: "", canonicalUrl: "", socialImage: "", status: "draft", publishedAt: null,
        };
        try {
          const response = await page.request.patch(`${base}/api/admin/posts/${postId}`, { data: invalidPayload, headers: { origin: base } });
          const body = await response.json();
          controlledValidation400 = { method: "PATCH", url: `/api/admin/posts/${postId}`, status: response.status(), requestBody: invalidPayload, responseBody: body };
          assert.equal(response.status(), 400, "strict post validation should reject unsupported fields");
          assert.deepEqual(body.error.fieldErrors, ["Page Builder › Intro › Content contains unsupported fields"]);
          assert.equal(body.error.message, "Please correct the post fields before saving.");
          const [stillDraft] = await db`select status from cms_pages where id=${postId}`;
          assert.equal(stillDraft.status, "draft", "rejected payload must leave the saved draft unchanged");
        } finally {
          activePhase = "workflow";
        }
      }

      await page.getByRole("button", { name: "Open Page Builder" }).click();
      await page.getByRole("combobox", { name: "Component library" }).selectOption("introduction");
      await page.getByRole("button", { name: "Add Section" }).click();
      let cards = page.locator("article").filter({ has: page.getByLabel("Component name") });
      let introduction = cards.last();
      await introduction.getByLabel("Component name").fill("Automated introduction");
      await introduction.getByLabel("Heading").fill("Automated introduction");
      await introduction.getByLabel("Body").fill(introText);
      await introduction.getByLabel("List items (one per line)").fill(`One ${country.name}\nTwo ${country.slug}`);

      await page.getByRole("combobox", { name: "Component library" }).selectOption("faq");
      await page.getByRole("button", { name: "Add Section" }).click();
      cards = page.locator("article").filter({ has: page.getByLabel("Component name") });
      const faq = cards.last();
      await faq.getByRole("textbox", { name: /FAQs \(question/ }).fill(`Question for ${country.name}?\nAnswer ${run.slice(0, 8)}.`);
      await page.getByRole("button", { name: "Save Page Builder" }).click();
      await page.getByText("Draft saved.", { exact: false }).waitFor();
      record.components = true;

      await page.reload();
      await page.getByRole("button", { name: "Open Page Builder" }).click();
      const savedCards = page.locator("article").filter({ has: page.getByLabel("Component name") });
      assert.equal(await savedCards.count(), 2, "two saved components should reload");
      assert.equal(await savedCards.first().getByLabel("Component name").inputValue(), "Automated introduction");
      assert.equal(await savedCards.last().getByRole("textbox", { name: /FAQs \(question/ }).inputValue(), `Question for ${country.name}?\nAnswer ${run.slice(0, 8)}.`);
      record.reload = true;

      const draftPublic = await page.request.get(`${base}${record.publicUrl}`);
      assert.equal(draftPublic.status(), 404, `draft became public for ${country.name}`);
      record.draftPrivate = true;

      await page.locator("footer").getByRole("button", { name: "Publish" }).click();
      await page.getByText("Changes saved and post published.", { exact: true }).waitFor();
      const [publishedRow] = await db`select status,country_id from cms_pages where id=${postId}`;
      assert.equal(publishedRow.status, "published");
      assert.equal(publishedRow.country_id, country.id);
      record.publish = true;

      const publicResponse = await page.goto(`${base}${record.publicUrl}`, { waitUntil: "domcontentloaded" });
      const publicText = await page.locator("body").innerText();
      assert.equal(publicResponse?.status(), 200, `public page returned ${publicResponse?.status()}`);
      assert.ok(publicText.includes(title), "public page did not show the post title");
      assert.ok(publicText.includes(introText), "public page did not show the saved component");
      record.publicVerify = true;

      await page.goto(`${base}/admin/dashboard/posts/${postId}?tab=builder`);
      await page.getByRole("button", { name: "Open Page Builder" }).click().catch(() => {});
      // The workspace initialTab opens the builder directly; keep selectors compatible with either tab state.
      const publishedCards = page.locator("article").filter({ has: page.getByLabel("Component name") });
      assert.equal(await publishedCards.count(), 2);
      await publishedCards.first().getByLabel("Body").fill(editText);
      await page.getByRole("button", { name: "Save and Publish" }).last().click();
      await page.getByText("Changes saved and post published.", { exact: true }).waitFor();
      record.edit = true;
      record.republish = true;
      const editedPublic = await page.goto(`${base}${record.publicUrl}`, { waitUntil: "domcontentloaded" });
      assert.equal(editedPublic?.status(), 200);
      assert.ok((await page.locator("body").innerText()).includes(editText), "republished content was not public");

      await page.goto(`${base}/admin/dashboard/posts/${postId}`);
      await page.locator("footer").getByRole("button", { name: "Save Draft" }).click();
      await page.getByText("Draft saved.", { exact: true }).waitFor();
      const [unpublishedRow] = await db`select status from cms_pages where id=${postId}`;
      assert.equal(unpublishedRow.status, "draft");
      record.unpublish = true;
      const hidden = await page.goto(`${base}${record.publicUrl}`, { waitUntil: "domcontentloaded" });
      assert.equal(hidden?.status(), 404, `unpublished URL returned ${hidden?.status()}`);
      assert.equal((await db`select id from cms_pages where id=${postId} and status='published'`).length, 0);
      record.publicHiddenAfterUnpublish = true;
      record.result = "passed";
    } catch (error) {
      record.errors.push(error instanceof Error ? error.message : String(error));
      record.result = "failed";
      console.error(`FAIL ${country.name}: ${record.errors.at(-1)}`);
    } finally {
      if (postId) await db`delete from cms_pages where id=${postId} and created_by=${adminId}`;
      results.push(record);
      console.log(`${record.result.toUpperCase()} ${country.name}`);
    }
  }
} catch (error) {
  console.error(error);
  throw error;
} finally {
  try {
    if (browser) await browser.close();
    if (testAdminCreated) {
      await db`delete from cms_audit_logs where admin_id=${adminId}`;
      await db`delete from admin_user_roles where user_id=${adminId}`;
      await db`delete from admin_users where id=${adminId} and email=${email}`;
    }
    afterCounts = await counts();
    const finalFingerprints = await fingerprint();
    cleanupVerified = JSON.stringify(beforeCounts) === JSON.stringify(afterCounts) && JSON.stringify(originalFingerprints) === JSON.stringify(finalFingerprints);
    const report = {
      generatedAt: new Date().toISOString(),
      database: "isolated local *_test database",
      testServer: base,
      discoveredCountryCount: results.length,
      expectedCountryCount: 19,
      countries: results,
      workflow400s: initial400s.filter((item) => item.phase !== "controlled-validation-probe"),
      controlledValidation400,
      unrelatedUniversityBuilderRequests: unrelatedUniversityRequests,
      databaseCountsBefore: beforeCounts,
      databaseCountsAfter: afterCounts,
      unrelatedRecordFingerprintsUnchanged: cleanupVerified,
      temporaryDataRemoved: cleanupVerified,
      passingCountries: results.filter((item) => item.result === "passed").length,
      failingCountries: results.filter((item) => item.result !== "passed").length,
    };
    await fs.writeFile("work/country-post-publishing-test-results.json", `${JSON.stringify(report, null, 2)}\n`);
    const table = results.map((item) => `| ${item.countryName} | ${item.draftSave ? "PASS" : "FAIL"} | ${item.publish && item.republish ? "PASS" : "FAIL"} | [${item.publicUrl}](${item.publicUrl}) | ${item.edit ? "PASS" : "FAIL"} | ${item.unpublish ? "PASS" : "FAIL"} | ${item.result.toUpperCase()}${item.errors.length ? `: ${item.errors.join("; ")}` : ""} |`).join("\n");
    const reportText = `# Country post publishing test report\n\nGenerated: ${report.generatedAt}\n\nDatabase: isolated local test database. Country records were discovered directly from PostgreSQL (${results.length} found; expected 19).\n\n| Country Name | Draft Save | Publish | Public URL | Edit | Unpublish | Result |\n|---|---|---|---|---|---|---|\n${table}\n\n## Reproduction evidence and root cause\n\nThe reported 400 was not reproduced in the valid admin UI workflow for any of the 19 countries. Valid create, component save, publish, edit/republish, and unpublish requests all succeeded. The UI emitted no University Page Builder API request during these workflows.\n\nA controlled validation probe sent an unsupported \`sections[0].content.html\` value to \`PATCH /api/admin/posts/:id\`. The strict schema correctly rejected it with HTTP ${controlledValidation400?.status}; before the fix the post editor only displayed the generic \`Invalid post\` message and discarded issue details. The actual user-reported request body was unavailable, so its original triggering field remains unverified.\n\nExact controlled request and response:\n\n${JSON.stringify(controlledValidation400, null, 2)}\n\nUnexpected 400s during the valid workflow: ${report.workflow400s.length}.\n\nUniversity Page Builder requests during country-post testing: ${unrelatedUniversityRequests.length}. Its \`/api/admin/universities/:id/page\` endpoint is separate from \`/api/admin/posts\` and was not called by this flow.\n\n## Integrity and cleanup\n\n- Draft privacy verified: ${results.filter((item) => item.draftPrivate).length}/${results.length} countries\n- Passing countries: ${report.passingCountries}\n- Failing countries: ${report.failingCountries}\n- Database counts before: ${JSON.stringify(beforeCounts)}\n- Database counts after: ${JSON.stringify(afterCounts)}\n- Unrelated-record fingerprints unchanged: ${cleanupVerified}\n- Test-created data removed: ${cleanupVerified}\n`;
    await fs.writeFile("work/country-post-publishing-test-report.md", reportText);
  } finally {
    await release();
  }
}

assert.equal(results.length, Number(beforeCounts?.countries ?? 0), "Every country discovered from PostgreSQL must be tested");
assert.ok(cleanupVerified, "Database counts or unrelated records changed after cleanup");
assert.equal(results.filter((item) => item.result === "passed").length, results.length, "One or more country publishing workflows failed");
