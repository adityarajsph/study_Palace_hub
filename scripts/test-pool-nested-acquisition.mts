// Regression: shared CMS write helpers must not request a second pooled connection while a write transaction holds one.
// The server pool has 5 connections; five admins saving at once, each holding a transaction connection while waiting for
// another, deadlock the whole process — every later request, including the admin session check, then hangs.
// This test installs a pool of ONE connection, so any nested acquisition hangs deterministically (reported as FAIL by timeout).
//   1  claimRootSlug (country, country-post, university, event, gallery saves) completes inside a 1-connection transaction
//   2  liveLegacyBlogSlugs(tx) completes inside the transaction and returns the same set as outside it
//   3  control: the pre-fix call shape (no tx) DOES hang with the pool held — proves the test detects the defect
//   4  the transaction connection is released afterwards (the pool serves a new query)
// Read-only on the isolated TEST database: every transaction is rolled back.   npm run test:pool-nested-acquisition
import assert from "node:assert/strict";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";
import { openTestDatabase, testDatabaseUrl } from "./lib/test-safety.mjs";
import * as schema from "../drizzle/schema";

const url = testDatabaseUrl({ ...process.env, DATABASE_URL: undefined });
const { db: guardDb, release } = await openTestDatabase(); // verifies the *_test identity and marker, takes the test lock
process.env.DATABASE_URL = url;
const client = postgres(url, { max: 1 });
globalThis.__spDb = drizzle(client, { schema });
const { claimRootSlug } = await import("../lib/cms/root-slugs/registry");
const { liveLegacyBlogSlugs } = await import("../lib/cms/blogs/live");

const results: { name: string; result: string; error?: string }[] = [];
const check = async (name: string, fn: () => Promise<void>) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { const message = String((error as Error)?.message ?? error).split("\n")[0]; results.push({ name, result: "FAIL", error: message }); console.log("FAIL", name, "-", message); }
};
const within = <T,>(promise: Promise<T>, ms: number, label: string) => Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`${label}: no result within ${ms} ms (nested pool acquisition)`)), ms))]);
class Rollback extends Error {}
const inTx = async (fn: (tx: Parameters<Parameters<typeof globalThis.__spDb.transaction>[0]>[0]) => Promise<void>) => {
  try { await globalThis.__spDb!.transaction(async (tx) => { await fn(tx); throw new Rollback(); }); }
  catch (error) { if (!(error instanceof Rollback)) throw error; }
};
const free = `zz-pool-probe-${Date.now().toString(36)}`;

try {
  const outside = await liveLegacyBlogSlugs();

  await check("1: claimRootSlug for a non-blog record completes inside a transaction on a 1-connection pool", async () => {
    for (const type of ["country", "country-post", "university", "event", "gallery-album"] as const) {
      await within(inTx((tx) => claimRootSlug(tx, free, { type, id: null })), 10_000, `claimRootSlug(${type})`);
    }
  });

  await check("2: liveLegacyBlogSlugs(tx) runs on the transaction and matches the pooled result", async () => {
    let inside: Set<string> = new Set();
    await within(inTx(async (tx) => { inside = await liveLegacyBlogSlugs(tx); }), 10_000, "liveLegacyBlogSlugs(tx)");
    assert.deepEqual([...inside].sort(), [...outside].sort());
  });

  await check("3: control — a pooled read while the only connection is held by a transaction hangs (the defect this guards)", async () => {
    let hung = false;
    const attempt = inTx(async () => {
      try { await within(liveLegacyBlogSlugs(), 3_000, "pre-fix call shape"); }
      catch { hung = true; }
    });
    await within(attempt, 15_000, "control transaction");
    assert.equal(hung, true, "the pooled read should have waited for the held connection");
  });

  await check("4: the connection is released after the transactions (a new query is served)", async () => {
    const rows = await within(globalThis.__spDb!.execute(sql`select 1 as ok`), 10_000, "post-transaction query");
    assert.equal(Number((rows as unknown as { ok: number }[])[0].ok), 1);
  });
} finally {
  await client.end({ timeout: 5 }).catch(() => {});
  await release();
  void guardDb;
  const failed = results.filter((r) => r.result === "FAIL").length;
  console.log(JSON.stringify({ passed: results.length - failed, failed }, null, 2));
  if (failed) process.exitCode = 1;
}
