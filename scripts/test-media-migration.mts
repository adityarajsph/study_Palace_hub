// Tests scripts/migrate-media-to-cloudinary.mts end to end against a LOCAL Cloudinary mock (upload + admin
// resource lookup, signature-checked) and a THROWAWAY PostgreSQL database restored from a backup.
// Nothing reaches Cloudinary; real credentials are never loaded.
//
//   MEDIA_MIGRATION_TEST_DATABASE_URL=postgres://user@127.0.0.1:<port>/<name>_test \
//   node --import tsx scripts/test-media-migration.mts --source <dir with public/uploads/cms + storage/cms-private>
//
// The database must be local and its name must end in "_test": --apply really rewrites it, then --rollback must
// restore every content value exactly (checked by a per-table fingerprint).
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import postgres from "postgres";
import { contentColumns, findReferences, findReferencesPerUrl, type Column, type Q, type References } from "./lib/media-references.mjs";

const dbUrl = process.env.MEDIA_MIGRATION_TEST_DATABASE_URL ?? "";
const parsed = dbUrl ? new URL(dbUrl) : null;
if (!parsed || !["127.0.0.1", "localhost"].includes(parsed.hostname) || !/_test$/.test(parsed.pathname.slice(1))) {
  console.error("MEDIA_MIGRATION_TEST_DATABASE_URL must point to a local database whose name ends in _test"); process.exit(1);
}
const sourceIndex = process.argv.indexOf("--source");
const source = sourceIndex > 0 ? path.resolve(process.argv[sourceIndex + 1]) : "";
if (!source || !existsSync(path.join(source, "public/uploads/cms"))) { console.error("--source <dir> with public/uploads/cms is required"); process.exit(1); }

// ---- minimal signature-checked Cloudinary mock: upload (multipart) + GET resource ----
const MOCK = { cloud: "mockcloud", key: "mockkey123", secret: "mock-secret-never-logged" };
type Asset = { bytes: Buffer; version: number; format?: string };
const assets = new Map<string, Asset>();
const failures: Array<{ match: RegExp; times: number }> = [];
let uploads = 0; let version = 1800000000;
function multipart(body: Buffer, type = "") {
  const b = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(type); const fields: Record<string, string> = {}; let file: Buffer | null = null;
  if (!b) return { fields, file };
  const delim = Buffer.from(`--${b[1] ?? b[2]}`); let start = body.indexOf(delim);
  while (start !== -1) {
    const next = body.indexOf(delim, start + delim.length); if (next === -1) break;
    const part = body.subarray(start + delim.length + 2, next - 2); const split = part.indexOf("\r\n\r\n");
    if (split !== -1) { const name = /name="([^"]+)"/.exec(part.subarray(0, split).toString())?.[1]; const content = part.subarray(split + 4); if (name === "file") file = Buffer.from(content); else if (name) fields[name] = content.toString(); }
    start = next;
  }
  return { fields, file };
}
const signature = (f: Record<string, string>) => createHash("sha1").update(Object.keys(f).filter((k) => !["file", "api_key", "signature", "resource_type", "cloud_name", "signature_algorithm"].includes(k) && f[k] !== "").sort().map((k) => `${k}=${f[k]}`).join("&") + MOCK.secret).digest("hex");
const sniff = (b: Buffer) => b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" ? "png" : b[0] === 0xff && b[1] === 0xd8 ? "jpg" : b.toString("latin1", 8, 12) === "WEBP" ? "webp" : b.toString("latin1", 4, 12).startsWith("ftypavi") ? "avif" : "bin";
const describeAsset = (rt: string, type: string, id: string, a: Asset) => ({ public_id: id, resource_type: rt, type, version: a.version, bytes: a.bytes.length, etag: createHash("md5").update(a.bytes).digest("hex"), ...(a.format ? { format: a.format } : {}) });
const server = http.createServer((req, res) => {
  const chunks: Buffer[] = []; req.on("data", (c) => chunks.push(c)); req.on("end", () => {
    const send = (status: number, json: unknown) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(json)); };
    const lookup = /^\/v1_1\/([^/]+)\/resources\/(image|raw)\/(upload|authenticated)\/(.+?)(?:\?.*)?$/.exec(req.url ?? "");
    if (req.method === "GET" && lookup) {
      if (req.headers.authorization !== `Basic ${Buffer.from(`${MOCK.key}:${MOCK.secret}`).toString("base64")}`) return send(401, { error: { message: "auth" } });
      const [, , rt, type, id] = lookup; const a = assets.get(`${rt}/${type}/${decodeURIComponent(id)}`);
      return a ? send(200, describeAsset(rt, type, decodeURIComponent(id), a)) : send(404, { error: { message: "not found" } });
    }
    const up = /^\/v1_1\/([^/]+)\/(image|raw)\/upload$/.exec(req.url ?? "");
    if (req.method !== "POST" || !up) return send(404, { error: { message: "route" } });
    const { fields, file } = multipart(Buffer.concat(chunks), req.headers["content-type"]);
    if (up[1] !== MOCK.cloud || fields.api_key !== MOCK.key || fields.api_secret !== undefined || fields.signature !== signature(fields)) return send(401, { error: { message: "signature" } });
    const rt = up[2]; const type = fields.type || "upload"; const id = fields.public_id; const k = `${rt}/${type}/${id}`;
    const f = failures.find((x) => x.match.test(id) && x.times > 0); if (f) { f.times -= 1; return send(500, { error: { message: "injected" } }); }
    if (!file || !id) return send(400, { error: { message: "missing" } });
    const existing = assets.get(k);
    if (existing && (fields.overwrite === "0" || fields.overwrite === "false")) return send(200, { public_id: id, resource_type: rt, type, existing: true, version: existing.version });
    const a: Asset = { bytes: file, version: ++version, format: rt === "raw" ? undefined : sniff(file) };
    assets.set(k, a); uploads += 1;
    return send(200, { ...describeAsset(rt, type, id, a), secure_url: `https://res.cloudinary.com/${MOCK.cloud}/${rt}/${type}/v${a.version}/${rt === "raw" ? id : `${id}.${a.format}`}` });
  });
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const port = (server.address() as { port: number }).port;

// ---- helpers ----
const work = mkdtempSync(path.join(os.tmpdir(), "media-mig-"));
const env = { ...process.env, DATABASE_URL: dbUrl, CLOUDINARY_URL: `cloudinary://${MOCK.key}:${MOCK.secret}@${MOCK.cloud}?upload_prefix=http://127.0.0.1:${port}`, CLOUDINARY_CLOUD_NAME: MOCK.cloud, CLOUDINARY_API_KEY: MOCK.key, CLOUDINARY_API_SECRET: MOCK.secret };
const target = `${parsed.pathname.slice(1)}@${parsed.hostname}`;
// Async: the mock server runs in this process, so a synchronous child would deadlock it.
function run(args: string[], extraEnv: Record<string, string | undefined> = {}): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    execFile(process.execPath, ["--import", "tsx", "scripts/migrate-media-to-cloudinary.mts", "--source", source, ...args], { env: Object.fromEntries(Object.entries({ ...env, ...extraEnv }).filter(([, v]) => v !== undefined)) as NodeJS.ProcessEnv, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) => resolve({ code: error ? (typeof error.code === "number" ? error.code : 1) : 0, out: `${stdout}${stderr}` }));
  });
}
const totals = (out: string) => JSON.parse(out.split("\n").find((l) => l.startsWith("{"))!);
const sql = postgres(dbUrl, { max: 1, onnotice: () => undefined });
const q = sql as unknown as Q;
async function fingerprint() {
  const tables = await sql<{ t: string }[]>`select format('%I.%I', schemaname, relname) as t from pg_stat_user_tables order by 1`;
  const out: Record<string, string> = {};
  for (const { t } of tables) {
    const [r] = await sql.unsafe(`select md5(coalesce(string_agg(x, '|' order by x), '')) as h from (select (to_jsonb(r) - 'updated_at')::text as x from ${t} r) s`);
    out[t] = r.h;
  }
  return out;
}
const results: Array<{ name: string; result: string; error?: string }> = [];
async function check(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (e) { const message = e instanceof Error ? e.message.split("\n")[0] : String(e); results.push({ name, result: "FAIL", error: message }); console.log("FAIL", name, "-", message); }
}

const before = await fingerprint();
const [{ n: localRows }] = await sql<{ n: number }[]>`select count(*)::int as n from cms_media where storage_provider = 'local'`;
const stateA = path.join(work, "a.json"); const stateB = path.join(work, "b.json");

await check("dry run writes nothing and uploads nothing", async () => {
  const r = await run(["--dry-run", "--state", stateA]); assert.equal(r.code, 0, r.out);
  const t = totals(r.out); assert.equal(t.local, localRows); assert.equal(t.problems, 0);
  assert.equal(uploads, 0); assert.deepEqual(await fingerprint(), before); assert.equal(existsSync(stateA), false);
  // Batched lookup: every local URL searched, in a handful of statements (not urls × columns).
  const [{ u }] = await sql<{ u: number }[]>`select count(distinct x)::int as u from (select file_url as x from cms_media where storage_provider = 'local' union all select optimization->>'thumbUrl' from cms_media where storage_provider = 'local' and optimization ? 'thumbUrl') s where x <> ''`;
  assert.equal(t.urlsSearched, u); assert.ok(t.queries <= 10, `dry run used ${t.queries} statements`);
});
await check("--apply refuses without the exact --confirm-db", async () => {
  const r = await run(["--apply", "--state", stateA]); assert.equal(r.code, 1); assert.match(r.out, /--confirm-db/);
  const w = await run(["--apply", "--state", stateA, "--confirm-db", "other@127.0.0.1"]); assert.equal(w.code, 1);
  assert.equal(uploads, 0); assert.deepEqual(await fingerprint(), before);
});
await check("--skip-cdn-check refused against real Cloudinary", async () => {
  const r = await run(["--upload-only", "--skip-cdn-check", "--state", stateA], { CLOUDINARY_URL: undefined }); assert.equal(r.code, 1); assert.match(r.out, /mock/);
});
await check("no secret appears in output", async () => {
  const r = await run(["--dry-run", "--state", stateA]); assert.ok(!r.out.includes(MOCK.secret));
});
let files = 0;
await check("upload-only: injected failure leaves that row pending, database unchanged", async () => {
  failures.push({ match: /-thumb$/, times: 1 });
  const r = await run(["--upload-only", "--skip-cdn-check", "--state", stateA]); assert.equal(r.code, 2, r.out);
  const t = totals(r.out); assert.equal(t.failed, 1); files = t.files;
  assert.deepEqual(await fingerprint(), before);
  const state = JSON.parse(readFileSync(stateA, "utf8")); assert.equal(Object.values(state.rows).filter((x) => (x as { error?: string }).error).length, 1);
});
await check("upload-only re-run resumes: every file uploaded once, byte-identical, originals authenticated", async () => {
  const r = await run(["--upload-only", "--skip-cdn-check", "--state", stateA]); assert.equal(r.code, 0, r.out);
  assert.equal(totals(r.out).failed, 0); assert.equal(uploads, files); assert.equal(assets.size, files);
  const privateKeys = [...assets.keys()].filter((k) => k.includes("cms-private/"));
  assert.ok(privateKeys.length > 0 && privateKeys.every((k) => k.startsWith("image/authenticated/cms-private/")));
  assert.ok([...assets.keys()].every((k) => !k.includes("cms-private/") ? /^(image|raw)\/upload\/cms\//.test(k) : true));
  assert.deepEqual(await fingerprint(), before);
  const again = await run(["--upload-only", "--skip-cdn-check", "--state", stateA]); assert.equal(totals(again.out).uploaded, 0); assert.equal(uploads, files);
});
await check("an existing asset with different bytes is refused and left untouched", async () => {
  const [k, a] = [...assets.entries()].find(([key]) => key.startsWith("image/upload/cms/") && !key.includes("-thumb"))!;
  const original = a.bytes; a.bytes = Buffer.concat([original, Buffer.from("x")]);
  const r = await run(["--apply", "--skip-cdn-check", "--state", stateB, "--confirm-db", target]); assert.equal(r.code, 2, r.out);
  assert.equal(totals(r.out).failed, 1); assert.equal(totals(r.out).applied, localRows - 1);
  assert.equal(assets.get(k)!.bytes.length, original.length + 1, "mock asset must not be overwritten");
  a.bytes = original;
});
await check("apply re-run finishes the remaining row; every row now Cloudinary, no local URL left in content", async () => {
  const r = await run(["--apply", "--skip-cdn-check", "--state", stateB, "--confirm-db", target]); assert.equal(r.code, 0, r.out);
  assert.equal(totals(r.out).applied, 1); assert.equal(uploads, files, "existing assets reused, nothing re-uploaded");
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from cms_media where storage_provider <> 'cloudinary'`; assert.equal(n, 0);
  const keys = await sql<{ storage_key: string; file_url: string }[]>`select storage_key, file_url from cms_media`;
  assert.ok(keys.every((k) => /^(image|raw)\/upload\/cms\//.test(k.storage_key) && k.file_url.startsWith(`https://res.cloudinary.com/${MOCK.cloud}/`)));
  const owned = await sql<{ u: string }[]>`select optimization->>'thumbKey' as u from cms_media where optimization ? 'thumbKey'`;
  assert.ok(owned.every((o) => o.u.startsWith("image/upload/cms/")));
  const after = await fingerprint();
  for (const t of ["public.cms_audit_logs", "public.leads", "public.admin_users", "drizzle.__drizzle_migrations"]) assert.equal(after[t], before[t], `${t} must be untouched`);
  const state = JSON.parse(readFileSync(stateB, "utf8"));
  const ownedOld = Object.values(state.rows).map((x) => (x as { applied?: { old?: { file_url?: string } } }).applied?.old?.file_url).filter(Boolean) as string[];
  assert.equal(ownedOld.length, localRows);
  // Every old main + thumbnail URL is gone from EVERY content column.
  const ownedOldThumbs = Object.values(state.rows).map((x) => (x as { applied?: { old?: { optimization?: { thumbUrl?: string } } } }).applied?.old?.optimization?.thumbUrl).filter(Boolean) as string[];
  const left = await findReferences(q, await contentColumns(q), [...ownedOld, ...ownedOldThumbs]);
  assert.deepEqual([...left.entries()].filter(([, r]) => Object.keys(r).length > 0), [], "old local URL still referenced");
});
await check("apply is idempotent once complete", async () => {
  const snap = await fingerprint();
  const r = await run(["--apply", "--skip-cdn-check", "--state", stateB, "--confirm-db", target]); assert.equal(r.code, 0, r.out);
  assert.equal(totals(r.out).applied, 0); assert.deepEqual(await fingerprint(), snap);
});
await check("rollback restores every table exactly (except cms_media.updated_at)", async () => {
  const r = await run(["--rollback", "--state", stateB, "--confirm-db", target]); assert.equal(r.code, 0, r.out);
  assert.match(r.out, /"reverted":\s*\d+/); assert.deepEqual(await fingerprint(), before);
});

// ---- batched reference search vs the original per-url search (oracle) ----
const realUrls = (await sql<{ u: string }[]>`select file_url as u from cms_media union select optimization->>'thumbUrl' from cms_media where optimization ? 'thumbUrl'`).map((r) => r.u);
const sorted = (m: Map<string, References> | Record<string, References>) => JSON.stringify(Object.fromEntries(Object.entries(m instanceof Map ? Object.fromEntries(m) : m).sort().map(([k, v]) => [k, Object.fromEntries(Object.entries(v).sort())])));
async function oracle(tx: Q, columns: Column[], urls: string[]) { const o: Record<string, References> = {}; for (const u of urls) o[u] = await findReferencesPerUrl(tx, columns, u); return o; }

await check("batched search == per-url search on all real media URLs (every column, counts and embedded)", async () => {
  const columns = await contentColumns(q);
  const batch = await findReferences(q, columns, realUrls);
  const expected = await oracle(q, columns, realUrls);
  assert.equal(sorted(batch), sorted(expected));
  assert.ok([...batch.values()].some((r) => r["cms_blog_versions.snapshot"]) && [...batch.values()].some((r) => r["cms_gallery_versions.content"]), "version-history references present in the fixture data");
});
await check("query count: batched = 1 statement for all URLs; original = urls × columns", async () => {
  let n = 0; const counted = postgres(dbUrl, { max: 1, onnotice: () => undefined, debug: () => { n += 1; } }); const cq = counted as unknown as Q;
  const columns = await contentColumns(cq); n = 0;
  await findReferences(cq, columns, realUrls); const batched = n; n = 0;
  await oracle(cq, columns, realUrls); const original = n; await counted.end();
  assert.equal(batched, 1); assert.equal(original, realUrls.length * columns.length);
  console.log(`  (${realUrls.length} urls × ${columns.length} columns: original ${original} statements, batched ${batched})`);
});
const U = (n: number) => `/uploads/cms/00000000-0000-4000-8000-00000000000${n}.webp`;
await check("nested JSONB/JSON/text/varchar + version-history fixtures: batched == expected == per-url (rolled back)", async () => {
  const ROLLBACK = new Error("rollback fixtures");
  await sql.begin(async (tx) => {
    const t = tx as unknown as Q;
    await tx`create table public.qa_ref_fixture (id int primary key, doc jsonb, raw json, body text, short varchar(300))`;
    await tx`insert into public.qa_ref_fixture values
      (1, ${tx.json({ a: { b: [{ c: { d: [1, { src: U(1) }] } }] } })}, null, null, null),
      (2, null, null, ${`<p><img src="${U(1)}"> and ${U(2)} twice ${U(2)}</p>`}, null),
      (3, null, ${JSON.stringify([{ deep: [[U(2)]] }])}::json, null, null),
      (4, null, null, null, ${`https://cdn.example.com${U(1)}`}),
      (5, ${tx.json({ s: `${U(1)}x` })}, null, null, null),
      (6, null, null, null, null)`;
    const nest = (u: string) => tx.json({ qa: { deep: [{ x: { src: u } }] } });
    const [bv] = await tx<{ id: string }[]>`select id from cms_blog_versions order by id limit 1`;
    const [ev] = await tx<{ id: string }[]>`select id from cms_event_versions order by id limit 1`;
    const [gv] = await tx<{ id: string }[]>`select id from cms_gallery_versions order by id limit 1`;
    await tx`update cms_blog_versions set snapshot = snapshot || ${nest(U(3))} where id = ${bv.id}`;
    await tx`update cms_event_versions set snapshot = snapshot || ${nest(U(4))} where id = ${ev.id}`;
    await tx`update cms_gallery_versions set content = content || ${nest(U(4))} where id = ${gv.id}`;
    const columns = await contentColumns(t);
    const urls = [U(1), U(2), U(3), U(4), U(5), U(1), ""]; // duplicate + empty are tolerated
    const batch = await findReferences(t, columns, urls);
    const expected = {
      [U(1)]: { "qa_ref_fixture.body": { rows: 1, embedded: 0 }, "qa_ref_fixture.doc": { rows: 2, embedded: 0 }, "qa_ref_fixture.short": { rows: 1, embedded: 1 } },
      [U(2)]: { "qa_ref_fixture.body": { rows: 1, embedded: 0 }, "qa_ref_fixture.raw": { rows: 1, embedded: 0 } },
      [U(3)]: { "cms_blog_versions.snapshot": { rows: 1, embedded: 0 } },
      [U(4)]: { "cms_event_versions.snapshot": { rows: 1, embedded: 0 }, "cms_gallery_versions.content": { rows: 1, embedded: 0 } },
      [U(5)]: {},
    };
    assert.equal(sorted(batch), sorted(expected));
    assert.equal(sorted(await oracle(t, columns, [U(1), U(2), U(3), U(4), U(5)])), sorted(expected));
    throw ROLLBACK;
  }).catch((e) => { if (e !== ROLLBACK) throw e; });
  const [{ exists }] = await sql<{ exists: boolean }[]>`select to_regclass('public.qa_ref_fixture') is not null as exists`;
  assert.equal(exists, false); assert.deepEqual(await fingerprint(), before);
});

await sql.end(); server.close(); rmSync(work, { recursive: true, force: true });
const summary = { suite: "media-migration", generatedAt: new Date().toISOString(), passed: results.filter((r) => r.result === "PASS").length, failed: results.filter((r) => r.result === "FAIL").length, results };
writeFileSync(path.resolve("work/cloudinary-storage/media-migration-test-results.json"), JSON.stringify(summary, null, 2));
console.log(`\n${summary.passed}/${results.length} passed`);
process.exit(summary.failed ? 1 : 0);
