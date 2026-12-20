// Video thumbnail optimiser profile (C3): focused, database-free checks.
// - the `video-thumbnail` profile caps the longest edge at 1280 px, keeps the aspect ratio, never enlarges;
// - the shared `thumbnail` profile (640 px, Blog author photo) and unrelated profiles are unchanged;
// - the five video poster fields declare `video-thumbnail` and their recommendations; nothing else does;
// - the usage travels field definition -> FieldEditor -> MediaPicker -> upload route -> optimiser.
// The end-to-end upload path (browser + test server + test database) is covered by test:image-optimization.
//   npm run test:video-thumbnail
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const root = process.cwd();
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
const optimizer = await load("lib/cms/image-optimizer.ts");
const guidance = await load("lib/cms/image-guidance.ts");
const { optimizeCmsImage, parseCmsImageUsage } = optimizer;
const { VIDEO_THUMBNAIL_MAX_EDGE, size, storedGuide } = guidance;
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
// Short failure message: never print the whole source file.
const assertMatch = (text, pattern, message = `pattern ${pattern} not found`) => { if (!pattern.test(text)) throw new Error(message); };

const results = [];
async function check(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`PASS  ${name}`); }
  catch (error) { results.push({ name, ok: false, error: error.message }); console.log(`FAIL  ${name}\n      ${error.message}`); }
}

// Photo-like fixture: smooth gradient plus texture, so the photographic encoder path is exercised.
async function photo(width, height) {
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const i = (y * width + x) * 3;
    const n = ((x * 7 + y * 13) % 11) * 2;
    raw[i] = Math.min(255, 90 + (x / width) * 120 + n);
    raw[i + 1] = Math.min(255, 70 + (y / height) * 140 + n);
    raw[i + 2] = Math.min(255, 60 + ((x + y) / (width + height)) * 110 + n);
  }
  return sharp(raw, { raw: { width, height, channels: 3 } }).png().toBuffer();
}
const dims = async (bytes) => sharp(bytes).metadata();
const optimize = (bytes, usage) => optimizeCmsImage(bytes, "image/png", usage);

// ── Optimiser ─────────────────────────────────────────────────────────────────────────────────────────────
const big = await photo(2400, 1600);
const small = await photo(1000, 625);

await check("video-thumbnail: 2400 px upload is resized to 1280 px longest edge", async () => {
  const out = await optimize(big, "video-thumbnail");
  assert.equal(out.width, 1280, "output width");
  assert.equal(out.report.action, "resized");
  assert.equal((await dims(out.bytes)).width, 1280, "stored file width");
});

await check("video-thumbnail: aspect ratio preserved (2400×1600 → 1280×853)", async () => {
  const out = await optimize(big, "video-thumbnail");
  assert.equal(out.height, 853, "height follows the 3:2 ratio");
  assert.ok(Math.abs(out.width / out.height - 2400 / 1600) < 0.005, "ratio within rounding");
});

await check("video-thumbnail: 1000 px upload is not enlarged", async () => {
  const out = await optimize(small, "video-thumbnail");
  assert.equal(out.width, 1000);
  assert.equal(out.height, 625);
  assert.notEqual(out.report.action, "resized");
});

await check("video-thumbnail cap equals the exported guidance constant", async () => {
  assert.equal(VIDEO_THUMBNAIL_MAX_EDGE, 1280);
  assert.equal((await optimize(big, "video-thumbnail")).width, VIDEO_THUMBNAIL_MAX_EDGE);
});

await check("shared thumbnail profile still caps at 640 px (unchanged)", async () => {
  assert.equal((await optimize(big, "thumbnail")).width, 640);
});

await check("unrelated profiles unchanged: general 2560, card 1600, gallery 2048", async () => {
  assert.equal((await optimize(big, "general")).width, 2400, "general: 2400 is under 2560, not resized");
  assert.equal((await optimize(big, "card")).width, 1600);
  assert.equal((await optimize(big, "gallery")).width, 2048);
});

await check("parseCmsImageUsage accepts video-thumbnail and never maps typos to thumbnail", async () => {
  assert.equal(parseCmsImageUsage("video-thumbnail"), "video-thumbnail");
  assert.equal(parseCmsImageUsage("video-thumbnails"), "general");
  assert.equal(parseCmsImageUsage(undefined), "general");
});

// ── Recommendation helper ───────────────────────────────────────────────────────────────────────────────
await check("storedGuide scales a capped recommendation down, keeping its shape", async () => {
  assert.deepEqual(storedGuide(size(1920, 840, 1280)), { width: 1280, height: 560 });
  assert.deepEqual(storedGuide(size(1920, 1080, 1280)), { width: 1280, height: 720 });
});

await check("storedGuide leaves recommendations under the cap and uncapped fields untouched", async () => {
  const grid = size(1114, 627, 1280);
  assert.equal(storedGuide(grid), grid, "1114 px is under 1280: no change");
  const plain = size(640, 280);
  assert.equal(storedGuide(plain), plain, "uncapped field: no change");
  assert.deepEqual(size(640, 280), { width: 640, height: 280 }, "size() without a cap keeps its old shape");
});

// ── Field definitions ───────────────────────────────────────────────────────────────────────────────────
const videoGrid = (await load("lib/cms/site-pages/fields/video-grid.ts")).FIELDS;
const freshers = (await load("lib/cms/homepage/fields/freshers-party-highlights.ts")).FIELDS;
const find = (fields, key) => fields.find((field) => field.key === key);
const gridRows = find(videoGrid, "videos");
const freshersRows = find(freshers, "videos");

await check("Gallery videos: featured thumbnail uses video-thumbnail with 1920×840 recommendation", async () => {
  const field = find(videoGrid, "featuredThumbnail");
  assert.equal(field.usage, "video-thumbnail");
  assert.deepEqual(field.size, { width: 1920, height: 840, storedMax: 1280 });
});

await check("Gallery videos: grid thumbnail uses video-thumbnail with 1114×627 recommendation", async () => {
  const field = find(gridRows.fields, "thumbnail");
  assert.equal(field.usage, "video-thumbnail");
  assert.deepEqual(field.size, { width: 1114, height: 627, storedMax: 1280 });
});

await check("Freshers Party: thumbnail image uses video-thumbnail with 1616×930 recommendation", async () => {
  const field = find(freshersRows.fields, "thumb");
  assert.equal(field.usage, "video-thumbnail");
  assert.deepEqual(field.size, { width: 1616, height: 930, storedMax: 1280 });
});

await check("only the intended field definitions declare video-thumbnail (no other field changed)", async () => {
  const declared = [];
  const walk = (fields, where) => fields.forEach((field) => {
    if (field.usage) declared.push(`${where}.${field.key}=${field.usage}`);
    if (field.fields) walk(field.fields, `${where}.${field.key}`);
  });
  walk(videoGrid, "video-grid");
  walk(freshers, "freshers");
  assert.deepEqual(declared.filter((entry) => entry.endsWith("=video-thumbnail")).sort(), [
    "freshers.videos.thumb=video-thumbnail",
    "video-grid.featuredThumbnail=video-thumbnail",
    "video-grid.videos.thumbnail=video-thumbnail",
  ]);
});

// ── Usage chain and component wiring (source-level; the components are browser code) ───────────────────
await check("FieldEditor forwards the field's usage to MediaPicker", async () => {
  assertMatch(read("components/cms/pages/FieldEditor.tsx"), /<MediaPicker[^>]*usage=\{field\.usage\}/);
});

await check("MediaPicker sends the explicit usage before falling back to the label guess", async () => {
  assertMatch(read("components/cms/records/MediaPicker.tsx"), /form\.set\("usage", usage \?\? inferImageUsage\(label\)\)/);
});

await check("University FMGE/Benefits poster picker uses video-thumbnail and the 1920×1080 guidance", async () => {
  const source = read("components/cms/records/UniversitySectionSettings.tsx");
  assertMatch(source, /const videoPoster = section\.type === "fmge-classes" \|\| section\.type === "benefits";/);
  assertMatch(source, /usage=\{videoPoster \? "video-thumbnail" : undefined\}/);
  assertMatch(source, /recommended=\{videoPoster \? size\(1920, 1080, VIDEO_THUMBNAIL_MAX_EDGE\) : undefined\}/);
});

await check("upload routes validate usage with parseCmsImageUsage (no bypass)", async () => {
  for (const rel of ["app/api/admin/media/route.ts", "app/api/admin/media/upload-authorization/route.ts", "app/api/admin/media/upload-registration/route.ts"]) {
    assertMatch(read(rel), /parseCmsImageUsage\(/, rel);
  }
});

await check("Blog author photo still requests the shared 640 px thumbnail profile", async () => {
  assertMatch(read("components/cms/records/BlogPostDesigner.tsx"), /label="Author photo"[^\n]*usage="thumbnail"/);
});

await check("hint communicates the stored cap and compares against what is stored", async () => {
  const source = read("components/cms/media/ImageSizeHint.tsx");
  assertMatch(source, /storedGuide\(recommended\)/);
  assertMatch(source, /data-stored-cap/);
});

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
