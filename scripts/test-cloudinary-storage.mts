// Cloudinary storage driver (lib/cms/storage.ts + lib/cms/storage-cloudinary.ts), adapter level, against a LOCAL mock
// of the Cloudinary Upload API (scripts/lib/mock-cloudinary.mjs). No request reaches Cloudinary, no database is used,
// and the real credentials in .env.local are never loaded (mock credentials are set below).
//  - driver selection / production persistence rule / missing or invalid credentials (no secret in any error)
//  - upload of optimised image, thumbnail, private original (authenticated, no URL), PDF (raw), university scope
//  - signed requests, no transformation/format conversion requested, bytes stored unchanged
//  - deletion by stored key only (URLs and foreign keys refused), idempotent delete, delete failure
//  - upload failure cleanup, unexpected asset cleanup, refusal to overwrite an existing asset
//  - Cloudinary URL acceptance in isCmsMediaUrl / isSafeCountryImage (own account only, public only)
//  - local driver regression (store + delete round trip)
//   npm run test:cloudinary-storage
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { startMockCloudinary } from "./lib/mock-cloudinary.mjs";

const MOCK = { cloud: "mockcloud", apiKey: "mockkey123", apiSecret: "mock-secret-value-never-logged" };
const mock = await startMockCloudinary(MOCK);
const env = process.env as Record<string, string | undefined>;
for (const key of Object.keys(env)) if (key.startsWith("CLOUDINARY_") || key.startsWith("CMS_S3_")) delete env[key];
// The SDK reads CLOUDINARY_URL once at load: it carries only the mock API host (credentials are passed per call).
env.CLOUDINARY_URL = `cloudinary://${MOCK.apiKey}:${MOCK.apiSecret}@${MOCK.cloud}?upload_prefix=${mock.uploadPrefix}`;
const setCredentials = () => { env.CLOUDINARY_CLOUD_NAME = MOCK.cloud; env.CLOUDINARY_API_KEY = MOCK.apiKey; env.CLOUDINARY_API_SECRET = MOCK.apiSecret; };
setCredentials();
env.CMS_STORAGE_DRIVER = "cloudinary";

const { storeCmsMedia, deleteCmsMedia, newCmsMediaId } = await import("@/lib/cms/storage");
const { parseCloudinaryKey } = await import("@/lib/cms/storage-cloudinary");
const { isCmsMediaUrl, collectCmsMediaUrls } = await import("@/lib/cms/media");
const { isSafeCountryImage } = await import("@/lib/cms/validation");
const sharp = (await import("sharp")).default;

const results: Array<{ name: string; result: string; error?: string }> = [];
const check = async (name: string, fn: () => Promise<void>) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { const message = error instanceof Error ? error.message.split("\n")[0] : String(error); results.push({ name, result: "FAIL", error: message }); console.log("FAIL", name, "-", message); }
};
const errorOf = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (error) { return error instanceof Error ? error : new Error(String(error)); } throw new Error("expected an error"); };
const withEnv = async (patch: Record<string, string | undefined>, fn: () => Promise<void>) => {
  const saved = Object.fromEntries(Object.keys(patch).map((key) => [key, env[key]]));
  Object.assign(env, patch); for (const [key, value] of Object.entries(patch)) if (value === undefined) delete env[key];
  try { await fn(); } finally { for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete env[key]; else env[key] = value; } }
};
const leaksSecret = (text: string) => text.includes(MOCK.apiSecret) || text.includes(MOCK.apiKey);

const webp = await sharp({ create: { width: 64, height: 40, channels: 3, background: { r: 20, g: 140, b: 70 } } }).webp({ quality: 80 }).toBuffer();
const png = await sharp({ create: { width: 64, height: 40, channels: 4, background: { r: 200, g: 40, b: 70, alpha: 1 } } }).png().toBuffer();
const pdf = Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n${" ".repeat(64)}\n%%EOF\n`);
const mainUrl = (id: string, version: number) => `https://res.cloudinary.com/${MOCK.cloud}/image/upload/v${version}/cms/${id}.webp`;

const id = newCmsMediaId();
let main: Awaited<ReturnType<typeof storeCmsMedia>>, thumb: typeof main, original: typeof main;

await check("1 adapter configuration: driver 'cloudinary' accepted; unknown driver refused", async () => {
  await withEnv({ CMS_STORAGE_DRIVER: "dropbox" }, async () => {
    const error = await errorOf(() => storeCmsMedia(webp, "webp", "image/webp"));
    assert.match(error.message, /must be local, s3 or cloudinary/);
  });
});

await check("2 production persistence rule: local refused, cloudinary accepted, unset still defaults to s3", async () => {
  await withEnv({ NODE_ENV: "production", CMS_STORAGE_DRIVER: "local" }, async () => {
    assert.match((await errorOf(() => storeCmsMedia(webp, "webp", "image/webp"))).message, /persistent storage/);
  });
  await withEnv({ NODE_ENV: "production", CMS_STORAGE_DRIVER: undefined }, async () => {
    // Default is S3 (unchanged); with no S3 settings it fails on S3 configuration, never silently on local disk.
    assert.match((await errorOf(() => storeCmsMedia(webp, "webp", "image/webp"))).message, /S3 media storage is not fully configured/);
  });
  await withEnv({ NODE_ENV: "production" }, async () => {
    const stored = await storeCmsMedia(webp, "webp", "image/webp");
    assert.equal(stored.provider, "cloudinary");
    await deleteCmsMedia(stored);
  });
});

await check("3 missing / invalid credentials fail before any request, without exposing values", async () => {
  const before = mock.requests.length;
  for (const missing of ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"]) {
    await withEnv({ [missing]: undefined }, async () => {
      const error = await errorOf(() => storeCmsMedia(webp, "webp", "image/webp"));
      assert.equal(error.message, "Cloudinary media storage is not fully configured");
      assert.ok(!leaksSecret(error.message + error.stack));
    });
  }
  await withEnv({ CLOUDINARY_CLOUD_NAME: "bad/cloud name" }, async () => {
    assert.equal((await errorOf(() => storeCmsMedia(webp, "webp", "image/webp"))).message, "CLOUDINARY_CLOUD_NAME is invalid");
  });
  assert.equal(mock.requests.length, before, "no request sent without valid configuration");
});

await check("4 successful upload of the optimised image: signed, no transformation, bytes unchanged, HTTPS URL", async () => {
  const before = mock.requests.length;
  main = await storeCmsMedia(webp, "webp", "image/webp", "/", { id });
  assert.equal(main.provider, "cloudinary");
  assert.equal(main.key, `image/upload/cms/${id}.webp`);
  const asset = mock.assets.get(`image/upload/cms/${id}`);
  assert.ok(asset, "asset stored under the deterministic public_id");
  assert.equal(main.url, mainUrl(id, asset.version));
  assert.ok(Buffer.compare(asset.bytes, webp) === 0, "stored bytes identical to the optimiser output");
  const request = mock.requests.at(-1)!;
  assert.equal(mock.requests.length, before + 1, "exactly one API request");
  assert.equal(request.signatureValid, true);
  assert.equal(request.fields.api_secret, undefined, "secret never transmitted");
  for (const param of ["transformation", "eager", "format", "raw_convert", "background_removal", "upload_preset"]) assert.equal(request.fields[param], undefined, `no ${param}`);
  assert.equal(request.fields.overwrite, "0", "overwrite=false (SDK encodes booleans as 0/1)");
  assert.ok(isCmsMediaUrl(main.url) && isSafeCountryImage(main.url), "URL accepted by the CMS validators");
});

await check("5 thumbnail upload (public, next to the image)", async () => {
  thumb = await storeCmsMedia(webp, "webp", "image/webp", "/", { id, variant: "thumb" });
  assert.equal(thumb.key, `image/upload/cms/${id}-thumb.webp`);
  assert.match(thumb.url, new RegExp(`^https://res\\.cloudinary\\.com/${MOCK.cloud}/image/upload/v\\d+/cms/${id}-thumb\\.webp$`));
  assert.ok(isSafeCountryImage(thumb.url));
});

await check("6 retained original: Cloudinary 'authenticated' type under cms-private/, no URL stored", async () => {
  original = await storeCmsMedia(png, "png", "image/png", "/", { id, variant: "original" });
  assert.equal(original.key, `image/authenticated/cms-private/${id}-original.png`);
  assert.equal(original.url, "", "no URL is returned or stored for the private original");
  assert.equal(mock.requests.at(-1)!.fields.type, "authenticated");
  assert.ok(mock.assets.has(`image/authenticated/cms-private/${id}-original`));
  assert.ok(!mock.assets.has(`image/upload/cms-private/${id}-original`), "never uploaded as a public asset");
});

await check("7 PDF stored as a raw file (unchanged bytes) and university folder scoping", async () => {
  const pdfId = newCmsMediaId();
  const stored = await storeCmsMedia(pdf, "pdf", "application/pdf", "/universities/russia/kazan-federal/", { id: pdfId });
  assert.equal(stored.key, `raw/upload/cms/universities/russia/kazan-federal/${pdfId}.pdf`);
  assert.match(stored.url, new RegExp(`^https://res\\.cloudinary\\.com/${MOCK.cloud}/raw/upload/v\\d+/cms/universities/russia/kazan-federal/${pdfId}\\.pdf$`));
  assert.ok(isCmsMediaUrl(stored.url), "PDF URL recognised as Media Library file");
  assert.ok(Buffer.compare(mock.assets.get(`raw/upload/cms/universities/russia/kazan-federal/${pdfId}.pdf`)!.bytes, pdf) === 0);
  await deleteCmsMedia(stored);
  assert.ok(!mock.assets.has(`raw/upload/cms/universities/russia/kazan-federal/${pdfId}.pdf`));
});

await check("8 validators: own public Cloudinary URLs only (other accounts, private/authenticated, query strings refused)", async () => {
  const other = main.url.replace(`/${MOCK.cloud}/`, "/someone-else/");
  assert.equal(isCmsMediaUrl(other), false); assert.equal(isSafeCountryImage(other), false);
  const privateUrl = `https://res.cloudinary.com/${MOCK.cloud}/image/authenticated/s--abc--/v1/cms-private/${id}-original.png`;
  assert.equal(isCmsMediaUrl(privateUrl), false); assert.equal(isSafeCountryImage(privateUrl), false);
  assert.equal(isSafeCountryImage(`${main.url}?x=1`), false);
  assert.equal(isSafeCountryImage(main.url.replace("https:", "http:")), false);
  assert.equal(isCmsMediaUrl(`https://res.cloudinary.com/${MOCK.cloud}/image/upload/c_fill,w_10/cms/${id}.webp`), false, "transformation URLs are not stored media");
  assert.deepEqual([...collectCmsMediaUrls({ a: [main.url, other], b: { c: thumb.url } })], [main.url], "thumbnails are not reference targets (as before)");
  await withEnv({ CLOUDINARY_CLOUD_NAME: undefined }, async () => { assert.equal(isSafeCountryImage(main.url), false); });
});

await check("9 deletion uses the stored key only: URLs, foreign prefixes and traversal refused before any request", async () => {
  const before = mock.requests.length;
  for (const key of [main.url, `image/upload/other/${id}.webp`, `image/upload/cms/../${id}.webp`, `image/upload/cms-private/${id}-original.png`, `raw/upload/cms/${id}.webp`, `image/authenticated/cms/${id}.webp`, `video/upload/cms/${id}.webp`]) {
    assert.match((await errorOf(() => deleteCmsMedia({ provider: "cloudinary", key }))).message, /Invalid Cloudinary media key/, key);
  }
  assert.equal(mock.requests.length, before);
  assert.deepEqual(parseCloudinaryKey(original.key), { resourceType: "image", deliveryType: "authenticated", publicId: `cms-private/${id}-original`, extension: "png" });
});

await check("10 delete failure is reported (record must be kept by the caller); retry then succeeds", async () => {
  mock.failNext("destroy", new RegExp(`${id}-thumb$`), { status: 500 });
  const error = await errorOf(() => deleteCmsMedia(thumb));
  assert.match(error.message, /^Cloudinary delete failed/);
  assert.ok(!leaksSecret(error.message));
  assert.ok(mock.assets.has(`image/upload/cms/${id}-thumb`), "asset still present after failed delete");
});

await check("11 delete image, thumbnail and private original; repeated delete is idempotent", async () => {
  await deleteCmsMedia(thumb); await deleteCmsMedia(original); await deleteCmsMedia(main);
  for (const key of [`image/upload/cms/${id}`, `image/upload/cms/${id}-thumb`, `image/authenticated/cms-private/${id}-original`]) assert.ok(!mock.assets.has(key), key);
  const destroyRequests = mock.requests.filter((request) => request.action === "destroy" && request.fields.public_id?.includes(id));
  assert.ok(destroyRequests.every((request) => request.signatureValid));
  assert.equal(destroyRequests.find((request) => request.fields.public_id === `cms-private/${id}-original`)?.fields.type, "authenticated");
  assert.equal(destroyRequests.find((request) => request.fields.public_id === `cms/${id}`)?.fields.invalidate, "true", "public file invalidated from CDN");
  await deleteCmsMedia(main); // "not found" = already gone
});

await check("12 upload failure: error without secrets, nothing left behind (best-effort removal of the fresh id)", async () => {
  const failId = newCmsMediaId();
  mock.failNext("upload", new RegExp(`${failId}$`), { status: 500 });
  const error = await errorOf(() => storeCmsMedia(webp, "webp", "image/webp", "/", { id: failId }));
  assert.equal(error.message, "Cloudinary upload failed (HTTP 500)");
  assert.ok(!leaksSecret(error.message + error.stack));
  assert.ok(!mock.assets.has(`image/upload/cms/${failId}`));
  assert.ok(mock.requests.some((request) => request.action === "destroy" && request.fields.public_id === `cms/${failId}`), "cleanup attempted");
});

await check("13 unexpected asset (format differs from the optimiser output) is removed and refused", async () => {
  const wrongId = newCmsMediaId();
  const error = await errorOf(() => storeCmsMedia(png, "webp", "image/webp", "/", { id: wrongId })); // PNG bytes labelled WebP
  assert.equal(error.message, "Cloudinary upload returned an unexpected asset");
  assert.ok(!mock.assets.has(`image/upload/cms/${wrongId}`));
});

await check("14 an existing asset is never overwritten nor deleted", async () => {
  const dupId = newCmsMediaId();
  const first = await storeCmsMedia(webp, "webp", "image/webp", "/", { id: dupId });
  const error = await errorOf(() => storeCmsMedia(png, "png", "image/png", "/", { id: dupId }));
  assert.match(error.message, /already exists|unexpected asset/);
  // PNG under the same public_id: the mock refuses (overwrite=false) and the original asset is untouched.
  assert.ok(Buffer.compare(mock.assets.get(`image/upload/cms/${dupId}`)!.bytes, webp) === 0);
  await deleteCmsMedia(first);
});

await check("15 wrong credentials rejected by the API (signature) — reported without values", async () => {
  await withEnv({ CLOUDINARY_API_SECRET: "wrong-secret-value" }, async () => {
    const error = await errorOf(() => storeCmsMedia(webp, "webp", "image/webp"));
    assert.equal(error.message, "Cloudinary upload failed (HTTP 401)");
    assert.ok(!error.message.includes("wrong-secret-value"));
  });
});

await check("16 local driver regression: store + delete round trip (public and private)", async () => {
  await withEnv({ CMS_STORAGE_DRIVER: "local" }, async () => {
    const localId = newCmsMediaId();
    const stored = await storeCmsMedia(webp, "webp", "image/webp", "/", { id: localId });
    const kept = await storeCmsMedia(png, "png", "image/png", "/", { id: localId, variant: "original" });
    assert.deepEqual([stored.provider, stored.key, stored.url], ["local", `${localId}.webp`, `/uploads/cms/${localId}.webp`]);
    assert.deepEqual([kept.key, kept.url], [`private/${localId}-original.png`, ""]);
    const publicFile = path.resolve("public", "uploads", "cms", `${localId}.webp`);
    const privateFile = path.resolve("storage", "cms-private", `${localId}-original.png`);
    assert.ok(existsSync(publicFile) && existsSync(privateFile));
    await deleteCmsMedia(stored); await deleteCmsMedia(kept);
    assert.ok(!existsSync(publicFile) && !existsSync(privateFile));
    assert.ok(isCmsMediaUrl(stored.url));
  });
});

await check("17 no test asset remains in the mock store", async () => {
  assert.deepEqual([...mock.assets.keys()], []);
});

await mock.close();
const failed = results.filter((item) => item.result !== "PASS");
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exitCode = 1;
