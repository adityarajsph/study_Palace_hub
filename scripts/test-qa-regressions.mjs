// Regression checks for the Codex QA findings (2026-11-13), read-only on the isolated test server/database:
//  1. Homepage fallback is deterministic: the server HTML (no JavaScript), the first paint and the settled
//     page show the same text, and the "Study MBBS abroad" cards are the live Countries catalogue from the
//     first paint (QA: "unpublish did not restore the original homepage exactly" was this swap).
//  2. The two QA 404 links (/universities/novi-sad-university, /universities/tashkent-university) are
//     no longer linked from any page that shows the destination cards, and the cards open a working page
//     when clicked in a browser (their real entry point).
//  3. Navbar at 320/375/390/768 (mobile drawer) and 1024/1440/1920 (desktop bar): Home is visible and
//     opens "/", and every Navbar destination answers below 400. The drawer is opened only after React
//     has hydrated the button (QA tapped a not-yet-hydrated button on a cold dev server).
// Nothing is written to the database.   npm run test:qa-regressions
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { checker, hideDevOverlay } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = [];
const check = checker(results);
const QA_404 = ["/universities/novi-sad-university", "/universities/tashkent-university"];
const CARD_PAGES = ["/", "/collections/blog", "/web-stories", "/gallery/images"];
const MOBILE = (process.env.QA_MOBILE_WIDTHS ?? "320,375,390,768").split(",").map(Number);
const DESKTOP = [1024, 1440, 1920];
const words = (text) => text.replace(/\s+/g, " ").trim();
let browser;

/**
 * Resolves once the page's React tree has committed (its event handlers are live). The App Router writes its
 * own entry into history.state when the root commits; React attaches `__reactProps` earlier (during render),
 * so that is not a reliable signal — a click between the two is dropped. The element must also be present.
 */
const waitHydrated = (page, selector) => page.waitForFunction((css) =>
  Boolean(document.querySelector(css) && history.state && history.state.__PRIVATE_NEXTJS_INTERNALS_TREE !== undefined),
selector, { timeout: 120000 });

const statusOf = async (path) => (await fetch(`${base}${path}`, { redirect: "follow" })).status;

try {
  await assertServerUsesTestDatabase(db, base);
  browser = await chromium.launch();
  // Warm the dev server so compile time is not measured as page behaviour.
  for (const path of ["/", "/about-us", ...CARD_PAGES]) await fetch(`${base}${path}`).catch(() => {});

  await check("1. homepage: server HTML, first paint and settled page are identical; country cards come from the catalogue", async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const nojs = await (await browser.newContext({ javaScriptEnabled: false })).newPage({ viewport: { width: 1440, height: 900 } });
    try {
      await nojs.goto(`${base}/`, { waitUntil: "load", timeout: 120000 });
      const server = words(await nojs.locator("main").innerText());
      await page.goto(`${base}/`, { waitUntil: "load", timeout: 120000 });
      const firstPaint = words(await page.locator("main").innerText());
      // Settled = after hydration (router commit) and the client catalogue fetch. Video embeds can keep the
      // network busy, so "networkidle" is best effort only.
      await waitHydrated(page, "main");
      await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(3000);
      const settled = words(await page.locator("main").innerText());
      assert.equal(firstPaint, settled, "first paint equals the settled homepage");
      assert.equal(server, settled, "server-rendered HTML equals the settled homepage");
      const published = (await db`select status from cms_pages where slug = '__homepage' and content_type = 'page' limit 1`)[0]?.status;
      if (published !== "published") {
        const catalogue = await db`select name from countries where is_active order by sort_order, name, id`;
        for (const { name } of catalogue.slice(0, 5)) assert.ok(server.includes(`MBBS in ${name}`), `server HTML lists MBBS in ${name}`);
      }
    } finally { await page.close(); await nojs.close(); }
  });

  await check("2a. the QA 404 university links are not linked from any page that shows the destination cards", async () => {
    for (const path of CARD_PAGES) {
      const html = await (await fetch(`${base}${path}`)).text();
      for (const dead of QA_404) assert.ok(!html.includes(`href="${dead}"`), `${path} links ${dead}`);
    }
    for (const dead of QA_404) assert.equal(await statusOf(dead), 404, `${dead} is still not a page (no record was invented)`);
  });

  await check("2b. every /universities link on those pages answers 200", async () => {
    const failures = [];
    for (const path of CARD_PAGES) {
      const html = await (await fetch(`${base}${path}`)).text();
      const links = [...new Set([...html.matchAll(/href="(\/universities(?:\/[^"#?]*)?)"/g)].map((match) => match[1]))];
      for (const link of links) { const status = await statusOf(link); if (status !== 200) failures.push(`${path} -> ${link} ${status}`); }
    }
    assert.deepEqual(failures, []);
  });

  await check("2c. clicking the Novi Sad and Tashkent cards on the homepage opens a working page", async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    try {
      for (const name of ["Novi Sad University", "Tashkent University"]) {
        await page.goto(`${base}/`, { waitUntil: "load", timeout: 120000 });
        await hideDevOverlay(page);
        const card = page.locator("a", { hasText: name }).first();
        await card.scrollIntoViewIfNeeded();
        const href = await card.getAttribute("href");
        await waitHydrated(page, "main a[href]");
        // next/link navigates client-side, so follow the address change and check that page's status.
        await Promise.all([page.waitForURL((url) => url.pathname !== "/", { timeout: 120000 }), card.click()]);
        const pathname = new URL(page.url()).pathname;
        assert.ok(!QA_404.includes(pathname), `${name} still opens a 404 address`);
        const status = await statusOf(pathname);
        assert.ok(status < 400, `${name} (${href}) opened ${pathname} which answered ${status}`);
        assert.ok(!/This page could not be found|404/i.test(await page.locator("h1").first().innerText().catch(() => "")), `${name} shows a not-found page`);
      }
    } finally { await page.close(); }
  });

  for (const width of MOBILE) {
    await check(`3. mobile Navbar at ${width}px: Home is in the drawer and opens /; every drawer link answers`, async () => {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      try {
        await page.goto(`${base}/about-us`, { waitUntil: "load", timeout: 120000 });
        await hideDevOverlay(page);
        const button = page.getByRole("button", { name: "Open menu" });
        assert.ok(await button.isVisible(), "menu button visible");
        await waitHydrated(page, 'button[aria-label="Open menu"]');
        await button.click();
        const menu = page.getByRole("navigation", { name: "Mobile navigation" });
        await menu.waitFor({ state: "visible", timeout: 10000 });
        const home = menu.getByRole("link", { name: "Home", exact: true });
        assert.ok(await home.isVisible(), "Home visible in the drawer");
        const box = await home.boundingBox();
        assert.ok(box && box.x >= 0 && box.x + box.width <= width + 1, "Home inside the viewport");
        // Expand every submenu so their links are listed too.
        for (const toggle of await menu.locator("button[aria-expanded]").all()) {
          if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
        }
        const hrefs = [...new Set(await menu.locator("a[href]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href"))))];
        assert.ok(hrefs.includes("/"), "drawer links Home to /");
        const bad = [];
        for (const href of hrefs.filter((value) => value.startsWith("/"))) { const status = await statusOf(href); if (status >= 400) bad.push(`${href} ${status}`); }
        assert.deepEqual(bad, [], "drawer links resolve");
        // A different page (a reload of the same address keeps history.state, which would fake the commit signal).
        await page.goto(`${base}/contact-us`, { waitUntil: "load", timeout: 120000 });
        await waitHydrated(page, 'button[aria-label="Open menu"]');
        await page.getByRole("button", { name: "Open menu" }).click();
        await page.getByRole("navigation", { name: "Mobile navigation" }).waitFor({ state: "visible", timeout: 10000 });
        await Promise.all([page.waitForURL(`${base}/`, { timeout: 120000 }), page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Home", exact: true }).click()]);
      } finally { await page.close(); }
    });
  }

  for (const width of DESKTOP) {
    await check(`3. desktop Navbar at ${width}px: Home visible and opens /; no mobile drawer button`, async () => {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      try {
        await page.goto(`${base}/about-us`, { waitUntil: "load", timeout: 120000 });
        await hideDevOverlay(page);
        assert.ok(!(await page.getByRole("button", { name: "Open menu" }).isVisible()), "drawer button hidden on desktop");
        const home = page.locator("header nav").getByRole("link", { name: "Home", exact: true });
        assert.ok(await home.isVisible(), "Home visible in the desktop bar");
        await waitHydrated(page, "header nav a[href='/']");
        await Promise.all([page.waitForURL(`${base}/`, { timeout: 120000 }), home.click()]);
      } finally { await page.close(); }
    });
  }

  // 4. APP-008: the homepage must never scroll horizontally where the MBBS Abroad card grid turns
  // 3-column (lg, 1024px+) while its cards keep a fixed md:w-92 (368px) width: from 1024 to about
  // 1230px each grid track is narrower than the card, which used to push the page ~20px past the
  // viewport. The card is now capped by its track (lg:max-w-full), so every width below must fit.
  for (const width of [1024, 1100, 1230]) {
    await check(`4. APP-008: homepage has no horizontal overflow at ${width}px (MBBS Abroad cards)`, async () => {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      try {
        await page.goto(`${base}/`, { waitUntil: "load", timeout: 120000 });
        await hideDevOverlay(page);
        // Scroll through the page so lazy content (including the card grid) is fully laid out.
        await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 50)); } scrollTo(0, 0); });
        await page.waitForTimeout(400);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.ok(overflow <= 0, `page scrolls horizontally by ${overflow}px`);
      } finally { await page.close(); }
    });
  }
} finally {
  await browser?.close();
  await release();
  const passed = results.filter((result) => result.result === "PASS").length;
  const failed = results.length - passed;
  await mkdir("work/production-readiness", { recursive: true });
  await writeFile("work/production-readiness/qa-regressions-results.json", `${JSON.stringify({ passed, failed, results }, null, 2)}\n`);
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}
