// Multi-user Blog saves on the isolated test server and test database (guarded).
//   A  four users create four different blogs at the same time: all four succeed
//   B  four users update four different blogs at the same time: all four succeed, each keeps its own content
//   C  four users save the same blog from the same version: exactly one succeeds, three get a genuine 409
//   D  Duplicate creates an independent copy: the original is unchanged, the copy saves on its own
//   E  a simulated database failure returns 500 (never a misleading 409), for create and update; a unique
//      violation that is not the blog slug constraint is also 500
//   F  a genuine slug conflict returns 409
//   G  a failed draft save leaves the published revision unchanged
//   H  six simultaneous saves all complete (regression for connection-pool exhaustion)
// Not covered here (browser behaviour, see test-blog-admin-ui): typing during an in-flight save, and the editor
// opening the duplicate's own ID. Removes every record, taxonomy row and trigger it creates (also on failure).
//   npm run test:blog-concurrency
import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiLogin, checker, createTempAdmin, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = []; const check = checker(results);
const run = randomUUID().slice(0, 8);
const FAIL_FN = `sp_blog_test_fail_${run}`;
const adminIds = []; const postIds = []; const taxonomy = { author: [], category: [] };
let users = []; let triggerInstalled = false;

const json = async (response) => ({ status: response.status(), body: await response.json().catch(() => null) });
const slug = (tag) => `conc-${run}-${tag}`;
const article = ({ tag: _tag, ...overrides } = {}) => ({
  title: `Concurrent ${run} ${_tag ?? "article"}`, slug: slug("base"), subtitle: "Synthetic concurrency test article.", category: "", author: "", authorImage: "", publishDate: "", readTime: 0, tags: [],
  featuredImage: "", featuredImageAlt: "", featuredImageCaption: "",
  seo: { title: "", description: "", canonical: "", robotsIndex: true, robotsFollow: true, ogTitle: "", ogDescription: "", ogImage: "", schemaType: "BlogPosting" },
  components: [], featured: false, featuredOrder: 0, authorId: "", categoryId: "", countryId: "", tagIds: [], legacySource: "",
  ...overrides,
});
const withTimeout = (promise, ms, label) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`${label}: no response within ${ms} ms`)), ms))]);
const row = async (id) => (await db`select id, title, slug, draft_version, published_version, published, status from cms_blog_posts where id = ${id}`)[0];
const installFailure = async () => {
  // Test database only: every write to a title starting with SIMFAIL raises an unexpected server error (SQLSTATE XX000).
  await db.unsafe(`create or replace function ${FAIL_FN}() returns trigger language plpgsql as $$ begin if new.title like 'SIMFAIL%' then raise exception 'simulated outage' using errcode = 'XX000'; end if; if new.title like 'SIMUNIQUE%' then raise exception 'simulated unrelated unique violation' using errcode = '23505', constraint = 'sp_unrelated_test_key'; end if; return new; end $$`);
  await db.unsafe(`create trigger ${FAIL_FN} before insert or update on cms_blog_posts for each row execute function ${FAIL_FN}()`);
  triggerInstalled = true;
};
const removeFailure = async () => {
  if (!triggerInstalled) return;
  await db.unsafe(`drop trigger if exists ${FAIL_FN} on cms_blog_posts`);
  await db.unsafe(`drop function if exists ${FAIL_FN}()`);
  triggerInstalled = false;
};

try {
  await assertServerUsesTestDatabase(db, base);
  for (let i = 0; i < 4; i++) { const admin = await createTempAdmin(db); adminIds.push(admin.id); users.push(await apiLogin(base, admin)); }
  const created = [];

  await check("A: four users create four different blogs at the same time; all four saves succeed", async () => {
    const responses = await Promise.all(users.map((api, i) => api.post("/api/admin/blogs", { data: article({ tag: `a${i}`, title: `Concurrent ${run} create ${i}`, slug: slug(`a${i}`) }) }).then(async (r) => json(r))));
    responses.forEach((r, i) => { assert.equal(r.status, 201, `user ${i}: ${JSON.stringify(r.body)}`); postIds.push(r.body.data.id); created.push(r.body.data); });
    assert.equal(new Set(created.map((c) => c.id)).size, 4, "four distinct records");
  });

  await check("B: four users update four different blogs at the same time; each save is independent", async () => {
    const responses = await Promise.all(users.map((api, i) => api.put(`/api/admin/blogs/${created[i].id}`, { data: { article: article({ tag: `b${i}`, title: `Concurrent ${run} edited ${i}`, slug: slug(`a${i}`) }), expectedVersion: created[i].draftVersion } }).then(async (r) => json(r))));
    responses.forEach((r, i) => { assert.equal(r.status, 200, `user ${i}: ${JSON.stringify(r.body)}`); assert.equal(r.body.data.draftVersion, created[i].draftVersion + 1); });
    for (let i = 0; i < 4; i++) assert.equal((await row(created[i].id)).title, `Concurrent ${run} edited ${i}`, "each record keeps its own edit");
    for (let i = 0; i < 4; i++) created[i] = (await row(created[i].id));
  });

  await check("C: four users save the same blog from the same version: exactly one succeeds, the rest get a genuine conflict", async () => {
    const target = created[0];
    const version = target.draft_version;
    const attempts = await Promise.all(users.map((api, i) => api.put(`/api/admin/blogs/${target.id}`, { data: { article: article({ title: `Concurrent ${run} race ${i}`, slug: target.slug }), expectedVersion: version } }).then(async (r) => json(r))));
    const statuses = attempts.map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 409, 409, 409], JSON.stringify(attempts.map((r) => r.body)));
    for (const conflict of attempts.filter((r) => r.status === 409)) assert.match(String(conflict.body?.error?.message ?? ""), /changed in another session/);
    assert.equal((await row(target.id)).draft_version, version + 1, "exactly one revision was written");
  });

  let original; let copy;
  await check("D: Duplicate creates an independent copy; the original is unchanged and the copy saves on its own", async () => {
    original = await row(created[1].id);
    const response = await json(await users[2].post(`/api/admin/blogs/${original.id}/duplicate`, { data: {} }));
    assert.equal(response.status, 201, JSON.stringify(response.body));
    copy = response.body.data; postIds.push(copy.id);
    assert.notEqual(copy.id, original.id, "the copy has its own ID");
    assert.match(copy.slug, /-copy-/);
    const after = await row(original.id);
    assert.equal(after.title, original.title, "original title unchanged by duplicating");
    assert.equal(after.draft_version, original.draft_version, "original version unchanged by duplicating");
    const saved = await json(await users[2].put(`/api/admin/blogs/${copy.id}`, { data: { article: article({ title: `Copy ${run} saved`, slug: copy.slug }), expectedVersion: copy.draftVersion } }));
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.equal(saved.body.data.id, copy.id, "the save targets the copy");
    assert.equal((await row(original.id)).title, original.title, "saving the copy does not modify the original");
  });

  await check("E: a simulated database failure returns 500 (not 409) for create and for update", async () => {
    await installFailure();
    const create = await json(await users[0].post("/api/admin/blogs", { data: article({ title: `SIMFAIL ${run} create`, slug: slug("fail-create") }) }));
    assert.equal(create.status, 500, JSON.stringify(create.body));
    assert.equal(create.body?.error?.message, "Unable to save changes. Please try again.");
    assert.doesNotMatch(JSON.stringify(create.body), /simulated outage|insert|cms_blog_posts/i, "no database detail reaches the client");
    const update = await json(await users[1].put(`/api/admin/blogs/${created[3].id}`, { data: { article: article({ title: `SIMFAIL ${run} update`, slug: created[3].slug }), expectedVersion: created[3].draft_version } }));
    assert.equal(update.status, 500, JSON.stringify(update.body));
    // A unique violation on some other constraint is a server failure, not a slug conflict.
    const unrelated = await json(await users[2].put(`/api/admin/blogs/${created[3].id}`, { data: { article: article({ title: `SIMUNIQUE ${run} update`, slug: created[3].slug }), expectedVersion: created[3].draft_version } }));
    assert.equal(unrelated.status, 500, JSON.stringify(unrelated.body));
    await removeFailure();
  });

  await check("F: a genuine slug conflict returns 409 with a slug issue", async () => {
    const [{ conname } = {}] = await db`select conname from pg_constraint where conrelid = 'cms_blog_posts'::regclass and contype = 'u' and conname = 'cms_blog_posts_slug_key'`;
    assert.equal(conname, "cms_blog_posts_slug_key", "the slug constraint name the API matches exists");
    const taken = await row(created[0].id); const mine = await row(created[3].id);
    const clash = await json(await users[3].put(`/api/admin/blogs/${mine.id}`, { data: { article: article({ title: `Concurrent ${run} clash`, slug: taken.slug }), expectedVersion: mine.draft_version } }));
    assert.equal(clash.status, 409, JSON.stringify(clash.body));
    assert.equal(clash.body?.error?.issues?.[0]?.path?.[0] ?? clash.body?.issues?.[0]?.path?.[0], "slug", JSON.stringify(clash.body));
    const create = await json(await users[3].post("/api/admin/blogs", { data: article({ title: `Concurrent ${run} clash new`, slug: taken.slug }) }));
    assert.equal(create.status, 409, JSON.stringify(create.body));
    assert.equal((await row(mine.id)).draft_version, mine.draft_version, "the rejected save wrote nothing");
  });

  await check("G: when a draft save fails, the published revision is unchanged", async () => {
    // Give one record a complete publishable state (author and category profiles), publish it, then fail a draft save.
    const author = (await json(await users[0].post("/api/admin/blog-authors", { data: { name: `Test Author ${run}`, slug: `test-author-${run}` } }))).body.data;
    taxonomy.author.push(author.id);
    const category = (await json(await users[0].post("/api/admin/blog-categories", { data: { name: `Concurrency ${run}`, slug: `concurrency-${run}` } }))).body.data;
    taxonomy.category.push(category.id);
    let current = await row(created[2].id);
    const prepared = await json(await users[0].put(`/api/admin/blogs/${current.id}`, { data: { article: article({ title: `Published ${run}`, slug: current.slug, authorId: author.id, categoryId: category.id }), expectedVersion: current.draft_version } }));
    assert.equal(prepared.status, 200, JSON.stringify(prepared.body));
    const published = await json(await users[0].post(`/api/admin/blogs/${current.id}/publish`, { data: { expectedVersion: prepared.body.data.draftVersion } }));
    assert.equal(published.status, 200, JSON.stringify(published.body));
    const before = await row(current.id);
    assert.equal(before.status, "published");
    await installFailure();
    const failed = await json(await users[0].put(`/api/admin/blogs/${current.id}`, { data: { article: article({ title: `SIMFAIL ${run} draft`, slug: current.slug, authorId: author.id, categoryId: category.id }), expectedVersion: before.draft_version } }));
    assert.equal(failed.status, 500, JSON.stringify(failed.body));
    await removeFailure();
    const after = await row(current.id);
    assert.equal(after.title, before.title, "published title unchanged");
    assert.equal(after.published_version, before.published_version, "published version unchanged");
    assert.equal(JSON.stringify(after.published), JSON.stringify(before.published), "published revision unchanged");
  });

  await check("H: six simultaneous saves all complete (no connection-pool deadlock)", async () => {
    const responses = await withTimeout(Promise.all(Array.from({ length: 6 }, (_, i) => users[i % 4].post("/api/admin/blogs", { data: article({ tag: `h${i}`, title: `Concurrent ${run} burst ${i}`, slug: slug(`h${i}`) }) }).then(async (r) => json(r)))), 30_000, "six concurrent creates");
    responses.forEach((r, i) => { assert.equal(r.status, 201, `burst ${i}: ${JSON.stringify(r.body)}`); postIds.push(r.body.data.id); });
  });
} catch (error) {
  console.log("setup error", String(error?.message ?? error).split("\n")[0]);
  process.exitCode = 1;
} finally {
  try {
    await removeFailure();
    await db`delete from cms_blog_posts where created_by in ${db(adminIds.length ? adminIds : [randomUUID()])}`;
    await db`delete from cms_blog_authors where id in ${db(taxonomy.author.length ? taxonomy.author : [randomUUID()])}`;
    await db`delete from cms_blog_categories where id in ${db(taxonomy.category.length ? taxonomy.category : [randomUUID()])}`;
  } catch (error) { console.log("cleanup error", String(error?.message ?? error).split("\n")[0]); process.exitCode = 1; }
  for (const api of users) await api.dispose().catch(() => {});
  await removeTempAdmins(db, adminIds).catch(() => {});
  const [left] = await db`select (select count(*)::int from cms_blog_posts where slug like ${`conc-${run}%`}) posts`.catch(() => [{ posts: -1 }]);
  await release();
  const passed = results.filter((r) => r.result === "PASS").length;
  const failed = results.filter((r) => r.result === "FAIL").length;
  fs.mkdirSync("work", { recursive: true });
  fs.writeFileSync("work/blog-concurrent-saves-results.json", JSON.stringify({ run, passed, failed, results, residualPosts: left.posts }, null, 2));
  console.log(JSON.stringify({ passed, failed, residualPosts: left.posts }, null, 2));
  if (failed) process.exitCode = 1;
}
