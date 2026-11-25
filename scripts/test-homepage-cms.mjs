// Main Page (homepage CMS) end-to-end: sidebar link, component inventory and order, original
// content, editing text/images/links, add/remove/reorder, drafts, reload, private preview, publish,
// update, unpublish, version history, responsive layout, permissions, CSRF, invalid input and
// concurrent saves. Isolated test database/server only; the homepage CMS page it creates is deleted.
//   npm run test:homepage-cms
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { chromium, request } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const adminId = randomUUID();
const viewerId = randomUUID();
const password = randomBytes(24).toString("hex");
const HOMEPAGE_SLUG = "__homepage";
const ABOUT_IMAGE_LABEL = "Main image";
const ORIGINAL_ORDER = ["hero-banner", "search-bar", "partners-marquee", "our-strength", "mbbs-abroad-hero", "big-news", "ambassador", "testimonials", "about", "personalised-services", "globally-recognized-universities", "search-section", "latest-blogs", "mbbs-abroad", "meet-our-team", "expert-counselling", "freshers-party", "enroll-now", "mbbs-countries"];
const results = [];
let browser;
let page;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) {
    results.push({ name, result: "FAIL", error: error.message.split("\n")[0] }); console.log("FAIL", name, "-", error.message.split("\n")[0]);
    if (process.env.HOMEPAGE_CMS_DEBUG) { console.log(error.message.slice(0, 2500)); await page?.screenshot({ path: `work/homepage-cms-fail-${results.length}.png` }).catch(() => {}); }
  }
};
const makeAdmin = async (id, role) => {
  const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${id}, ${`${id}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  if (role) await db`insert into admin_user_roles (user_id, role_id) select ${id}, id from admin_roles where name = ${role}`;
};
const fingerprint = async () => (await db`select
  (select md5(coalesce(string_agg(to_jsonb(u)::text, '' order by u.id), '')) from universities u) universities,
  (select md5(coalesce(string_agg(to_jsonb(c)::text, '' order by c.id), '')) from countries c) countries,
  (select md5(coalesce(string_agg(to_jsonb(p)::text, '' order by p.id), '')) from cms_pages p where p.slug <> ${HOMEPAGE_SLUG}) other_pages,
  (select count(*)::int from cms_sections s join cms_pages p on p.id = s.page_id where p.slug <> ${HOMEPAGE_SLUG}) other_sections,
  (select count(*)::int from cms_media) media`)[0];

try {
  await assertServerUsesTestDatabase(db, base);
  assert.equal((await db`select count(*)::int n from cms_pages where slug = ${HOMEPAGE_SLUG}`)[0].n, 0, "a homepage CMS page already exists in the test copy; refresh with npm run test:db:setup");
  const before = await fingerprint();
  const [media] = await db`select file_url from cms_media order by created_at limit 1`;
  assert.ok(media, "the test database needs one Media Library image");
  await makeAdmin(adminId, "content_admin");
  await makeAdmin(viewerId, null); // signed in, but without cms.pages.write

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("dialog", (dialog) => void dialog.accept());
  const login = async (target, id) => {
    await target.goto(`${base}/admin/login`);
    await target.getByLabel("Email Address").fill(`${id}@test.invalid`);
    await target.getByLabel("Password").fill(password);
    await target.getByRole("button", { name: "Sign in to admin" }).click();
    await target.waitForURL("**/admin/dashboard");
  };
  await login(page, adminId);
  const api = (method, body, headers = {}) => context.request.fetch(`${base}/api/admin/homepage`, { method, data: body, headers: { origin: base, ...headers } });
  const settings = page.getByTestId("component-settings");
  const rows = page.locator("ol[aria-label='Homepage components'] > li");
  const select = async (type) => { const row = page.locator(`li[data-component-type="${type}"]`).first(); await row.locator("button").first().click(); const id = await row.getAttribute("data-section-id"); await settings.and(page.locator(`[data-section-id="${id}"]`)).waitFor(); return settings; };
  // The Next.js development-mode indicator (absent in production) overlaps parts of the editor header.
  const hideDevOverlay = () => page.addStyleTag({ content: "nextjs-portal { display: none !important; }" }).catch(() => {});
  const openEditor = async () => { await page.goto(`${base}/admin/dashboard/main-page`); await page.getByTestId("component-counts").waitFor({ timeout: 120000 }); await hideDevOverlay(); await page.waitForTimeout(1500); };
  const put = async (label, menu = false) => {
    // Publish actions use the shared accessible confirmation dialog.
    const [response] = await Promise.all([
      page.waitForResponse((response) => response.url().endsWith("/api/admin/homepage") && response.request().method() === "PUT", { timeout: 60000 }),
      (async () => {
        if (menu) { await hideDevOverlay(); await page.bringToFront(); await page.getByRole("button", { name: "More actions" }).click(); await page.getByRole("menuitem", { name: label }).click(); }
        else await page.getByRole("button", { name: label }).click();
        const action = label === "Publish" ? "Publish" : label === "Update Published Page" ? "Update" : label === "Unpublish" ? "Unpublish" : null;
        if (action) { const dialog = page.getByRole("alertdialog"); await dialog.waitFor(); await dialog.getByRole("button", { name: action, exact: true }).click(); }
      })(),
    ]);
    assert.equal(response.status(), 200, `${label}: ${await response.text()}`);
    await page.waitForTimeout(400);
  };
  const homeText = async (viewport = { width: 1440, height: 900 }) => {
    const viewer = await context.newPage({ viewport });
    try { const response = await viewer.goto(`${base}/`, { waitUntil: "load", timeout: 180000 }); await viewer.waitForTimeout(2000); return { status: response.status(), text: (await viewer.locator("main").innerText()).replace(/\s+/g, " "), html: await viewer.locator("main").innerHTML() }; }
    finally { await viewer.close(); }
  };
  const heroMarker = `CMS hero ${run}`;
  const publicBefore = await homeText();

  await check("1. Home (the Main Page editor) appears in the sidebar below Overview and opens the editor", async () => {
    await page.goto(`${base}/admin/dashboard`);
    const nav = page.getByRole("navigation", { name: "Admin navigation" });
    await nav.getByRole("link", { name: "Homepage" }).waitFor({ timeout: 30000 });
    const items = await nav.locator("a, button").evaluateAll((nodes) => nodes.map((node) => node.textContent.trim()));
    assert.ok(items.includes("Homepage"), "homepage is a visible sidebar destination");
    assert.ok(!items.includes("Main Page"), "no duplicate Main Page item");
    await nav.getByRole("link", { name: "Homepage" }).click();
    await page.waitForURL("**/admin/dashboard/main-page");
    await hideDevOverlay();
    await page.goto(`${base}/admin/dashboard/countries`);
    const shellNav = page.getByRole("navigation", { name: "Admin navigation" });
    await shellNav.getByRole("link", { name: "Homepage" }).waitFor({ timeout: 30000 });
    assert.ok(await shellNav.getByRole("link", { name: "Homepage" }).count(), "the same sidebar exposes Homepage on every CMS screen");
  });

  await check("2-4. inventory: 19 components in the original order with the original content", async () => {
    await openEditor();
    const types = await rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-component-type")));
    assert.deepEqual(types, ORIGINAL_ORDER);
    assert.match(await page.getByTestId("component-counts").innerText(), /19 Total · 19 Visible/);
    assert.match(await page.getByTestId("page-source").innerText(), /Loaded from the current homepage/);
    assert.equal(await page.getByTestId("page-status").innerText(), "Original homepage");
    const hero = await select("hero-banner");
    assert.equal(await hero.getByLabel("Headline line 1 — start").inputValue(), "Study In");
    const preview = page.locator("[data-home-page=editor]");
    assert.equal(await preview.locator("[data-home-section]").count(), 19);
    assert.ok((await preview.innerText()).includes("Study In"), "preview renders the real hero");
  });

  await check("5-6. editing text and replacing an image updates the live preview", async () => {
    const hero = await select("hero-banner");
    await hero.getByLabel("Headline line 1 — start").fill(heroMarker);
    await page.waitForTimeout(500);
    assert.ok((await page.locator("[data-home-page=editor]").innerText()).includes(heroMarker));
    const about = await select("about");
    await about.getByLabel(ABOUT_IMAGE_LABEL, { exact: true }).fill(media.file_url);
    await page.waitForTimeout(500);
    assert.ok(await page.locator(`[data-home-page=editor] [data-home-type=about] img[src*="${encodeURIComponent(media.file_url).slice(0, 20)}"], [data-home-page=editor] [data-home-type=about] img[src*="${media.file_url.slice(0, 20)}"]`).count() > 0, "about image replaced in the preview");
    assert.match(await page.getByTestId("save-state").innerText(), /Not saved|Unsaved/);
  });

  await check("16-17. link editing: unsafe and non-existent destinations are refused before saving", async () => {
    const hero = await select("hero-banner");
    const link = hero.getByLabel("Main button link");
    await link.fill("javascript:alert(1)");
    assert.ok(await hero.getByRole("alert").filter({ hasText: /Not allowed/ }).count() > 0);
    await link.fill("/this-page-does-not-exist");
    assert.ok(await hero.getByRole("alert").filter({ hasText: /does not exist/ }).count() > 0);
    const before = (await db`select count(*)::int n from cms_page_versions`)[0].n;
    await page.getByRole("button", { name: "Save Draft" }).click();
    await page.getByTestId("save-errors").waitFor();
    assert.equal((await db`select count(*)::int n from cms_page_versions`)[0].n, before, "nothing saved");
    await link.fill("/contact-us");
    await page.getByRole("button", { name: "Dismiss error" }).click();
  });

  await check("7-9. add, reorder and remove components (single-instance components cannot be duplicated)", async () => {
    await page.getByRole("button", { name: "Add Component" }).click();
    assert.ok(await page.getByRole("button", { name: "Add Hero banner" }).isDisabled(), "hero cannot be added twice");
    await page.getByRole("button", { name: "Add Our strength in numbers" }).click();
    assert.equal(await rows.count(), 20);
    await page.locator("li[data-component-type='partners-marquee']").first().locator("button").first().click();
    assert.ok(await page.getByRole("button", { name: "Duplicate Our partners" }).isEnabled());
    await page.getByRole("button", { name: "Move component down" }).click();
    let types = await rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-component-type")));
    assert.equal(types[2], "our-strength"); assert.equal(types[3], "partners-marquee");
    await page.locator("li[data-component-type='partners-marquee']").first().locator("button").first().click();
    await page.getByRole("button", { name: "Move component up" }).click();
    await page.locator("li[data-component-type='our-strength']").last().locator("button").first().click();
    await page.getByRole("button", { name: /^Remove Our strength/ }).click();
    const removeDialog = page.getByRole("alertdialog"); await removeDialog.waitFor(); await removeDialog.getByRole("button", { name: "Remove", exact: true }).click();
    types = await rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-component-type")));
    assert.deepEqual(types, ORIGINAL_ORDER);
    const previewTypes = await page.locator("[data-home-page=editor] [data-home-section]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-home-type")));
    assert.deepEqual(previewTypes, ORIGINAL_ORDER, "preview order follows the list");
  });

  await check("10-11. Save Draft keeps the live homepage unchanged; reload restores the draft", async () => {
    await put("Save Draft");
    assert.equal(await page.getByTestId("page-status").innerText(), "Draft (not live)");
    const live = await homeText();
    assert.equal(live.text, publicBefore.text, "live homepage unchanged by a draft");
    await openEditor();
    const hero = await select("hero-banner");
    assert.equal(await hero.getByLabel("Headline line 1 — start").inputValue(), heroMarker);
    assert.match(await page.getByTestId("page-source").innerText(), /saved homepage draft/);
  });

  await check("12. private preview shows the draft; anonymous and no-permission users are refused", async () => {
    const previewPromise = context.waitForEvent("page");
    await page.getByRole("button", { name: "Preview Page" }).click();
    const preview = await previewPromise;
    await preview.waitForURL(/main-page\?preview=1/);
    await preview.getByText("Private draft preview", { exact: false }).waitFor();
    assert.ok((await preview.locator("body").innerText()).includes(heroMarker));
    assert.equal(await preview.locator("[data-editor-placeholder]").count(), 0, "no editor placeholders in the full preview");
    await preview.close();
    const anonymous = await request.newContext();
    assert.equal((await anonymous.get(`${base}/api/admin/homepage`)).status(), 401);
    const redirected = await anonymous.get(`${base}/admin/dashboard/main-page?preview=1`, { maxRedirects: 0 });
    assert.ok([303, 307, 308].includes(redirected.status()));
    await anonymous.dispose();
    const viewer = await browser.newContext();
    const viewerPage = await viewer.newPage();
    await login(viewerPage, viewerId);
    assert.equal((await viewer.request.get(`${base}/api/admin/homepage`)).status(), 403, "admin without cms.pages.write");
    const page403 = await viewer.request.get(`${base}/admin/dashboard/main-page`, { maxRedirects: 0 });
    assert.ok([303, 307, 308].includes(page403.status()), "editor page redirects without permission");
    await viewer.close();
  });

  await check("13. publish shows the CMS homepage at / with the real components and no placeholders", async () => {
    await put("Publish");
    assert.equal(await page.getByTestId("page-status").innerText(), "Published");
    const live = await homeText();
    assert.equal(live.status, 200);
    assert.ok(live.text.includes(heroMarker), "published hero text");
    assert.doesNotMatch(live.text, /editor only/i);
    assert.ok(!live.html.includes("data-home-page=\"editor\""));
    const sectionCount = (await db`select count(*)::int n from cms_sections s join cms_pages p on p.id = s.page_id where p.slug = ${HOMEPAGE_SLUG}`)[0].n;
    assert.equal(sectionCount, 19);
  });

  await check("13b. published Big News auto-advances every 5s, wraps last-to-first, moves horizontally and has no visible controls", async () => {
    const publicContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const publicPage = await publicContext.newPage();
    try {
      await publicPage.goto(`${base}/`, { waitUntil: "load" });
      const section = publicPage.locator("section.bn-section");
      await section.scrollIntoViewIfNeeded();
      const panelCount = await publicPage.locator("section.bn-section > .bn-panel").count();
      assert.ok(panelCount >= 2, "Big News has more than one slide");
      const activeSlide = () => publicPage.evaluate(() => document.querySelector("section.bn-section .bn-panel:not([aria-hidden='true'])")?.getAttribute("aria-label"));
      const activeTranslate = () => publicPage.evaluate(() => {
        const panel = document.querySelector("section.bn-section .bn-panel:not([aria-hidden='true'])");
        return panel ? new DOMMatrixReadOnly(getComputedStyle(panel).transform).m41 : null;
      });
      // Pointer resting over the section must not stop playback.
      const box = await section.boundingBox();
      await publicPage.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      const changes = [];
      let last = await activeSlide();
      const initialSlide = last;
      const started = Date.now();
      const deadline = started + (panelCount + 1) * 5000 + 2000;
      while (Date.now() < deadline && changes.length < panelCount + 1) {
        await publicPage.waitForTimeout(100);
        const now = await activeSlide();
        if (now !== last) {
          // The entering slide must travel horizontally: some frame sits between its start and its rest position.
          let travelled = false;
          for (let frame = 0; frame < 12 && !travelled; frame++) {
            await publicPage.waitForTimeout(60);
            const x = await activeTranslate();
            if (x !== null && Math.abs(x) > 5 && Math.abs(x) < 1000) travelled = true;
          }
          changes.push({ at: Date.now() - started, slide: now, travelled });
          last = now;
        }
      }
      assert.ok(changes.length >= panelCount + 1, `expected ${panelCount + 1} slide changes (one full cycle plus the wrap), saw ${changes.length}`);
      for (let i = 1; i < changes.length; i++) {
        const gap = changes[i].at - changes[i - 1].at;
        assert.ok(gap >= 4500 && gap <= 6500, `slide interval ${gap}ms should be about 5000ms`);
      }
      for (const change of changes) assert.ok(change.travelled, `slide ${change.slide} must slide in horizontally, not jump`);
      // The wrap: after the last slide, the first slide returns.
      assert.equal(changes[panelCount - 1].slide, initialSlide, "last slide wraps back to the first");
      // Visible navigation: no control in the section is visible at rest (keyboard pause is opacity 0 until focused).
      const visibleControls = await publicPage.evaluate(() => [...document.querySelectorAll("section.bn-section button")].filter((b) => getComputedStyle(b).visibility !== "hidden" && parseFloat(getComputedStyle(b).opacity) > 0.5 && b.getBoundingClientRect().height > 0).length);
      assert.equal(visibleControls, 0, "no visible navigation or pause control at rest");
      // Keyboard pause: focusing the control reveals it, Enter pauses, Enter resumes.
      const pause = publicPage.locator("section.bn-section button.bn-pause-focus");
      await pause.focus();
      await publicPage.waitForTimeout(300);
      assert.equal(await pause.evaluate((el) => getComputedStyle(el).opacity), "1", "keyboard focus reveals the pause control");
      await publicPage.keyboard.press("Enter");
      const pausedAt = await activeSlide();
      await publicPage.waitForTimeout(5800);
      assert.equal(await activeSlide(), pausedAt, "Enter pauses playback");
      await publicPage.keyboard.press("Enter");
      await publicPage.waitForFunction((from) => document.querySelector("section.bn-section .bn-panel:not([aria-hidden='true'])")?.getAttribute("aria-label") !== from, pausedAt, { timeout: 7000 });
    } finally {
      await publicContext.close();
    }
  });

  await check("14. updating the published homepage", async () => {
    const hero = await select("hero-banner");
    await hero.getByLabel("Headline line 1 — start").fill(`${heroMarker} v2`);
    await put("Save Draft");
    assert.equal(await page.getByTestId("page-status").innerText(), "Published · draft changes");
    assert.ok((await homeText()).text.includes(heroMarker) && !(await homeText()).text.includes(`${heroMarker} v2`), "live unchanged until update");
    await put("Update Published Page");
    assert.ok((await homeText()).text.includes(`${heroMarker} v2`));
  });

  await check("15. unpublish brings back the original homepage exactly", async () => {
    await put("Unpublish", true);
    assert.equal(await page.getByTestId("page-status").innerText(), "Draft (not live)");
    const live = await homeText();
    assert.equal(live.text, publicBefore.text, "original homepage restored");
  });

  await check("version history lists every save and loads an earlier version", async () => {
    await hideDevOverlay(); await page.bringToFront();
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Version history" }).click();
    const dialog = page.getByRole("dialog", { name: "Version history" });
    await dialog.locator("li").first().waitFor(); // the list is fetched after the dialog opens; count() does not wait
    const versions = await dialog.locator("li").count();
    assert.ok(versions >= 4, `${versions} versions`);
    await dialog.locator("li").last().getByRole("button", { name: "Load into editor" }).click();
    const hero = await select("hero-banner");
    assert.equal(await hero.getByLabel("Headline line 1 — start").inputValue(), heroMarker, "first draft loaded");
  });

  await check("20-22. CSRF, invalid input and stale saves are rejected", async () => {
    const [{ v }] = await db`select coalesce(max(version_number), 0)::int v from cms_page_versions pv join cms_pages p on p.id = pv.page_id where p.slug = ${HOMEPAGE_SLUG}`;
    const csrf = await api("PUT", { action: "unpublish", expectedVersion: v }, { origin: "https://evil.example" });
    assert.equal(csrf.status(), 403);
    const invalid = await api("PUT", { action: "draft", expectedVersion: v, sections: [{ id: randomUUID(), type: "hero-banner", visible: true, data: { primaryCtaHref: "javascript:alert(1)", hack: 1 } }] });
    assert.equal(invalid.status(), 400);
    const body = await invalid.json();
    assert.ok(body.error.fieldErrors.some((item) => /javascript|Use a site path|unsupported|Unrecognized/i.test(item)), JSON.stringify(body));
    const unknown = await api("PUT", { action: "draft", expectedVersion: v, sections: [{ id: randomUUID(), type: "not-a-component", visible: true, data: {} }] });
    assert.equal(unknown.status(), 400);
    const stale = await api("PUT", { action: "draft", expectedVersion: v - 1, sections: [] });
    assert.equal(stale.status(), 409);
    const current = await api("GET");
    const saved = (await current.json()).data;
    const [a, b] = await Promise.all([api("PUT", { action: "draft", expectedVersion: saved.version, sections: saved.saved.sections }), api("PUT", { action: "draft", expectedVersion: saved.version, sections: saved.saved.sections })]);
    assert.deepEqual([a.status(), b.status()].sort(), [200, 409], "concurrent saves: exactly one wins");
    const empty = await api("PUT", { action: "publish", expectedVersion: saved.version + 1, sections: saved.saved.sections.map((section) => ({ ...section, visible: false })) });
    assert.equal(empty.status(), 400, "cannot publish an empty homepage");
  });

  await check("18. responsive editor: no horizontal overflow at 320-1920px; mobile tabs", async () => {
    await openEditor();
    for (const width of [320, 375, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
      await page.waitForTimeout(500);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.equal(overflow, 0, `${width}px overflow`);
    }
    await page.setViewportSize({ width: 375, height: 800 });
    await page.getByRole("navigation", { name: "Editor sections" }).getByRole("button", { name: "Components" }).click();
    assert.ok(await rows.first().isVisible());
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await check("23-24. public homepage at mobile width and other records are unchanged", async () => {
    const mobile = await homeText({ width: 390, height: 844 });
    assert.equal(mobile.status, 200);
    assert.deepEqual(await fingerprint(), before);
  });
  await check("browser: no page errors", async () => assert.deepEqual(pageErrors, []));
} finally {
  if (browser) await browser.close();
  await db`delete from cms_pages where slug = ${HOMEPAGE_SLUG}`;
  await db`delete from cms_audit_logs where admin_id in ${db([adminId, viewerId])}`;
  await db`delete from admin_user_roles where user_id in ${db([adminId, viewerId])}`;
  await db`delete from admin_users where id in ${db([adminId, viewerId])}`;
  const left = (await db`select count(*)::int n from cms_pages where slug = ${HOMEPAGE_SLUG}`)[0].n;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  await writeFile("work/homepage-cms-test-results.json", JSON.stringify({ run, passed, failed: results.length - passed, results, homepageRowsLeft: left }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, homepageRowsLeft: left }, null, 2));
  if (results.some((item) => item.result === "FAIL") || left) process.exitCode = 1;
}
