// Creates (or recreates) the isolated PostgreSQL test database as a copy of the development
// database, so integration/browser tests run against realistic data without ever touching it.
//   npm run test:db:setup
// - Writes .env.test (git-ignored) on first run: TEST_DATABASE_URL=<same server>/<name>_test,
//   a separate CMS_SESSION_SECRET and CMS_TEST_URL=http://localhost:3200.
// - Reads the source database with pg_dump only (no writes to it).
// - Drops/recreates ONLY a database whose name ends with _test.
// - Disables every copied admin login (credentials are not usable in the copy).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import postgres from "postgres";
import { TEST_MARKER_TABLE, testDatabaseUrl } from "./lib/test-safety.mjs";

const sourceUrl = (fs.readFileSync(".env.local", "utf8").match(/^DATABASE_URL=(.+)$/m)?.[1] ?? "").trim();
assert.ok(sourceUrl, ".env.local must define DATABASE_URL (the development database to copy)");

if (!fs.existsSync(".env.test")) {
  const test = new URL(sourceUrl);
  test.pathname = `${test.pathname.replace(/^\//, "")}_test`;
  fs.writeFileSync(".env.test", [
    "# Isolated test environment (git-ignored). Created by npm run test:db:setup.",
    `TEST_DATABASE_URL=${test.href}`,
    "CMS_TEST_URL=http://localhost:3200",
    `CMS_SESSION_SECRET=${randomBytes(48).toString("base64url")}`,
    "CMS_STORAGE_DRIVER=local",
    "",
  ].join("\n"), { mode: 0o600 });
  console.log("Created .env.test");
  for (const line of fs.readFileSync(".env.test", "utf8").split(/\r?\n/)) {
    const [key, ...value] = line.split("=");
    if (/^[A-Z_]+$/.test(key) && !process.env[key]) process.env[key] = value.join("=");
  }
}

const targetUrl = testDatabaseUrl(process.env, [sourceUrl]);
const target = new URL(targetUrl);
const targetName = target.pathname.replace(/^\//, "");
assert.match(targetName, /_test$/);
assert.notEqual(new URL(sourceUrl).pathname, target.pathname, "Source and test database must differ");

const admin = new URL(targetUrl);
admin.pathname = "/postgres";
const maintenance = postgres(admin.href, { max: 1, onnotice: () => {} });
await maintenance.unsafe(`drop database if exists "${targetName}" with (force)`);
await maintenance.unsafe(`create database "${targetName}"`);
await maintenance.end();

/** Connection args without the password (passed via PGPASSWORD, never on the command line). */
const pgArgs = (value) => {
  const url = new URL(value);
  return { args: ["-h", url.hostname, "-p", url.port || "5432", "-U", decodeURIComponent(url.username), "-d", url.pathname.replace(/^\//, "")], password: decodeURIComponent(url.password) };
};
const source = pgArgs(sourceUrl);
const dest = pgArgs(targetUrl);
await new Promise((resolve, reject) => {
  const dump = spawn("pg_dump", [...source.args, "--no-owner", "--no-privileges", "--format=plain"], { env: { ...process.env, PGPASSWORD: source.password }, stdio: ["ignore", "pipe", "inherit"] });
  const restore = spawn("psql", [...dest.args, "-q", "-v", "ON_ERROR_STOP=1"], { env: { ...process.env, PGPASSWORD: dest.password }, stdio: ["pipe", "ignore", "inherit"] });
  dump.stdout.pipe(restore.stdin);
  let pending = 2;
  const done = (name) => (code) => {
    if (code !== 0) reject(new Error(`${name} exited with ${code}`));
    else if (--pending === 0) resolve();
  };
  dump.on("error", reject); restore.on("error", reject);
  dump.on("close", done("pg_dump")); restore.on("close", done("psql"));
});

const db = postgres(targetUrl, { max: 1, onnotice: () => {} });
await db.begin(async (tx) => {
  await tx`update admin_users set email = 'seed-' || id || '@seed.invalid', password_hash = 'disabled-in-test-copy'`;
  await tx.unsafe(`create table ${TEST_MARKER_TABLE} (created_at timestamptz not null default now(), source text not null)`);
  await tx`insert into ${tx(TEST_MARKER_TABLE)} (source) values (${new URL(sourceUrl).pathname.replace(/^\//, "")})`;
});
const [counts] = await db`select current_database() database, (select count(*)::int from universities) universities, (select count(*)::int from cms_pages) pages, (select count(*)::int from cms_page_versions) versions, (select count(*)::int from admin_users) admins_disabled, (select count(*)::int from cms_component_templates) templates`;
await db.end();
console.log(JSON.stringify({ testDatabaseReady: true, ...counts }, null, 2));
