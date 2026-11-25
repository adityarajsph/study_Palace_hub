// Homepage image payload: what the homepage downloads at load today, and what the same files would weigh if they
// had gone through the CMS upload optimiser (lib/cms/image-optimizer.ts, loaded directly). Read-only: GET requests
// to a LOCAL server and reads of files under public/; nothing is written except the report.
// Sizes are compared as transferred: the server gzips SVG (text), so projected SVGs are gzipped the same way.
//   npm run measure:image-optimization -- [baseUrl] [outFile]
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";

const base = (process.argv[2] ?? "http://localhost:3200").replace(/\/+$/, "");
const outFile = process.argv[3] ?? "work/image-optimization-homepage.json";
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base)) throw new Error("Refusing to measure a non-local server");
const { optimizeCmsImage } = await import("../lib/cms/image-optimizer.ts");

const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".avif": "image/avif", ".gif": "image/gif", ".svg": "image/svg+xml" };
const usageFor = (file) => /partner|logo/i.test(file) ? "logo" : /flag/i.test(file) ? "flag" : /icon/i.test(file) ? "icon"
  : /hero|banner/i.test(file) ? "hero" : /bg|background/i.test(file) ? "background" : /mbbs-abroad|card/i.test(file) ? "card" : "general";

const browser = await chromium.launch({ headless: true });
const requests = [];
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 3 });
  const page = await context.newPage();
  page.on("requestfinished", async (request) => {
    if (request.resourceType() !== "image") return;
    const url = new URL(request.url());
    if (url.origin !== new URL(base).origin) return;
    let bytes = 0;
    try { bytes = (await request.sizes()).responseBodySize; } catch { /* closed */ }
    requests.push({ path: decodeURIComponent(url.pathname), query: url.search, bytes });
  });
  await page.goto(`${base}/`, { waitUntil: "load", timeout: 180_000 });
  await page.waitForTimeout(8000);
} finally {
  await browser.close();
}

const rows = [];
const seen = new Set();
for (const request of requests) {
  if (request.path.startsWith("/_next/image")) { rows.push({ file: `next/image ${request.query.slice(0, 60)}`, todayBytes: request.bytes, projectedBytes: request.bytes, note: "already resized per request by next/image" }); continue; }
  const file = path.join("public", request.path);
  const ext = path.extname(file).toLowerCase();
  if (!MIME[ext] || !fs.existsSync(file) || seen.has(file)) continue;
  seen.add(file);
  const source = fs.readFileSync(file);
  const usage = usageFor(file);
  try {
    const result = await optimizeCmsImage(source, MIME[ext], usage);
    const transfer = (bytes) => ext === ".svg" ? gzipSync(bytes).length : bytes.length;
    rows.push({ file: request.path, usage, rawBytes: source.length, rawOptimizedBytes: result.bytes.length, todayBytes: request.bytes || transfer(source), projectedBytes: transfer(result.bytes), format: `${ext.slice(1)} → ${result.extension}`, action: result.report.action, psnr: result.report.psnr, ms: result.report.durationMs });
  } catch (error) {
    rows.push({ file: request.path, usage, todayBytes: request.bytes || source.length, projectedBytes: request.bytes || source.length, note: `not processed: ${error.message}` });
  }
}
const today = rows.reduce((sum, row) => sum + row.todayBytes, 0);
const projected = rows.reduce((sum, row) => sum + row.projectedBytes, 0);
const report = { base, measuredAt: new Date().toISOString(), viewport: "390×844 mobile, DPR 3, cold cache, no scroll, 8 s", imageRequests: requests.length, todayKB: Math.round(today / 1024), projectedKB: Math.round(projected / 1024), savedPercent: Math.round((1 - projected / today) * 1000) / 10, rows: rows.sort((a, b) => b.todayBytes - a.todayBytes) };
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(report, null, 2));
console.log(`homepage first-party images at load: ${report.imageRequests} requests, ${report.todayKB} KB today → ${report.projectedKB} KB through the CMS optimiser (${report.savedPercent}% smaller)`);
for (const row of report.rows.slice(0, 15)) console.log(`  ${String(Math.round(row.todayBytes / 1024)).padStart(6)} KB → ${String(Math.round(row.projectedBytes / 1024)).padStart(6)} KB  ${row.file} ${row.format ?? ""} ${row.action ?? row.note ?? ""}${row.psnr ? ` psnr ${row.psnr}` : ""}`);
