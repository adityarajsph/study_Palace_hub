// Read-only internal link audit of the public site (navigation, footer and page CTAs).
// Visits the main public pages on the local server, collects every internal <a href>, requests each
// destination and reports broken ones, plus homepage buttons that do not navigate anywhere.
//   node scripts/audit-site-links.mjs    (CMS_TEST_URL, default http://localhost:3200)
// Results: work/site-link-audit.json and work/site-link-audit.md
import fs from "node:fs";
import { chromium } from "playwright";

const base = (process.env.CMS_TEST_URL || "http://localhost:3200").replace(/\/$/, "");
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw new Error("local servers only");
const PAGES = ["/", "/about-us", "/contact-us", "/countries", "/universities", "/collections", "/collections/blog", "/gallery", "/mbbs-abroad", "/posts"];

const browser = await chromium.launch({ headless: true });
const links = new Map(); // href -> { texts:Set, areas:Set, pages:Set }
const homeButtons = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const path of PAGES) {
    const response = await page.goto(`${base}${path}`, { waitUntil: "load", timeout: 180000 });
    await page.waitForTimeout(1200);
    const found = await page.evaluate(() => [...document.querySelectorAll("a[href]")].map((anchor) => ({
      href: anchor.getAttribute("href"),
      text: (anchor.innerText || anchor.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 60),
      area: anchor.closest("footer") ? "footer" : anchor.closest("header, nav") ? "navigation" : "page",
    })));
    for (const item of found) {
      if (!item.href || /^(mailto:|tel:|https?:\/\/(?!localhost))/i.test(item.href) || item.href.startsWith("#")) continue;
      const entry = links.get(item.href) ?? { texts: new Set(), areas: new Set(), pages: new Set() };
      if (item.text) entry.texts.add(item.text);
      entry.areas.add(item.area); entry.pages.add(`${path} (${response.status()})`);
      links.set(item.href, entry);
    }
    if (path === "/") {
      homeButtons.push(...await page.locator("main button").evaluateAll((buttons) => buttons
        .filter((button) => !button.closest("form") && !button.getAttribute("aria-label")?.match(/previous|next|slide|play|remove|close|page/i))
        .map((button) => (button.innerText || "").replace(/\s+/g, " ").trim()).filter((text) => text.length > 1)));
    }
  }
  const request = page.context().request;
  const results = [];
  for (const [href, entry] of links) {
    const url = new URL(href, `${base}/`);
    const response = await request.get(url.href, { maxRedirects: 5, timeout: 120000 }).catch((error) => ({ status: () => 0, url: () => String(error.message).slice(0, 80) }));
    results.push({ href, status: response.status(), finalUrl: response.url().replace(base, ""), texts: [...entry.texts], areas: [...entry.areas], foundOn: [...entry.pages] });
  }
  results.sort((a, b) => (a.status === 200 ? 1 : 0) - (b.status === 200 ? 1 : 0) || a.href.localeCompare(b.href));
  const broken = results.filter((item) => item.status !== 200);
  const report = { generatedAt: new Date().toISOString(), base, pagesVisited: PAGES, internalLinks: results.length, broken: broken.length, results, homepageButtonsWithoutLink: [...new Set(homeButtons)] };
  fs.mkdirSync("work", { recursive: true });
  fs.writeFileSync("work/site-link-audit.json", JSON.stringify(report, null, 2));
  fs.writeFileSync("work/site-link-audit.md", [
    "# Site internal link audit", "", `Pages visited: ${PAGES.join(", ")}`, `Internal links checked: ${results.length}; not 200: ${broken.length}`, "",
    "| Link | Status | Text | Area | Found on |", "|---|---|---|---|---|",
    ...results.map((item) => `| ${item.href} | ${item.status}${item.finalUrl !== item.href ? ` → ${item.finalUrl}` : ""} | ${item.texts.join("; ").replace(/\|/g, "/")} | ${item.areas.join(", ")} | ${item.foundOn.join(", ")} |`),
    "", "## Homepage buttons that do not navigate", "", ...[...new Set(homeButtons)].map((text) => `- ${text}`),
  ].join("\n"));
  console.log(JSON.stringify({ internalLinks: results.length, broken: broken.map((item) => `${item.href} -> ${item.status}`), homepageButtonsWithoutLink: [...new Set(homeButtons)] }, null, 2));
} finally {
  await browser.close();
}
