// Countries & Universities › Total Countries (/admin/dashboard/pages/countries) and the public /countries listing, end-to-end
// in a real browser on the isolated test database/server: sidebar placement, the page's original components, live country
// cards in the editor preview (horizontal), heading edits -> Save Draft (public unchanged) -> reload -> Preview Page ->
// Publish -> Update Published Page -> Unpublish (original restored), no SEO controls, horizontal cards from 320-1920px,
// carousel navigation, and unchanged Country/University records. Creates two temporary admins and the
// `__page-countries` CMS row; all are removed afterwards.
//   node --env-file=.env.test scripts/test-total-countries.mjs
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, request } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const adminId = randomUUID();
const viewerId = randomUUID();
const password = randomBytes(24).toString("hex");
const SLUG = "__page-countries";
const TYPES = ["page-banner", "countries-carousel", "country-universities-heading", "country-university-cards"];
const OUT = "work/total-countries";
const results = [];
let browser;
let context;
let page;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) {
    results.push({ name, result: "FAIL", error: error.message.split("\n")[0] }); console.log("FAIL", name, "-", error.message.split("\n")[0]);
    await page?.screenshot({ path: `${OUT}/fail-${results.length}.png` }).catch(() => {});
  }
};
const makeAdmin = async (id, role) => {
  const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${id}, ${`${id}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  if (role) await db`insert into admin_user_roles (user_id, role_id) select ${id}, id from admin_roles where name = ${role}`;
};
const fingerprint = async () => (await db`select
  (select md5(coalesce(string_agg(to_jsonb(u)::text, '' order by u.id), '')) from universities u) universities,
  (select md5(coalesce(string_agg(to_jsonb(c)::text, '' order by c.id), '')) from countries c) countries`)[0];

/** Layout of the country cards on a page: card count, rows of the first slide, grid tracks, page overflow. */
const cardLayout = (target, scope = "body") => target.evaluate((selector) => {
  const root = document.querySelector(selector);
  const cards = [...root.querySelectorAll(".city-card")];
  const grid = cards[0]?.closest(".grid");
  const firstSlide = grid ? [...grid.querySelectorAll(".city-card")] : [];
  const tops = [...new Set(firstSlide.map((card) => Math.round(card.getBoundingClientRect().top)))];
  return {
    cards: cards.length,
    names: cards.map((card) => card.querySelector(".city-pill span")?.textContent.trim()),
    firstSlideCards: firstSlide.length,
    firstSlideRows: tops.length,
    columns: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 0,
    cardWidth: firstSlide[0] ? Math.round(firstSlide[0].getBoundingClientRect().width) : 0,
    cardHeight: firstSlide[0] ? Math.round(firstSlide[0].getBoundingClientRect().height) : 0,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}, scope);

try {
  await mkdir(OUT, { recursive: true });
  await assertServerUsesTestDatabase(db, base);
  assert.equal((await db`select count(*)::int n from cms_pages where slug = ${SLUG}`)[0].n, 0, "a Total Countries CMS row already exists in the test copy; refusing to touch it");
  const before = await fingerprint();
  const activeCountries = await db`select name, slug from countries where is_active order by sort_order, name, id`;
  const russia = activeCountries.find((country) => country.slug === "mbbs-in-russia");
  assert.ok(activeCountries.length >= 2, "the test database needs at least two active countries");
  await makeAdmin(adminId, "content_admin");
  await makeAdmin(viewerId, null);

  browser = await chromium.launch({ headless: true });
  context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("dialog", (dialog) => void dialog.accept());
  const hideDevOverlay = (target = page) => target.addStyleTag({ content: "nextjs-portal { display: none !important; }" }).catch(() => {});
  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(`${adminId}@test.invalid`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL("**/admin/dashboard");
  const outerNav = page.getByRole("navigation", { name: "Admin navigation" });
  const settings = page.getByTestId("component-settings");
  const preview = page.locator("[data-home-page=editor]");
  const openEditor = async (suffix = "") => { await page.goto(`${base}/admin/dashboard/pages/countries${suffix}`); if (!suffix) await page.getByTestId("component-counts").waitFor({ timeout: 180000 }); await hideDevOverlay(); await page.waitForTimeout(1200); };
  const select = async (type) => { const row = page.locator(`li[data-component-type="${type}"]`).first(); await row.locator("button").first().click(); const id = await row.getAttribute("data-section-id"); await settings.and(page.locator(`[data-section-id="${id}"]`)).waitFor(); return settings; };
  const put = async (label, menu = false) => {
    const [response] = await Promise.all([
      page.waitForResponse((response) => response.url().includes("/api/admin/site-pages/countries") && response.request().method() === "PUT", { timeout: 60000 }),
      (async () => {
        if (menu) { await hideDevOverlay(); await page.getByRole("button", { name: "More actions" }).click(); await page.getByRole("menuitem", { name: label, exact: true }).click(); }
        else await page.getByRole("button", { name: label, exact: true }).click();
        const confirmationLabel = label === "Publish" ? "Publish" : label === "Update Published Page" ? "Update" : label === "Unpublish" ? "Unpublish" : null;
        if (confirmationLabel) {
          const dialog = page.getByRole("alertdialog");
          await dialog.waitFor();
          await dialog.getByRole("button", { name: confirmationLabel, exact: true }).click();
        }
      })(),
    ]);
    assert.equal(response.status(), 200, `${label}: ${await response.text()}`);
    await page.waitForTimeout(500);
  };
  const viewPublic = async (viewport = { width: 1440, height: 900 }) => {
    const viewer = await context.newPage();
    await viewer.setViewportSize(viewport);
    await viewer.emulateMedia({ reducedMotion: "reduce" });
    const response = await viewer.goto(`${base}/countries`, { waitUntil: "load", timeout: 180000 });
    await hideDevOverlay(viewer);
    await viewer.waitForTimeout(1500);
    return { viewer, status: response.status() };
  };
  const publicHeading = async () => { const { viewer } = await viewPublic(); try { return (await viewer.locator("main").first().innerText()).replace(/\s+/g, " "); } finally { await viewer.close(); } };

  await check("1. sidebar: Total Countries, Countries, Universities in the standalone Countries & Universities group; none inside Website Pages", async () => {
    await page.goto(`${base}/admin/dashboard`);
    await outerNav.getByRole("button", { name: "Countries & Universities" }).waitFor();
    await outerNav.getByRole("button", { name: "Website Pages" }).click();
    const websiteNav = page.locator("#website-pages-list");
    for (const group of ["About Us", "Collections", "Gallery", "Legal & Information"]) await websiteNav.getByRole("button", { name: group }).click();
    const websiteLabels = (await websiteNav.locator("a, button").allInnerTexts()).map((text) => text.trim());
    for (const label of ["Countries & Universities", "Total Countries", "Countries", "Universities"]) assert.ok(!websiteLabels.includes(label), `Website Pages must not list ${label}: ${websiteLabels.join(", ")}`);
    const groupButton = outerNav.getByRole("button", { name: "Countries & Universities" });
    if ((await groupButton.getAttribute("aria-expanded")) !== "true") await groupButton.click();
    const group = page.locator("#admin-group-countries-universities");
    assert.deepEqual((await group.locator("a").allInnerTexts()).map((text) => text.trim()), ["Total Countries", "Countries", "Universities"]);
    assert.equal(await group.getByRole("link", { name: "Total Countries" }).getAttribute("href"), "/admin/dashboard/pages/countries");
    assert.equal(await group.getByRole("link", { name: "Countries", exact: true }).getAttribute("href"), "/admin/dashboard/countries");
    assert.equal(await group.getByRole("link", { name: "Universities" }).getAttribute("href"), "/admin/dashboard/universities");
    assert.equal(await outerNav.getByRole("button", { name: "Countries & Universities" }).count(), 1, "one Countries & Universities group");
    await group.getByRole("link", { name: "Total Countries" }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/1-admin-sidebar.png` });
    // Sidebar search finds it too.
    await page.getByPlaceholder("Search").fill("Total Countries");
    assert.ok(await page.getByRole("list", { name: "Search results" }).getByText("Total Countries").isVisible());
    await page.getByPlaceholder("Search").fill("");
  });

  await check("2. Total Countries opens the existing editor with the page's original components; no SEO controls", async () => {
    await page.locator("#admin-group-countries-universities").getByRole("link", { name: "Total Countries" }).click();
    await page.waitForURL("**/admin/dashboard/pages/countries");
    await page.getByTestId("component-counts").waitFor({ timeout: 180000 });
    await hideDevOverlay();
    const types = await page.locator("ol[aria-label='Page components'] > li").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-component-type")));
    assert.deepEqual(types, TYPES);
    // The page editor is a full-screen shell (no admin sidebar), like every Website Pages editor.
    const text = await page.locator("body").innerText();
    assert.ok(!/\bSEO\b|Search preview|Meta title|Meta description|Focus keyword|Open Graph/i.test(text), "no SEO controls");
  });

  await check("3. central preview renders the banner and the live country cards side by side, plus the university block", async () => {
    await page.waitForTimeout(1500);
    const banner = preview.locator("[data-home-type=page-banner]");
    assert.ok((await banner.innerText()).includes("Top Countries for studies in Abroad"));
    const carousel = preview.locator("[data-home-type=countries-carousel]");
    assert.ok((await carousel.innerText()).replace(/\s+/g, " ").includes("Top Countries for Study/MBBS in Abroad"));
    const layout = await cardLayout(page, "[data-home-type=countries-carousel]");
    assert.equal(layout.cards, activeCountries.length, `preview shows every active country (${layout.names.join(", ")})`);
    assert.deepEqual(layout.names, activeCountries.map((country) => country.name), `database order: preview ${layout.names.join(", ")} | db ${activeCountries.map((country) => country.name).join(", ")}`);
    assert.equal(layout.firstSlideRows, 1, `first slide is one horizontal row (${JSON.stringify(layout)})`);
    const hrefs = await carousel.locator("a[href^='/countries/']").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    assert.deepEqual(hrefs, activeCountries.map((country) => `/countries/${country.slug}`));
    if (russia) assert.ok((await preview.locator("[data-home-type=country-universities-heading]").innerText()).replace(/\s+/g, " ").includes("Top Universities in Russia"));
    await carousel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/2-total-countries-editor.png` });
  });

  await check("4. selecting Countries carousel shows its existing heading fields; editing updates the live preview", async () => {
    const panel = await select("countries-carousel");
    assert.equal(await panel.getByLabel("Heading (regular text)").inputValue(), "Top Countries for ");
    assert.equal(await panel.getByLabel("Heading (highlighted text)").inputValue(), "Study/MBBS in Abroad");
    await panel.getByLabel("Heading (highlighted text)").fill(`Study/MBBS in Abroad ${run}`);
    await page.waitForTimeout(600);
    assert.ok((await preview.locator("[data-home-type=countries-carousel]").innerText()).includes(run), "preview updates");
    assert.equal(await cardLayout(page, "[data-home-type=countries-carousel]").then((layout) => layout.cards), activeCountries.length, "cards still come from the records");
  });

  await check("5. Save Draft persists after reload and leaves the public page unchanged", async () => {
    await put("Save Draft");
    assert.ok(!(await publicHeading()).includes(run), "draft is not public");
    await openEditor();
    assert.equal(await (await select("countries-carousel")).getByLabel("Heading (highlighted text)").inputValue(), `Study/MBBS in Abroad ${run}`);
    const [row] = await db`select status from cms_pages where slug = ${SLUG}`;
    assert.equal(row.status, "draft");
    const stored = JSON.stringify((await (await context.request.get(`${base}/api/admin/site-pages/countries`)).json()).data.saved.sections);
    assert.ok(!stored.includes("__runtime") && !stored.includes("/countries/"), "country records are never stored in the page");
  });

  await check("6. Preview Page shows the draft with the live cards", async () => {
    await openEditor("?preview=1");
    await page.waitForTimeout(1500);
    const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    assert.ok(text.includes(`Study/MBBS in Abroad ${run}`));
    assert.equal((await cardLayout(page)).cards, activeCountries.length);
  });

  await check("7. Publish -> public page shows the edit with horizontal live cards; Update Published Page; Unpublish restores the original", async () => {
    await openEditor();
    await put("Publish");
    assert.equal(await page.getByTestId("page-status").innerText(), "Published");
    let { viewer } = await viewPublic();
    try {
      const text = (await viewer.locator("main").first().innerText()).replace(/\s+/g, " ");
      assert.ok(text.includes(`Study/MBBS in Abroad ${run}`), "published heading");
      const layout = await cardLayout(viewer);
      assert.equal(layout.cards, activeCountries.length);
      assert.equal(layout.columns, 4);
      assert.equal(layout.firstSlideRows, 1);
      if (russia) assert.ok(text.includes("Top Universities in Russia"));
    } finally { await viewer.close(); }
    await (await select("countries-carousel")).getByLabel("Heading (regular text)").fill(`Updated ${run} `);
    await put("Save Draft");
    assert.equal(await page.getByTestId("page-status").innerText(), "Published · draft changes");
    assert.ok(!(await publicHeading()).includes(`Updated ${run}`), "draft changes stay private");
    await put("Update Published Page");
    assert.ok((await publicHeading()).includes(`Updated ${run}`), "update published");
    await put("Unpublish", true);
    const restored = await publicHeading();
    assert.ok(!restored.includes(run) && restored.includes("Top Countries for Study/MBBS in Abroad"), "original restored");
  });

  await check("8. public /countries (original, unpublished): cards horizontal from 320-1920px, no page overflow, carousel navigation", async () => {
    for (const width of [320, 375, 390, 768, 1024, 1280, 1440, 1920]) {
      const { viewer, status } = await viewPublic({ width, height: 900 });
      try {
        assert.equal(status, 200);
        const layout = await cardLayout(viewer);
        const expected = width >= 1024 ? 4 : 2;
        assert.equal(layout.columns, expected, `${width}px columns`);
        assert.equal(layout.cards, activeCountries.length, `${width}px cards`);
        assert.equal(layout.firstSlideRows, Math.ceil(Math.min(4, activeCountries.length) / expected), `${width}px rows`);
        assert.equal(layout.overflow, 0, `${width}px page overflow`);
        if (width === 1440) {
          assert.equal(layout.cardHeight, 152, "card height unchanged (h-38)");
          await viewer.locator(".city-card").first().scrollIntoViewIfNeeded();
          await viewer.evaluate(() => window.scrollBy(0, -160));
          await viewer.waitForTimeout(2000);
          await viewer.screenshot({ path: `${OUT}/3-public-countries-1440.png` });
          const dots = viewer.getByRole("button", { name: /^Go to slide/ });
          assert.equal(await dots.count(), Math.ceil(activeCountries.length / 4));
          if (activeCountries.length > 4) {
            const firstVisible = async () => viewer.evaluate(() => [...document.querySelectorAll(".city-card")].find((card) => { const box = card.getBoundingClientRect(); return box.left >= 0 && box.right <= window.innerWidth; })?.textContent.trim());
            const start = await firstVisible();
            await viewer.getByRole("button", { name: "Next" }).click();
            await viewer.waitForTimeout(800);
            assert.notEqual(await firstVisible(), start, "Next shows the following countries");
            await viewer.getByRole("button", { name: "Previous" }).click();
            await viewer.waitForTimeout(800);
            assert.equal(await firstVisible(), start, "Previous returns");
          }
        }
        if (width === 375) { await viewer.locator(".city-card").first().scrollIntoViewIfNeeded(); await viewer.waitForTimeout(2000); await viewer.screenshot({ path: `${OUT}/3-public-countries-375.png` }); }
      } finally { await viewer.close(); }
    }
  });

  await check("9. API security: anonymous 401, no cms.pages.write 403; stored data can never supply country cards", async () => {
    const anonymous = await request.newContext();
    assert.equal((await anonymous.get(`${base}/api/admin/site-pages/countries`)).status(), 401);
    await anonymous.dispose();
    const viewer = await browser.newContext();
    const viewerPage = await viewer.newPage();
    await viewerPage.goto(`${base}/admin/login`);
    await viewerPage.getByLabel("Email Address").fill(`${viewerId}@test.invalid`);
    await viewerPage.getByLabel("Password").fill(password);
    await viewerPage.getByRole("button", { name: "Sign in to admin" }).click();
    await viewerPage.waitForURL("**/admin/dashboard");
    assert.equal((await viewer.request.get(`${base}/api/admin/site-pages/countries`)).status(), 403);
    await viewer.close();
    const state = (await (await context.request.get(`${base}/api/admin/site-pages/countries`)).json()).data;
    // The shared CMS store keeps unknown keys it does not validate (pre-existing, all pages); the page must ignore them.
    const fake = [{ name: `Fake ${run}`, src: "/x.png", href: "javascript:alert(1)" }];
    const smuggled = state.saved.sections.map((section) => section.type === "countries-carousel" ? { ...section, data: { ...section.data, extra: fake, __runtime: { extra: fake, useFallback: true } } }
      : section.type === "country-university-cards" ? { ...section, data: { ...section.data, __runtime: { universities: [{ id: "x", name: `Fake university ${run}`, featuredImage: null }] } } } : section);
    const saved = await context.request.put(`${base}/api/admin/site-pages/countries`, { data: { action: "draft", expectedVersion: state.version, sections: smuggled }, headers: { origin: base } });
    assert.ok([200, 400].includes(saved.status()), `draft with unknown keys: ${saved.status()}`);
    await openEditor("?preview=1");
    await page.waitForTimeout(1500);
    const text = await page.locator("body").innerText();
    assert.ok(!text.includes(`Fake ${run}`) && !text.includes(`Fake university ${run}`), "stored data never renders cards");
    assert.equal((await cardLayout(page)).cards, activeCountries.length);
    assert.equal(await page.locator("a[href^='javascript:']").count(), 0);
  });

  await check("10. Countries and Universities management still open", async () => {
    for (const [path, heading] of [["/admin/dashboard/countries", /Countries/], ["/admin/dashboard/universities", /^Universities$/]]) {
      const response = await page.goto(`${base}${path}`, { waitUntil: "load", timeout: 180000 });
      assert.equal(response.status(), 200, path);
      await page.getByRole("heading", { level: 1, name: heading }).first().waitFor({ timeout: 60000 });
    }
  });

  await check("11. Country and University records unchanged", async () => assert.deepEqual(await fingerprint(), before));
  await check("browser: no page errors", async () => assert.deepEqual(pageErrors, []));
} finally {
  try {
    const [row] = await db`select status from cms_pages where slug = ${SLUG}`;
    if (row?.status === "published" && context) {
      const state = (await (await context.request.get(`${base}/api/admin/site-pages/countries`)).json()).data;
      await context.request.put(`${base}/api/admin/site-pages/countries`, { data: { action: "unpublish", expectedVersion: state.version }, headers: { origin: base } });
    }
  } catch { /* deleted below */ }
  await db`delete from cms_pages where slug = ${SLUG}`;
  if (browser) await browser.close();
  await db`delete from cms_audit_logs where admin_id in ${db([adminId, viewerId])}`;
  await db`delete from admin_user_roles where user_id in ${db([adminId, viewerId])}`;
  await db`delete from admin_users where id in ${db([adminId, viewerId])}`;
  const left = (await db`select count(*)::int n from cms_pages where slug = ${SLUG}`)[0].n;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  await writeFile(`${OUT}/results.json`, JSON.stringify({ run, passed, failed: results.length - passed, results, rowsLeft: left }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, rowsLeft: left }, null, 2));
  if (results.some((item) => item.result === "FAIL") || left) process.exitCode = 1;
}
