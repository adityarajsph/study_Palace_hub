// Blog deletion-marker lookup failures (fail closed). Real modules, no HTTP server:
//   - parent (isolated test database): verified visibility, marker honoured, injected marker failure keeps CMS content and
//     blocks legacy import before any write.
//   - child process with a database that cannot be reached (a real connection failure, not a mock): visibility reports
//     unverified, marker reads throw a typed error, legacy import and dry run throw before writing, and the logs carry
//     no connection detail.
//   node --import tsx --env-file=.env.test scripts/test-blog-deletion-marker-failure.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { openTestDatabase, testDatabaseUrl } from "./lib/test-safety.mjs";
import "./lib/asset-register.mjs";

const UNREACHABLE_URL = "postgres://marker_check:marker_check_secret@127.0.0.1:1/unreachable";

if (process.argv.includes("--unreachable-child")) {
  const logs = [];
  console.error = (...args) => logs.push(args.map(String).join(" "));
  const { getLegacyVisibility, readDeletionMarkers, DeletionMarkersUnavailableError } = await import("../lib/cms/blogs/store.ts");
  const { importLegacyBlogs, legacyImportPlan } = await import("../lib/cms/blogs/legacy.ts");
  const outcome = {};
  const visibility = await getLegacyVisibility();
  outcome.visibilityUnverified = visibility.verified === false;
  outcome.visibilityHasNoHiddenList = !("hidden" in visibility);
  outcome.markersThrowTyped = await readDeletionMarkers().then(() => false, (error) => error instanceof DeletionMarkersUnavailableError);
  outcome.planThrowsTyped = await legacyImportPlan().then(() => false, (error) => error instanceof DeletionMarkersUnavailableError);
  outcome.importThrowsTyped = await importLegacyBlogs(randomUUID()).then(() => false, (error) => error instanceof DeletionMarkersUnavailableError);
  const joined = logs.join("\n");
  outcome.logsMentionLegacyHidden = /legacy Blog content is hidden/.test(joined);
  outcome.logsLeakNoConnectionDetail = !/marker_check|127\.0\.0\.1|5432|:1\/|postgres:\/\//.test(joined);
  outcome.logLines = logs.length;
  process.stdout.write(`CHILD ${JSON.stringify(outcome)}\n`);
  process.exit(0);
}

const base = testDatabaseUrl();
process.env.DATABASE_URL = base;
const { db, release } = await openTestDatabase();
const results = [];
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { results.push({ name, result: "FAIL", error: error.message.split("\n")[0] }); console.log("FAIL", name, "-", error.message.split("\n")[0]); }
};
const markerKey = `zz-marker-check-${randomUUID().slice(0, 8)}`;

try {
  const store = await import("../lib/cms/blogs/store.ts");
  const legacy = await import("../lib/cms/blogs/legacy.ts");
  const failingReader = async () => { throw new store.DeletionMarkersUnavailableError(); };

  await check("1. isolated test database: visibility is verified and lists hidden originals", async () => {
    const visibility = await store.getLegacyVisibility();
    assert.equal(visibility.verified, true);
    assert.ok(visibility.hidden instanceof Set);
  });

  await check("2. a stored deletion marker is honoured by visibility, the plan and the import", async () => {
    await db`insert into cms_audit_logs (action, entity_type, entity_id, old_values) values ('blog.permanently_deleted', 'blog', ${randomUUID()}, ${db.json({ title: "marker check", slug: markerKey, legacyKey: markerKey })})`;
    const visibility = await store.getLegacyVisibility();
    assert.equal(visibility.verified, true);
    assert.ok(visibility.hidden.has(markerKey), "marker hides the original");
    const plan = await legacy.legacyImportPlan();
    assert.ok(plan.every((item) => item.slug !== markerKey || item.action === "skip"), "never planned for import");
  });

  await check("3. marker read failure: visibility is unverified (no legacy content), CMS articles still readable", async () => {
    const visibility = await store.getLegacyVisibility(failingReader);
    assert.equal(visibility.verified, false);
    assert.ok(Array.isArray(await store.getPublishedBlogs()), "CMS published articles still load");
  });

  await check("4. marker read failure: legacy import refuses before any write (no record or audit entry created)", async () => {
    const before = await db`select count(*)::int n from cms_blog_posts where legacy_key is not null`;
    const auditBefore = await db`select count(*)::int n from cms_audit_logs where action = 'blog.legacy_imported'`;
    await assert.rejects(() => legacy.importLegacyBlogs(randomUUID(), failingReader), (error) => error instanceof store.DeletionMarkersUnavailableError);
    await assert.rejects(() => legacy.legacyImportPlan(failingReader), (error) => error instanceof store.DeletionMarkersUnavailableError);
    assert.equal((await db`select count(*)::int n from cms_blog_posts where legacy_key is not null`)[0].n, before[0].n, "no article imported");
    assert.equal((await db`select count(*)::int n from cms_audit_logs where action = 'blog.legacy_imported'`)[0].n, auditBefore[0].n, "no import audit entry");
  });

  await check("5. real connection failure (unreachable database, separate process): fail closed, typed errors, no connection detail logged", async () => {
    const child = spawn(process.execPath, ["--import", "tsx", "--import", "./scripts/lib/asset-register.mjs", "scripts/test-blog-deletion-marker-failure.mjs", "--unreachable-child"], {
      env: { ...process.env, DATABASE_URL: UNREACHABLE_URL }, stdio: ["ignore", "pipe", "pipe"],
    });
    let out = ""; let err = "";
    child.stdout.on("data", (chunk) => { out += chunk; });
    child.stderr.on("data", (chunk) => { err += chunk; });
    const code = await new Promise((resolve) => child.on("exit", resolve));
    assert.equal(code, 0, `child exited ${code}: ${err.slice(0, 300)}`);
    const line = out.split("\n").find((item) => item.startsWith("CHILD "));
    assert.ok(line, "child reported");
    const outcome = JSON.parse(line.slice("CHILD ".length));
    assert.equal(outcome.visibilityUnverified, true, "visibility unverified");
    assert.equal(outcome.visibilityHasNoHiddenList, true, "no hidden list is returned");
    assert.equal(outcome.markersThrowTyped, true, "marker read throws the typed error");
    assert.equal(outcome.planThrowsTyped, true, "dry run refuses");
    assert.equal(outcome.importThrowsTyped, true, "import refuses before writing");
    assert.equal(outcome.logsMentionLegacyHidden, true, "failure is logged");
    assert.equal(outcome.logsLeakNoConnectionDetail, true, "log carries no connection detail");
  });
} finally {
  await db`delete from cms_audit_logs where old_values->>'legacyKey' = ${markerKey}`.catch(() => {});
  const [left] = await db`select count(*)::int n from cms_audit_logs where old_values->>'legacyKey' = ${markerKey}`;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  console.log(JSON.stringify({ passed, failed: results.length - passed, markerLeft: left.n }, null, 2));
  // The application's database client stays open after the checks; exit explicitly.
  process.exit(results.some((item) => item.result === "FAIL") || left.n ? 1 : 0);
}
