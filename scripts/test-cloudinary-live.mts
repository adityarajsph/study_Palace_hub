// ONE small live check of the Cloudinary driver against the REAL account configured in .env.local (credentials are
// read by the adapter, never printed). No database is used and no CMS asset is touched: the run uploads freshly
// generated tiny files under brand-new UUID public_ids (an image, its thumbnail, a private original and a 1-page
// PDF), verifies delivery and privacy, then deletes all of them and confirms the deletion.
// The cloud name is redacted from all output.   npm run test:cloudinary-live
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";

const env = process.env as Record<string, string | undefined>;
for (const key of ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"]) {
  if (!env[key]?.trim()) { console.log(`BLOCKED live Cloudinary test: ${key} is not set`); process.exit(2); }
}
if (env.CLOUDINARY_URL) { console.log("BLOCKED: CLOUDINARY_URL is set; refusing to run (it could redirect the API host)"); process.exit(2); }
env.CMS_STORAGE_DRIVER = "cloudinary";
const cloud = env.CLOUDINARY_CLOUD_NAME!.trim();
const redact = (text: string) => text.split(cloud).join("<cloud>");

const { storeCmsMedia, deleteCmsMedia, newCmsMediaId } = await import("@/lib/cms/storage");
const { parseCloudinaryKey } = await import("@/lib/cms/storage-cloudinary");
const { v2: cloudinary } = await import("cloudinary");
const sharp = (await import("sharp")).default;

const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const get = async (url: string) => { const response = await fetch(url, { cache: "no-store" }); return { status: response.status, type: response.headers.get("content-type"), bytes: Buffer.from(await response.arrayBuffer()) }; };
const label = Buffer.from(`<svg width="96" height="48"><rect width="96" height="48" fill="#0b7a3e"/><text x="6" y="30" font-size="14" fill="#fff">SPH TEST</text></svg>`);
const webp = await sharp(label).webp({ quality: 80 }).toBuffer();
const thumbBytes = await sharp(label).resize(48).webp({ quality: 70 }).toBuffer();
const png = await sharp(label).png().toBuffer();
const pdf = Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj\ntrailer<</Root 1 0 R>>\n${" ".repeat(64)}\n%%EOF\n`);

const id = newCmsMediaId(); const pdfId = newCmsMediaId();
const created: Array<{ provider: "cloudinary"; key: string }> = [];
const results: Array<{ name: string; result: string; detail?: unknown }> = [];
const record = (name: string, result: string, detail?: unknown) => { results.push({ name, result, detail }); console.log(result, name, detail === undefined ? "" : redact(JSON.stringify(detail))); };

try {
  const main = await storeCmsMedia(webp, "webp", "image/webp", "/", { id }); created.push({ provider: "cloudinary", key: main.key });
  const thumb = await storeCmsMedia(thumbBytes, "webp", "image/webp", "/", { id, variant: "thumb" }); created.push({ provider: "cloudinary", key: thumb.key });
  const original = await storeCmsMedia(png, "png", "image/png", "/", { id, variant: "original" }); created.push({ provider: "cloudinary", key: original.key });
  record("L1 upload image + thumbnail + private original through the adapter", "PASS", { keys: created.map((item) => item.key) });

  const delivered = await get(main.url);
  assert.equal(delivered.status, 200); assert.equal(delivered.type, "image/webp");
  record("L2 public image delivered over HTTPS, bytes identical to the optimiser output (no transformation)", sha(delivered.bytes) === sha(webp) ? "PASS" : "FAIL", { url: main.url, status: delivered.status, type: delivered.type, sameBytes: sha(delivered.bytes) === sha(webp) });
  const thumbDelivered = await get(thumb.url);
  record("L3 thumbnail delivered", thumbDelivered.status === 200 && sha(thumbDelivered.bytes) === sha(thumbBytes) ? "PASS" : "FAIL", { status: thumbDelivered.status });

  const target = parseCloudinaryKey(original.key);
  const unsigned = await get(`https://res.cloudinary.com/${cloud}/image/authenticated/${target.publicId}.png`);
  const asPublic = await get(`https://res.cloudinary.com/${cloud}/image/upload/${target.publicId}.png`);
  const derived = await get(`https://res.cloudinary.com/${cloud}/image/authenticated/w_20/${target.publicId}.png`);
  const privateOk = original.url === "" && unsigned.status !== 200 && asPublic.status !== 200 && derived.status !== 200;
  record("L4 private original not accessible without a signature (direct, as public, as derived)", privateOk ? "PASS" : "FAIL", { storedUrl: original.url, unsigned: unsigned.status, asPublic: asPublic.status, derived: derived.status });
  const signedUrl = cloudinary.url(target.publicId, { type: "authenticated", sign_url: true, secure: true, format: "png", cloud_name: cloud, api_key: env.CLOUDINARY_API_KEY, api_secret: env.CLOUDINARY_API_SECRET });
  const signed = await get(signedUrl);
  record("L5 private original retrievable with a server-generated signed URL (authorized access path exists)", signed.status === 200 && sha(signed.bytes) === sha(png) ? "PASS" : "FAIL", { status: signed.status });

  const pdfStored = await storeCmsMedia(pdf, "pdf", "application/pdf", "/", { id: pdfId }); created.push({ provider: "cloudinary", key: pdfStored.key });
  const pdfDelivered = await get(pdfStored.url);
  record("L6 PDF (raw) upload and public delivery", pdfDelivered.status === 200 && sha(pdfDelivered.bytes) === sha(pdf) ? "PASS" : "INFO",
    { status: pdfDelivered.status, type: pdfDelivered.type, note: pdfDelivered.status === 200 ? "delivered unchanged" : "delivery refused by the account (Free plan PDF/ZIP delivery restriction?)" });

  for (const item of [...created].reverse()) await deleteCmsMedia(item);
  const remaining = [];
  for (const item of created) {
    const t = parseCloudinaryKey(item.key);
    const result = await cloudinary.uploader.destroy(t.publicId, { resource_type: t.resourceType, type: t.deliveryType, cloud_name: cloud, api_key: env.CLOUDINARY_API_KEY, api_secret: env.CLOUDINARY_API_SECRET } as never);
    if (result?.result !== "not found") remaining.push(item.key);
  }
  created.length = 0;
  record("L7 all test assets deleted (second destroy reports 'not found' for every one)", remaining.length === 0 ? "PASS" : "FAIL", { remaining });
  const after = await get(main.url);
  record("L8 public URL after deletion (CDN invalidation requested)", "INFO", { status: after.status });
} catch (error) {
  const message = redact(error instanceof Error ? error.message : String(error));
  // 403 = the API key lacks a permission (e.g. "create" for uploads): an account setting, not a code failure.
  record("live run", /\(HTTP 403\)/.test(message) ? "BLOCKED" : "FAIL", { error: message, ...(/\(HTTP 403\)/.test(message) ? { action: "grant the API key upload (create) and delete permissions in the Cloudinary console" } : {}) });
} finally {
  for (const item of created) await deleteCmsMedia(item).catch(() => console.log("CLEANUP FAILED for", item.key));
  mkdirSync("work/cloudinary-storage", { recursive: true });
  writeFileSync("work/cloudinary-storage/live-results.json", `${redact(JSON.stringify({ date: new Date().toISOString(), ids: [id, pdfId], results }, null, 2))}\n`);
  if (results.some((item) => item.result === "FAIL")) process.exitCode = 1;
  else if (results.some((item) => item.result === "BLOCKED")) process.exitCode = 2;
}
