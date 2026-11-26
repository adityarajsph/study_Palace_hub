// Direct signed Cloudinary uploads (lib/cms/cloudinary-direct.ts) against the LOCAL Cloudinary mock. No database,
// no network beyond 127.0.0.1, no real Cloudinary account. Covers the browser step (signed upload to a staging asset),
// the server read-back, the download size cap and the staging-only delete guard.
//   npm run test:cloudinary-direct
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { startMockCloudinary } from "./lib/mock-cloudinary.mjs";

const MOCK = { cloud: "mockcloud", apiKey: "mockkey123", apiSecret: `mock-${randomUUID()}` };
const mock = await startMockCloudinary(MOCK);
process.env.CLOUDINARY_CLOUD_NAME = MOCK.cloud;
process.env.CLOUDINARY_API_KEY = MOCK.apiKey;
process.env.CLOUDINARY_API_SECRET = MOCK.apiSecret;
process.env.CLOUDINARY_URL = `cloudinary://${MOCK.apiKey}:${MOCK.apiSecret}@${MOCK.cloud}?upload_prefix=${mock.uploadPrefix}`;

const direct = await import("@/lib/cms/cloudinary-direct");
const storage = await import("@/lib/cms/storage-cloudinary");

const results: { name: string; result: "PASS" | "FAIL"; error?: string }[] = [];
async function check(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { const message = error instanceof Error ? error.message : String(error); results.push({ name, result: "FAIL", error: message }); console.log("FAIL", name, "-", message); }
}

async function png(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 40, b: 90 } } }).png().toBuffer();
}

/** The browser step: multipart POST of the file with the exact fields the server signed. */
async function browserUpload(publicId: string, resourceType: "image" | "raw", file: Buffer, fields = direct.signedStagingUploadFields(publicId), mime = "image/png") {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  body.set("file", new Blob([new Uint8Array(file)], { type: mime }), "upload.bin");
  return fetch(direct.directUploadUrl(resourceType), { method: "POST", body });
}

const imageId = direct.newStagingPublicId("image");
const pdfId = direct.newStagingPublicId("raw");
const pdfBytes = Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n${" ".repeat(64)}\n%%EOF\n`);
const imageBytes = await png(64, 48);

await check("staging ids are server-generated, in the staging folder, and PDFs keep their extension", async () => {
  assert.match(imageId, /^cms-staging\/[0-9a-f-]{36}$/);
  assert.match(pdfId, /^cms-staging\/[0-9a-f-]{36}\.pdf$/);
  assert.notEqual(direct.newStagingPublicId("image"), imageId);
});

await check("the signed field set is complete and carries no secret", async () => {
  const fields = direct.signedStagingUploadFields(imageId, 1_700_000_000);
  assert.equal(fields.public_id, imageId);
  assert.equal(fields.type, "authenticated");
  assert.equal(fields.overwrite, "false");
  assert.equal(fields.api_key, MOCK.apiKey);
  assert.ok(!Object.values(fields).includes(MOCK.apiSecret), "the API secret must never be sent to the browser");
  assert.match(fields.signature, /^[0-9a-f]{40}$/);
});

await check("browser upload with server signature is accepted and stored as an authenticated asset", async () => {
  const response = await browserUpload(imageId, "image", imageBytes);
  assert.equal(response.status, 200, `HTTP ${response.status}`);
  const stored = mock.assets.get(`image/authenticated/${imageId}`);
  assert.ok(stored, "staged asset exists");
  assert.equal(stored.bytes.equals(imageBytes), true);
});

await check("a tampered public_id (different staging id) is rejected by the signature", async () => {
  const fields = direct.signedStagingUploadFields(imageId, 1_700_000_001);
  const response = await browserUpload(direct.newStagingPublicId("image"), "image", imageBytes, { ...fields, public_id: direct.newStagingPublicId("image") });
  assert.equal(response.status, 401);
});

await check("a signature from another secret is rejected", async () => {
  const otherId = direct.newStagingPublicId("image");
  const fields = { public_id: otherId, type: "authenticated", timestamp: "1700000002", overwrite: "false", unique_filename: "false", api_key: MOCK.apiKey, signature: "0".repeat(40) };
  const response = await browserUpload(otherId, "image", imageBytes, fields);
  assert.equal(response.status, 401);
  assert.equal(mock.assets.has(`image/authenticated/${otherId}`), false);
});

await check("read-back returns the server-side facts (format, bytes) of the staged asset", async () => {
  const info = await direct.readStagedAsset(imageId, "image");
  assert.equal(info.format, "png");
  assert.equal(info.bytes, imageBytes.length);
});

await check("read-back of an unknown staging id fails without exposing request details", async () => {
  await assert.rejects(direct.readStagedAsset(direct.newStagingPublicId("image"), "image"), (error: Error) => {
    assert.equal(error.message, "The uploaded file was not found in storage");
    assert.ok(!error.message.includes(MOCK.apiSecret));
    return true;
  });
});

await check("download returns exactly the staged bytes through a signed server-side URL", async () => {
  const info = await direct.readStagedAsset(imageId, "image");
  const bytes = await direct.downloadStagedAsset(info);
  assert.equal(bytes.equals(imageBytes), true);
});

await check("download stops at the size limit (the stream is cut, not trusted)", async () => {
  const info = await direct.readStagedAsset(imageId, "image");
  await assert.rejects(direct.downloadStagedAsset(info, 100), /larger than 10 MB/);
});

await check("PDF (raw) staging: signed upload, read-back and download keep the bytes unchanged", async () => {
  const response = await browserUpload(pdfId, "raw", pdfBytes, direct.signedStagingUploadFields(pdfId), "application/pdf");
  assert.equal(response.status, 200, `HTTP ${response.status}`);
  const info = await direct.readStagedAsset(pdfId, "raw");
  assert.equal(info.bytes, pdfBytes.length);
  assert.equal((await direct.downloadStagedAsset(info)).equals(pdfBytes), true);
});

await check("delete accepts only server staging ids and is idempotent", async () => {
  await assert.rejects(storage.deleteStagedCloudinaryAsset(`cms/${randomUUID()}`, "image"), /Invalid staging media id/);
  await assert.rejects(storage.deleteStagedCloudinaryAsset(imageId, "raw"), /Invalid staging media id/);
  await storage.deleteStagedCloudinaryAsset(imageId, "image");
  assert.equal(mock.assets.has(`image/authenticated/${imageId}`), false);
  await storage.deleteStagedCloudinaryAsset(imageId, "image");
});

await check("PDF staging asset is removed with its raw resource type", async () => {
  await storage.deleteStagedCloudinaryAsset(pdfId, "raw");
  assert.equal(mock.assets.has(`raw/authenticated/${pdfId}`), false);
});

await check("no request in this run leaked the API secret into the browser-visible fields", async () => {
  const fieldValues = mock.requests.flatMap((request) => Object.values(request.fields ?? {}));
  assert.ok(!fieldValues.includes(MOCK.apiSecret));
});

const passed = results.filter((item) => item.result === "PASS").length;
console.log(`\n${passed}/${results.length} passed`);
console.log(`Results: ${JSON.stringify({ PASS: passed, FAIL: results.length - passed, total: results.length })}`);
await mock.close();
if (passed !== results.length) process.exitCode = 1;
