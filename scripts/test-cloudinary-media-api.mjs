// Cloudinary media storage through the REAL admin API routes, Media Library UI and the isolated TEST database.
// Starts its own server (next dev on CLOUDINARY_TEST_PORT, default 3210, build dir .next-cloudinary-test) with
// CMS_STORAGE_DRIVER=cloudinary pointed at a LOCAL mock of the Cloudinary API (scripts/lib/mock-cloudinary.mjs):
// mock credentials override .env.local, so no request reaches Cloudinary. The development server is never touched.
//
// Always run: unauthorized/CSRF/permission rejection, invalid files, storage failure cleanup.
// Success-path checks (cms_media rows with storage_provider = 'cloudinary') need migrations 0015 and 0016 applied to the
// test database; until then they are reported BLOCKED (not passed),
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
/** Permanent (non-staging) assets stored under one media file id: the single-asset policy expects exactly one. */
const permanentAssetsOf = (fileId) => ourAssets().filter((key) => key.includes(fileId) && !key.includes("cms-staging/"));
const thumbPattern = (fileId) => new RegExp(`^https://res\\.cloudinary\\.com/${MOCK.cloud}/image/upload/c_limit,f_auto,h_320,q_auto,w_320/v\\d+/cms/${fileId}\\.webp$`);
const localUploadsDir = path.resolve("public", "uploads", "cms");
const localFileExists = (id) => fs.existsSync(localUploadsDir) && fs.readdirSync(localUploadsDir, { recursive: true }).map(String).some((file) => file.includes(id));

try {
  server = await startServer();
  await assertServerUsesTestDatabase(db, base);
  const [{ def }] = await db`select pg_get_constraintdef(oid) def from pg_constraint where conname = 'cms_media_storage_provider_check'`;
  // The full-CMS checks need 0015 (Cloudinary provider) AND 0016 (media status, upload intents, rate limits, permissions).
  const [{ has16 }] = await db`select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cms_media' and column_name = 'status') as has16`;
  const migrated = def.includes("cloudinary") && has16;
  console.log(`cms_media migrations: 0015 ${def.includes("cloudinary") ? "applied" : "NOT applied"}; 0016 ${has16 ? "applied" : "NOT applied"} (test database)`);

  const admin = await createTempAdmin(db); adminIds.push(admin.id);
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

  // Single-admin CMS: every active admin has full media access, so the gate is the session itself.
  await check("C3 a signed-in session whose admin account is deactivated is denied (401); no storage call", async () => {
    const before = mock.requests.length;
    const temp = await createTempAdmin(db); adminIds.push(temp.id);
    const session = await apiLogin(base, temp);
    await db`update admin_users set is_active = false where id = ${temp.id}`;
    const response = await upload(session, "a.png", "image/png", photo);
    await session.dispose();
    assert.equal(response.status, 401);
    assert.equal(mock.requests.length, before);
  });

  await check("C4 invalid files rejected before storage (renamed text, PDF with JavaScript, undeclared size)", async () => {
    const before = mock.requests.length;
    assert.equal((await upload(api, "fake.png", "image/png", Buffer.from("not an image at all, just text"))).status, 415);
    const scripted = Buffer.from(`%PDF-1.4\n1 0 obj<</OpenAction<</S/JavaScript/JS(app.alert(1))>>>>endobj\n${" ".repeat(64)}\n%%EOF\n`);
    assert.equal((await upload(api, "x.pdf", "application/pdf", scripted)).status, 415);
    assert.equal(mock.requests.length, before);
  });

  await check("C5 storage failure of the single upload: 500, nothing left in storage, no row, no local file", async () => {
    mock.failNext("upload", /^cms\/[0-9a-f-]{36}$/, { status: 500 });
    const before = mock.requests.length;
    const response = await upload(api, `fail-${run}.png`, "image/png", photo);
    assert.equal(response.status, 500);
    assert.match(String(response.json?.error?.message ?? response.json?.error ?? ""), /Unable to upload image/);
    assert.ok(!JSON.stringify(response.json).includes(MOCK.apiSecret));
    const requests = mock.requests.slice(before);
    const mainUpload = requests.find((request) => request.action === "upload" && /^cms\/[0-9a-f-]{36}$/.test(request.fields.public_id));
    assert.ok(mainUpload, "the optimised image upload was attempted");
    assert.equal(requests.filter((request) => request.action === "upload").length, 1, "no thumbnail or original upload");
    const id = mainUpload.fields.public_id.slice(4);
    assert.ok(requests.some((request) => request.action === "destroy" && request.fields.public_id === `cms/${id}`), "main image destroyed");
    assert.deepEqual(ourAssets().filter((key) => key.includes(id)), []);
    assert.equal((await db`select count(*)::int n from cms_media where id = ${id} or storage_key like ${`%${id}%`}`)[0].n, 0);
    assert.equal(localFileExists(id), false);
  });

  if (!migrated) {
    await check("C6 database rejects the row (constraint not yet widened): 500, the single Cloudinary file removed", async () => {
      const before = mock.requests.length;
      const response = await upload(api, `db-${run}.png`, "image/png", photo);
      assert.equal(response.status, 500);
      const requests = mock.requests.slice(before);
      const ids = new Set(requests.filter((request) => request.action === "upload").map((request) => request.fields.public_id));
      assert.equal(ids.size, 1, "only the optimised image was uploaded");
      for (const publicId of ids) assert.ok(requests.some((request) => request.action === "destroy" && request.fields.public_id === publicId), `${publicId} destroyed`);
      assert.deepEqual(ourAssets(), []);
    });
    for (const name of ["C7 successful upload + cms_media metadata", "C8 Media Library / MediaPicker listing and rendering",
      "C9 PDF upload stored unchanged; Trash then purge", "C10 referenced-media Trash protection", "C11 replacement confirmation",
      "C11b replacement rewrites references, old file kept", "C11c undo of a replacement", "C12 purge storage failure keeps the record; retry",
      "C13 restore, trash, purge removes image/thumbnail/original", "C14 direct signed upload + registration + replay refused",
      "C15 direct upload with wrong content refused; staging removed", "C16 intent ownership and unknown intents",
      "C17 anonymous and cross-site authorisation refused"]) {
      blocked(name, "migrations 0015 and 0016 are not applied to the test database (the test role cannot run DDL; needs the migrator credential)");
    }
  } else {
    let first;
    await check("C7 successful upload: optimised once, ONE permanent asset, one cms_media row, derived thumbnail, no original", async () => {
      const response = await upload(api, `photo-${run}.png`, "image/png", photo);
      assert.equal(response.status, 201, JSON.stringify(response.json));
      first = response.json.data;
      const [row] = await db`select * from cms_media where id = ${first.id}`;
      const fileId = row.storage_key.match(/cms\/([0-9a-f-]{36})\./)[1];
      assert.equal(row.storage_provider, "cloudinary");
      assert.equal(row.storage_key, `image/upload/cms/${fileId}.webp`);
      assert.equal(row.file_name, `${fileId}.webp`);
      assert.match(row.file_url, new RegExp(`^https://res\\.cloudinary\\.com/${MOCK.cloud}/image/upload/v\\d+/cms/${fileId}\\.webp$`));
      assert.equal(row.status, "active");
      assert.equal(row.mime_type, "image/webp");
      assert.equal(row.original_mime_type, "image/png");
      assert.equal(Number(row.original_size), photo.length);
      const stored = mock.assets.get(`image/upload/cms/${fileId}`);
      assert.equal(Number(row.file_size), stored.bytes.length, "file_size = bytes stored at Cloudinary");
      const meta = await sharp(stored.bytes).metadata();
      assert.deepEqual([row.width, row.height], [meta.width, meta.height]);
      assert.deepEqual(permanentAssetsOf(fileId), [`image/upload/cms/${fileId}`], "exactly one permanent Cloudinary asset");
      assert.ok(!ourAssets().some((key) => key.includes("cms-private/")), "no private original stored");
      assert.equal(row.optimization.thumbKey, undefined, "no stored thumbnail");
      assert.equal(row.optimization.originalKey, undefined, "no stored original");
      assert.equal(row.optimization.originalStored, false);
      assert.match(row.optimization.thumbUrl, thumbPattern(fileId), "thumbnail = delivery transformation of the stored image");
      assert.equal(row.optimization.thumbUrl.replace("c_limit,f_auto,h_320,q_auto,w_320/", ""), row.file_url);
      assert.equal(Number((await db`select count(*)::int n from cms_media where storage_key like ${`%${fileId}%`}`)[0].n), 1, "one cms_media row");
      assert.equal(localFileExists(fileId), false, "nothing written to local disk");
      const [audit] = await db`select action from cms_audit_logs where entity_id = ${first.id} order by created_at limit 1`;
      assert.equal(audit?.action, "media.uploaded");
    });

    await check("C8 Media Library API + browser: listed with thumbnail, image renders under the CSP", async () => {
      const list = await (await api.get(`/api/admin/media?q=${encodeURIComponent(`photo-${run}`)}`)).json();
      const item = list.data.find((entry) => entry.id === first.id);
      assert.ok(item?.thumbUrl?.startsWith(`https://res.cloudinary.com/${MOCK.cloud}/image/upload/c_limit,`), "listing returns the derived thumbnail");
      browser = await chromium.launch();
      const page = await browser.newPage();
      // The mock cloud does not exist on the real CDN: serve its bytes locally. CSP is evaluated before routing, so a
      // blocked image would never reach this handler.
      await page.route("https://res.cloudinary.com/**", async (route) => {
        const match = new URL(route.request().url()).pathname.match(/^\/mockcloud\/image\/upload\/(?:c_limit,[a-z0-9_,]+\/)?v\d+\/(.+)\.(webp|png)$/);
        const asset = match && mock.assets.get(`image/upload/${match[1]}`);
        return asset ? route.fulfill({ status: 200, contentType: `image/${match[2]}`, body: asset.bytes }) : route.fulfill({ status: 404 });
      });
      const violations = [];
      page.on("console", (message) => { if (/Content Security Policy/i.test(message.text())) violations.push(message.text()); });
      await browserLogin(page, base, admin);
      await page.goto(`${base}/admin/dashboard/media`, { timeout: 180000 }); await hideDevOverlay(page);
      await page.getByPlaceholder(/search/i).first().fill(`photo-${run}`).catch(() => {});
      const image = page.locator(`img[src*="res.cloudinary.com/${MOCK.cloud}/"]`).first();
      await image.waitFor({ timeout: 60000 });
      await page.waitForFunction((el) => el.complete && el.naturalWidth > 0, await image.elementHandle(), { timeout: 30000 });
      assert.equal(await image.getAttribute("src"), item.thumbUrl, "the grid shows the transformation thumbnail");
      assert.deepEqual(violations, []);
    });

    await check("C9 PDF upload stored unchanged as a raw public file; delete = Trash first, then purge removes the file", async () => {
      const response = await upload(api, `brochure-${run}.pdf`, "application/pdf", pdf);
      assert.equal(response.status, 201);
      const [row] = await db`select * from cms_media where id = ${response.json.data.id}`;
      assert.match(row.storage_key, /^raw\/upload\/cms\/[0-9a-f-]{36}\.pdf$/);
      assert.match(row.file_url, /^https:\/\/res\.cloudinary\.com\/mockcloud\/raw\/upload\/v\d+\/cms\/[0-9a-f-]{36}\.pdf$/);
      assert.equal(row.optimization, null);
      assert.ok(Buffer.compare(mock.assets.get(row.storage_key).bytes, pdf) === 0);
      assert.equal((await api.delete(`/api/admin/media/${row.id}`)).status(), 200);
      assert.ok(mock.assets.has(row.storage_key), "trashing keeps the stored file");
      assert.equal((await api.post(`/api/admin/media/${row.id}/purge`)).status(), 200);
      assert.ok(!mock.assets.has(row.storage_key), "purging removes the stored file");
    });

    await check("C10 referenced media cannot be moved to the Trash (409); files and row kept", async () => {
      const slug = `zz-cloudinary-ref-${run}`;
      const [content] = await db`insert into cms_content (type, slug, title, status, data) values ('qa-cloudinary', ${slug}, ${slug}, 'draft', ${db.json({ image: first.fileUrl })}) returning id`;
      contentIds.push(content.id);
      const response = await api.delete(`/api/admin/media/${first.id}`);
      assert.equal(response.status(), 409);
      assert.equal((await db`select status from cms_media where id = ${first.id}`)[0].status, "active");
      assert.ok(mock.assets.has(first.storageKey.replace(/\.webp$/, "")));
    });

    let replacement;
    await check("C11 replacement refuses a stale confirmation (409 with the current count); nothing changes", async () => {
      const response = await api.post("/api/admin/media", { multipart: { file: { name: `photo2-${run}.png`, mimeType: "image/png", buffer: await photoPng(1200, 800) }, folder: "/", altText: `cloudinary test ${run}`, usage: "general", replaceMediaId: first.id, expectedReferenceCount: "0" } });
      assert.equal(response.status(), 409);
      assert.equal((await response.json()).error.referenceCount, 1);
      assert.equal((await db`select status from cms_media where id = ${first.id}`)[0].status, "active");
    });

    await check("C11b replacement with the confirmed count: new id/URL, references rewritten, old file kept in the Trash", async () => {
      const response = await api.post("/api/admin/media", { multipart: { file: { name: `photo2-${run}.png`, mimeType: "image/png", buffer: await photoPng(1200, 800) }, folder: "/", altText: `cloudinary test ${run}`, usage: "general", replaceMediaId: first.id, expectedReferenceCount: "1" } });
      assert.equal(response.status(), 201, JSON.stringify(await response.text()));
      replacement = (await response.json()).data;
      mediaIds.add(replacement.id);
      assert.notEqual(replacement.fileUrl, first.fileUrl);
      const [content] = await db`select data from cms_content where id = ${contentIds[0]}`;
      assert.equal(content.data.image, replacement.fileUrl, "the page now shows the replacement");
      const [old] = await db`select status, replaced_by from cms_media where id = ${first.id}`;
      assert.equal(old.status, "trashed");
      assert.equal(old.replaced_by, replacement.id);
      assert.ok(mock.assets.has(first.storageKey.replace(/\.webp$/, "")), "old file kept for recovery");
      const newFileId = replacement.storageKey.match(/cms\/([0-9a-f-]{36})\./)[1];
      assert.deepEqual(permanentAssetsOf(newFileId), [`image/upload/cms/${newFileId}`], "replacement stored ONE permanent asset");
      assert.match(replacement.optimization.thumbUrl, thumbPattern(newFileId));
    });

    await check("C11c undo of a replacement points every reference back and restores the old file", async () => {
      const response = await api.post(`/api/admin/media/${replacement.id}/revert-replacement`);
      assert.equal(response.status(), 200);
      const [content] = await db`select data from cms_content where id = ${contentIds[0]}`;
      assert.equal(content.data.image, first.fileUrl);
      assert.equal((await db`select status from cms_media where id = ${first.id}`)[0].status, "active");
      assert.equal((await db`select status from cms_media where id = ${replacement.id}`)[0].status, "trashed");
    });

    await check("C12 storage failure during purge: 502, the file stays in the Trash with purge_error; retry removes it", async () => {
      await api.delete(`/api/admin/media/${first.id}`);
      await db`update cms_content set data = ${db.json({})} where id = ${contentIds[0]}`;
      assert.equal((await api.delete(`/api/admin/media/${first.id}`)).status(), 200, "trash after the page stopped using it");
      mock.failNext("destroy", /^cms\/[0-9a-f-]{36}$/, { status: 500 });
      const failed = await api.post(`/api/admin/media/${first.id}/purge`);
      assert.equal(failed.status(), 502);
      const [kept] = await db`select status, purge_error from cms_media where id = ${first.id}`;
      assert.equal(kept.status, "trashed");
      assert.equal(kept.purge_error, "storage");
      assert.equal((await api.post(`/api/admin/media/${first.id}/purge`)).status(), 200, "retry");
      assert.equal((await db`select count(*)::int n from cms_media where id = ${first.id}`)[0].n, 0);
      mediaIds.delete(first.id);
    });

    await check("C13 restore from the Trash, trash again, purge: the single stored image removed; audited", async () => {
      const fresh = (await upload(api, `photo3-${run}.png`, "image/png", await photoPng(640, 480))).json.data;
      const [row] = await db`select * from cms_media where id = ${fresh.id}`;
      assert.equal((await api.delete(`/api/admin/media/${fresh.id}`)).status(), 200);
      assert.equal((await api.post(`/api/admin/media/${fresh.id}/restore`)).status(), 200);
      assert.equal((await db`select status from cms_media where id = ${fresh.id}`)[0].status, "active");
      assert.equal((await api.delete(`/api/admin/media/${fresh.id}`)).status(), 200);
      assert.equal((await api.post(`/api/admin/media/${fresh.id}/purge`)).status(), 200);
      assert.ok(!mock.assets.has(row.storage_key.replace(/\.[a-z]+$/, "")), row.storage_key);
      assert.deepEqual(permanentAssetsOf(row.storage_key.match(/cms\/([0-9a-f-]{36})\./)[1]), []);
      assert.equal((await db`select count(*)::int n from cms_media where id = ${fresh.id}`)[0].n, 0);
      assert.equal((await db`select count(*)::int n from cms_audit_logs where entity_id = ${fresh.id} and action = 'media.purged'`)[0].n, 1);
      mediaIds.delete(fresh.id);
    });

    await check("C14 direct upload: authorisation (signed fields), browser upload to staging, server registration, staging removed, replay refused", async () => {
      const auth = await api.post("/api/admin/media/upload-authorization", { data: { fileName: `direct-${run}.png`, mimeType: "image/png", size: photo.length, folder: "/", usage: "general" } });
      assert.equal(auth.status(), 200, await auth.text());
      const grant = await auth.json();
      assert.equal(grant.mode, "direct");
      assert.ok(!JSON.stringify(grant).includes(MOCK.apiSecret), "the API secret is never sent to the browser");
      const body = new FormData();
      for (const [key, value] of Object.entries(grant.fields)) body.set(key, value);
      body.set("file", new Blob([photo], { type: "image/png" }), `direct-${run}.png`);
      const cloud = await fetch(grant.uploadUrl, { method: "POST", body });
      assert.equal(cloud.status, 200, `storage upload HTTP ${cloud.status}`);
      const registered = await api.post("/api/admin/media/upload-registration", { data: { intentId: grant.intentId, originalName: `direct-${run}.png`, altText: `cloudinary test ${run}`, caption: "", expectedReferenceCount: 0 } });
      assert.equal(registered.status(), 201, await registered.text());
      const { data } = await registered.json();
      mediaIds.add(data.id);
      const [row] = await db`select storage_provider, storage_key, status from cms_media where id = ${data.id}`;
      assert.equal(row.storage_provider, "cloudinary");
      assert.match(row.storage_key, /^image\/upload\/cms\/[0-9a-f-]{36}\.webp$/);
      assert.equal(row.status, "active");
      assert.ok(![...mock.assets.keys()].some((key) => key.includes("cms-staging/")), "staging asset removed");
      const fileId = row.storage_key.match(/cms\/([0-9a-f-]{36})\./)[1];
      assert.deepEqual(permanentAssetsOf(fileId), [`image/upload/cms/${fileId}`], "direct upload leaves exactly one permanent asset");
      assert.ok(!ourAssets().some((key) => key.includes("cms-private/")), "no private original stored");
      const replay = await api.post("/api/admin/media/upload-registration", { data: { intentId: grant.intentId, originalName: `direct-${run}.png`, altText: "", caption: "", expectedReferenceCount: 0 } });
      assert.equal(replay.status(), 409, "an intent can be registered once");
    });

    await check("C15 direct upload that is not the authorised content (size or type) is refused and its staging asset removed", async () => {
      const fake = Buffer.from("this is plain text, not an image ".repeat(20));
      const auth = await api.post("/api/admin/media/upload-authorization", { data: { fileName: `fake-${run}.png`, mimeType: "image/png", size: fake.length, folder: "/" } });
      const grant = await auth.json();
      const body = new FormData();
      for (const [key, value] of Object.entries(grant.fields)) body.set(key, value);
      body.set("file", new Blob([fake], { type: "image/png" }), "fake.png");
      assert.equal((await fetch(grant.uploadUrl, { method: "POST", body })).status, 200);
      const registered = await api.post("/api/admin/media/upload-registration", { data: { intentId: grant.intentId, originalName: `fake-${run}.png`, altText: "", caption: "", expectedReferenceCount: 0 } });
      assert.equal(registered.status(), 415);
      assert.ok(![...mock.assets.keys()].some((key) => key.includes("cms-staging/")), "rejected staging asset removed");
    });

    await check("C16 an intent can be registered only by the admin who requested it; unknown intents are refused", async () => {
      const other = await createTempAdmin(db); adminIds.push(other.id);
      const otherApi = await apiLogin(base, other);
      const grant = await (await api.post("/api/admin/media/upload-authorization", { data: { fileName: "x.png", mimeType: "image/png", size: 10, folder: "/" } })).json();
      assert.equal(grant.mode, "direct");
      const foreign = await otherApi.post("/api/admin/media/upload-registration", { data: { intentId: grant.intentId, originalName: "x.png", altText: "", caption: "", expectedReferenceCount: 0 } });
      assert.equal(foreign.status(), 409);
      const unknown = await api.post("/api/admin/media/upload-registration", { data: { intentId: "00000000-0000-4000-8000-000000000000", originalName: "x.png", altText: "", caption: "", expectedReferenceCount: 0 } });
      assert.equal(unknown.status(), 409);
      await otherApi.dispose();
    });

    await check("C18 a page using the THUMBNAIL url follows a direct replacement to the new derived thumbnail, and back on undo", async () => {
      const original = (await upload(api, `thumbref-${run}.png`, "image/png", await photoPng(900, 600))).json.data;
      const slug = `zz-cloudinary-thumb-${run}`;
      const [content] = await db`insert into cms_content (type, slug, title, status, data) values ('qa-cloudinary', ${slug}, ${slug}, 'draft', ${db.json({ cover: original.optimization.thumbUrl })}) returning id`;
      contentIds.push(content.id);
      const next = await photoPng(1000, 700);
      const auth = await api.post("/api/admin/media/upload-authorization", { data: { fileName: `thumbref2-${run}.png`, mimeType: "image/png", size: next.length, folder: "/", usage: "general", replaceMediaId: original.id } });
      const grant = await auth.json();
      assert.equal(grant.referenceCount, 1, "the thumbnail reference is counted");
      const body = new FormData();
      for (const [key, value] of Object.entries(grant.fields)) body.set(key, value);
      body.set("file", new Blob([next], { type: "image/png" }), `thumbref2-${run}.png`);
      assert.equal((await fetch(grant.uploadUrl, { method: "POST", body })).status, 200);
      const registered = await api.post("/api/admin/media/upload-registration", { data: { intentId: grant.intentId, originalName: `thumbref2-${run}.png`, altText: `cloudinary test ${run}`, caption: "", expectedReferenceCount: 1 } });
      assert.equal(registered.status(), 201, await registered.text());
      const created = (await registered.json()).data;
      mediaIds.add(created.id);
      const newFileId = created.storageKey.match(/cms\/([0-9a-f-]{36})\./)[1];
      assert.deepEqual(permanentAssetsOf(newFileId), [`image/upload/cms/${newFileId}`], "replacement via direct upload: one permanent asset");
      assert.ok(![...mock.assets.keys()].some((key) => key.includes("cms-staging/")), "staging removed");
      assert.equal((await db`select data from cms_content where id = ${content.id}`)[0].data.cover, created.optimization.thumbUrl);
      assert.equal((await api.post(`/api/admin/media/${created.id}/revert-replacement`)).status(), 200);
      assert.equal((await db`select data from cms_content where id = ${content.id}`)[0].data.cover, original.optimization.thumbUrl, "undo restores the old thumbnail");
      await db`update cms_content set data = ${db.json({})} where id = ${content.id}`;
    });

    await check("C17 unauthenticated or cross-site media calls are refused before any signature or storage call", async () => {
      const before = mock.requests.length;
      const anonymous = await (await apiClient(base)).post("/api/admin/media/upload-authorization", { data: { fileName: "x.png", mimeType: "image/png", size: 10, folder: "/" } });
      assert.equal(anonymous.status(), 401);
      // Cross-site must be tested with a SIGNED-IN admin: an anonymous request is refused for lack of a session (401) first.
      const crossSite = await api.post("/api/admin/media/upload-authorization", { headers: { Origin: "https://evil.example" }, data: { fileName: "x.png", mimeType: "image/png", size: 10, folder: "/" } });
      assert.equal(crossSite.status(), 403);
      assert.equal(mock.requests.length, before, "no storage call was made");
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
      // DELETE only moves a file to the Trash (bytes kept); purge removes the stored variants.
      if (api) {
        await api.delete(`/api/admin/media/${id}`).catch(() => {});
        await api.post(`/api/admin/media/${id}/purge`).catch(() => {});
      }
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
