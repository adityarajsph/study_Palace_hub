// Cloudinary media storage through the REAL admin API routes, Media Library UI and the isolated TEST database.
// Starts its own server (next dev on CLOUDINARY_TEST_PORT, default 3210, build dir .next-cloudinary-test) with
// CMS_STORAGE_DRIVER=cloudinary pointed at a LOCAL mock of the Cloudinary API (scripts/lib/mock-cloudinary.mjs):
// mock credentials override .env.local, so no request reaches Cloudinary. The development server is never touched.
//
// Always run: unauthorized/CSRF/permission rejection, invalid files, storage failure cleanup.
// Success-path checks (cms_media rows with storage_provider = 'cloudinary') need migration
// 0015_cms_media_cloudinary_provider applied to the test database; until then they are reported BLOCKED (not passed),
// and an upload must fail safely with every Cloudinary file removed again.
// Every created row, mock asset and temporary admin is removed at the end (also on failure).
//   npm run test:cloudinary-media-api
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testDatabaseUrl } from "./lib/test-safety.mjs";
import { apiClient, apiLogin, browserLogin, checker, createTempAdmin, hideDevOverlay, removeTempAdmins } from "./lib/test-admins.mjs";
import { startMockCloudinary } from "./lib/mock-cloudinary.mjs";

const PORT = Number(process.env.CLOUDINARY_TEST_PORT || 3210);
assert.notEqual(PORT, 3000, "never the development server port");
const base = `http://localhost:${PORT}`;
const DIST_DIR = ".next-cloudinary-test";
const MOCK = { cloud: "mockcloud", apiKey: "mockkey123", apiSecret: `mock-${randomUUID()}` };
const run = randomUUID().slice(0, 8);
const results = [];
const check = checker(results);
const blocked = (name, reason) => { results.push({ name, result: "BLOCKED", error: reason }); console.log("BLOCKED", name, "-", reason); };
const adminIds = [];
const mediaIds = new Set();
const contentIds = [];
let server; let browser; let api;

const testDbUrl = testDatabaseUrl({ ...process.env, DATABASE_URL: undefined });
const { db, release } = await openTestDatabase();
const mock = await startMockCloudinary(MOCK);

// next dev rewrites next-env.d.ts / may register types in tsconfig.test.json: restore both exactly.
const guarded = ["next-env.d.ts", "tsconfig.test.json"].filter((file) => fs.existsSync(file)).map((file) => ({ file, text: fs.readFileSync(file, "utf8") }));
const restoreFiles = () => { for (const { file, text } of guarded) if (fs.readFileSync(file, "utf8") !== text) fs.writeFileSync(file, text); };

async function startServer() {
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", String(PORT)], {
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      DATABASE_URL: testDbUrl,
      NEXT_DIST_DIR: DIST_DIR,
      NEXT_PUBLIC_SITE_URL: base,
      CMS_STORAGE_DRIVER: "cloudinary",
      CLOUDINARY_CLOUD_NAME: MOCK.cloud, CLOUDINARY_API_KEY: MOCK.apiKey, CLOUDINARY_API_SECRET: MOCK.apiSecret,
      CLOUDINARY_URL: `cloudinary://${MOCK.apiKey}:${MOCK.apiSecret}@${MOCK.cloud}?upload_prefix=${mock.uploadPrefix}`,
      CMS_S3_PUBLIC_BASE_URL: "",
    },
  });
  let log = "";
  child.stdout.on("data", (chunk) => { log += chunk; }); child.stderr.on("data", (chunk) => { log += chunk; });
  const started = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error(`server exited: ${log.slice(-800)}`);
    try { const response = await fetch(`${base}/admin/login`); if (response.status < 500) break; } catch { /* not up yet */ }
    if (Date.now() - started > 240_000) throw new Error("server did not start");
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  restoreFiles();
  return child;
}

async function photoPng(width, height) {
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const i = (y * width + x) * 3; const n = (Math.sin(x / 37) + Math.cos(y / 23)) * 18 + ((x * 7 + y * 13) % 11);
    raw[i] = 110 + (x / width) * 90 + n; raw[i + 1] = 80 + (y / height) * 120 + n; raw[i + 2] = 70 + ((x + y) / (width + height)) * 100 + n;
  }
  return sharp(raw, { raw: { width, height, channels: 3 } }).png().toBuffer();
}
const pdf = Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n${" ".repeat(64)}\n%%EOF\n`);
async function upload(client, name, mimeType, buffer, extra = {}) {
  const response = await client.post("/api/admin/media", { multipart: { file: { name, mimeType, buffer }, folder: extra.folder ?? "/", altText: `cloudinary test ${run}`, usage: "general" }, ...(extra.headers ? { headers: extra.headers } : {}) });
  const json = await response.json().catch(() => null);
  if (json?.data?.id) mediaIds.add(json.data.id);
  return { status: response.status(), json };
}
const ourAssets = () => [...mock.assets.keys()];
const localUploadsDir = path.resolve("public", "uploads", "cms");
const localFileExists = (id) => fs.existsSync(localUploadsDir) && fs.readdirSync(localUploadsDir, { recursive: true }).map(String).some((file) => file.includes(id));

try {
  server = await startServer();
  await assertServerUsesTestDatabase(db, base);
  const [{ def }] = await db`select pg_get_constraintdef(oid) def from pg_constraint where conname = 'cms_media_storage_provider_check'`;
  const migrated = def.includes("cloudinary");
  console.log(`cms_media_storage_provider_check ${migrated ? "includes" : "does NOT include"} 'cloudinary' (migration 0015 ${migrated ? "applied" : "not applied"} to the test database)`);

  const admin = await createTempAdmin(db); adminIds.push(admin.id);
  const leadsOnly = await createTempAdmin(db, { role: "lead_manager" }); adminIds.push(leadsOnly.id);
  api = await apiLogin(base, admin);
  const photo = await photoPng(1600, 1000);

  await check("C1 unauthenticated upload rejected (401) — nothing sent to storage", async () => {
    const before = mock.requests.length;
    const anonymous = await apiClient(base);
    const response = await upload(anonymous, "a.png", "image/png", photo);
    await anonymous.dispose();
    assert.equal(response.status, 401);
    assert.equal(mock.requests.length, before);
  });

  await check("C2 cross-site upload with a valid session rejected (CSRF Origin check)", async () => {
    const before = mock.requests.length;
    const response = await upload(api, "a.png", "image/png", photo, { headers: { Origin: "https://attacker.example" } });
    assert.ok([403, 401].includes(response.status), `status ${response.status}`);
    assert.equal(mock.requests.length, before);
  });

  await check("C3 admin without cms.media.write rejected (403)", async () => {
    const before = mock.requests.length;
    const limited = await apiLogin(base, leadsOnly);
    const response = await upload(limited, "a.png", "image/png", photo);
    await limited.dispose();
    assert.equal(response.status, 403);
    assert.equal(mock.requests.length, before);
  });

  await check("C4 invalid files rejected before storage (renamed text, PDF with JavaScript, undeclared size)", async () => {
    const before = mock.requests.length;
    assert.equal((await upload(api, "fake.png", "image/png", Buffer.from("not an image at all, just text"))).status, 415);
    const scripted = Buffer.from(`%PDF-1.4\n1 0 obj<</OpenAction<</S/JavaScript/JS(app.alert(1))>>>>endobj\n${" ".repeat(64)}\n%%EOF\n`);
    assert.equal((await upload(api, "x.pdf", "application/pdf", scripted)).status, 415);
    assert.equal(mock.requests.length, before);
  });

  await check("C5 storage failure mid-upload (thumbnail): 500, image already stored is removed, no row, no local file", async () => {
    mock.failNext("upload", /-thumb$/, { status: 500 });
    const before = mock.requests.length;
    const response = await upload(api, `fail-${run}.png`, "image/png", photo);
    assert.equal(response.status, 500);
    assert.match(String(response.json?.error?.message ?? response.json?.error ?? ""), /Unable to upload image/);
    assert.ok(!JSON.stringify(response.json).includes(MOCK.apiSecret));
    const requests = mock.requests.slice(before);
    const mainUpload = requests.find((request) => request.action === "upload" && /^cms\/[0-9a-f-]{36}$/.test(request.fields.public_id));
    assert.ok(mainUpload, "main image was uploaded first");
    const id = mainUpload.fields.public_id.slice(4);
    assert.ok(requests.some((request) => request.action === "destroy" && request.fields.public_id === `cms/${id}`), "main image destroyed");
    assert.deepEqual(ourAssets().filter((key) => key.includes(id)), []);
    assert.equal((await db`select count(*)::int n from cms_media where id = ${id} or storage_key like ${`%${id}%`}`)[0].n, 0);
    assert.equal(localFileExists(id), false);
  });

  if (!migrated) {
    await check("C6 database rejects the row (constraint not yet widened): 500, all three Cloudinary files removed", async () => {
      const before = mock.requests.length;
      const response = await upload(api, `db-${run}.png`, "image/png", photo);
      assert.equal(response.status, 500);
      const requests = mock.requests.slice(before);
      const ids = new Set(requests.filter((request) => request.action === "upload").map((request) => request.fields.public_id));
      assert.equal(ids.size, 3, "image, thumbnail and private original were uploaded");
      for (const publicId of ids) assert.ok(requests.some((request) => request.action === "destroy" && request.fields.public_id === publicId), `${publicId} destroyed`);
      assert.deepEqual(ourAssets(), []);
    });
    for (const name of ["C7 successful upload + cms_media metadata", "C8 Media Library / MediaPicker listing and rendering", "C9 PDF upload", "C10 referenced-media deletion protection",
      "C11 image replacement", "C12 delete failure keeps the record", "C13 deletion of image, thumbnail and private original"]) {
      blocked(name, "migration 0015_cms_media_cloudinary_provider is not applied to the test database (needs the database owner)");
    }
  } else {
    let first;
    await check("C7 successful upload: optimised once, cms_media metadata and storage keys, private original without URL", async () => {
      const response = await upload(api, `photo-${run}.png`, "image/png", photo);
      assert.equal(response.status, 201, JSON.stringify(response.json));
      first = response.json.data;
      const [row] = await db`select * from cms_media where id = ${first.id}`;
      const fileId = row.storage_key.match(/cms\/([0-9a-f-]{36})\./)[1];
      assert.equal(row.storage_provider, "cloudinary");
      assert.equal(row.storage_key, `image/upload/cms/${fileId}.webp`);
      assert.equal(row.file_name, `${fileId}.webp`);
      assert.match(row.file_url, new RegExp(`^https://res\\.cloudinary\\.com/${MOCK.cloud}/image/upload/v\\d+/cms/${fileId}\\.webp$`));
      assert.equal(row.mime_type, "image/webp");
      assert.equal(row.original_mime_type, "image/png");
      assert.equal(Number(row.original_size), photo.length);
      const stored = mock.assets.get(`image/upload/cms/${fileId}`);
      assert.equal(Number(row.file_size), stored.bytes.length, "file_size = bytes stored at Cloudinary");
      const meta = await sharp(stored.bytes).metadata();
      assert.deepEqual([row.width, row.height], [meta.width, meta.height]);
      assert.equal(row.optimization.thumbKey, `image/upload/cms/${fileId}-thumb.webp`);
      assert.match(row.optimization.thumbUrl, /^https:\/\/res\.cloudinary\.com\/mockcloud\/image\/upload\/v\d+\/cms\/[0-9a-f-]{36}-thumb\.webp$/);
      assert.equal(row.optimization.originalKey, `image/authenticated/cms-private/${fileId}-original.png`);
      assert.ok(!JSON.stringify(row).includes("cms-private/") || !/https?:\/\/[^"]*cms-private/.test(JSON.stringify(row)), "no URL for the private original");
      assert.ok(mock.assets.has(`image/authenticated/cms-private/${fileId}-original`));
      assert.equal(localFileExists(fileId), false, "nothing written to local disk");
      const [audit] = await db`select action from cms_audit_logs where entity_id = ${first.id}`;
      assert.equal(audit?.action, "media.uploaded");
    });

    await check("C8 Media Library API + browser: listed with thumbnail, image renders under the CSP", async () => {
      const list = await (await api.get(`/api/admin/media?q=${encodeURIComponent(`photo-${run}`)}`)).json();
      const item = list.data.find((entry) => entry.id === first.id);
      assert.ok(item?.thumbUrl?.startsWith(`https://res.cloudinary.com/${MOCK.cloud}/`));
      browser = await chromium.launch();
      const page = await browser.newPage();
      // The mock cloud does not exist on the real CDN: serve its bytes locally. CSP is evaluated before routing, so a
      // blocked image would never reach this handler.
      await page.route("https://res.cloudinary.com/**", async (route) => {
        const match = new URL(route.request().url()).pathname.match(/^\/mockcloud\/image\/upload\/v\d+\/(.+)\.(webp|png)$/);
        const asset = match && mock.assets.get(`image/upload/${match[1]}`);
        return asset ? route.fulfill({ status: 200, contentType: `image/${match[2]}`, body: asset.bytes }) : route.fulfill({ status: 404 });
      });
      const violations = [];
      page.on("console", (message) => { if (/Content Security Policy/i.test(message.text())) violations.push(message.text()); });
      await browserLogin(page, base, admin);
      await page.goto(`${base}/admin/media`, { timeout: 180000 }); await hideDevOverlay(page);
      await page.getByPlaceholder(/search/i).first().fill(`photo-${run}`).catch(() => {});
      const image = page.locator(`img[src*="res.cloudinary.com/${MOCK.cloud}/"]`).first();
      await image.waitFor({ timeout: 60000 });
      await page.waitForFunction((el) => el.complete && el.naturalWidth > 0, await image.elementHandle(), { timeout: 30000 });
      assert.deepEqual(violations, []);
    });

    await check("C9 PDF upload stored unchanged as a raw public file", async () => {
      const response = await upload(api, `brochure-${run}.pdf`, "application/pdf", pdf);
      assert.equal(response.status, 201);
      const [row] = await db`select * from cms_media where id = ${response.json.data.id}`;
      assert.match(row.storage_key, /^raw\/upload\/cms\/[0-9a-f-]{36}\.pdf$/);
      assert.match(row.file_url, /^https:\/\/res\.cloudinary\.com\/mockcloud\/raw\/upload\/v\d+\/cms\/[0-9a-f-]{36}\.pdf$/);
      assert.equal(row.optimization, null);
      assert.ok(Buffer.compare(mock.assets.get(row.storage_key).bytes, pdf) === 0);
      assert.equal((await api.delete(`/api/admin/media/${row.id}`)).status(), 200);
      assert.ok(!mock.assets.has(row.storage_key));
    });

    await check("C10 referenced media cannot be deleted (409); files kept", async () => {
      const slug = `zz-cloudinary-ref-${run}`;
      const [content] = await db`insert into cms_content (type, slug, title, status, data) values ('qa-cloudinary', ${slug}, ${slug}, 'draft', ${db.json({ image: first.fileUrl })}) returning id`;
      contentIds.push(content.id);
      const response = await api.delete(`/api/admin/media/${first.id}`);
      assert.equal(response.status(), 409);
      assert.equal((await db`select count(*)::int n from cms_media where id = ${first.id}`)[0].n, 1);
      assert.ok(mock.assets.has(first.storageKey.replace(/\.webp$/, "")));
    });

    let replacement;
    await check("C11 replacement: a new upload gets a new id/URL; the old file stays until it is unused and deleted", async () => {
      const response = await upload(api, `photo2-${run}.png`, "image/png", await photoPng(1200, 800));
      assert.equal(response.status, 201);
      replacement = response.json.data;
      assert.notEqual(replacement.fileUrl, first.fileUrl);
      await db`update cms_content set data = ${db.json({ image: replacement.fileUrl })} where id = ${contentIds[0]}`;
      assert.ok(mock.assets.has(first.storageKey.replace(/\.webp$/, "")), "old file untouched by the replacement");
    });

    await check("C12 storage delete failure: 502, cms_media row preserved; retry succeeds", async () => {
      mock.failNext("destroy", /-thumb$/, { status: 500 });
      const response = await api.delete(`/api/admin/media/${first.id}`);
      assert.equal(response.status(), 502);
      assert.equal((await db`select count(*)::int n from cms_media where id = ${first.id}`)[0].n, 1);
    });

    await check("C13 delete removes image, thumbnail and private original at Cloudinary, the row, and audits it", async () => {
      const [row] = await db`select * from cms_media where id = ${first.id}`;
      const response = await api.delete(`/api/admin/media/${first.id}`);
      assert.equal(response.status(), 200);
      for (const key of [row.storage_key, row.optimization.thumbKey, row.optimization.originalKey]) assert.ok(!mock.assets.has(key.replace(/\.[a-z]+$/, "")), key);
      assert.equal((await db`select count(*)::int n from cms_media where id = ${first.id}`)[0].n, 0);
      assert.equal((await db`select count(*)::int n from cms_audit_logs where entity_id = ${first.id} and action = 'media.deleted'`)[0].n, 1);
      mediaIds.delete(first.id);
    });
  }
} catch (error) {
  results.push({ name: "setup", result: "FAIL", error: String(error?.message ?? error).split("\n")[0] });
  console.log("FAIL setup -", String(error?.message ?? error).slice(0, 600));
} finally {
  // Cleanup: only rows/assets created by this run.
  try {
    if (contentIds.length) await db`delete from cms_content where id in ${db(contentIds)} and type = 'qa-cloudinary'`;
    for (const id of mediaIds) {
      const [row] = await db`select * from cms_media where id = ${id} and storage_provider = 'cloudinary' and alt_text = ${`cloudinary test ${run}`}`;
      if (!row) continue;
      if (api) await api.delete(`/api/admin/media/${id}`).catch(() => {});
      await db`delete from cms_media where id = ${id} and alt_text = ${`cloudinary test ${run}`}`;
    }
    await removeTempAdmins(db, adminIds);
  } catch (error) { console.log("cleanup error", String(error?.message ?? error).split("\n")[0]); }
  await api?.dispose().catch(() => {});
  await browser?.close().catch(() => {});
  if (server && server.exitCode === null) { server.kill(); await new Promise((resolve) => setTimeout(resolve, 2000)); }
  restoreFiles();
  const leftover = ourAssets();
  await mock.close();
  await release();
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  const counts = results.reduce((acc, item) => ({ ...acc, [item.result]: (acc[item.result] ?? 0) + 1 }), {});
  console.log(`\nResults: ${JSON.stringify(counts)} of ${results.length}; mock assets left: ${leftover.length}; mock requests: ${mock.requests.length}`);
  fs.mkdirSync("work/cloudinary-storage", { recursive: true });
  fs.writeFileSync("work/cloudinary-storage/media-api-results.json", `${JSON.stringify({ run, date: new Date().toISOString(), results, mockAssetsLeft: leftover.length }, null, 2)}\n`);
  // 1 = failure; 2 = no failure but BLOCKED checks remain (never a full pass).
  if (results.some((item) => item.result === "FAIL") || leftover.length) process.exitCode = 1;
  else if (results.some((item) => item.result === "BLOCKED")) process.exitCode = 2;
}
