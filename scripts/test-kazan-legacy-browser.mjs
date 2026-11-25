import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { chromium, request } from "playwright";

const base = testServerUrl();
assert.equal(new URL(base).hostname, "localhost", "Browser tests are restricted to localhost");
const slug = "kazan-federal-university";
const expectedCountryId = "256a1565-40a2-4840-95ab-0dc4a4d3d16e";
// Guarded connection to the isolated *_test database; holds the run-wide test lock.
const { db, release: releaseTestDatabase } = await openTestDatabase();
const userId = randomUUID();
const email = `${userId}@test.invalid`;
const password = randomBytes(24).toString("hex");
let browser;
let target;
let beforeCounts;
let afterCounts;
let beforeUniversities;
let pageCreated = false;
let existingDraft = null;
/** Set when the test copy of Kazan was published and had to be made private first (undone in finally). */
let prepared = null;
const errors = [];
const counts = async () => (await db`select
  (select count(*)::int from countries) countries,
  (select count(*)::int from universities) universities,
  (select count(*)::int from cms_pages) pages,
  (select count(*)::int from cms_sections) sections,
  (select count(*)::int from cms_page_versions) versions,
  (select count(*)::int from cms_media) media,
  (select count(*)::int from admin_users) admins`)[0];
const publicFingerprint = async (page, url) => {
  const response = await page.goto(url, { waitUntil: "domcontentloaded" });
  return {
    status: response?.status() ?? 0,
    signature: await page.locator("body").evaluate((body) => {
      const content = body.querySelector("main") ?? body;
      return JSON.stringify({
      text: content.innerText.replace(/\s+/g, " ").trim(),
      links: [...content.querySelectorAll("a")].map((item) => [item.innerText.trim(), item.getAttribute("href")]),
      images: [...content.querySelectorAll("img")].map((item) => [item.getAttribute("src"), item.getAttribute("alt")]),
      });
    }),
  };
};

try {
  // Abort before any mutation unless the server under test reads the test database.
  await assertServerUsesTestDatabase(db, base);
  beforeCounts = await counts();
  [target] = await db`select u.id,u.name,u.slug,u.country_id,u.published,u.description,u.featured_image,c.slug country_slug from universities u join countries c on c.id=u.country_id where u.slug=${slug}`;
  assert.ok(target, "Kazan university record must exist");
  assert.equal(target.country_id, expectedCountryId, "Kazan must remain associated with Russia");
  assert.equal(target.published, true, "The existing public university record must remain published");
  const [publishedPage] = await db`select p.id, p.status, p.published_at, (select coalesce(max(v.version_number), 0)::int from cms_page_versions v where v.page_id = p.id) max_version from cms_pages p where p.university_id=${target.id} and p.content_type='page' and p.status='published'`;
  if (publishedPage) {
    // The test database copies development, where Kazan may already be published. Make the TEST copy
    // private as the Unpublish action does; the published state is restored in finally.
    prepared = publishedPage;
    await db.begin(async (tx) => {
      const [latest] = await tx`select snapshot from cms_page_versions where page_id=${publishedPage.id} order by version_number desc limit 1`;
      await tx`update cms_pages set status='draft', published_at=null where id=${publishedPage.id}`;
      await tx`insert into cms_page_versions (page_id, version_number, snapshot) values (${publishedPage.id}, ${publishedPage.max_version + 1}, ${tx.json({ ...latest.snapshot, status: "draft" })})`;
    });
  }
  const existing = await db`select id,status,(select count(*)::int from cms_page_versions v where v.page_id=cms_pages.id) versions from cms_pages where university_id=${target.id} and content_type='page'`;
  if (existing.length) {
    assert.equal(existing[0].status, "draft", "Stop rather than alter a published Kazan page");
    const [latest] = await db`select snapshot from cms_page_versions where page_id=${existing[0].id} order by version_number desc limit 1`;
    assert.equal(latest?.snapshot?.contentSource, "inherited-legacy", "Stop rather than alter a non-test or manually authored draft");
    existingDraft = existing[0];
  }
  beforeUniversities = JSON.stringify(await db`select id,name,slug,country_id,description,featured_image,logo,city,established_year,website,published,seo_title,seo_description from universities where id<>${target.id} order by id`);

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push({ tab: "builder", error: error.message }));
  const publicUrl = `${base}/universities/${slug}`;
  const publicBefore = await publicFingerprint(page, publicUrl);
  assert.equal(publicBefore.status, 200, "Legacy Kazan public route must render before CMS draft creation");
  const publicText = JSON.parse(publicBefore.signature).text;
  for (const marker of ["University Overview", "Why Choose Us", "Eligibility Criteria", "Admission Process", "Frequently Asked Questions"]) {
    assert.ok(publicText.includes(marker), `Public Kazan source page is missing ${marker}`);
  }
  // The sample university's own components (accreditation, fees, faculty …) and placeholder testimonials are not shown.
  for (const sample of ["WFME", "4,50,000", "What Our Students Say", "Samara", "1919"]) {
    assert.ok(!publicText.includes(sample), `Public Kazan source page still shows sample content: ${sample}`);
  }

  const salt = randomBytes(16);
  const passwordHash = `scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`;
  await db`insert into admin_users (id,email,password_hash) values (${userId},${email},${passwordHash})`;
  await db`insert into admin_user_roles (user_id,role_id) select ${userId},id from admin_roles where name='content_admin'`;
  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL("**/admin/dashboard");
  await page.goto(`${base}/admin/dashboard/countries`);
  const russia = page.locator("article").filter({ has: page.getByText("Russia", { exact: true }) });
  await russia.getByRole("link", { name: "Open" }).click();
  const kazan = page.locator("article").filter({ has: page.getByRole("heading", { name: target.name, exact: true }) });
  await kazan.getByRole("link", { name: "Edit page" }).click();
  await page.waitForURL(`**/admin/dashboard/universities/${target.id}/builder`);
  await page.getByTestId("save-state").waitFor();
  await page.getByText("Page components", { exact: true }).waitFor();
  const expected = ["Hero", "Overview", "Accreditation", "FMGE Classes", "Why Choose Us", "Eligibility", "MBBS Duration", "Admission Process", "Documents", "Benefits", "Fee Structure", "Faculty", "Hostel & Facilities", "Events", "Free Counselling", "Student Testimonials", "FAQ"];
  // Builder layout: components are listed on the left; selecting one shows its settings panel.
  const cards = page.locator("ol[aria-label='Page components'] > li");
  const settingsFor = async (name) => { const row = page.locator(`li[data-component-name="${name}"]`).first(); const id = await row.getAttribute("data-section-id"); await row.locator("button").first().click(); const panel = page.getByTestId("component-settings"); await panel.and(page.locator(`[data-section-id="${id}"]`)).waitFor(); return panel; };
  await cards.first().waitFor();
  const labels = await cards.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-component-name")));
  for (const label of expected) assert.ok(labels.includes(label), `Builder is missing ${label}`);
  assert.equal(labels.length, 18, `Expected the 16 designed components and both legacy counselling placements, got ${labels.length}: ${labels.join(", ")}`);
  const overview = await settingsFor("Overview");
  const inheritedParagraph = await overview.getByLabel("Paragraphs").inputValue();
  assert.ok(inheritedParagraph.includes(target.name), "Shared legacy overview copy must remain visible for review");
  const fees = await settingsFor("Fee Structure");
  // A saved inherited draft keeps exactly what it stored (and its findings stay flagged); a fresh import
  // never copies the sample university's fee table onto another university.
  if (existingDraft) assert.ok(await fees.getByLabel("1st Year fee row 1 name").inputValue(), "Saved draft fee rows must be preserved in the editor");
  else assert.equal(await fees.getByLabel("1st Year fee row 1 name").count(), 0, "No sample fee rows on a fresh import");
  const faq = await settingsFor("FAQ");
  assert.ok(await faq.getByLabel("Question").first().inputValue(), "Legacy FAQ questions must be present in the editor");
  assert.ok(await (await settingsFor("Overview")).getByLabel("Introduction image").count(), "Overview image replacement control must be available");
  // Concise status while findings remain; the details are in the collapsible review panel.
  if (existingDraft) assert.ok(await page.getByTestId("content-review-status").count(), "Unresolved findings must show the content review status");

  const previewPromise = context.waitForEvent("page");
  // Preview Page saves first only when there are unsaved edits or the inherited content is not yet a draft.
  await page.getByRole("button", { name: "Preview Page" }).click();
  const preview = await previewPromise;
  preview.on("pageerror", (error) => errors.push({ tab: "preview", error: error.message }));
  await preview.waitForURL(/builder\?preview=1/);
  await preview.getByText("Private draft preview", { exact: false }).waitFor();
  assert.equal(await preview.getByLabel("Admin workspace").count(), 0, "Full-screen preview must not be constrained by the workspace sidebar");
  // The preview shows what visitors would see (decisions.md, "University pages: production content cleanup"):
  // components that still hold only the sample university's unedited content (accreditation, fees …) and the
  // placeholder testimonials are left out, as on the public page above. They stay in the editor (checked above).
  for (const marker of ["University Overview", "Frequently Asked Questions"]) {
    assert.ok(await preview.getByText(marker, { exact: false }).count(), `Private preview is missing ${marker}`);
  }
  for (const sample of ["WFME", "4,50,000", "What Our Students Say", "Samara", "1919"]) {
    assert.equal(await preview.getByText(sample, { exact: false }).count(), 0, `Private preview still shows sample content: ${sample}`);
  }
  const [pageRow] = await db`select p.id,p.status,u.published,(select count(*)::int from cms_page_versions v where v.page_id=p.id) versions from cms_pages p join universities u on u.id=p.university_id where p.university_id=${target.id} and p.content_type='page'`;
  assert.ok(pageRow, "Save & Preview must create the missing CMS page");
  pageCreated = !existingDraft;
  assert.equal(pageRow.status, "draft");
  assert.equal(pageRow.published, true, "The existing university catalog/public state must remain unchanged");
  assert.equal(pageRow.versions, existingDraft ? existingDraft.versions : 1, "Previewing an already saved, unchanged draft must not create a version");
  const [version] = await db`select snapshot from cms_page_versions where page_id=${pageRow.id} order by version_number desc limit 1`;
  assert.equal(version.snapshot.status, "draft");
  assert.equal(version.snapshot.contentSource, "inherited-legacy");
  assert.equal(version.snapshot.sections.length, 18);
  assert.equal(new Set(version.snapshot.sections.map((section) => section.id)).size, 18, "All inherited sections must have stable unique IDs");
  await page.reload();
  await page.getByTestId("save-state").waitFor();
  assert.equal(await (await settingsFor("Overview")).getByLabel("Paragraphs").inputValue(), inheritedParagraph, "Overview copy must persist after refresh");
  if (existingDraft) assert.ok(await (await settingsFor("Fee Structure")).getByLabel("1st Year fee row 1 name").inputValue(), "Fee rows must persist after refresh");
  assert.ok(await (await settingsFor("FAQ")).getByLabel("Question").first().inputValue(), "FAQs must persist after refresh");

  for (const [name, width, height] of [["desktop", 1440, 900], ["tablet", 768, 1024], ["mobile", 390, 844]]) {
    await preview.setViewportSize({ width, height });
    await preview.waitForTimeout(150);
    const metrics = await preview.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    assert.ok(metrics.scrollWidth <= metrics.width + 1, `${name} preview overflow: ${JSON.stringify(metrics)}`);
    const unnamed = await preview.locator("button").evaluateAll((buttons) => buttons.filter((button) => !button.innerText.trim() && !button.getAttribute("aria-label") && !button.getAttribute("title")).length);
    assert.equal(unnamed, 0, `${name} preview contains unnamed buttons`);
  }
  const canonical = await context.request.get(`${base}/mbbs-abroad/${target.country_slug}/${slug}`);
  assert.notEqual(canonical.status(), 200, "Unpublished CMS draft must not be public");
  const anonymous = await request.newContext();
  const privateApi = await anonymous.get(`${base}/api/admin/universities/${target.id}/page`);
  assert.equal(privateApi.status(), 401, "The draft API must reject unauthenticated access");
  await anonymous.dispose();
  const publicAfter = await publicFingerprint(preview, publicUrl);
  assert.equal(publicAfter.status, publicBefore.status, "Public route status must stay unchanged");
  const beforeSignature = JSON.parse(publicBefore.signature);
  const afterSignature = JSON.parse(publicAfter.signature);
  if (afterSignature.text !== beforeSignature.text) {
    let mismatch = 0;
    while (mismatch < beforeSignature.text.length && mismatch < afterSignature.text.length && beforeSignature.text[mismatch] === afterSignature.text[mismatch]) mismatch += 1;
    assert.fail(`Public visible text changed near character ${mismatch}: before=${JSON.stringify(beforeSignature.text.slice(mismatch, mismatch + 180))}; after=${JSON.stringify(afterSignature.text.slice(mismatch, mismatch + 180))}`);
  }
  assert.deepEqual(afterSignature.links, beforeSignature.links, "Public links must remain unchanged after draft creation");
  assert.deepEqual(afterSignature.images, beforeSignature.images, "Public image URLs and alt text must remain unchanged after draft creation");
  assert.equal(JSON.stringify(await db`select id,name,slug,country_id,description,featured_image,logo,city,established_year,website,published,seo_title,seo_description from universities where id<>${target.id} order by id`), beforeUniversities, "No other university record may change");
  assert.deepEqual(errors, [], `Browser page errors: ${JSON.stringify(errors)}`);
  console.log(JSON.stringify({ passed: true, university: { id: target.id, slug, countryId: target.country_id }, pageId: pageRow.id, pageStatus: pageRow.status, sectionCount: version.snapshot.sections.length, contentSource: version.snapshot.contentSource, publicPageUnchanged: true, responsivePreview: [1440, 768, 390], pageErrors: errors, beforeCounts, note: "The verified Kazan inherited-content draft remains private." }, null, 2));
} finally {
  if (browser) await browser.close();
  if (target && existingDraft) await db`delete from cms_page_versions where page_id=${existingDraft.id} and created_by=${userId} and version_number>${existingDraft.versions}`;
  await db`delete from admin_user_roles where user_id=${userId}`;
  await db`delete from admin_users where id=${userId}`;
  if (prepared) {
    await db`update cms_pages set status=${prepared.status}, published_at=${prepared.published_at} where id=${prepared.id}`;
    await db`delete from cms_page_versions where page_id=${prepared.id} and version_number>${prepared.max_version}`;
  }
  afterCounts = await counts();
  if (target) {
    const expectedAfter = { ...beforeCounts, admins: beforeCounts.admins };
    if (pageCreated) { expectedAfter.pages += 1; expectedAfter.versions += 1; }
    assert.deepEqual(afterCounts, expectedAfter, "Only the intentional Kazan draft page/version may remain after cleanup");
  }
  await releaseTestDatabase();
}
