// Measures how soon the public mobile Navbar responds to a real tap after a page first paints (TASK 1 in
// CLAUDE.md). Read-only: only GET requests to a LOCAL server (default http://localhost:3201, a `next start`
// production build). For each run it records first contentful paint, DOMContentLoaded, load, the first real
// tap (mouse click at the hamburger's coordinates, repeated every 250 ms from first paint) that opened the
// drawer, how many earlier taps were ignored, script bytes, long tasks and cumulative layout shift.
//   node scripts/measure-mobile-interactivity.mjs [baseUrl] [path] [runs] [outFile]
import fs from "node:fs";
import { chromium } from "playwright";

const base = (process.argv[2] || "http://localhost:3201").replace(/\/$/, "");
// Path without a leading slash ("" = homepage) so shells such as Git Bash do not rewrite it into a file path.
const path = `/${(process.argv[3] || "").replace(/^\/+/, "")}`;
const runs = Number(process.argv[4] || 3);
// "repeat" (default): tap every 250 ms until the drawer opens. "single": one tap right after first paint.
const MODE = process.env.TAP_MODE === "single" ? "single" : "repeat";
const outFile = process.argv[5];
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw new Error("local servers only");

const VIEWPORT = { width: 390, height: 844 };
const TAP_INTERVAL_MS = 250;
const LIMIT_MS = 60000;

/** Collects paint, long-task and layout-shift entries from the start of the page. */
const OBSERVERS = () => {
  window.__perf = { longTasks: [], cls: 0 };
  try { new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.__perf.longTasks.push(entry.duration); }).observe({ type: "longtask", buffered: true }); } catch { /* unsupported */ }
  try { new PerformanceObserver((list) => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__perf.cls += entry.value; }).observe({ type: "layout-shift", buffered: true }); } catch { /* unsupported */ }
};

async function measure(browser, { throttle, warm }) {
  const context = await browser.newContext({ viewport: VIEWPORT, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await context.addInitScript(OBSERVERS);
  if (warm) { const primer = await context.newPage(); await primer.goto(`${base}${path}`, { waitUntil: "load", timeout: 180000 }); await primer.close(); }
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  if (throttle > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
  const t0 = Date.now();
  await page.goto(`${base}${path}`, { waitUntil: "commit", timeout: 180000 });
  const button = page.locator('header nav button[aria-controls], header nav button[aria-label="Open menu"]').first();
  await button.waitFor({ state: "visible", timeout: LIMIT_MS });
  const firstVisible = Date.now() - t0;
  // Take the button's position only once the page has painted: before that the stylesheet may not apply yet,
  // and taps at the unstyled position hit other elements (a link → navigation), which looked like a page that
  // never became interactive on fast cold loads.
  await page.waitForFunction(() => performance.getEntriesByName("first-contentful-paint").length > 0, null, { timeout: LIMIT_MS, polling: 20 });
  const box = await button.boundingBox();
  let taps = 0; let opened = null;
  if (MODE === "single") {
    // One tap as soon as the page has painted, no retries: was that tap honoured, and when did the menu open?
    taps = 1;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    opened = await page.locator("#mobile-nav-menu").waitFor({ timeout: LIMIT_MS }).then(() => Date.now() - t0).catch(() => null);
  } else while (Date.now() - t0 < LIMIT_MS && opened === null) {
    taps += 1;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(TAP_INTERVAL_MS);
    if (await page.locator("#mobile-nav-menu").count()) opened = Date.now() - t0;
  }
  const homeVisible = opened !== null && await page.locator("#mobile-nav-menu").getByRole("link", { name: "Home", exact: true }).isVisible();
  await page.waitForLoadState("load", { timeout: LIMIT_MS }).catch(() => {});
  const metrics = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
    const scripts = performance.getEntriesByType("resource").filter((entry) => entry.initiatorType === "script" || /\.js(\?|$)/.test(entry.name));
    const longTasks = window.__perf?.longTasks ?? [];
    return {
      fcpMs: fcp && Math.round(fcp), domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd), loadMs: Math.round(nav.loadEventEnd),
      scriptCount: scripts.length, scriptTransferBytes: scripts.reduce((sum, entry) => sum + (entry.transferSize || 0), 0),
      scriptDecodedBytes: scripts.reduce((sum, entry) => sum + (entry.decodedBodySize || 0), 0),
      longTaskCount: longTasks.length, longTaskTotalMs: Math.round(longTasks.reduce((a, b) => a + b, 0)), longestTaskMs: Math.round(Math.max(0, ...longTasks)),
      cls: Math.round((window.__perf?.cls ?? 0) * 1000) / 1000,
    };
  });
  await context.close();
  return { throttle, cache: warm ? "warm" : "cold", buttonVisibleMs: firstVisible, firstWorkingTapMs: opened, ignoredTaps: opened === null ? taps : taps - 1, tapReadyAfterFcpMs: opened === null || metrics.fcpMs === null ? null : opened - metrics.fcpMs, homeVisible, ...metrics };
}

const browser = await chromium.launch();
const results = [];
try {
  for (const throttle of [1, 4]) for (const warm of [false, true]) for (let run = 0; run < runs; run += 1) {
    const result = await measure(browser, { throttle, warm });
    results.push({ path, run: run + 1, ...result });
    console.log(JSON.stringify(results.at(-1)));
  }
} finally { await browser.close(); }
const median = (values) => { const v = values.filter((x) => x !== null).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
const summary = {};
for (const throttle of [1, 4]) for (const cache of ["cold", "warm"]) {
  const group = results.filter((r) => r.throttle === throttle && r.cache === cache);
  summary[`${throttle}x-${cache}`] = { runs: group.length, medianFcpMs: median(group.map((r) => r.fcpMs)), medianFirstWorkingTapMs: median(group.map((r) => r.firstWorkingTapMs)), medianTapReadyAfterFcpMs: median(group.map((r) => r.tapReadyAfterFcpMs)), medianIgnoredTaps: median(group.map((r) => r.ignoredTaps)), medianScriptTransferBytes: median(group.map((r) => r.scriptTransferBytes)), medianScriptDecodedBytes: median(group.map((r) => r.scriptDecodedBytes)), medianLongTaskTotalMs: median(group.map((r) => r.longTaskTotalMs)), maxCls: Math.max(...group.map((r) => r.cls)) };
}
console.log(JSON.stringify(summary, null, 1));
if (outFile) fs.writeFileSync(outFile, `${JSON.stringify({ base, path, mode: MODE, viewport: VIEWPORT, tapIntervalMs: TAP_INTERVAL_MS, measuredAt: new Date().toISOString(), summary, results }, null, 2)}\n`);
