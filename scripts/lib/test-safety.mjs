// Safety layer for every integration/browser test. Tests must never touch the development or
// production database, so they:
//  1. connect only to TEST_DATABASE_URL (loaded from .env.test), never DATABASE_URL;
//  2. refuse any database that is not local, not named *_test, equal to the app database, or
//     missing the marker table created by `npm run test:db:setup`;
//  3. hold a PostgreSQL session advisory lock for the whole run, so parallel test runs queue
//     instead of interfering (the lock is released automatically if the process dies);
//  4. prove the HTTP test server reads that same test database before any mutation.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import postgres from "postgres";

export const TEST_MARKER_TABLE = "studypalace_test_database_marker";
const LOCK_KEY = "studypalace_integration_tests";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

/** DATABASE_URL values configured for the app (never to be used by tests). */
function appDatabaseUrls() {
  const urls = [];
  for (const file of [".env.local", ".env", ".env.production", ".env.production.local"]) {
    if (!fs.existsSync(file)) continue;
    const match = fs.readFileSync(file, "utf8").match(/^DATABASE_URL=(.+)$/m);
    if (match) urls.push(match[1].trim().replace(/^["']|["']$/g, ""));
  }
  return urls;
}

const databaseIdentity = (value) => {
  const url = new URL(value);
  return `${url.hostname}:${url.port || "5432"}${url.pathname}`;
};

/** Validates and returns the test database URL. Throws before any connection is made. */
export function testDatabaseUrl(env = process.env, appUrls = appDatabaseUrls()) {
  const value = env.TEST_DATABASE_URL;
  assert.ok(value, "TEST_DATABASE_URL is not set. Run tests through the npm test:* scripts (they load .env.test).");
  let url;
  try { url = new URL(value); } catch { throw new Error("TEST_DATABASE_URL is not a valid URL"); }
  assert.ok(LOCAL_HOSTS.has(url.hostname), "Test database must be on localhost");
  const name = url.pathname.replace(/^\//, "");
  assert.match(name, /^[a-z0-9_]+_test$/, "Test database name must end with _test");
  for (const appUrl of appUrls) {
    assert.notEqual(databaseIdentity(value), databaseIdentity(appUrl), "TEST_DATABASE_URL points at the application database");
  }
  if (env.DATABASE_URL) {
    assert.equal(databaseIdentity(env.DATABASE_URL), databaseIdentity(value), "DATABASE_URL is set to a different database than TEST_DATABASE_URL; refusing to run tests");
  }
  return value;
}

/** Test server base URL: local only, and never the development server port. */
export function testServerUrl(env = process.env) {
  const base = env.CMS_TEST_URL || "http://localhost:3200";
  const url = new URL(base);
  assert.ok(LOCAL_HOSTS.has(url.hostname), "Tests are restricted to a local test server");
  return base.replace(/\/$/, "");
}

async function verifyMarker(db) {
  const [row] = await db`select current_database() as name, to_regclass(${`public.${TEST_MARKER_TABLE}`}) as marker`;
  assert.match(row.name, /_test$/, "Connected database is not a *_test database");
  assert.ok(row.marker, `Database ${row.name} was not prepared by npm run test:db:setup (marker table missing)`);
}

/**
 * Opens the guarded test database and takes the run-wide lock. Returns `{ db, release }`;
 * call `release()` in `finally` (it also ends the connection pool).
 */
export async function openTestDatabase({ max = 2, waitMs = 10 * 60 * 1000 } = {}) {
  const url = testDatabaseUrl();
  const db = postgres(url, { max: max + 1, prepare: false, onnotice: () => {} });
  await verifyMarker(db);
  // A wrapper that already holds the lock (e.g. the Samara restore wrapper) passes it to its child.
  if (process.env.STUDYPALACE_TEST_LOCK_HELD_BY_PARENT === "1") return { db, release: async () => { await db.end(); } };
  const lock = await db.reserve();
  const started = Date.now();
  let announced = false;
  for (;;) {
    const [{ locked }] = await lock`select pg_try_advisory_lock(hashtext(${LOCK_KEY})) as locked`;
    if (locked) break;
    if (!announced) { console.log("Waiting for another test run to finish (test database lock)…"); announced = true; }
    if (Date.now() - started > waitMs) { lock.release(); await db.end(); throw new Error("Timed out waiting for the test database lock"); }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  let released = false;
  const release = async () => {
    if (released) return;
    released = true;
    try { await lock`select pg_advisory_unlock(hashtext(${LOCK_KEY}))`; } finally { lock.release(); await db.end(); }
  };
  return { db, release };
}

/**
 * Proves the HTTP server under test reads the same (test) database: a probe country and university
 * are created only in the test database and must appear in the server's public listing API.
 * Must be called before any request that can mutate data.
 */
export async function assertServerUsesTestDatabase(db, base) {
  const probe = `zz-test-probe-${randomUUID()}`;
  const [country] = await db`insert into countries (name, slug, is_active, sort_order) values (${probe}, ${probe}, true, 0) returning id`;
  try {
    await db`insert into universities (name, slug, country, country_id, published) values (${probe}, ${probe}, ${probe}, ${country.id}, true)`;
    let rows = null;
    try {
      const response = await fetch(`${base}/api/content/countries/${probe}/universities`, { cache: "no-store" });
      rows = response.ok ? (await response.json()).data : null;
    } catch { rows = null; }
    assert.ok(Array.isArray(rows) && rows.some((row) => row.slug === probe),
      `The server at ${base} is not reading the test database. Start it with: npm run test:server`);
  } finally {
    await db`delete from universities where slug = ${probe}`;
    await db`delete from countries where slug = ${probe}`;
  }
}

/** Cleanup guards: only rows created by tests may ever be deleted. */
export const TEST_ADMIN_EMAIL = /^[0-9a-f-]{36}@test\.invalid$/;
export function assertTestAdmins(rows) {
  for (const row of rows) assert.match(row.email, TEST_ADMIN_EMAIL, `Refusing to delete non-test admin ${row.id}`);
}
