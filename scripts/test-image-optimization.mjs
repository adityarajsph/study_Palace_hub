// CMS image optimisation, end-to-end on the isolated test server and test database (guarded):
// uploads generated fixtures through POST /api/admin/media and checks the stored files, the cms_media metadata,
// visual quality (PSNR against the uploaded image), transparency, animation, orientation, SVG safety,
// decompression-bomb limits, failed-processing cleanup, authorization/CSRF, Media Library UI (progress + savings
// notice + grid images), public delivery headers and responsive next/image resizing of uploaded files.
// Single-asset policy: every upload stores exactly ONE file (no separate thumbnail, no private original).
// Every created media row, file and temporary admin is removed at the end (also on failure).
//   npm run test:image-optimization
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiClient, apiLogin, browserLogin, checker, createTempAdmin, hideDevOverlay, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = [];
const check = checker(results);
const adminIds = [];
const mediaIds = new Set();
const measurements = [];
const uploadsDir = path.resolve("public", "uploads", "cms");
const run = randomUUID().slice(0, 8);
let browser;
let api;

// ── Fixtures ───────────────────────────────────────────────────────────────────────────────────────────────
async function photo(width, height, seed = 1) {
  // Smooth gradients + texture + edges: behaves like a photograph for the encoders.
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const i = (y * width + x) * 3;
    const n = (Math.sin((x + seed * 13) / 37) + Math.cos((y - seed * 7) / 23)) * 18 + ((x * 7 + y * 13 + seed) % 11);
    raw[i] = Math.max(0, Math.min(255, 110 + (x / width) * 90 + n));
    raw[i + 1] = Math.max(0, Math.min(255, 80 + (y / height) * 120 + n));
    raw[i + 2] = Math.max(0, Math.min(255, 70 + ((x + y) / (width + height)) * 100 + n * 1.5));
  }
  return sharp(raw, { raw: { width, height, channels: 3 } });
}
const transparentLogo = () => sharp({ create: { width: 1200, height: 520, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: Buffer.from(`<svg width="1200" height="520"><circle cx="260" cy="260" r="220" fill="#00923f"/><rect x="560" y="140" width="560" height="240" rx="40" fill="#3163ff" fill-opacity="0.6"/></svg>`) }])
  .png().toBuffer();
async function animatedGif() {
  const frames = [];
  for (let i = 0; i < 10; i += 1) frames.push(await sharp({ create: { width: 320, height: 200, channels: 4, background: { r: 25 * i, g: 110, b: 230 - 20 * i, alpha: 1 } } })
    .composite([{ input: Buffer.from(`<svg width="320" height="200"><circle cx="${30 + i * 26}" cy="100" r="28" fill="#fff"/></svg>`) }]).raw().toBuffer());
  return sharp(Buffer.concat(frames), { raw: { width: 320, height: 2000, channels: 4, pageHeight: 200 } }).gif({ delay: Array(10).fill(90), loop: 0 }).toBuffer();
}
async function svgWithEmbeddedPhoto() {
  const embedded = await (await photo(1600, 1000, 4)).png().toBuffer();
  return Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<!-- exported by a design tool -->
<svg width="600" height="375" viewBox="0 0 600 375" fill="none" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
  <title>Campus</title>
  <rect width="600" height="375" fill="url(#p0)"/>
  <circle cx="520" cy="70" r="40" fill="#00923f"/>
  <defs><pattern id="p0" patternContentUnits="objectBoundingBox" width="1" height="1"><use xlink:href="#img0" transform="scale(0.000625 0.001)"/></pattern>
  <image id="img0" width="1600" height="1000" xlink:href="data:image/png;base64,${embedded.toString("base64")}"/></defs>
</svg>`);
}
/** A valid PNG header that claims huge dimensions (decompression bomb) — rejected from the header alone. */
function pngBomb(width, height) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 0; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", ihdr), chunk("IDAT", Buffer.from("789c030000000001", "hex")), chunk("IEND", Buffer.alloc(0))]);
}
const MALICIOUS_SVGS = {
  "script element": `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>`,
  "event handler": `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" onload="alert(1)"><rect width="10" height="10"/></svg>`,
  "javascript link": `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="10" height="10"><a xlink:href="javascript:alert(1)"><rect width="10" height="10"/></a></svg>`,
  "external image": `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><image href="https://attacker.example/x.png" width="10" height="10"/></svg>`,
  "foreignObject": `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject></svg>`,
  "entity expansion": `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;">]><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><text>&b;</text></svg>`,
  "css import": `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><style>@import url(https://attacker.example/x.css);</style><rect width="10" height="10"/></svg>`,
  "animated href": `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><a><set attributeName="href" to="javascript:alert(1)"/><rect width="10" height="10"/></a></svg>`,
};

// ── Helpers ────────────────────────────────────────────────────────────────────────────────────────────────
const listUploads = () => fs.existsSync(uploadsDir) ? new Set(fs.readdirSync(uploadsDir, { recursive: true }).map(String)) : new Set();
async function upload(client, name, mimeType, bytes, usage, headers = undefined) {
  const started = performance.now();
  const response = await client.post("/api/admin/media", { timeout: 180_000, ...(headers ? { headers } : {}), multipart: { file: { name, mimeType, buffer: bytes }, folder: "/", altText: `test ${run}`, ...(usage ? { usage } : {}) } });
  const elapsedMs = Math.round(performance.now() - started);
  const json = await response.json().catch(() => null);
  if (response.status() === 201 && json?.data?.id) mediaIds.add(json.data.id);
  return { status: response.status(), json, elapsedMs };
}
const row = async (id) => (await db`select * from cms_media where id = ${id}`)[0];
const privateDir = path.resolve("storage", "cms-private");
// Kept originals are private ("private/<key>" → storage/cms-private, outside public/).
const localFile = (key) => key.startsWith("private/") ? path.join(privateDir, key.slice("private/".length)) : path.join(uploadsDir, key);
const listPrivate = () => fs.existsSync(privateDir) ? new Set(fs.readdirSync(privateDir, { recursive: true }).map(String)) : new Set();
/** Test-side PSNR (independent of the server's guard): premultiplied RGBA, full stored resolution (≤1600 px). */
async function psnr(referenceBytes, storedBytes, width, height, { orient = true } = {}) {
  const fit = Math.min(1, 1600 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * fit)); const h = Math.max(1, Math.round(height * fit));
  const decode = async (bytes, autoOrient) => {
    let img = sharp(bytes, { limitInputPixels: false });
    if (autoOrient) img = img.autoOrient();
    const { data } = await img.resize(w, h, { fit: "fill", fastShrinkOnLoad: false }).toColourspace("srgb").ensureAlpha().raw({ depth: "uchar" }).toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) { const a = data[i + 3]; if (a !== 255) { data[i] = Math.round(data[i] * a / 255); data[i + 1] = Math.round(data[i + 1] * a / 255); data[i + 2] = Math.round(data[i + 2] * a / 255); } }
    return data;
  };
  const a = await decode(referenceBytes, orient); const b = await decode(storedBytes, false);
  let sum = 0; for (let i = 0; i < a.length; i += 1) { const d = a[i] - b[i]; sum += d * d; }
  return sum === 0 ? 99 : Math.min(99, 10 * Math.log10(65025 / (sum / a.length)));
}
/** Checks that the DB row describes the stored file exactly; returns the stored bytes. */
async function verifyStored(id, uploaded) {
  const media = await row(id);
  assert.ok(media, "cms_media row exists");
  assert.equal(media.storage_provider, "local");
  const stored = fs.readFileSync(localFile(media.storage_key));
  const meta = await sharp(stored, { animated: true }).metadata();
  const formatMime = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", heif: "image/avif", svg: "image/svg+xml" }[meta.format];
  assert.equal(media.mime_type, formatMime, "mime_type matches the stored file's real format");
  assert.equal(Number(media.file_size), stored.length, "file_size equals the stored file size");
  assert.equal(Number(media.original_size), uploaded.length, "original_size equals the uploaded size");
  assert.equal(media.width, meta.width, "width matches the stored file");
  assert.equal(media.height, meta.pageHeight ?? meta.height, "height matches the stored file");
  // Single-asset policy: one stored file, no thumbnail file, no private original.
  assert.equal(media.optimization?.thumbKey, undefined, "no thumbnail file stored");
  assert.equal(media.optimization?.thumbUrl, undefined, "local storage has no derived thumbnail URL");
  assert.equal(media.optimization?.originalKey, undefined, "no original stored");
  assert.equal(media.optimization?.originalStored, false);
  const fileId = path.basename(media.storage_key).slice(0, 36);
  assert.deepEqual([...listUploads()].filter((file) => file.includes(fileId)).map((file) => file.replace(/\\/g, "/")), [media.storage_key], "exactly one stored file");
  assert.deepEqual([...listPrivate()].filter((file) => file.includes(fileId)), [], "nothing in the private folder");
  return { media, stored, meta };
}
function record(name, uploaded, result, media, quality, extra = {}) {
  measurements.push({
    fixture: name, originalBytes: uploaded.length, storedBytes: Number(media.file_size), savedPercent: Math.round((1 - Number(media.file_size) / uploaded.length) * 1000) / 10,
    originalFormat: media.original_mime_type, storedFormat: media.mime_type, size: `${media.width}×${media.height}`, action: media.optimization?.action,
    serverPsnr: media.optimization?.psnr ?? null, testPsnr: quality === null ? null : Math.round(quality * 10) / 10, serverProcessingMs: media.optimization?.durationMs, requestMs: result.elapsedMs, ...extra,
  });
}

try {
  await assertServerUsesTestDatabase(db, base);
  const admin = await createTempAdmin(db); adminIds.push(admin.id);
  const noRole = await createTempAdmin(db, { role: null }); adminIds.push(noRole.id);
  api = await apiLogin(base, admin);
  const filesBefore = listUploads();
  const privateBefore = listPrivate();

  await check("large JPEG: EXIF orientation corrected, resized for its usage without distortion, high-quality WebP, no original kept", async () => {
    // 4000×3000 stored pixels with EXIF orientation 6 (display = rotated 90° clockwise → 3000×4000). Red marker at stored top-left.
    const base4k = await (await photo(4000, 3000, 2)).composite([{ input: { create: { width: 300, height: 300, channels: 3, background: "#ff0000" } }, left: 0, top: 0 }]).jpeg({ quality: 95 }).toBuffer();
    const uploaded = await sharp(base4k).withMetadata({ orientation: 6 }).jpeg({ quality: 95 }).toBuffer();
    const result = await upload(api, `photo-${run}.jpg`, "image/jpeg", uploaded, "hero");
    assert.equal(result.status, 201, JSON.stringify(result.json?.error));
    const { media, stored } = await verifyStored(result.json.data.id, uploaded);
    assert.equal(media.mime_type, "image/webp");
    assert.equal(media.width, 1920); assert.equal(media.height, 2560, "portrait after orientation, longest side 2560 (hero), aspect 3:4 kept");
    const { data, info } = await sharp(stored).raw().toBuffer({ resolveWithObject: true });
    const topRight = ((10 * info.width) + (info.width - 10)) * info.channels;
    assert.ok(data[topRight] > 200 && data[topRight + 1] < 60, "marker moved to the top-right: orientation applied to the pixels");
    const quality = await psnr(uploaded, stored, media.width, media.height);
    assert.ok(quality >= 38, `visual quality PSNR ${quality.toFixed(1)} dB`);
    assert.ok(Number(media.file_size) < uploaded.length * 0.2, "at least 80 % smaller");
    assert.equal(media.optimization.originalKey, undefined, "the 4000×3000 upload itself is not stored");
    assert.equal(media.optimization.originalUrl, undefined, "no URL for an original");
    assert.ok(!(await sharp(stored).metadata()).exif, "served copy carries no EXIF");
    assert.equal(result.json.optimization.savedBytes, uploaded.length - Number(media.file_size), "response reports the real saving");
    record("Large JPEG 4000×3000 (EXIF 6, hero)", uploaded, result, media, quality);
  });

  await check("large PNG photograph: converted to high-quality WebP, dimensions kept, visually equal", async () => {
    const uploaded = await (await photo(2400, 1600, 5)).png().toBuffer();
    const result = await upload(api, `photo-${run}.png`, "image/png", uploaded, "gallery");
    assert.equal(result.status, 201, JSON.stringify(result.json?.error));
    const { media, stored } = await verifyStored(result.json.data.id, uploaded);
    assert.equal(media.mime_type, "image/webp");
    assert.equal(media.width, 2048); assert.equal(media.height, 1365, "gallery max 2048 px, aspect ratio kept");
    const quality = await psnr(uploaded, stored, media.width, media.height);
    assert.ok(quality >= 40, `PSNR ${quality.toFixed(1)} dB`);
    record("Large PNG photo 2400×1600 (gallery)", uploaded, result, media, quality);
  });

  await check("transparent PNG logo: transparency and colours preserved losslessly", async () => {
    const uploaded = await transparentLogo();
    const result = await upload(api, `logo-${run}.png`, "image/png", uploaded, "logo");
    assert.equal(result.status, 201, JSON.stringify(result.json?.error));
    const { media, stored, meta } = await verifyStored(result.json.data.id, uploaded);
    assert.ok(meta.hasAlpha, "alpha channel kept");
    assert.equal(media.width, 800); assert.equal(media.height, 347, "logo max 800 px, aspect kept");
    const { data, info } = await sharp(stored).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(data[3], 0, "transparent corner stays fully transparent");
    const center = ((Math.round(info.height / 2) * info.width) + Math.round(260 * info.width / 1200)) * 4;
    assert.deepEqual([...data.subarray(center, center + 4)], [0, 146, 63, 255], "brand green exact and opaque");
    assert.equal(media.optimization.lossless, true, "graphics are stored losslessly");
    const quality = await psnr(uploaded, stored, media.width, media.height);
    assert.ok(quality >= 45, `PSNR ${quality.toFixed(1)} dB`);
    record("Transparent PNG logo 1200×520 (logo)", uploaded, result, media, quality);
  });

  await check("already-optimised WebP: not recompressed (no generation loss), stored byte-identical", async () => {
    const uploaded = await (await photo(1200, 800, 9)).webp({ quality: 78 }).toBuffer();
    const result = await upload(api, `ready-${run}.webp`, "image/webp", uploaded, "card");
    assert.equal(result.status, 201, JSON.stringify(result.json?.error));
    const { media, stored } = await verifyStored(result.json.data.id, uploaded);
    assert.equal(media.optimization.action, "kept-original");
    assert.ok(stored.equals(uploaded), "stored bytes are the upload");
    assert.equal(media.optimization.originalKey, undefined, "no duplicate original stored");
    record("Optimised WebP 1200×800 (card)", uploaded, result, media, 99);
  });

  await check("camera metadata: GPS, author and copyright never served publicly (re-encoded or kept as uploaded); orientation kept", async () => {
    // Two uploads with GPS + author EXIF: an already-small WebP (stored unchanged → metadata stripped losslessly)
    // and a JPEG with orientation 6 (stored as uploaded or re-encoded, whichever the optimiser picks).
    const exif = { IFD0: { Copyright: `SECRET-COPYRIGHT-${run}`, Artist: `SECRET-ARTIST-${run}` }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "28/1 36/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "77/1 12/1 0/1" } };
    const webp = await (await photo(900, 600, 41)).webp({ quality: 76 }).withExif(exif).toBuffer();
    // withExif() cannot set Orientation (Sharp writes 1); withMetadata({ orientation }) does, merged with the GPS/author tags.
    const jpeg = await (await photo(800, 600, 42)).jpeg({ quality: 72, mozjpeg: true }).withMetadata({ orientation: 6 }).withExifMerge(exif).toBuffer();
    assert.equal((await sharp(jpeg).metadata()).orientation, 6, "fixture is rotated");
    assert.ok(webp.includes(`SECRET-ARTIST-${run}`) && jpeg.includes(`SECRET-ARTIST-${run}`), "fixtures carry the metadata");
    for (const [name, mime, bytes, rotated] of [[`gps-${run}.webp`, "image/webp", webp, false], [`gps-${run}.jpg`, "image/jpeg", jpeg, true]]) {
      const result = await upload(api, name, mime, bytes, "card");
      assert.equal(result.status, 201, JSON.stringify(result.json?.error));
      const { media, stored } = await verifyStored(result.json.data.id, bytes);
      for (const secret of [`SECRET-ARTIST-${run}`, `SECRET-COPYRIGHT-${run}`, "GPS"]) assert.ok(!stored.includes(secret), `${name}: "${secret}" not in the served file`);
      const meta = await sharp(stored).metadata();
      assert.ok(!meta.exif || meta.exif.length <= 40, `${name}: at most an orientation-only EXIF block remains`);
      if (rotated) assert.deepEqual([media.width, media.height], [600, 800], `${name}: still displayed upright (portrait)`);
      const response = await api.get(media.file_url);
      assert.ok(!(await response.body()).includes(`SECRET-ARTIST-${run}`), `${name}: served bytes clean`);
      if (media.optimization.action === "kept-original") {
        const [a, b] = await Promise.all([sharp(bytes).raw().toBuffer(), sharp(stored).raw().toBuffer()]);
        assert.ok(a.equals(b), `${name}: kept-original pixels identical (metadata removal is lossless)`);
      }
      if (media.optimization.originalKey) assert.ok(fs.readFileSync(localFile(media.optimization.originalKey)).equals(bytes), `${name}: private original untouched`);
      measurements.push({ fixture: `EXIF/GPS ${name}`, action: media.optimization.action, originalBytes: bytes.length, storedBytes: stored.length });
    }
  });

  await check("SVG with embedded bitmap: safe, smaller, viewBox and appearance preserved", async () => {
    const uploaded = await svgWithEmbeddedPhoto();
    const result = await upload(api, `campus-${run}.svg`, "image/svg+xml", uploaded, "general");
    assert.equal(result.status, 201, JSON.stringify(result.json?.error));
    const { media, stored } = await verifyStored(result.json.data.id, uploaded);
    assert.equal(media.mime_type, "image/svg+xml");
    const text = stored.toString("utf8");
    assert.match(text, /viewBox="0 0 600 375"/, "viewBox kept");
    assert.match(text, /<title>Campus<\/title>/, "accessible title kept");
    assert.ok(!/<!--|<\?xml/.test(text), "comments and XML declaration removed");
    assert.ok(stored.length < uploaded.length * 0.6, `smaller (${uploaded.length} → ${stored.length})`);
    const render = async (bytes) => { const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer(); };
    const quality = await psnr(await render(uploaded), await render(stored), 600, 375, { orient: false });
    assert.ok(quality >= 40, `rendered PSNR ${quality.toFixed(1)} dB`);
    const response = await api.get(media.file_url);
    assert.equal(response.status(), 200);
    assert.match(response.headers()["content-type"] ?? "", /image\/svg\+xml/);
    assert.match(response.headers()["content-security-policy"] ?? "", /sandbox/, "SVG opened directly is sandboxed");
    record("SVG 600×375 with embedded 1600×1000 PNG", uploaded, result, media, quality);
  });

  await check("animated GIF: every frame, frame delays and looping preserved", async () => {
    const uploaded = await animatedGif();
    const result = await upload(api, `anim-${run}.gif`, "image/gif", uploaded, "general");
    assert.equal(result.status, 201, JSON.stringify(result.json?.error));
    const { media, stored, meta } = await verifyStored(result.json.data.id, uploaded);
    assert.equal(meta.pages, 10, "10 frames");
    assert.deepEqual(meta.delay, Array(10).fill(90), "frame timing kept");
    assert.equal(meta.loop, 0, "loops forever");
    assert.equal(media.optimization.animated, true);
    const frameQuality = [];
    for (const page of [0, 5, 9]) frameQuality.push(await psnr(await sharp(uploaded, { page }).png().toBuffer(), await sharp(stored, { page }).png().toBuffer(), 320, 200, { orient: false }));
    assert.ok(frameQuality.every((value) => value >= 40), `frame PSNR ${frameQuality.map((v) => v.toFixed(1)).join(", ")}`);
    record("Animated GIF 320×200, 10 frames", uploaded, result, media, Math.min(...frameQuality), { frames: meta.pages });
  });

  await check("invalid, damaged and oversized images are refused and leave nothing behind", async () => {
    const rowsBefore = (await db`select count(*)::int n from cms_media where uploaded_by = ${admin.id}`)[0].n;
    const filesNow = listUploads();
    const good = await (await photo(400, 300)).jpeg().toBuffer();
    const cases = [
      ["random bytes named .jpg", "x.jpg", "image/jpeg", Buffer.from(randomUUID().repeat(20)), 415],
      ["HTML named .png", "x.png", "image/png", Buffer.from("<html><script>alert(1)</script></html>"), 415],
      ["truncated JPEG", "x.jpg", "image/jpeg", good.subarray(0, Math.floor(good.length / 2)), 422],
      ["PNG claiming 50000×50000 (decompression bomb)", "bomb.png", "image/png", pngBomb(50000, 50000), 413],
      ["PNG wider than 12000 px", "wide.png", "image/png", pngBomb(12001, 10), 413],
    ];
    for (const [label, name, type, bytes, status] of cases) {
      const result = await upload(api, name, type, bytes);
      assert.equal(result.status, status, `${label}: expected ${status}, got ${result.status} ${JSON.stringify(result.json?.error)}`);
      assert.ok(typeof result.json?.error?.message === "string" && !/sharp|vips|stack/i.test(result.json.error.message), `${label}: safe error message`);
    }
    assert.equal((await db`select count(*)::int n from cms_media where uploaded_by = ${admin.id}`)[0].n, rowsBefore, "no database rows");
    assert.deepEqual([...listUploads()].filter((file) => !filesNow.has(file)), [], "no files written");
  });

  await check("malicious SVGs are rejected (scripts, handlers, external references, entities)", async () => {
    const filesNow = listUploads();
    for (const [label, svg] of Object.entries(MALICIOUS_SVGS)) {
      const result = await upload(api, `${label}.svg`, "image/svg+xml", Buffer.from(svg));
      assert.equal(result.status, 422, `${label}: got ${result.status}`);
      assert.match(result.json?.error?.message ?? "", /Unsafe SVG/, label);
    }
    assert.deepEqual([...listUploads()].filter((file) => !filesNow.has(file)), [], "nothing stored");
  });

  await check("safe SVG with a plain DOCTYPE (older Illustrator export) is accepted and the DOCTYPE removed", async () => {
    const uploaded = Buffer.from(`<?xml version="1.0"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="#00923f"/></svg>`);
    const result = await upload(api, `illustrator-${run}.svg`, "image/svg+xml", uploaded, "icon");
    assert.equal(result.status, 201, JSON.stringify(result.json?.error));
    const { stored } = await verifyStored(result.json.data.id, uploaded);
    assert.ok(!stored.toString("utf8").includes("DOCTYPE"), "DOCTYPE removed");
    assert.match(stored.toString("utf8"), /viewBox="0 0 40 40"/);
  });

  await check("unauthorized uploads are refused: anonymous, no media permission, missing same-origin header (CSRF)", async () => {
    const tiny = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#123456" } }).png().toBuffer();
    const anonymous = await apiClient(base);
    assert.equal((await upload(anonymous, "a.png", "image/png", tiny)).status, 401);
    await anonymous.dispose();
    const limited = await apiLogin(base, noRole);
    assert.equal((await upload(limited, "a.png", "image/png", tiny)).status, 403);
    await limited.dispose();
    assert.equal((await upload(api, "a.png", "image/png", tiny, undefined, { Origin: "https://attacker.example" })).status, 403, "cross-site Origin");
  });

  await check("public delivery: optimised files served with the right type, long immutable caching and nosniff", async () => {
    const [first] = await db`select file_url, mime_type, optimization from cms_media where uploaded_by = ${admin.id} and mime_type = 'image/webp' order by created_at limit 1`;
    const response = await api.get(first.file_url);
    assert.equal(response.status(), 200);
    assert.equal(response.headers()["content-type"], "image/webp");
    assert.match(response.headers()["cache-control"] ?? "", /max-age=31536000.*immutable/);
    assert.equal(response.headers()["x-content-type-options"], "nosniff");
    assert.equal(first.optimization.thumbUrl, undefined, "no separate thumbnail file to deliver");
  });

  await check("responsive rendering: next/image serves smaller widths of an uploaded image (no full-size download for small slots)", async () => {
    const [media] = await db`select file_url, file_size from cms_media where uploaded_by = ${admin.id} and mime_type = 'image/webp' order by created_at limit 1`;
    const sizes = [];
    for (const width of [384, 640, 1080]) {
      const response = await api.get(`/_next/image?url=${encodeURIComponent(media.file_url)}&w=${width}&q=75`, { headers: { accept: "image/avif,image/webp,*/*" } });
      assert.equal(response.status(), 200, `w=${width}`);
      const body = await response.body();
      const meta = await sharp(body).metadata();
      assert.equal(meta.width, width, `rendered width ${width}`);
      sizes.push(body.length);
    }
    assert.ok(sizes[0] < sizes[2] && sizes[2] < Number(media.file_size), `smaller slots get smaller files (${sizes.join(" < ")} < ${media.file_size})`);
  });

  await check("Media Library: upload shows progress and savings, grid shows the single stored image, metadata listed", async () => {
    browser = await chromium.launch({ headless: true });
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await browserLogin(page, base, admin);
    await page.goto(`${base}/admin/dashboard/media`, { timeout: 180_000 });
    await hideDevOverlay(page);
    const uploaded = await (await photo(3000, 2000, 11)).jpeg({ quality: 92 }).toBuffer();
    const fileName = `library-${run}.jpg`;
    await page.getByLabel("Image file").setInputFiles({ name: fileName, mimeType: "image/jpeg", buffer: uploaded });
    const responsePromise = page.waitForResponse((response) => response.url().endsWith("/api/admin/media") && response.request().method() === "POST", { timeout: 120_000 });
    await page.getByRole("button", { name: "Upload image" }).click();
    await page.getByRole("button", { name: /Uploading|Optimising/ }).first().waitFor({ timeout: 30_000 });
    const response = await responsePromise;
    const payload = await response.json();
    if (payload?.data?.id) mediaIds.add(payload.data.id);
    assert.equal(response.status(), 201);
    await page.getByRole("status").filter({ hasText: /Optimised: .* → .*% smaller/ }).waitFor({ timeout: 30_000 });
    const card = page.locator("article").filter({ hasText: fileName });
    await card.waitFor({ timeout: 30_000 });
    const media = await row(payload.data.id);
    const src = await card.locator("img").getAttribute("src");
    assert.equal(src, media.file_url, "local storage: the grid shows the one stored (optimised) file");
    await card.getByText(`${media.width}×${media.height}`, { exact: false }).waitFor();
    const natural = await card.locator("img").evaluate((img) => new Promise((resolve) => img.complete ? resolve(img.naturalWidth) : img.addEventListener("load", () => resolve(img.naturalWidth))));
    assert.ok(natural > 0 && natural <= 2560, `grid image decoded (${natural} px)`);
    const list = await (await api.get(`/api/admin/media?type=images&q=${encodeURIComponent(fileName)}`)).json();
    const listed = list.data.find((item) => item.id === payload.data.id);
    assert.equal(listed.width, media.width); assert.equal(listed.thumbUrl, null); assert.equal(Number(listed.originalSize), uploaded.length);
    record("Media Library UI upload: JPEG 3000×2000", uploaded, { elapsedMs: null }, media, await psnr(uploaded, fs.readFileSync(localFile(media.storage_key)), media.width, media.height));
  });

  await check("unused image: one stored file; Trash then permanent delete removes it and its row", async () => {
    const first = await upload(api, `before-${run}.jpg`, "image/jpeg", await (await photo(3200, 2000, 21)).jpeg({ quality: 93 }).toBuffer(), "card");
    const second = await upload(api, `after-${run}.jpg`, "image/jpeg", await (await photo(3200, 2000, 22)).jpeg({ quality: 93 }).toBuffer(), "card");
    assert.equal(first.status, 201); assert.equal(second.status, 201);
    const old = await row(first.json.data.id);
    const keys = [old.storage_key, old.optimization.thumbKey, old.optimization.originalKey].filter(Boolean);
    assert.equal(keys.length, 1, "only the optimised file was stored");
    assert.equal((await api.delete(`/api/admin/media/${old.id}`)).status(), 200, "moved to the Trash");
    assert.ok(fs.existsSync(localFile(old.storage_key)), "Trash keeps the file");
    assert.equal((await api.post(`/api/admin/media/${old.id}/purge`)).status(), 200, "permanent delete");
    mediaIds.delete(old.id);
    for (const key of keys) assert.ok(!fs.existsSync(localFile(key)), `${key} removed`);
    assert.equal(await row(old.id), undefined, "row removed");
    assert.ok(fs.existsSync(localFile((await row(second.json.data.id)).storage_key)), "replacement intact");
  });

  await check("concurrent uploads are queued and all complete", async () => {
    const bytes = await Promise.all([31, 32, 33, 34].map(async (seed) => (await photo(2600, 1800, seed)).jpeg({ quality: 92 }).toBuffer()));
    const started = performance.now();
    const settled = await Promise.all(bytes.map((value, index) => upload(api, `parallel-${index}-${run}.jpg`, "image/jpeg", value, "card")));
    assert.deepEqual(settled.map((result) => result.status), [201, 201, 201, 201]);
    measurements.push({ fixture: "4 parallel JPEG 2600×1800 uploads (card)", wallClockMs: Math.round(performance.now() - started), perRequestMs: settled.map((result) => result.elapsedMs) });
  });

  await check("no stray files: every new file in the upload folder belongs to a recorded media row", async () => {
    const created = [...listUploads()].filter((file) => !filesBefore.has(file));
    const rows = await db`select storage_key, optimization from cms_media where uploaded_by = ${admin.id}`;
    const known = new Set(rows.flatMap((item) => [item.storage_key, item.optimization?.thumbKey, item.optimization?.originalKey]).filter(Boolean));
    assert.deepEqual(created.filter((file) => !known.has(file.replace(/\\/g, "/"))), [], "public folder");
    const createdPrivate = [...listPrivate()].filter((file) => !privateBefore.has(file) && fs.statSync(path.join(privateDir, file)).isFile());
    assert.deepEqual(createdPrivate.filter((file) => !known.has(`private/${file.replace(/\\/g, "/")}`)), [], "private originals folder");
  });
} finally {
  if (browser) await browser.close().catch(() => {});
  // Remove every uploaded file and row through the real DELETE route (exercises variant cleanup), then verify.
  // Rows uploaded by this run's temporary admins are included even when the upload response was lost (client timeout).
  if (adminIds.length) for (const { id } of await db`select id from cms_media where uploaded_by in ${db(adminIds)}`) mediaIds.add(id);
  for (const id of mediaIds) {
    // DELETE moves to the Trash; purge removes the stored file and the row.
    await api?.delete(`/api/admin/media/${id}`).catch(() => null);
    const response = await api?.post(`/api/admin/media/${id}/purge`).catch(() => null);
    if (!response || response.status() !== 200) {
      const media = await row(id);
      if (media) {
        for (const key of [media.storage_key, media.optimization?.thumbKey, media.optimization?.originalKey].filter(Boolean)) fs.rmSync(localFile(key), { force: true });
        await db`delete from cms_media where id = ${id}`;
      }
    }
  }
  const leftRows = adminIds.length ? (await db`select count(*)::int n from cms_media where uploaded_by in ${db(adminIds)}`)[0].n : 0;
  await api?.dispose().catch(() => {});
  await removeTempAdmins(db, adminIds);
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  const report = { run, passed, failed: results.length - passed, results, measurements, mediaRowsLeft: leftRows };
  fs.mkdirSync("work", { recursive: true });
  fs.writeFileSync("work/image-optimization-test-results.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, mediaRowsLeft: leftRows }, null, 2));
  if (results.some((item) => item.result === "FAIL") || leftRows) process.exitCode = 1;
}
