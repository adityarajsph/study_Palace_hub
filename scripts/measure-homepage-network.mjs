// Homepage network profile on a LOCAL production server (default http://localhost:3201, a `next start` build on the
// isolated test database). Read-only: GET requests only, nothing is written to any database.
//
// For each viewport (390x844 mobile, 1440x900 desktop), cold cache:
//   phase "load":   open the page and stay at the top for SETTLE_MS (what every visitor pays)
//   phase "scroll": then scroll to the bottom step by step and wait SETTLE_MS (what a visitor pays who reads the
//                   whole page — this includes every YouTube player, i.e. what the old build requested at load)
// Requests are grouped by origin class; bytes are encoded response body sizes reported by the browser.
//   npm run measure:homepage-network -- [baseUrl] [outFile]
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const base = (process.argv[2] ?? "http://localhost:3201").replace(/\/+$/, "");
const outFile = process.argv[3] ?? "work/production-readiness/perf/T1-network.json";
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base)) throw new Error("Refusing to measure a non-local server");
const SETTLE_MS = Number(process.env.SETTLE_MS ?? 8000);
const VIEWPORTS = [
  { name: "mobile", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  { name: "desktop", viewport: { width: 1440, height: 900 } },
];
const origin = new URL(base).origin;
const classify = (url) => {
  const u = new URL(url);
  if (u.origin === origin) {
    if (u.pathname.startsWith("/_next/static/chunks/") && u.pathname.endsWith(".js")) return "first-party JS";
    if (u.pathname.endsWith(".css")) return "first-party CSS";
    if (u.pathname.startsWith("/_next/image") || /\.(png|jpe?g|webp|avif|svg|gif)$/i.test(u.pathname)) return "first-party images";
    return "first-party other";
  }
  if (/(^|\.)ytimg\.com$/.test(u.hostname) || u.hostname === "img.youtube.com") return "YouTube images";
  if (/(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname)) return "youtube.com (player)";
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return "Google Fonts";
  if (/googlevideo\.com$/.test(u.hostname)) return "googlevideo (video data)";
  if (/(google|gstatic|doubleclick|googleapis|googlesyndication)\./.test(u.hostname)) return "other Google";
  return `other: ${u.hostname}`;
};

async function measure(browser, profile) {
  const context = await browser.newContext({ viewport: profile.viewport, isMobile: profile.isMobile, hasTouch: profile.hasTouch, deviceScaleFactor: profile.deviceScaleFactor });
  const page = await context.newPage();
  const records = [];
  let phase = "load";
  page.on("requestfinished", async (request) => {
    const entry = { phase, url: request.url(), type: request.resourceType(), group: classify(request.url()), bytes: 0 };
    records.push(entry);
    try { entry.bytes = (await request.sizes()).responseBodySize; } catch { /* frame closed */ }
  });
  page.on("requestfailed", (request) => records.push({ phase, url: request.url(), type: request.resourceType(), group: classify(request.url()), bytes: 0, failed: request.failure()?.errorText }));
  await page.goto(`${base}/`, { waitUntil: "load", timeout: 120_000 });
  await page.waitForTimeout(SETTLE_MS);
  const atLoad = await page.evaluate(() => ({
    iframes: [...document.querySelectorAll("iframe")].map((f) => new URL(f.src, location.href).hostname),
    posters: document.querySelectorAll("[data-video-poster]").length,
  }));
  phase = "scroll";
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += Math.round(profile.viewport.height * 0.8)) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(SETTLE_MS);
  const afterScroll = await page.evaluate(() => ({
    iframes: [...document.querySelectorAll("iframe")].map((f) => new URL(f.src, location.href).hostname),
    posters: document.querySelectorAll("[data-video-poster]").length,
  }));
  await context.close();
  const summarise = (which) => {
    const groups = {};
    for (const r of records.filter((r) => r.phase === which)) {
      const g = (groups[r.group] ??= { requests: 0, kB: 0, failed: 0 });
      g.requests += 1; g.kB += r.bytes / 1024; if (r.failed) g.failed += 1;
    }
    for (const g of Object.values(groups)) g.kB = Math.round(g.kB);
    const total = Object.values(groups).reduce((a, g) => ({ requests: a.requests + g.requests, kB: a.kB + g.kB }), { requests: 0, kB: 0 });
    return { total, groups };
  };
  return { viewport: profile.name, atLoad: { ...atLoad, ...summarise("load") }, afterScroll: { ...afterScroll, ...summarise("scroll") } };
}

const browser = await chromium.launch({ headless: true });
try {
  const results = [];
  for (const profile of VIEWPORTS) results.push(await measure(browser, profile));
  const report = { base, measuredAt: new Date().toISOString(), settleMs: SETTLE_MS, results };
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, JSON.stringify(report, null, 2));
  for (const r of results) {
    console.log(`${r.viewport}: at load ${r.atLoad.total.requests} requests / ${r.atLoad.total.kB} kB, iframes ${r.atLoad.iframes.length}, posters ${r.atLoad.posters}; after scroll +${r.afterScroll.total.requests} requests / +${r.afterScroll.total.kB} kB, iframes ${r.afterScroll.iframes.length}`);
    for (const [phase, data] of [["load", r.atLoad], ["scroll", r.afterScroll]]) {
      for (const [group, g] of Object.entries(data.groups)) console.log(`   ${phase.padEnd(6)} ${group.padEnd(28)} ${String(g.requests).padStart(4)} req ${String(g.kB).padStart(6)} kB${g.failed ? ` (${g.failed} failed)` : ""}`);
    }
  }
} finally {
  await browser.close();
}
