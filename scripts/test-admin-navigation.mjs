// Admin dashboard navigation and layout, end-to-end on the isolated test server/database: sidebar
// sections and order (Website pages in Navbar order, no duplicate Main Page/Home), every destination
// (URL, heading, active highlighting, dropdown expansion), browser Back/Forward and refresh, the
// mobile drawer (hamburger, Escape, backdrop, link closes it), no horizontal overflow or double
// scrollbars from 320px to 1920px, the overview statistics (live database counts, no repeated
// captions), unauthenticated redirects and Sign out. Creates one temporary admin, removed afterwards.
//   npm run test:admin-navigation
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, request } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const adminId = randomUUID();
const password = randomBytes(24).toString("hex");
// Current AdminSidebar structure (components/cms/AdminSidebar.tsx SECTIONS — its declared single
// source of truth): four section headings and collapsible groups; "Lead Management", "Homepage",
// "Countries" live top-level, so WebsitePagesNav hides its duplicate "Home"/"Countries"/"Blog"
// entries (DUPLICATE_LABELS_HIDDEN_IN_SIDEBAR). The suite was re-captured for that redesign.
const SECTION_HEADINGS = ["Overview", "Content management", "Website appearance", "Assets"];
const WEBSITE_PAGES = ["About Us", "Overview", "Our Services", "Career", "Partner With Us", "Collections", "Collections Overview", "Upcoming Events", "Brochures", "Web Stories", "Gallery", "Images", "Videos", "Contact Us", "Legal & Information", "Privacy Policy", "Refund Policy", "Social Awareness"];
const EDITOR_PAGES = [["Homepage", "/admin/dashboard/main-page"], ["Overview", "/admin/dashboard/pages/about-us"], ["Our Services", "/admin/dashboard/pages/services"], ["Career", "/admin/dashboard/pages/career"], ["Partner With Us", "/admin/dashboard/pages/partner-with-us"], ["Collections Overview", "/admin/dashboard/pages/collections"], ["Listing Page Designer", "/admin/dashboard/pages/blog"], ["Upcoming Events", "/admin/dashboard/pages/upcoming-events"], ["Brochures", "/admin/dashboard/pages/brochures"], ["Web Stories", "/admin/dashboard/pages/web-stories"], ["Images", "/admin/dashboard/pages/gallery-images"], ["Videos", "/admin/dashboard/pages/gallery-videos"], ["Contact Us", "/admin/dashboard/pages/contact-us"], ["Privacy Policy", "/admin/dashboard/pages/privacy-policy"], ["Refund Policy", "/admin/dashboard/pages/refund-policy"], ["Social Awareness", "/admin/dashboard/pages/social-awareness"]];
const WIDTHS = [320, 375, 390, 768, 1024, 1440, 1920];
const results = [];
let browser;
let page;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) {
    results.push({ name, result: "FAIL", error: error.message.split("\n").slice(0, 8).join(" ⏎ ") }); console.log("FAIL", name, "-", error.message.split("\n").slice(0, 8).join(" ⏎ "));
    if (process.env.ADMIN_NAV_DEBUG) { console.log(error.message.slice(0, 2500)); await page?.screenshot({ path: `work/admin-nav-fail-${results.length}.png` }).catch(() => {}); }
  }
};

try {
  await assertServerUsesTestDatabase(db, base);
  const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${adminId}, ${`${adminId}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id, role_id) select ${adminId}, id from admin_roles where name = 'content_admin'`;
  const [counts] = await db`select (select count(*)::int from countries) countries, (select count(*)::int from countries where is_active) active_countries, (select count(*)::int from universities) universities`;

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(`${adminId}@test.invalid`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL("**/admin/dashboard");
  const hideDevOverlay = () => page.addStyleTag({ content: "nextjs-portal { display: none !important; }" }).catch(() => {});
  const goto = async (path) => { await page.goto(`${base}${path}`, { waitUntil: "load", timeout: 180000 }); await hideDevOverlay(); await page.waitForTimeout(600); };
  const aside = page.locator("#admin-sidebar");
  const websiteNav = page.getByRole("navigation", { name: "Website pages" });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  // Expand every sidebar group and the Website Pages subgroups: groups persist open/closed state
  // per browser context and default to collapsed (unless they hold the active page), so the
  // suite must not depend on defaults. The state write goes through localStorage and a custom
  // event, so leave the UI a moment to commit before the next read.
  const expandAll = async () => { for (const [scope, group] of [["nav", "Website Pages"], ["nav", "Countries & Universities"], ["nav", "Blogs"], ["nav", "Events"], ["nav", "Image Gallery"], ["web", "About Us"], ["web", "Collections"], ["web", "Gallery"], ["web", "Legal & Information"]]) { const button = (scope === "nav" ? page.getByRole("navigation", { name: "Admin navigation" }) : websiteNav).getByRole("button", { name: group }); if ((await button.getAttribute("aria-expanded")) !== "true") { await button.click(); await page.waitForTimeout(250); } } };

  await check("1. sidebar: four sections in order (Lead Management with leads.read), Website pages in Navbar order, no duplicate Main Page item, account and Sign out", async () => {
    await goto("/admin/dashboard");
    // Permission-based items (Lead Management) appear once /api/admin/me has answered.
    await aside.getByRole("link", { name: "Lead Management" }).waitFor({ timeout: 30000 });
    const labels = await aside.locator("p").evaluateAll((nodes, sections) => nodes.map((node) => node.textContent.trim()).filter((text) => sections.includes(text)), SECTION_HEADINGS);
    assert.deepEqual(labels, SECTION_HEADINGS);
    await expandAll();
    assert.deepEqual((await websiteNav.locator("a, button").allInnerTexts()).map((text) => text.trim()), WEBSITE_PAGES);
    assert.equal(await aside.getByText("Main Page", { exact: true }).count(), 0, "no duplicate Main Page item");
    const admin = page.getByRole("navigation", { name: "Admin navigation" });
    assert.equal(await aside.getByRole("link", { name: "Homepage" }).count(), 1);
    assert.equal(await aside.getByRole("link", { name: "Homepage" }).getAttribute("href"), "/admin/dashboard/main-page");
    assert.equal(await admin.getByRole("link", { name: "Countries", exact: true }).getAttribute("href"), "/admin/dashboard/countries");
    const items = (await admin.locator("a, button").allInnerTexts()).map((text) => text.trim());
    assert.equal(items[0], "Dashboard");
    for (const label of ["Lead Management", "Countries", "Universities", "Navbar", "Footer", "Media Library"]) assert.ok(items.includes(label), label);
    assert.equal(await admin.getByRole("link", { name: "Footer", exact: true }).getAttribute("href"), "/admin/dashboard/global/footer");
    assert.equal(await admin.getByRole("link", { name: "Navbar", exact: true }).getAttribute("href"), "/admin/dashboard/global/navbar");
    assert.ok(await admin.getByRole("link", { name: "Countries", exact: true }).getAttribute("title"), "Countries explains its purpose");
    assert.ok((await aside.innerText()).includes("Administrator") && (await aside.innerText()).includes(`${adminId}@test.invalid`), "account block");
    assert.ok(await aside.getByRole("button", { name: "Sign out" }).isVisible());
    assert.equal(await aside.locator("div.rounded-2xl").count(), 0, "no instructional cards inside the sidebar");
    // Groups expand and collapse with the indicator (the write goes through localStorage and a
    // custom event, so give the sidebar a moment to commit before reading the attribute).
    const gallery = admin.getByRole("button", { name: "Image Gallery" });
    await gallery.click();
    await page.waitForTimeout(300);
    assert.equal(await gallery.getAttribute("aria-expanded"), "false");
    // Collapsed groups keep their children mounted (the reveal animates grid-template-rows), so
    // assert the collapsed content has no height instead of asserting it is removed.
    assert.equal(await admin.locator("#admin-group-gallery").evaluate((el) => el.getBoundingClientRect().height < 1), true, "collapsed group content has no height");
    await gallery.click();
    await page.waitForTimeout(300);
    assert.equal(await gallery.getAttribute("aria-expanded"), "true");
    assert.ok(await admin.getByRole("link", { name: "All Albums" }).isVisible());
  });

  await check("2. every sidebar destination opens its page; active item highlighting; Back/Forward and refresh", async () => {
    for (const [label, href] of EDITOR_PAGES) {
      await goto("/admin/dashboard");
      await expandAll();
      await aside.getByRole("link", { name: label, exact: true }).click();
      await page.waitForURL(`**${href}`);
      await page.getByTestId("component-counts").waitFor({ timeout: 180000 });
    }
    await goto("/admin/dashboard");
    await page.getByRole("navigation", { name: "Admin navigation" }).getByRole("link", { name: "Countries", exact: true }).click();
    await page.waitForURL("**/admin/dashboard/countries");
    await page.getByRole("heading", { name: "All Countries" }).waitFor();
    assert.ok((await page.getByRole("heading", { name: "All Countries" }).boundingBox()).x >= 264, "content starts beside the sidebar");
    assert.equal(await aside.getByRole("link", { name: "Countries", exact: true }).getAttribute("aria-current"), "page");
    assert.equal(await aside.getByRole("link", { name: "Total Countries" }).getAttribute("aria-current"), null, "only the university workflow is highlighted on Countries");
    assert.equal(await page.getByText("Counts update from the CMS database").count(), 0);
    await aside.getByRole("link", { name: "Footer", exact: true }).click();
    await page.waitForURL("**/admin/dashboard/global/footer");
    await page.getByRole("heading", { name: "Footer", exact: true }).waitFor();
    assert.ok(await aside.isVisible(), "the Footer editor has the sidebar");
    assert.ok((await page.getByRole("heading", { name: "Footer", exact: true }).boundingBox()).x >= 264, "Footer editor content starts beside the sidebar");
    assert.equal(await aside.getByRole("link", { name: "Footer", exact: true }).getAttribute("aria-current"), "page");
    await aside.getByRole("link", { name: "Media Library" }).click();
    await page.waitForURL("**/admin/dashboard/media");
    assert.equal(await page.getByRole("heading", { name: "Media Library" }).count(), 1, "one page title");
    assert.ok((await page.getByRole("heading", { name: "Media Library" }).boundingBox()).x >= 264, "Media Library content starts beside the sidebar");
    assert.equal(await aside.getByRole("link", { name: "Media Library" }).getAttribute("aria-current"), "page");
    assert.equal(await page.getByText("Images are stored outside PostgreSQL").count(), 0);
    await aside.getByRole("link", { name: "Countries", exact: true }).click();
    await page.waitForURL("**/admin/dashboard/countries");
    await page.goBack();
    await page.waitForURL("**/admin/dashboard/media");
    await page.getByRole("heading", { name: "Media Library" }).waitFor();
    assert.equal(await aside.getByRole("link", { name: "Media Library" }).getAttribute("aria-current"), "page", "Back restores highlighting");
    await page.goForward();
    await page.waitForURL("**/admin/dashboard/countries");
    await page.reload({ waitUntil: "load" });
    await page.getByRole("heading", { name: "All Countries" }).waitFor();
    assert.equal(await aside.getByRole("link", { name: "Countries", exact: true }).getAttribute("aria-current"), "page", "refresh keeps highlighting");
    await aside.getByRole("link", { name: "Dashboard" }).click();
    await page.waitForURL("**/admin/dashboard");
    await page.getByRole("heading", { name: "Welcome back" }).waitFor();
    assert.equal(await aside.getByRole("link", { name: "Dashboard" }).getAttribute("aria-current"), "page");
    // The consistent header: breadcrumb and one Preview website link on each screen.
    for (const path of ["/admin/dashboard", "/admin/dashboard/countries", "/admin/dashboard/media"]) {
      await goto(path);
      assert.equal(await page.getByRole("navigation", { name: "Breadcrumb" }).count(), 1, `${path} breadcrumb`);
      assert.ok((await page.getByRole("navigation", { name: "Breadcrumb" }).boundingBox()).x >= 264, `${path} header beside the sidebar`);
      assert.equal(await page.getByRole("link", { name: "Preview website" }).count(), 1, `${path} preview link`);
      assert.equal(await page.getByRole("link", { name: "Preview website" }).getAttribute("href"), "/");
    }
  });

  await check("3. overview: live database counts, no repeated captions, welcome heading", async () => {
    await goto("/admin/dashboard");
    const stat = async (label) => Number(await page.locator(`[data-stat="${label}"] p`).last().innerText());
    assert.equal(await stat("Total countries"), counts.countries);
    assert.equal(await stat("Active countries"), counts.active_countries);
    assert.equal(await stat("Total universities"), counts.universities);
    assert.equal(await page.getByText("Live PostgreSQL count").count(), 0);
    assert.equal(await page.getByText("Live counts from the CMS database.").count(), 1);
    assert.ok(await page.getByRole("heading", { name: "Welcome back" }).isVisible());
    assert.equal(await page.getByText("Your content, at a glance.").count(), 0, "hero banner removed");
    assert.equal(await page.getByText("Country page designs").count(), 0);
  });

  await check("4. responsive: drawer below 1024px (hamburger, Escape, backdrop, link), fixed sidebar above; no overflow; one scrollbar", async () => { try {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width < 768 ? 740 : 900 });
      await goto("/admin/dashboard");
      assert.equal(await overflow(), 0, `${width}px: no horizontal overflow`);
      const hamburger = page.getByRole("button", { name: "Open navigation" });
      if (width < 1024) {
        assert.ok(await hamburger.isVisible(), `${width}px: hamburger`);
        const box = await aside.boundingBox();
        assert.ok(!box || box.x + box.width <= 0, `${width}px: drawer closed off-screen`);
        await hamburger.click();
        await page.waitForTimeout(350);
        assert.equal(await hamburger.getAttribute("aria-expanded"), "true");
        assert.ok(await aside.getByRole("link", { name: "Home" }).isVisible(), `${width}px: drawer open`);
        assert.equal(await overflow(), 0, `${width}px: no overflow with the drawer open`);
        const drawer = await aside.boundingBox();
        assert.ok(drawer.width <= width, `${width}px: drawer fits (${drawer.width})`);
        await page.keyboard.press("Escape");
        await page.waitForTimeout(350);
        assert.equal(await hamburger.getAttribute("aria-expanded"), "false", `${width}px: Escape closes`);
        await hamburger.click();
        await page.waitForTimeout(350);
        await page.mouse.click(width - 8, 400);
        await page.waitForTimeout(350);
        assert.equal(await hamburger.getAttribute("aria-expanded"), "false", `${width}px: backdrop closes`);
        await hamburger.click();
        await page.waitForTimeout(350);
        await aside.getByRole("button", { name: "Sign out" }).scrollIntoViewIfNeeded();
        assert.ok(await aside.getByRole("button", { name: "Sign out" }).isVisible(), `${width}px: Sign out reachable`);
        await aside.getByRole("link", { name: "Media Library" }).click();
        await page.waitForURL("**/admin/dashboard/media");
        await page.waitForTimeout(400);
        assert.equal(await hamburger.getAttribute("aria-expanded"), "false", `${width}px: navigating closes the drawer`);
        assert.equal(await page.evaluate(() => document.body.style.overflow), "", `${width}px: page scroll restored`);
        // The Footer editor keeps its own header clear of the hamburger.
        await goto("/admin/dashboard/global/footer");
        const title = await page.getByRole("heading", { name: "Footer", exact: true }).boundingBox();
        assert.ok(title && title.y >= 48, `${width}px: Footer title below the hamburger (${title?.y})`);
        assert.equal(await overflow(), 0, `${width}px: footer editor no overflow`);
      } else {
        assert.ok(!(await hamburger.isVisible()), `${width}px: no hamburger`);
        const box = await aside.boundingBox();
        assert.ok(box && box.x === 0 && box.width === 264, `${width}px: fixed sidebar (${JSON.stringify(box)})`);
        assert.equal(await page.evaluate(() => getComputedStyle(document.body).overflow), "visible", `${width}px: the page scrolls naturally`);
      }
    }
    // Short window: the sidebar's navigation scrolls on its own (the scrolling container moved to
    // the inner <nav> in the collapsible-sidebar redesign); the account block stays reachable.
    await page.setViewportSize({ width: 1440, height: 560 });
    await goto("/admin/dashboard");
    await expandAll();
    const scrolls = await page.getByRole("navigation", { name: "Admin navigation" }).evaluate((node) => node.scrollHeight > node.clientHeight && getComputedStyle(node).overflowY === "auto");
    assert.ok(scrolls, "sidebar navigation scrolls independently when taller than the window");
    await aside.getByRole("button", { name: "Sign out" }).scrollIntoViewIfNeeded();
    assert.ok(await aside.getByRole("button", { name: "Sign out" }).isVisible());
  } finally { await page.setViewportSize({ width: 1440, height: 900 }); } });

  await check("5. unauthenticated visitors are redirected; Sign out ends the session", async () => {
    const anonymous = await request.newContext();
    for (const path of ["/admin/dashboard", "/admin/dashboard/countries", "/admin/dashboard/media", "/admin/dashboard/global/footer", "/admin/dashboard/pages/blog", "/admin/dashboard/main-page"]) {
      const response = await anonymous.get(`${base}${path}`, { maxRedirects: 0 });
      assert.ok([303, 307, 308].includes(response.status()), `${path}: ${response.status()}`);
    }
    await anonymous.dispose();
    await page.setViewportSize({ width: 1440, height: 900 });
    await goto("/admin/dashboard");
    await aside.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL("**/admin/login");
    const after = await context.request.get(`${base}/admin/dashboard`, { maxRedirects: 0 });
    assert.ok([303, 307, 308].includes(after.status()), "session ended");
  });

  await check("browser: no page errors", async () => assert.deepEqual(pageErrors, []));
} finally {
  if (browser) await browser.close();
  await db`delete from cms_audit_logs where admin_id = ${adminId}`;
  await db`delete from admin_user_roles where user_id = ${adminId}`;
  await db`delete from admin_users where id = ${adminId} and email like '%@test.invalid'`;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  await mkdir("work", { recursive: true });
  await writeFile("work/admin-navigation-test-results.json", JSON.stringify({ passed, failed: results.length - passed, results }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed }, null, 2));
  if (results.some((item) => item.result === "FAIL")) process.exitCode = 1;
}
