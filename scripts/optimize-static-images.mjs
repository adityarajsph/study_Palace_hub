// One-off optimisation of the static images the homepage actually loads (files under public/), using the same
// strategy as the CMS upload optimiser, without changing any file path, format family or design:
//   1. Measure, in Chromium, every first-party image the homepage requests (at load and after scrolling) and the
//      largest CSS size it is rendered at (390, 768 and 1440 px viewports).
//   2. Target pixel size = 3 × the largest rendered CSS size (cover scale for backgrounds), never upscaled.
//      - SVG made mostly of embedded bitmaps (design-tool exports): re-rendered once at the target size and
//        re-wrapped as an SVG with the SAME width/height/viewBox containing one compact WebP image.
//      - Other SVG: SVGO through lib/cms/image-optimizer.ts (render-checked there).
//      - JPEG stays JPEG (MozJPEG), PNG stays PNG (lossless / high-quality palette); WebP/GIF/AVIF are skipped.
//   3. Quality: the candidate at its own stored resolution vs the ideal one-step resample (or vector render) of the
//      original at exactly that resolution: PSNR ≥ 40 dB (photos) / ≥ 42 dB (graphics). (Comparing against the
//      browser's own downscale of a huge original is not meaningful: even quality-100 resizes score 27–33 dB.)
//      Browser sanity: both rendered in Chromium; the candidate must decode, match at CSS resolution (≥ 35 dB) and
//      show no mean colour shift > 2 levels. A real size saving (≥ 5 %) is required.
//   4. Originals are copied to work/static-image-backup/<path> first; manifest: work/static-image-backup/manifest.json.
//   node scripts/optimize-static-images.mjs [baseUrl] [--apply]      (without --apply: report only)
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const base = (args.find((value) => value.startsWith("http")) ?? "http://localhost:3000").replace(/\/+$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base)) throw new Error("local servers only");
const { optimizeCmsImage } = await import("../lib/cms/image-optimizer.ts");
const BACKUP = path.join("work", "static-image-backup");
const MIN_BYTES = 40 * 1024;
const SCALE = 3; // 3× the largest rendered size: no upscaling even on 3× phone screens

// ── 1. What the homepage loads and how large it is shown ────────────────────────────────────────────────────
async function collect() {
  const browser = await chromium.launch({ headless: true });
  const files = new Map(); // public path -> { cssWidth, cssHeight }
  try {
    for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
      const page = await (await browser.newContext({ viewport })).newPage();
      page.on("requestfinished", (request) => {
        const url = new URL(request.url());
        if (url.origin === new URL(base).origin && request.resourceType() === "image" && !url.pathname.startsWith("/_next/")) {
          const key = decodeURIComponent(url.pathname);
          if (!files.has(key)) files.set(key, { cssWidth: 0, cssHeight: 0 });
        }
      });
      await page.goto(`${base}/`, { waitUntil: "load", timeout: 180_000 });
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y <= height; y += 500) { await page.evaluate((top) => window.scrollTo(0, top), y); await page.waitForTimeout(150); }
      await page.waitForTimeout(2500);
      const boxes = await page.evaluate(() => {
        const out = [];
        for (const element of document.querySelectorAll("*")) {
          const rect = element.getBoundingClientRect();
          if (!rect.width || !rect.height) continue;
          const sources = [];
          let w = rect.width; let h = rect.height;
          if (element instanceof HTMLImageElement) {
            sources.push(element.currentSrc || element.src);
            // object-fit contain/scale-down: the picture only fills the contained box, not the whole element.
            const fit = getComputedStyle(element).objectFit;
            if ((fit === "contain" || fit === "scale-down") && element.naturalWidth && element.naturalHeight) {
              const scale = Math.min(rect.width / element.naturalWidth, rect.height / element.naturalHeight);
              w = element.naturalWidth * scale; h = element.naturalHeight * scale;
            }
          }
          const bg = getComputedStyle(element).backgroundImage;
          for (const match of bg.matchAll(/url\("?([^")]+)"?\)/g)) sources.push(match[1]);
          for (const src of sources) {
            try {
              const url = new URL(src, location.href);
              const inner = url.pathname === "/_next/image" ? url.searchParams.get("url") : url.pathname;
              if (inner && url.origin === location.origin) out.push({ path: decodeURIComponent(inner), w, h });
            } catch { /* ignore */ }
          }
        }
        return out;
      });
      for (const box of boxes) {
        const entry = files.get(box.path) ?? { cssWidth: 0, cssHeight: 0 };
        entry.cssWidth = Math.max(entry.cssWidth, box.w); entry.cssHeight = Math.max(entry.cssHeight, box.h);
        files.set(box.path, entry);
      }
      await page.close();
    }
  } finally { await browser.close(); }
  return files;
}

// ── 2. Candidates ───────────────────────────────────────────────────────────────────────────────────────────
const embeddedBytes = (text) => [...text.matchAll(/data:image\/[a-z]+;base64,([A-Za-z0-9+/=\s]+)/gi)].reduce((sum, m) => sum + m[1].length, 0);
function svgRoot(text) {
  const root = /<svg\b[^>]*>/i.exec(text)?.[0] ?? "";
  const attr = (name) => new RegExp(`\\s${name}="([^"]*)"`, "i").exec(root)?.[1];
  return { width: attr("width"), height: attr("height"), viewBox: attr("viewBox") };
}
/**
 * Rasterises the SVG in Chromium (transparent background): exactly what visitors' browsers draw today. librsvg
 * renders some design-tool masks differently (measured: 34–35 dB and a colour shift on three partner logos).
 */
async function chromiumRaster(browser, source, width, height) {
  const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })).newPage();
  await page.setContent(`<body style="margin:0;background:transparent"><img id="r" style="display:block;width:${width}px;height:${height}px" src="data:image/svg+xml;base64,${source.toString("base64")}"></body>`);
  await page.waitForFunction(() => document.images[0].complete && document.images[0].naturalWidth > 0, null, { timeout: 60_000 });
  const png = await page.locator("#r").screenshot({ omitBackground: true });
  await page.context().close();
  return png;
}
async function rasterWrappedSvg(browser, source, cssWidth, cssHeight) {
  const text = source.toString("utf8");
  const meta = await sharp(source).metadata();
  const root = svgRoot(text);
  const intrinsicW = meta.width; const intrinsicH = meta.height;
  const coverScale = Math.max(cssWidth / intrinsicW, cssHeight ? cssHeight / intrinsicH : 0);
  const targetW = Math.min(Math.round(intrinsicW * 3), Math.max(64, Math.ceil(intrinsicW * coverScale * SCALE)));
  const targetH = Math.max(1, Math.round((targetW * intrinsicH) / intrinsicW));
  const reference = await chromiumRaster(browser, source, targetW, targetH);
  const { data, info } = await sharp(reference).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const fromRaw = () => sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });
  const opaque = (await fromRaw().stats()).isOpaque;
  const options = [];
  options.push({ label: "webp lossless", bytes: await fromRaw().webp({ lossless: true, effort: 6 }).toBuffer() });
  options.push({ label: "webp q90", bytes: await fromRaw().webp({ quality: 90, alphaQuality: 100, effort: 6, smartSubsample: true }).toBuffer() });
  if (opaque) options.push({ label: "webp q85", bytes: await fromRaw().webp({ quality: 85, effort: 6, smartSubsample: true }).toBuffer() });
  const w = root.width ?? String(intrinsicW); const h = root.height ?? String(intrinsicH);
  const viewBox = root.viewBox ?? `0 0 ${w} ${h}`;
  const [, , vbW, vbH] = viewBox.split(/[\s,]+/);
  return options.sort((a, b) => a.bytes.length - b.bytes.length).map((option) => ({
    label: `${option.label} ${info.width}×${info.height} in SVG`,
    bytes: Buffer.from(`<svg width="${w}" height="${h}" viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg"><image width="${vbW}" height="${vbH}" preserveAspectRatio="none" href="data:image/webp;base64,${option.bytes.toString("base64")}"/></svg>`),
    photo: opaque,
    reference, // the Chromium raster the bitmap was encoded from (encoding-fidelity reference)
  }));
}
async function rasterSameFormat(source, ext, cssWidth, cssHeight) {
  const meta = await sharp(source).metadata();
  const coverScale = Math.max(cssWidth / meta.width, cssHeight ? cssHeight / meta.height : 0);
  const target = cssWidth ? Math.min(meta.width, Math.ceil(meta.width * coverScale * SCALE)) : meta.width;
  const pipeline = () => sharp(source).autoOrient().resize({ width: target, withoutEnlargement: true, kernel: "lanczos3" });
  if (ext === ".jpg" || ext === ".jpeg") return [82, 88, 92].map((quality) => async () => ({ label: `mozjpeg q${quality} ${target}px`, bytes: await pipeline().jpeg({ quality, mozjpeg: true, progressive: true }).toBuffer(), photo: true }));
  if (ext === ".png") return [
    async () => ({ label: `png lossless ${target}px`, bytes: await pipeline().png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer(), photo: false }),
    async () => ({ label: `png palette q95 ${target}px`, bytes: await pipeline().png({ palette: true, quality: 95, effort: 10, dither: 1, compressionLevel: 9 }).toBuffer(), photo: false }),
  ];
  return [];
}

// ── 3. Visual comparison ────────────────────────────────────────────────────────────────────────────────────
/** Decoded pixels of an image at a given size; wrapped SVGs are compared through their embedded image. */
async function pixels(bytes, isSvg, width, height) {
  let input = bytes;
  if (isSvg) {
    const embedded = /^<svg[^>]*><image[^>]*href="data:image\/webp;base64,([^"]+)"/.exec(bytes.toString("utf8"));
    if (embedded) input = Buffer.from(embedded[1], "base64");
  }
  const meta = await sharp(input).metadata();
  // Vector SVG is rasterised at the target size; a wrapped bitmap (or a raster file) is resampled.
  const density = isSvg && input === bytes ? Math.max(1, (72 * width) / meta.width) : undefined;
  // Same resize call as the candidate (width only) whenever the aspect rounds to the same height; forcing both
  // dimensions scales the height by a fractionally different factor and misaligns fine detail.
  const sameAspect = Math.round((meta.height * width) / meta.width) === height;
  const { data } = await sharp(input, { ...(density ? { density } : {}), limitInputPixels: false }).autoOrient()
    .resize(sameAspect ? { width, kernel: "lanczos3", fastShrinkOnLoad: false } : { width, height, fit: "fill", kernel: "lanczos3", fastShrinkOnLoad: false })
    .flatten({ background: "#ffffff" }).raw().toBuffer({ resolveWithObject: true });
  return data;
}
const psnrOf = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i += 1) { const d = a[i] - b[i]; sum += d * d; } return sum === 0 ? 99 : Math.min(99, 10 * Math.log10(65025 / (sum / a.length))); };
/**
 * Encoding fidelity: the candidate at its own stored resolution against the ideal one-step resample (or vector
 * render) of the original at exactly that resolution. Lossless ≈ 99 dB; any compression loss shows directly.
 * (Comparing at other sizes adds a second resampling step and measures resampler differences, not quality.)
 */
async function quality(before, after, isSvg, reference) {
  const wrappedBitmap = (bytes) => {
    const match = /^<svg[^>]*><image[^>]*href="data:image\/webp;base64,([^"]+)"/.exec(bytes.toString("utf8"));
    return match ? Buffer.from(match[1], "base64") : null;
  };
  // Wrapped SVG: its bitmap against the Chromium raster it was encoded from. Otherwise: file against original.
  const candidate = (reference && wrappedBitmap(after)) || after;
  const original = reference ?? before;
  const compareAsSvg = !reference && isSvg;
  const meta = await sharp(compareAsSvg ? (wrappedBitmap(candidate) ?? candidate) : candidate).metadata();
  const width = meta.width; const height = meta.pageHeight ?? meta.height;
  return psnrOf(await pixels(original, compareAsSvg, width, height), await pixels(candidate, compareAsSvg, width, height));
}
async function renderPair(browser, mime, before, after, cssW, cssH) {
  const page = await (await browser.newContext({ viewport: { width: Math.ceil(cssW) + 20, height: Math.ceil(cssH) * 2 + 40 }, deviceScaleFactor: 2 })).newPage();
  await page.setContent(`<body style="margin:0;background:#fff">${[before, after].map((bytes, i) => `<img id="i${i}" style="display:block;width:${cssW}px;height:${cssH}px" src="data:${mime};base64,${bytes.toString("base64")}">`).join("")}</body>`);
  await page.waitForFunction(() => [...document.images].every((img) => img.complete && img.naturalWidth > 0), null, { timeout: 60_000 });
  const shots = [await page.locator("#i0").screenshot(), await page.locator("#i1").screenshot()];
  await page.context().close();
  // CSS resolution (2×2 device pixels averaged) removes resampling-phase differences between the two renders.
  const [a, b] = await Promise.all(shots.map(async (shot) => { const m = await sharp(shot).metadata(); return sharp(shot).removeAlpha().resize(Math.round(m.width / 2), Math.round(m.height / 2), { kernel: "linear" }).raw().toBuffer(); }));
  if (a.length !== b.length) return { psnr: 0, colourShift: 255 };
  const mean = (buf, c) => { let t = 0; for (let i = c; i < buf.length; i += 3) t += buf[i]; return t / (buf.length / 3); };
  return { psnr: psnrOf(a, b), colourShift: Math.max(...[0, 1, 2].map((c) => Math.abs(mean(a, c) - mean(b, c)))) };
}

// ── Run ─────────────────────────────────────────────────────────────────────────────────────────────────────
const sizes = await collect();
const browser = await chromium.launch({ headless: true });
const manifest = { generatedAt: new Date().toISOString(), base, applied: apply, scale: SCALE, items: [] };
const MIME = { ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png" };
try {
  for (const [publicPath, box] of [...sizes].sort()) {
    const file = path.join("public", publicPath);
    const ext = path.extname(file).toLowerCase();
    if (!fs.existsSync(file) || !MIME[ext]) continue;
    // Always start from the untouched original (backup) so a re-run never compresses an already-compressed file.
    const backupFile = path.join(BACKUP, file);
    const source = fs.existsSync(backupFile) ? fs.readFileSync(backupFile) : fs.readFileSync(file);
    const item = { path: publicPath, cssWidth: Math.round(box.cssWidth), cssHeight: Math.round(box.cssHeight), before: source.length, after: source.length, method: "unchanged", psnr: null };
    manifest.items.push(item);
    if (source.length < MIN_BYTES) { item.method = "unchanged (already small)"; continue; }
    if (!box.cssWidth) { item.method = "unchanged (not rendered on the homepage)"; continue; }
    let candidates = [];
    if (ext === ".svg") {
      const text = source.toString("utf8");
      const share = embeddedBytes(text) / source.length;
      item.embeddedShare = Math.round(share * 100);
      if (share >= 0.8) candidates = (await rasterWrappedSvg(browser, source, box.cssWidth, box.cssHeight)).map((c) => async () => c);
      else candidates = [async () => { const r = await optimizeCmsImage(source, "image/svg+xml", "general"); return { label: `svgo (${r.report.action})`, bytes: r.bytes, photo: false }; }];
    } else candidates = await rasterSameFormat(source, ext, box.cssWidth, box.cssHeight);
    // Display size used for the comparison: the largest rendered CSS box (aspect from the file).
    const meta = await sharp(source).metadata();
    // Compare at the image's own aspect ratio, scaled to cover the largest CSS box it is rendered in.
    const cover = Math.max(box.cssWidth / meta.width, box.cssHeight ? box.cssHeight / meta.height : 0);
    const cssW = Math.max(1, Math.round(meta.width * cover));
    const cssH = Math.max(1, Math.round(meta.height * cover));
    const tried = [];
    for (const make of candidates) {
      const candidate = await make();
      if (candidate.bytes.length >= source.length * 0.95) { tried.push(`${candidate.label}: not smaller`); continue; }
      const psnr = await quality(source, candidate.bytes, ext === ".svg", candidate.reference);
      const threshold = candidate.photo ? 40 : 42;
      const shown = await renderPair(browser, MIME[ext], source, candidate.bytes, cssW, cssH);
      tried.push(`${candidate.label}: ${Math.round(candidate.bytes.length / 1024)} KB, ${psnr.toFixed(1)} dB (browser ${shown.psnr.toFixed(1)} dB, shift ${shown.colourShift.toFixed(1)})`);
      if (psnr < threshold || shown.psnr < 35 || shown.colourShift > 2) continue;
      item.browserPsnr = Math.round(shown.psnr * 10) / 10;
      item.after = candidate.bytes.length; item.method = candidate.label; item.psnr = Math.round(psnr * 10) / 10;
      item.sha256Before = crypto.createHash("sha256").update(source).digest("hex");
      item.sha256After = crypto.createHash("sha256").update(candidate.bytes).digest("hex");
      if (apply) {
        const backup = path.join(BACKUP, file);
        fs.mkdirSync(path.dirname(backup), { recursive: true });
        if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);
        fs.writeFileSync(file, candidate.bytes);
      }
      break;
    }
    // Nothing accepted on this run: an earlier replacement is undone so public/ matches the manifest.
    if (apply && item.after === item.before && fs.existsSync(backupFile)) fs.copyFileSync(backupFile, file);
    item.tried = tried;
    console.log(`${String(Math.round(item.before / 1024)).padStart(6)} KB → ${String(Math.round(item.after / 1024)).padStart(6)} KB  ${publicPath}  css ${item.cssWidth}×${item.cssHeight}  ${item.method}${item.psnr ? ` (${item.psnr} dB)` : ""}`);
  }
} finally { await browser.close(); }
const before = manifest.items.reduce((s, i) => s + i.before, 0); const after = manifest.items.reduce((s, i) => s + i.after, 0);
manifest.totalBefore = before; manifest.totalAfter = after; manifest.changed = manifest.items.filter((i) => i.after !== i.before).length;
fs.mkdirSync(BACKUP, { recursive: true });
fs.writeFileSync(path.join(BACKUP, apply ? "manifest.json" : "manifest-dry-run.json"), JSON.stringify(manifest, null, 2));
console.log(`${apply ? "APPLIED" : "DRY RUN"}: ${manifest.items.length} homepage images, ${manifest.changed} replaced, ${Math.round(before / 1024)} KB → ${Math.round(after / 1024)} KB raw file size`);
