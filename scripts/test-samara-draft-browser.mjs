import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { chromium } from "playwright";

const base = testServerUrl();
assert.equal(new URL(base).hostname, "localhost", "Browser tests are restricted to localhost");
const targetSlug = "samara-state-medical-university";
const targetId = "43ea280d-e3ac-4ac7-b1a6-5b8b5ed4a576";
const countryId = "256a1565-40a2-4840-95ab-0dc4a4d3d16e";
const source = {
  title: "Samara State Medical University",
  subtitle: "Enroll at Samara State Medical University with the expert guidance, ensuring a smooth application process.",
  languages: "English, Russian, Tatar, Bashkir, and Ukrainian",
  currency: "Russian Ruble",
  established: 1919,
  duration: "6 Years (5 + 1 Internship)",
  seoTitle: "Samara State Medical University 2026-27 | StudyPalace",
  seoDescription: "Enroll at Samara State Medical University with expert guidance, ensuring a smooth application process.",
};
// Guarded connection to the isolated *_test database; holds the run-wide test lock.
const { db, release: releaseTestDatabase } = await openTestDatabase();
const userId = randomUUID();
const email = `${userId}@test.invalid`;
const password = randomBytes(24).toString("hex");
let browser;
let beforeCounts;
let afterCounts;
let beforeTarget;
let otherUniversitiesBefore;
let originalAdminId;
let draftSaved = false;
let failure;
const counts = async () => (await db`select
  (select count(*)::int from countries) countries,
  (select count(*)::int from universities) universities,
  (select count(*)::int from cms_pages) pages,
  (select count(*)::int from cms_sections) sections,
  (select count(*)::int from cms_page_versions) versions,
  (select count(*)::int from cms_media) media,
  (select count(*)::int from admin_users) admins`)[0];
const universityFingerprint = async () => JSON.stringify(await db`select id,name,slug,country_id,description,featured_image,logo,city,established_year,website,tuition_fee,published,sort_order,seo_title,seo_description from universities where id<>${targetId} order by id`);
const responseFingerprint = async (page, url) => {
  const response = await page.goto(url, { waitUntil: "domcontentloaded" });
  const signature = await page.locator("body").evaluate((body) => JSON.stringify({
    text: body.innerText.replace(/\s+/g, " ").trim(),
    links: [...body.querySelectorAll("a")].map((item) => [item.innerText.trim(), item.getAttribute("href")]),
    images: [...body.querySelectorAll("img")].map((item) => [item.getAttribute("src"), item.getAttribute("alt")]),
  }));
  return { status: response?.status() ?? 0, signature };
};
const relevantSnapshot = async () => {
  const [page] = await db`select p.id,p.status,p.title,p.slug,p.country_id,p.featured_image,u.slug university_slug,u.country_id university_country,u.published university_published,(select count(*)::int from cms_sections s where s.page_id=p.id) sections,(select count(*)::int from cms_page_versions v where v.page_id=p.id) versions from cms_pages p join universities u on u.id=p.university_id where u.id=${targetId} and p.content_type='page'`;
  assert.ok(page, "Samara CMS page must exist");
  const [version] = await db`select snapshot from cms_page_versions where page_id=${page.id} order by version_number desc limit 1`;
  return { page, snapshot: version.snapshot };
};

try {
  // Abort before any mutation unless the server under test reads the test database.
  await assertServerUsesTestDatabase(db, base);
  beforeCounts = await counts();
  const [originalAdmin] = await db`select id from admin_users order by created_at,id limit 1`;
  assert.ok(originalAdmin, "An existing admin account must remain the author of the persistent draft");
  originalAdminId = originalAdmin.id;
  beforeTarget = await relevantSnapshot();
  assert.equal(beforeTarget.page.id, "57e0a754-60a7-4650-bbdc-516a775087f1", "Unexpected Samara CMS page; stop instead of verifying a different record");
  assert.equal(beforeTarget.page.status, "draft");
  assert.equal(beforeTarget.page.sections, 16);
  assert.ok(beforeTarget.page.versions >= 1);
  assert.equal(beforeTarget.page.university_slug, targetSlug);
  assert.equal(beforeTarget.page.university_country, countryId);
  assert.equal(beforeTarget.page.university_published, true, "The existing catalog published flag should stay unchanged");
  assert.equal(beforeTarget.snapshot.status, "draft");
  assert.equal(beforeTarget.snapshot.sections.length, 16);
  otherUniversitiesBefore = await universityFingerprint();
  const publicUrl = `${base}/universities/${targetSlug}`;
  const canonicalUrl = `${base}/mbbs-abroad/mbbs-in-russia/${targetSlug}`;
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const publicBefore = await responseFingerprint(page, publicUrl);
  const canonicalBefore = await context.request.get(canonicalUrl);
  assert.notEqual(publicBefore.status, 500, "Legacy public route must remain healthy");
  assert.notEqual(canonicalBefore.status(), 200, "Draft CMS route must not be publicly accessible");

  const salt = randomBytes(16);
  const passwordHash = `scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`;
  await db`insert into admin_users (id,email,password_hash) values (${userId},${email},${passwordHash})`;
  await db`insert into admin_user_roles (user_id,role_id) select ${userId},id from admin_roles where name='content_admin'`;

  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push({ url: page.url(), message: error.message, stack: error.stack, rendered: String(error) }));
  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL("**/admin/dashboard");
  await page.goto(`${base}/admin/dashboard/countries`);
  const russia = page.locator("article").filter({ has: page.getByText("Russia", { exact: true }) });
  await russia.getByRole("link", { name: "Open" }).click();
  const samara = page.locator("article").filter({ has: page.getByRole("heading", { name: source.title, exact: true }) });
  await samara.getByRole("link", { name: "Edit page" }).click();
  await page.waitForURL(`**/admin/dashboard/universities/${targetId}/builder`);
  await page.getByText("Page components", { exact: true }).waitFor();

  const expectedTypes = ["Hero", "University Overview", "Accreditation", "FMGE Classes", "Why Choose Us", "Eligibility", "MBBS Duration", "Admission Process", "Documents", "Benefits", "Fee Structure", "Faculty", "Hostel & Facilities", "Events", "Testimonials", "FAQs"];
  for (const label of expectedTypes) assert.ok(await page.getByText(label, { exact: true }).count() > 0, `Missing ${label} component`);
  // Builder layout: page details, SEO and each component open in the settings panel from the left list.
  const settingsFor = async (name) => { const row = page.locator(`li[data-component-name="${name}"]`).first(); const id = await row.getAttribute("data-section-id"); await row.locator("button").first().click(); const panel = page.getByTestId("component-settings"); await panel.and(page.locator(`[data-section-id="${id}"]`)).waitFor(); return panel; };
  const openDetails = () => page.getByRole("button", { name: "University details" }).click();
  const openSeo = () => page.getByRole("button", { name: "Search preview (SEO)" }).click();
  assert.equal(await page.getByLabel("University Name *").inputValue(), source.title);
  assert.equal(await page.getByLabel("University Slug *").inputValue(), targetSlug);
  assert.equal(await page.getByLabel("Established Year").inputValue(), String(source.established));
  const hero = await settingsFor("Hero");
  assert.equal(await hero.getByLabel("Hero title").inputValue(), source.title);
  assert.equal(await hero.getByLabel("Hero subtitle").inputValue(), source.subtitle);
  assert.equal(await hero.getByLabel("Languages", { exact: true }).inputValue(), source.languages);
  assert.equal(await hero.getByLabel("Currency", { exact: true }).last().inputValue(), source.currency);
  await openSeo();
  assert.equal(await page.getByLabel("Page title").inputValue(), source.seoTitle);
  assert.equal(await page.getByLabel("Page description").inputValue(), source.seoDescription);
  const duration = await settingsFor("MBBS Duration");
  assert.equal(await duration.getByLabel("Total duration").inputValue(), "6");
  assert.equal(await duration.getByLabel("Total unit").inputValue(), "Years");
  assert.equal(await duration.getByLabel("Card intro").inputValue(), source.duration);

  const draftSections = beforeTarget.snapshot.sections;
  const section = (type) => draftSections.find((item) => item.type === type);
  assert.deepEqual(section("hero").data, { title: source.title, subtitle: source.subtitle, languages: source.languages, currency: source.currency });
  assert.deepEqual(section("accreditation").data.items, []);
  assert.deepEqual(section("fees-structure").data.feeRows, []);
  assert.equal(section("fees-structure").data.feeTotal, "");
  assert.deepEqual(section("faculty").data.items, []);
  assert.deepEqual(section("events").data.items, []);
  assert.deepEqual(section("testimonials").data.testimonials, []);
  assert.deepEqual(section("faq").data.faqs, []);
  assert.equal(section("overview").data.body, "");
  assert.equal(section("overview").data.imageUrl, "");
  assert.equal(section("hero").data.imageUrl, undefined);

  await page.getByRole("button", { name: "Save Draft" }).click();
  await page.getByText("Draft saved. Your preview is updated.").waitFor();
  draftSaved = true;
  await page.reload();
  await page.getByTestId("component-counts").waitFor({ state: "attached" });
  const reloadedHero = await settingsFor("Hero");
  assert.equal(await reloadedHero.getByLabel("Hero title").inputValue(), source.title);
  assert.equal(await reloadedHero.getByLabel("Hero subtitle").inputValue(), source.subtitle);
  assert.equal(await reloadedHero.getByLabel("Languages", { exact: true }).inputValue(), source.languages);
  assert.equal(await reloadedHero.getByLabel("Currency", { exact: true }).last().inputValue(), source.currency);
  await openDetails();
  assert.equal(await page.getByLabel("Established Year").inputValue(), String(source.established));
  await openSeo();
  assert.equal(await page.getByLabel("Page title").inputValue(), source.seoTitle);
  const afterTarget = await relevantSnapshot();
  assert.equal(afterTarget.page.status, "draft");
  assert.equal(afterTarget.page.university_published, true);
  assert.equal(afterTarget.page.versions, beforeTarget.page.versions + 1, "Save Draft should create one new revision");
  assert.equal(afterTarget.snapshot.status, "draft");
  assert.equal(afterTarget.snapshot.sections.length, 16);
  assert.deepEqual(afterTarget.snapshot.sections.map((item) => item.id), draftSections.map((item) => item.id), "Refresh/save should preserve component IDs and order");

  const publicAfter = await responseFingerprint(page, publicUrl);
  const canonicalAfter = await context.request.get(canonicalUrl);
  assert.deepEqual(publicAfter, publicBefore, "Legacy public page content and images must be unchanged");
  assert.equal(canonicalAfter.status(), canonicalBefore.status(), "Draft CMS route must remain unchanged and private");
  assert.notEqual(canonicalAfter.status(), 200, "Draft CMS route must remain inaccessible");
  assert.equal(await universityFingerprint(), otherUniversitiesBefore, "Other university records must remain unchanged");
  assert.deepEqual(pageErrors, [], `Browser errors: ${pageErrors.join(" | ")}`);
  await page.screenshot({ path: "work/samara-draft-builder.png", fullPage: true });
  console.log(JSON.stringify({ passed: true, pageId: afterTarget.page.id, status: afterTarget.page.status, components: afterTarget.snapshot.sections.length, versions: afterTarget.page.versions, publicPageUnchanged: true, otherUniversitiesUnchanged: true, pageErrors }, null, 2));
} catch (error) {
  failure = error;
} finally {
  if (browser) await browser.close();
  await db.begin(async (tx) => {
    if (originalAdminId && beforeTarget?.page.id) {
      await tx`update cms_page_versions set created_by=${originalAdminId} where page_id=${beforeTarget.page.id} and created_by=${userId}`;
    }
    await tx`delete from cms_audit_logs where admin_id=${userId}`;
    await tx`delete from admin_user_roles where user_id=${userId}`;
    await tx`delete from admin_users where id=${userId}`;
  });
  afterCounts = await counts();
  await releaseTestDatabase();
  const expectedCountsAfterTest = beforeCounts ? { ...beforeCounts, versions: beforeCounts.versions + (draftSaved ? 1 : 0) } : null;
  const result = {
    beforeCounts,
    afterCounts,
    expectedCountsAfterTest,
    draftSaved,
    countsMatchExpected: expectedCountsAfterTest && afterCounts ? JSON.stringify(expectedCountsAfterTest) === JSON.stringify(afterCounts) : false,
  };
  await writeFile("work/samara-draft-browser-results.json", JSON.stringify(result, null, 2));
  if (failure) throw failure;
  assert.ok(beforeCounts && afterCounts, "Database before/after counts were collected");
  assert.deepEqual(afterCounts, expectedCountsAfterTest, "Temporary test admin fixtures must be removed and a saved Samara draft revision must persist");
  if (failure) throw failure;
}
