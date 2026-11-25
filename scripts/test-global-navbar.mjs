// Global Components › Navbar CMS, end-to-end on the isolated test server/database:
//  - access: anonymous 401, no cms.pages.write 403, page redirects
//  - unpublished: the original Navbar (one header per page, Login -> /admin/login)
//  - editor: sidebar link, fields, live preview, Save Draft (public unchanged), version history
//  - validation: admin/API/build paths, javascript:, protocol-relative links, all links hidden
//  - publish: labels/destinations/order/visibility/dropdown items/CTA on several public routes,
//    exactly one header, Login unchanged, the Footer document untouched (independent publishing)
//  - unpublish: the original Navbar again
//  - Footer editor scrolling: the Save/Publish bar stays reachable at the bottom of the long form
// Creates one temporary admin; removes the __navbar document it created.
//   npm run test:global-navbar
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiClient, apiLogin, browserLogin, checker, createTempAdmin, hideDevOverlay, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = [];
const check = checker(results);
const tag = randomUUID().slice(0, 6);
const adminIds = [];
let browser;
let ownsNavbar = false;

const navbarRow = async () => (await db`select id, status from cms_pages where slug = '__navbar'`)[0] ?? null;
const footerRow = async () => (await db`select id, status from cms_pages where slug = '__footer'`)[0] ?? null;

try {
  await assertServerUsesTestDatabase(db, base);
  assert.equal(await navbarRow(), null, "the isolated test DB must not already contain a navbar document");
  const footerBefore = await footerRow();
  const admin = await createTempAdmin(db); adminIds.push(admin.id);
  const leadManager = await createTempAdmin(db, { role: "lead_manager" }); adminIds.push(leadManager.id);
  browser = await chromium.launch({ headless: true });
  const publicPage = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const openPublic = async (path) => { const response = await publicPage.goto(`${base}${path}`, { waitUntil: "load", timeout: 180_000 }); await hideDevOverlay(publicPage); return response; };
  const desktopLinks = () => publicPage.locator("header ul[role=navigation] > li").evaluateAll((items) => items.map((item) => item.textContent.replace(/\s+/g, " ").trim()));

  await check("access: anonymous 401, an admin without cms.pages.write 403, the editor page redirects", async () => {
    const anonymous = await apiClient(base);
    assert.equal((await anonymous.get("/api/admin/navbar")).status(), 401);
    assert.equal((await anonymous.put("/api/admin/navbar", { data: { action: "draft", expectedVersion: 0, sections: [] } })).status(), 401);
    const redirect = await anonymous.get("/admin/dashboard/global/navbar", { maxRedirects: 0 });
    assert.ok([302, 303, 307, 308].includes(redirect.status()));
    const manager = await apiLogin(base, leadManager);
    assert.equal((await manager.get("/api/admin/navbar")).status(), 403);
    assert.equal((await manager.put("/api/admin/navbar", { data: { action: "publish", expectedVersion: 0, sections: [] } })).status(), 403);
    await anonymous.dispose(); await manager.dispose();
  });

  await check("unpublished: the original Navbar, rendered once, Login opens /admin/login", async () => {
    for (const path of ["/", "/contact-us"]) {
      await openPublic(path);
      assert.equal(await publicPage.locator("header").count(), 1, `${path}: one header`);
      assert.deepEqual(await desktopLinks(), ["Home", "About Us", "Collections", "Countries", "Gallery", "Contact Us"]);
      assert.equal(await publicPage.locator("header a.nb-login").getAttribute("href"), "/admin/login");
      assert.equal(await publicPage.locator("header a.nb-contact").getAttribute("href"), "/contact-us");
      assert.equal(await publicPage.locator('header a[href^="/admin/dashboard"], header a[href^="/api"]').count(), 0, "no admin paths");
    }
  });

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  await browserLogin(page, base, admin);
  const openEditor = async () => { await page.goto(`${base}/admin/dashboard/global/navbar`, { waitUntil: "load", timeout: 180_000 }); await hideDevOverlay(page); await page.getByTestId("navbar-dirty-state").waitFor({ timeout: 120_000 }); };
  const acceptConfirmation = async (label) => { const dialog = page.getByRole("alertdialog"); await dialog.waitFor(); await dialog.getByRole("button", { name: label, exact: true }).click(); };
  const linksField = page.locator('fieldset[data-field="links"]');
  const marker = `About ${tag}`;

  await check("editor: Global Components › Navbar in the sidebar; fields hold the original content; live preview", async () => {
    await page.goto(`${base}/admin/dashboard`, { waitUntil: "load", timeout: 180_000 });
    const link = page.getByRole("link", { name: "Navbar", exact: true });
    assert.equal(await link.getAttribute("href"), "/admin/dashboard/global/navbar");
    await link.click();
    await page.getByTestId("navbar-dirty-state").waitFor({ timeout: 120_000 });
    assert.equal(await page.getByTestId("global-navbar-status").innerText(), "Original navbar");
    assert.equal(await linksField.locator("[data-row]").count(), 6);
    assert.equal(await linksField.locator('[data-row="1"] input').first().inputValue(), "About Us");
    assert.equal(await page.locator("[data-testid=global-navbar-preview] header").count(), 1, "preview renders the Navbar");
    await linksField.locator('[data-row="1"] input').first().fill(marker);
    await page.locator("[data-testid=global-navbar-preview] header").getByText(marker).waitFor({ timeout: 10_000 });
    assert.equal(await page.getByTestId("navbar-dirty-state").innerText(), "Unsaved navbar changes");
  });

  await check("Save Draft keeps the public Navbar unchanged", async () => {
    await page.getByRole("button", { name: "Save Draft" }).click();
    ownsNavbar = true;
    await page.getByRole("status").filter({ hasText: "Navbar draft saved" }).waitFor({ timeout: 30_000 });
    assert.equal((await navbarRow()).status, "draft");
    await openPublic("/");
    assert.ok(!(await desktopLinks()).includes(marker), "draft is not public");
  });

  await check("validation: admin/API/build paths, javascript:, //host links and hiding every link are refused", async () => {
    const api = await apiLogin(base, admin);
    const current = await (await api.get("/api/admin/navbar")).json();
    const section = current.data.saved.sections[0];
    const version = current.data.version;
    const put = (data) => api.put("/api/admin/navbar", { data: { action: "draft", expectedVersion: version, sections: [{ ...section, data: { ...section.data, ...data } }] } });
    const links = section.data.links;
    for (const href of ["/admin/dashboard", "/api/admin/leads", "/_next/static/x.js", "javascript:alert(1)", "//evil.example/", "mailto:x@test.invalid"]) {
      const response = await put({ links: links.map((link, index) => index === 0 ? { ...link, href } : link) });
      assert.equal(response.status(), 400, `${href} refused`);
    }
    assert.equal((await put({ contactHref: "/admin/login" })).status(), 400, "CTA cannot point at admin");
    assert.equal((await put({ aboutItems: section.data.aboutItems.map((item) => ({ ...item, href: "/api/x" })) })).status(), 400, "dropdown links validated");
    assert.equal((await put({ links: links.map((link) => ({ ...link, hidden: true })) })).status(), 400, "at least one link");
    assert.equal((await put({ links: links.map((link, index) => index === 0 ? { ...link, menu: "everything" } : link) })).status(), 400, "unknown dropdown");
    assert.equal((await api.put("/api/admin/navbar", { data: { action: "draft", expectedVersion: version, sections: [{ ...section, visible: false }] } })).status(), 400, "cannot hide the navbar");
    assert.equal((await api.put("/api/admin/navbar", { data: { action: "draft", expectedVersion: version + 5, sections: [section] } })).status(), 409, "stale version");
    assert.equal((await api.put("/api/admin/navbar", { data: { action: "draft", expectedVersion: version, sections: [section] }, headers: { Origin: "https://attacker.example" } })).status(), 403, "CSRF");
    await api.dispose();
  });

  await check("publish: new label, order, hidden link, dropdown item and CTA appear on every public page; Login unchanged; Footer untouched", async () => {
    await openEditor();
    // Move "Contact Us" before "Gallery", hide "Home", rename a dropdown item and the CTA.
    await linksField.locator('[data-row="5"]').getByRole("button", { name: "Move Navigation link up" }).click();
    await linksField.locator('[data-row="0"]').getByLabel("Hide this link").check();
    const about = page.locator('fieldset[data-field="aboutItems"]');
    await about.locator('[data-row="1"] input').first().fill(`Services ${tag}`);
    await page.locator("label", { hasText: /^Contact button label/ }).locator("input").fill(`Talk ${tag}`);
    await page.getByRole("button", { name: "Publish Navbar" }).click();
    await acceptConfirmation("Publish");
    await page.getByRole("status").filter({ hasText: "Navbar published across the website" }).waitFor({ timeout: 30_000 });
    assert.equal((await navbarRow()).status, "published");
    for (const path of ["/", "/contact-us", "/about-us", "/privacy-policy"]) {
      const response = await openPublic(path);
      assert.equal(response.status(), 200, path);
      assert.equal(await publicPage.locator("header").count(), 1, `${path}: one header`);
      assert.deepEqual(await desktopLinks(), [marker, "Collections", "Countries", "Contact Us", "Gallery"], `${path}: links`);
      assert.equal(await publicPage.locator("header a.nb-login").getAttribute("href"), "/admin/login", "Login unchanged");
      assert.match(await publicPage.locator("header a.nb-contact").innerText(), new RegExp(`Talk ${tag}`));
    }
    await publicPage.locator("header ul[role=navigation] > li").first().hover();
    await publicPage.locator("header [role=dialog]").getByText(`Services ${tag}`).waitFor({ timeout: 10_000 });
    assert.equal(await publicPage.locator("header [role=dialog] a", { hasText: `Services ${tag}` }).getAttribute("href"), "/about-us/services");
    assert.deepEqual(await footerRow(), footerBefore, "Footer document unchanged");
  });

  await check("mobile: the published labels appear in the mobile menu and its submenus", async () => {
    const mobile = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await mobile.goto(`${base}/`, { waitUntil: "load", timeout: 180_000 });
    await hideDevOverlay(mobile);
    // Tap until the hydrated button opens the drawer.
    const menu = mobile.locator("#mobile-nav-menu");
    for (let attempt = 0; attempt < 10 && !(await menu.isVisible()); attempt += 1) {
      await mobile.getByRole("button", { name: "Open menu" }).click().catch(() => {});
      await mobile.waitForTimeout(700);
    }
    await menu.getByText(marker).waitFor();
    assert.equal(await menu.getByText("Home", { exact: true }).count(), 0, "hidden link not shown");
    await menu.getByRole("button", { name: marker }).click();
    await menu.getByText(`Services ${tag}`).waitFor();
    assert.match(await menu.innerText(), new RegExp(`Talk ${tag}`));
    await mobile.context().close();
  });

  await check("version history lists the saved versions and loads one into the editor", async () => {
    await openEditor();
    const options = await page.locator("#navbar-history option").count();
    assert.ok(options >= 3, "draft + published versions listed");
    await page.locator("#navbar-history").selectOption({ index: options - 1 });
    await page.getByRole("button", { name: "Load version" }).click();
    await page.getByRole("status").filter({ hasText: "loaded into the editor" }).waitFor();
    assert.equal(await linksField.locator('[data-row="1"] input').first().inputValue(), marker, "oldest version (the draft) loaded");
  });

  await check("unpublish restores the original Navbar everywhere", async () => {
    await openEditor();
    await page.getByRole("button", { name: "Unpublish", exact: true }).click();
    await acceptConfirmation("Unpublish");
    await page.getByRole("status").filter({ hasText: "Navbar unpublished" }).waitFor({ timeout: 30_000 });
    for (const path of ["/", "/contact-us"]) {
      await openPublic(path);
      assert.deepEqual(await desktopLinks(), ["Home", "About Us", "Collections", "Countries", "Gallery", "Contact Us"]);
      assert.equal(await publicPage.locator("header a.nb-contact").innerText(), "Contact Us");
    }
  });

  await check("Footer editor scrolling: the Save/Publish bar stays in view at the bottom of the long form (1440, 1024, 390)", async () => {
    for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`${base}/admin/dashboard/global/footer`, { waitUntil: "load", timeout: 180_000 });
      await hideDevOverlay(page);
      await page.getByTestId("footer-dirty-state").waitFor({ timeout: 120_000 });
      const settings = page.locator('section[aria-label="Footer settings"]');
      const last = settings.locator("input, textarea, select").last();
      await last.scrollIntoViewIfNeeded();
      await last.focus();
      const box = await last.boundingBox();
      const bar = await page.locator('header[aria-label="Footer actions"]').boundingBox();
      assert.ok(bar && bar.y >= -1 && bar.y < 40, `${width}: action bar pinned to the top (y=${bar?.y})`);
      assert.ok(box && box.y >= bar.y + bar.height - 1, `${width}: focused field is not hidden under the bar`);
      const publish = page.getByRole("button", { name: /^(Publish|Update) Footer$/ });
      const publishBox = await publish.boundingBox();
      assert.ok(publishBox && publishBox.y >= 0 && publishBox.y + publishBox.height <= height, `${width}: Publish button visible`);
      const docOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.equal(docOverflow, 0, `${width}: no horizontal overflow`);
      if (width >= 1280) {
        const preview = await page.locator('section[aria-label="Footer preview"]').boundingBox();
        assert.ok(preview && preview.y >= 0 && preview.y < height, "preview stays in view beside the form");
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  });
} finally {
  if (browser) await browser.close();
  if (ownsNavbar) {
    const row = await navbarRow();
    if (row) {
      await db`delete from cms_audit_logs where entity_id = ${row.id}`;
      await db`delete from cms_pages where id = ${row.id} and slug = '__navbar' and created_by in ${db(adminIds)}`;
    }
  }
  await removeTempAdmins(db, adminIds);
  const left = await navbarRow();
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  await mkdir("work", { recursive: true });
  await writeFile("work/global-navbar-test-results.json", JSON.stringify({ passed, failed: results.length - passed, results, navbarLeft: Boolean(left) }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, navbarLeft: Boolean(left) }, null, 2));
  if (results.some((item) => item.result === "FAIL") || left) process.exitCode = 1;
}
