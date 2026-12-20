// Focused, database-free regression for the legacy-post seed's root-slug guard and the removed config redirect.
//   node --import tsx --import ./scripts/lib/image-stub-register.mjs scripts/test-legacy-seed-root-slugs.mjs
// Runs the real registry `claimRootSlug` against an in-memory executor. DATABASE_URL is removed first, so nothing
// here can reach any database (the registry's legacy-Blog lookup then fails closed to an empty set).
delete process.env.DATABASE_URL;
import assert from "node:assert/strict";
import fs from "node:fs";
import { PgDialect } from "drizzle-orm/pg-core";
import { collisionMessage, planLegacyPost } from "./lib/legacy-post-root-slug.mjs";

const registry = await import("../lib/cms/root-slugs/registry.ts");
const dialect = new PgDialect();

/** In-memory stand-in for the database: `owners` = rows the registry's ownership query would return per slug. */
function fakeDb(owners = {}, redirects = {}) {
  const queries = [];
  return {
    queries,
    executor: {
      async execute(query) {
        const { sql, params } = dialect.sqlToQuery(query);
        queries.push(sql);
        if (sql.includes("pg_advisory_xact_lock")) return [];
        if (sql.includes("union all")) return owners[params[0]] ?? [];
        if (sql.includes("cms_page_redirects")) return redirects[params[0]] ? [{ new_path: redirects[params[0]] }] : [];
        throw new Error(`unexpected query: ${sql}`);
      },
    },
  };
}
const country = (slug, id = "c1") => ({ type: "country", id, title: `MBBS in ${slug}`, is_public: true });
const post = (id, title = "Legacy post") => ({ type: "country-post", id, title, is_public: true });

const results = [];
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { results.push({ name, result: "FAIL", error: error.message }); console.error("FAIL", name, error.message); }
};

for (const slug of ["mbbs-in-russia", "mbbs-in-kyrgyzstan"]) {
  await check(`1. ${slug}: legacy post cannot claim a slug owned by a country`, async () => {
    const db = fakeDb({ [slug]: [country(slug)] });
    const plan = await planLegacyPost(registry, db.executor, slug, null);
    assert.equal(plan.action, "skip");
    assert.match(plan.reason, new RegExp(`/${slug} is already used by the Country`));
    assert.ok(db.queries[0].includes("pg_advisory_xact_lock"), "claim takes the per-slug lock first");
  });
  await check(`1b. ${slug}: an existing post that shares its slug with the country is left unchanged (no repair)`, async () => {
    const db = fakeDb({ [slug]: [country(slug), post("p1")] });
    assert.equal((await planLegacyPost(registry, db.executor, slug, "p1")).action, "skip");
  });
}

await check("2. legacy post cannot claim a slug owned by another post", async () => {
  const db = fakeDb({ "mbbs-in-russia": [post("other", "Someone else's post")] });
  const plan = await planLegacyPost(registry, db.executor, "mbbs-in-russia", null);
  assert.equal(plan.action, "skip");
  assert.match(plan.reason, /Country post “Someone else's post”/);
});

await check("2b. a stored root redirect from the slug also blocks the claim", async () => {
  const db = fakeDb({}, { "/mbbs-in-russia": "/russia-mbbs" });
  assert.equal((await planLegacyPost(registry, db.executor, "mbbs-in-russia", null)).action, "skip");
});

await check("3. a seed entry with no collision can be inserted", async () => {
  const db = fakeDb({});
  assert.deepEqual(await planLegacyPost(registry, db.executor, "mbbs-in-russia", null), { action: "insert" });
});

await check("4. repeated execution: the seed's own post is recognised, never inserted twice", async () => {
  // First run: nothing owns the slug -> insert. Second run: the inserted post is the sole owner -> existing path.
  const owners = {};
  const first = await planLegacyPost(registry, fakeDb(owners).executor, "mbbs-in-kyrgyzstan", null);
  assert.equal(first.action, "insert");
  owners["mbbs-in-kyrgyzstan"] = [post("seeded-1")];
  const second = await planLegacyPost(registry, fakeDb(owners).executor, "mbbs-in-kyrgyzstan", "seeded-1");
  assert.equal(second.action, "existing");
  // And the seed's insert branch is reachable only through action "insert".
  const seed = fs.readFileSync("scripts/seed-legacy-posts.mjs", "utf8");
  assert.ok(seed.indexOf("planLegacyPost(") < seed.indexOf("insert into public.cms_pages"), "guard precedes the insert");
  assert.match(seed, /if \(plan\.action === "skip"\)[\s\S]*?continue;/);
});

await check("5. a collision is reported clearly, never silently overwritten", async () => {
  const plan = await planLegacyPost(registry, fakeDb({ "mbbs-in-russia": [country("russia")] }).executor, "mbbs-in-russia", null);
  const message = collisionMessage("mbbs-in-russia", null, plan.reason);
  assert.match(message, /^SKIPPED legacy post \/mbbs-in-russia \(not inserted\): /);
  assert.match(message, /claimRootSlug \+ recordRootSlugChange/);
  assert.match(collisionMessage("mbbs-in-russia", "p9", plan.reason), /existing post p9 left unchanged/);
});

await check("5b. database errors are not swallowed as collisions", async () => {
  const executor = { execute: async () => { throw new Error("connection lost"); } };
  await assert.rejects(planLegacyPost(registry, executor, "mbbs-in-russia", null), /connection lost/);
});

await check("6. next.config has no config-level /countries/* redirect", async () => {
  const config = (await import("../next.config.ts")).default;
  const redirects = typeof config.redirects === "function" ? await config.redirects() : [];
  assert.equal(redirects.filter((item) => item.source.startsWith("/countries/")).length, 0);
  assert.ok(!fs.readFileSync("next.config.ts", "utf8").includes("/countries/mbbs-in-russia"));
});

await check("7. country route still redirects only when the root URL renders that country", async () => {
  const route = fs.readFileSync("app/(site)/countries/[slug]/page.tsx", "utf8");
  assert.match(route, /const owner = await resolveRootSlug\(record\.slug\);/);
  assert.match(route, /if \(owner\?\.type === "country" && owner\.id === record\.id\) permanentRedirect\(/);
  assert.match(route, /const page = await renderCountry\(slug, false\);/);
});

const failed = results.filter((item) => item.result === "FAIL").length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
