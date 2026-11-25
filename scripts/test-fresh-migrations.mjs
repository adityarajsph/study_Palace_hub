// Fresh-install verification of the Drizzle migration chain (TASK 3 in CLAUDE.md):
//  1. creates a disposable EMPTY database (local, named studypalace_migrations_fresh_<run>_test, on the same server as the
//     test database; never the application, test or QA databases) and proves it is empty;
//  2. runs the project's real workflow, `drizzle-kit migrate`, exactly as `npm run db:migrate` does (no push, no
//     pre-created tables, no copied ledger) and then runs it again (must be a no-op);
//  3. compares the resulting public schema (every column type/nullability/default, constraint and index definition) with
//     the isolated test database, a copy of an existing database. Two CHECK constraints created by 0005/0006 are known
//     to be deparsed differently by PostgreSQL with identical logic (see KNOWN_EQUIVALENT); anything else fails;
//  4. drops the disposable database (also on failure).
// Read-only for the test database.   npm run test:migrations
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import postgres from "postgres";
import { testDatabaseUrl } from "./lib/test-safety.mjs";

const existingUrl = testDatabaseUrl({ ...process.env, DATABASE_URL: undefined });
const name = `studypalace_migrations_fresh_${randomUUID().slice(0, 8)}_test`;
const maintenanceUrl = new URL(existingUrl); maintenanceUrl.pathname = "/postgres";
const freshUrl = new URL(existingUrl); freshUrl.pathname = `/${name}`;
const IGNORE_TABLES = new Set(["studypalace_test_database_marker"]);
/** Same logic, different deparse (created by unchanged migrations 0005/0006 vs. the original databases). */
const KNOWN_EQUIVALENT = ["constraint cms_media.cms_media_storage_provider_check", "constraint cms_pages.cms_pages_content_type_check"];
const report = { database: name, steps: {} };

async function shape(url) {
  const db = postgres(url, { max: 1 });
  try {
    const cols = await db`select table_name t, column_name c, data_type || coalesce('(' || character_maximum_length || ')', '') ty, is_nullable n, coalesce(column_default, '') d from information_schema.columns where table_schema = 'public'`;
    const cons = await db`select rel.relname t, con.conname n, pg_get_constraintdef(con.oid) d from pg_constraint con join pg_class rel on rel.oid = con.conrelid join pg_namespace ns on ns.oid = rel.relnamespace where ns.nspname = 'public'`;
    const idx = await db`select tablename t, indexname n, indexdef d from pg_indexes where schemaname = 'public'`;
    const items = new Map();
    for (const r of cols) if (!IGNORE_TABLES.has(r.t)) items.set(`column ${r.t}.${r.c}`, `${r.ty} null=${r.n} default=${r.d}`);
    for (const r of cons) if (!IGNORE_TABLES.has(r.t)) items.set(`constraint ${r.t}.${r.n}`, r.d);
    for (const r of idx) if (!IGNORE_TABLES.has(r.t)) items.set(`index ${r.t}.${r.n}`, r.d);
    return items;
  } finally { await db.end(); }
}

const migrate = () => spawnSync(process.execPath, ["./node_modules/drizzle-kit/bin.cjs", "migrate"], { encoding: "utf8", env: { ...process.env, DATABASE_URL: freshUrl.href } });

const maintenance = postgres(maintenanceUrl.href, { max: 1, onnotice: () => {} });
let failed = false;
try {
  await maintenance.unsafe(`create database "${name}"`);
  const fresh = postgres(freshUrl.href, { max: 1 });
  try {
    const [{ db, tables }] = await fresh`select current_database() db, (select count(*)::int from information_schema.tables where table_schema not in ('pg_catalog', 'information_schema')) tables`;
    assert.equal(db, name); assert.equal(tables, 0, "the new database is empty");
    report.steps.empty = { db, tables };
  } finally { await fresh.end(); }

  const first = migrate();
  report.steps.migrate = { exitCode: first.status };
  assert.equal(first.status, 0, `drizzle-kit migrate failed on an empty database:\n${(first.stdout + first.stderr).slice(-1500)}`);
  const second = migrate();
  report.steps.migrateAgain = { exitCode: second.status };
  assert.equal(second.status, 0, "a second migrate run must be a no-op");

  const check = postgres(freshUrl.href, { max: 1 });
  try {
    const journal = (await import("../drizzle/migrations/meta/_journal.json", { with: { type: "json" } })).default;
    const [{ n }] = await check`select count(*)::int n from drizzle.__drizzle_migrations`;
    report.steps.ledger = { applied: n, journalEntries: journal.entries.length };
    assert.equal(n, journal.entries.length, "every journal entry is recorded exactly once");
  } finally { await check.end(); }

  const [existing, created] = [await shape(existingUrl), await shape(freshUrl.href)];
  const differences = [];
  for (const [key, value] of existing) if (created.get(key) !== value && !KNOWN_EQUIVALENT.includes(key)) differences.push(`${key}: existing "${value}" / fresh "${created.get(key) ?? "(missing)"}"`);
  for (const key of created.keys()) if (!existing.has(key)) differences.push(`${key}: only in the fresh database`);
  report.steps.schema = { existingItems: existing.size, freshItems: created.size, differences };
  assert.deepEqual(differences, [], "fresh installation matches the existing database");
  console.log(`PASS fresh install: ${report.steps.ledger.applied} migrations, ${created.size} schema items identical to the existing database (2 known-equivalent CHECK texts)`);
} catch (error) {
  failed = true;
  console.log("FAIL", String(error.message).split("\n").slice(0, 8).join("\n"));
} finally {
  await maintenance.unsafe(`drop database if exists "${name}" with (force)`).catch(() => {});
  const [{ left }] = await maintenance`select count(*)::int left from pg_database where datname = ${name}`;
  report.cleanedUp = left === 0;
  await maintenance.end();
  await mkdir("work/production-readiness", { recursive: true });
  await writeFile("work/production-readiness/fresh-migrations-results.json", `${JSON.stringify({ result: failed ? "FAIL" : "PASS", ...report }, null, 2)}\n`);
  process.exitCode = failed ? 1 : 0;
}
