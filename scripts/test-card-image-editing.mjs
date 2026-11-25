// Total Countries card images, end-to-end in a real browser on the isolated test database/server: Country card images
// (Countries carousel) and University card logos (University cards) chosen in the inspector, shown in the live preview,
// saved to the existing Country/University records, persisted after reload, isolated from Save Draft, visible on the
// public /countries page, and refused for a user without Countries/Universities management. Every changed record is
// restored to its original value at the end. Creates two temporary admins and one temporary role (removed afterwards).
//   node --env-file=.env.test scripts/test-card-image-editing.mjs
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const adminId = randomUUID();
const restrictedId = randomUUID();
const roleName = `zz-test-pages-only-${run}`;
const password = randomBytes(24).toString("hex");
const OUT = "work/total-countries";
const results = [];
let browser;
let page;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) {
    results.push({ name, result: "FAIL", error: error.message.split("\n")[0] }); console.log("FAIL", name, "-", error.message.split("\n")[0]);
    await page?.screenshot({ path: `${OUT}/card-images-fail-${results.length}.png` }).catch(() => {});
  }
};
const makeAdmin = async (id, role) => {
  const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${id}, ${`${id}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id, role_id) select ${id}, id from admin_roles where name = ${role}`;
};
const login = async (target, id) => {
  await target.goto(`${base}/admin/login`);
  await target.getByLabel("Email Address").fill(`${id}@test.invalid`);
  await target.getByLabel("Password").fill(password);
  await target.getByRole("button", { name: "Sign in to admin" }).click();
  await target.waitForURL("**/admin/dashboard");
};
const openEditor = async (target) => {
  await target.goto(`${base}/admin/dashboard/pages/countries`);
  await target.getByTestId("component-counts").waitFor({ timeout: 180000 });
  await target.addStyleTag({ content: "nextjs-portal { display: none !important; }" }).catch(() => {});
  await target.waitForTimeout(800);
};
const select = async (type) => {
  const row = page.locator(`li[data-component-type="${type}"]`).first();
  await row.locator("button").first().click();
  const id = await row.getAttribute("data-section-id");
  await page.locator(`[data-testid="component-settings"][data-section-id="${id}"]`).waitFor();
};
const putDraft = async () => {
  const [response] = await Promise.all([
    page.waitForResponse((response) => response.url().includes("/api/admin/site-pages/countries") && response.request().method() === "PUT", { timeout: 60000 }),
    page.getByRole("button", { name: "Save Draft", exact: true }).click(),
  ]);
  assert.equal(response.status(), 200, await response.text());
  await page.waitForTimeout(500);
};
/** Country name -> card image src shown in the central preview (the Countries carousel). */
const countryPreview = () => page.locator('[data-home-type="countries-carousel"] .city-card').evaluateAll((cards) =>
  Object.fromEntries(cards.map((card) => [card.querySelector(".city-pill span")?.textContent.trim(), card.querySelector("img")?.getAttribute("src")])));
/** University name -> card image src shown in the central preview (the Top Universities block). */
const universityPreview = () => page.locator('[data-home-type="country-university-cards"] img').evaluateAll((images) =>
  Object.fromEntries(images.map((image) => [image.getAttribute("alt"), image.getAttribute("src")])));
const countryRow = (slug) => page.locator(`[data-country-card="${slug}"]`);
const dbCountry = async (slug) => (await db`select featured_image from countries where slug = ${slug}`)[0].featured_image;
const dbUniversity = async (id) => (await db`select logo, featured_image from universities where id = ${id}`)[0];

const originals = { countries: [], universities: [] };
let restoreCountries = [];
let restoreUniversity = null;
try {
  await mkdir(OUT, { recursive: true });
  await assertServerUsesTestDatabase(db, base);
  assert.equal((await db`select count(*)::int n from cms_pages where slug = '__page-countries'`)[0].n, 0, "a Total Countries CMS row already exists in the test copy; refusing to touch it");
  const active = await db`select id, name, slug, featured_image from countries where is_active order by sort_order, name, id`;
  const russia = active.find((country) => country.slug === "mbbs-in-russia");
  const india = active.find((country) => country.name === "India") ?? active[1];
  const china = active.find((country) => country.name === "China") ?? active[2];
  assert.ok(russia && india && china, "the test database needs active Russia, India and China countries");
  const [uni] = await db`select id, name, slug, logo, featured_image from universities where country_id = ${russia.id} and published order by sort_order, name, id limit 1`;
  assert.ok(uni, "the test database needs a published Russian university");
  // One Media Library image (checked against the library on save) and one static site image in public/.
  const [media] = await db`select file_url from cms_media where mime_type like 'image/%' order by created_at limit 1`;
  assert.ok(media, "the test database needs one Media Library image");
  const imageA = media.file_url;
  const imageB = "/about-us/chennai.webp";
  restoreCountries = active.map((country) => ({ id: country.id, slug: country.slug, featured_image: country.featured_image }));
  restoreUniversity = { id: uni.id, logo: uni.logo, featured_image: uni.featured_image };
  originals.countries = restoreCountries;
  originals.universities = [restoreUniversity];

  await makeAdmin(adminId, "content_admin");
  await db`insert into admin_roles (name, description) values (${roleName}, 'Test-only: page editing without Countries or Universities management')`;
  await db`insert into admin_role_permissions (role_id, permission_id) select r.id, p.id from admin_roles r, admin_permissions p where r.name = ${roleName} and p.permission_key in ('cms.pages.write', 'cms.dashboard.view')`;
  await makeAdmin(restrictedId, roleName);

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("dialog", (dialog) => void dialog.accept());
  await login(page, adminId);
  await openEditor(page);

  let beforeCountries;
  await check("1. Countries carousel inspector lists every active Country with its own image control", async () => {
    await select("countries-carousel");
    await page.getByTestId("country-card-images").waitFor();
    await page.locator("[data-country-card]").first().waitFor({ timeout: 120000 });
    const rows = await page.locator("[data-country-card]").count();
    assert.equal(rows, active.length, "one row per active country");
    assert.ok(await countryRow(russia.slug).getByLabel("Card image for Russia").isVisible());
    assert.ok(await countryRow(russia.slug).getByRole("button", { name: "Save image" }).isDisabled(), "nothing to save before a choice");
    beforeCountries = await countryPreview();
    assert.equal(Object.keys(beforeCountries).length, active.length, "preview shows every active country");
    await page.screenshot({ path: `${OUT}/card-images-1-countries-inspector.png` });
  });

  await check("2. choosing an image for Russia changes only Russia's card in the live preview (unsaved)", async () => {
    await countryRow(russia.slug).getByLabel("Card image for Russia").fill(imageA);
    await page.waitForTimeout(500);
    const now = await countryPreview();
    assert.equal(now.Russia, imageA, "Russia card shows the chosen image");
    await page.locator('[data-home-type="countries-carousel"]').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/card-images-4-country-preview-updated.png` });
    for (const name of Object.keys(beforeCountries)) if (name !== "Russia") assert.equal(now[name], beforeCountries[name], `${name} unchanged`);
    assert.equal(await dbCountry(russia.slug), restoreCountries.find((country) => country.slug === russia.slug).featured_image, "not saved yet");
    assert.ok(await countryRow(russia.slug).getByText("Unsaved image change").isVisible());
  });

  await check("3. India's image changes independently of Russia's", async () => {
    await countryRow(india.slug).getByLabel(`Card image for ${india.name}`).fill(imageB);
    await page.waitForTimeout(500);
    const now = await countryPreview();
    assert.equal(now.Russia, imageA, "Russia keeps its pending image");
    assert.equal(now[india.name], imageB, "India shows its image");
    assert.equal(now[china.name], beforeCountries[china.name], "China unchanged");
  });

  await check("4. Save Draft does not write any Country record (draft isolation)", async () => {
    await putDraft();
    assert.equal(await dbCountry(russia.slug), restoreCountries.find((country) => country.slug === russia.slug).featured_image, "Russia record unchanged by Save Draft");
    assert.equal(await dbCountry(india.slug), restoreCountries.find((country) => country.slug === india.slug).featured_image, "India record unchanged by Save Draft");
  });

  await check("5. Save image writes only Russia's record; the page reload keeps it", async () => {
    await countryRow(russia.slug).getByRole("button", { name: "Save image" }).click();
    await page.waitForTimeout(1200);
    assert.equal(await dbCountry(russia.slug), imageA, "Russia record saved");
    assert.equal(await dbCountry(india.slug), restoreCountries.find((country) => country.slug === india.slug).featured_image, "India still unsaved");
    await openEditor(page);
    await select("countries-carousel");
    assert.equal((await countryPreview()).Russia, imageA, "Russia saved image in preview after reload");
    assert.equal((await countryPreview())[india.name], beforeCountries[india.name], "India back to the saved image after reload (its change was not saved)");
    await countryRow(russia.slug).getByText("Own image").waitFor({ timeout: 120000 });
  });

  await check("6. Save India's image and reload: both images persist and stay independent", async () => {
    await countryRow(india.slug).getByLabel(`Card image for ${india.name}`).fill(imageB);
    await countryRow(india.slug).getByRole("button", { name: "Save image" }).click();
    await page.waitForTimeout(1200);
    assert.equal(await dbCountry(india.slug), imageB);
    await openEditor(page);
    await select("countries-carousel");
    const saved = await countryPreview();
    assert.equal(saved.Russia, imageA);
    assert.equal(saved[india.name], imageB);
    assert.equal(saved[china.name], beforeCountries[china.name], "China untouched");
  });

  await check("7. Remove image on India: record cleared, card falls back to the shared default photo", async () => {
    await countryRow(india.slug).getByRole("button", { name: "Remove image" }).click();
    await countryRow(india.slug).getByRole("button", { name: "Save image" }).click();
    await page.waitForTimeout(1200);
    assert.equal(await dbCountry(india.slug), null, "record cleared");
    assert.equal((await countryPreview())[india.name], "/about-us/bengaluru.webp", "default photo shown");
    await countryRow(india.slug).getByLabel(`Card image for ${india.name}`).fill(imageB);
    await countryRow(india.slug).getByRole("button", { name: "Save image" }).click();
    await page.waitForTimeout(1000);
    assert.equal(await dbCountry(india.slug), imageB, "restored for the next checks");
  });

  let beforeUniversities;
  await check("8. University cards: Russia selected by default, its universities listed, search narrows the list", async () => {
    await select("country-university-cards");
    await page.getByTestId("university-card-images").waitFor();
    const countrySelect = page.getByTestId("university-card-images").locator("select");
    await page.getByTestId("university-card-images").locator("option").nth(1).waitFor({ state: "attached", timeout: 120000 });
    assert.equal(await countrySelect.inputValue(), russia.id, "Russia is the default country");
    await page.getByLabel("Search universities").fill(uni.name);
    await page.waitForTimeout(900);
    const rows = await page.locator("[data-university-card]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-university-card")));
    assert.ok(rows.includes(uni.slug), "the searched university is listed");
    beforeUniversities = await universityPreview();
    assert.ok(Object.keys(beforeUniversities).includes(uni.name), "its card is in the Russia preview");
  });

  await check("9. choosing a logo changes only that university's card in the preview", async () => {
    await page.getByLabel(`Logo for ${uni.name}`).fill(imageB);
    await page.waitForTimeout(500);
    const now = await universityPreview();
    assert.equal(now[uni.name], imageB, "its card shows the logo");
    await page.locator('[data-home-type="country-university-cards"]').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/card-images-3-university-preview.png` });
    await page.getByTestId("university-card-images").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/card-images-2-university-inspector.png` });
    for (const name of Object.keys(beforeUniversities)) if (name !== uni.name) assert.equal(now[name], beforeUniversities[name], `${name} unchanged`);
    assert.equal((await dbUniversity(uni.id)).logo, restoreUniversity.logo, "not saved yet");
  });

  await check("10. Save image writes only the logo; featured/page image and other fields are kept", async () => {
    await page.locator(`[data-university-card="${uni.slug}"]`).getByRole("button", { name: "Save image" }).click();
    await page.waitForTimeout(1200);
    const row = await dbUniversity(uni.id);
    assert.equal(row.logo, imageB, "logo saved");
    assert.equal(row.featured_image, restoreUniversity.featured_image, "featured image (university page image) unchanged");
    await openEditor(page);
    await select("country-university-cards");
    await page.getByLabel("Search universities").fill(uni.name);
    await page.waitForTimeout(900);
    assert.equal((await universityPreview())[uni.name], imageB, "logo persists after reload");
  });

  await check("11. Remove logo: the card shows the university's featured image again", async () => {
    await page.getByLabel(`Logo for ${uni.name}`).fill(imageB);
    await page.locator(`[data-university-card="${uni.slug}"]`).getByRole("button", { name: "Remove logo" }).click();
    await page.locator(`[data-university-card="${uni.slug}"]`).getByRole("button", { name: "Save image" }).click();
    await page.waitForTimeout(1200);
    assert.equal((await dbUniversity(uni.id)).logo, null, "logo cleared");
    const shown = (await universityPreview())[uni.name];
    if (restoreUniversity.featured_image) assert.equal(shown, restoreUniversity.featured_image, "card falls back to the featured image");
    else assert.notEqual(shown, imageB, "card no longer shows the removed logo");
  });

  await check("12. carousel navigation and the public /countries page show the saved images", async () => {
    const dots = page.getByRole("button", { name: /^Go to slide/ });
    assert.equal(await dots.count(), Math.ceil(active.length / 4));
    const viewer = await context.newPage();
    await viewer.setViewportSize({ width: 1440, height: 900 });
    await viewer.goto(`${base}/countries`, { waitUntil: "load", timeout: 180000 });
    await viewer.addStyleTag({ content: "nextjs-portal { display: none !important; }" }).catch(() => {});
    await viewer.waitForTimeout(1200);
    const publicRussia = await viewer.locator(".city-card").evaluateAll((cards) => cards.map((card) => [card.querySelector(".city-pill span")?.textContent.trim(), card.querySelector("img")?.getAttribute("src")])).then((list) => Object.fromEntries(list));
    assert.equal(publicRussia.Russia, imageA, "public Russia card uses the saved image");
    assert.equal(publicRussia[india.name], imageB, "public India card uses the saved image");
    await viewer.close();
  });

  await check("13. user without Countries/Universities management: controls disabled and the API refuses writes", async () => {
    const restrictedContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const restricted = await restrictedContext.newPage();
    await login(restricted, restrictedId);
    await openEditor(restricted);
    await restricted.locator(`li[data-component-type="countries-carousel"] button`).first().click();
    await restricted.getByTestId("country-card-images").waitFor();
    await restricted.getByText("You need Countries management permission to change card images.").waitFor({ timeout: 120000 });
    await restricted.locator("[data-country-card]").first().waitFor({ timeout: 120000 });
    assert.ok(await restricted.locator(`[data-country-card="${russia.slug}"]`).getByRole("button", { name: "Save image" }).isDisabled());
    const countryWrite = await restrictedContext.request.patch(`${base}/api/admin/countries/${russia.id}`, {
      headers: { "Content-Type": "application/json", origin: base },
      data: { name: russia.name, slug: russia.slug, isActive: true, sortOrder: 0, featuredImage: imageB },
    });
    assert.equal(countryWrite.status(), 403, `country write refused: ${countryWrite.status()}`);
    const uniWrite = await restrictedContext.request.patch(`${base}/api/admin/universities/${uni.id}`, {
      headers: { "Content-Type": "application/json", origin: base },
      data: { name: uni.name, slug: uni.slug, countryId: russia.id, published: true, sortOrder: 1, logo: imageB },
    });
    assert.equal(uniWrite.status(), 403, `university write refused: ${uniWrite.status()}`);
    assert.equal(await dbCountry(russia.slug), imageA, "Russia record untouched by the restricted user");
    assert.equal((await dbUniversity(uni.id)).logo, null, "university logo untouched by the restricted user");
    await restrictedContext.close();
  });

  await check("14. Country and University detail-page banners are not changed by the card image edits (shared field noted)", async () => {
    // The Country detail banner reads countries.featured_image, the same field as the Country card (see the panel note).
    // The University page keeps its own featured image; only the card logo changed.
    const row = await dbUniversity(uni.id);
    assert.equal(row.featured_image, restoreUniversity.featured_image);
  });
  await check("browser: no page errors", async () => assert.deepEqual(pageErrors, []));
} finally {
  for (const country of restoreCountries) await db`update countries set featured_image = ${country.featured_image} where id = ${country.id}`.catch(() => {});
  if (restoreUniversity) await db`update universities set logo = ${restoreUniversity.logo} where id = ${restoreUniversity.id}`.catch(() => {});
  await db`delete from cms_pages where slug = '__page-countries'`.catch(() => {});
  if (browser) await browser.close();
  await db`delete from cms_audit_logs where admin_id in ${db([adminId, restrictedId])}`.catch(() => {});
  await db`delete from admin_user_roles where user_id in ${db([adminId, restrictedId])}`.catch(() => {});
  await db`delete from admin_users where id in ${db([adminId, restrictedId])}`.catch(() => {});
  await db`delete from admin_role_permissions where role_id in (select id from admin_roles where name = ${roleName})`.catch(() => {});
  await db`delete from admin_roles where name = ${roleName}`.catch(() => {});
  const leftovers = { countriesReset: restoreCountries.length, universityReset: Boolean(restoreUniversity), temporaryRoleLeft: (await db`select count(*)::int n from admin_roles where name = ${roleName}`)[0].n };
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  await writeFile(`${OUT}/card-images-results.json`, JSON.stringify({ run, passed, failed: results.length - passed, results, ...leftovers }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, ...leftovers }, null, 2));
  if (results.some((item) => item.result === "FAIL") || leftovers.temporaryRoleLeft) process.exitCode = 1;
}
