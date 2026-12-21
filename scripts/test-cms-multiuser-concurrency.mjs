// Multi-user CMS admin concurrency test (isolated TEST database and test server only).
// Several independent admins work in the admin portal at the same time — real browsers AND API clients — while the
// test samples PostgreSQL connections and lock waits. It fails if any admin page shows Next.js's generic
// "This page couldn't load" screen, any request answers 5xx or hangs, a record is duplicated or an update is lost.
//   B1  browser admins: dashboard → blog list → new draft (repeated Save Draft clicks) → edit + save while
//       navigating away → Back/Forward → publish through the API, all at the same time
//   A1  API admins create different drafts simultaneously          A2  update different drafts simultaneously
//   A3  publish different posts simultaneously                      A4  same-record concurrent saves: one 200, rest 409
//   A5  admin page renders + session checks during a write burst    A6  database error inside a transaction → 500,
//       later requests still succeed (connections released)        A7  burst larger than the connection pool completes
//   A8  country-post creates (root-slug claim inside the write transaction) at three times the pool size, mixed with
//       blog saves and admin page renders: all complete (regression for the nested-connection pool deadlock)
//   D   no duplicate records, every saved draft holds its author's last successful save, pool connections settle
// Removes every record and account it creates (also on failure).        npm run test:cms-multiuser-concurrency
import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiLogin, browserLogin, checker, createTempAdmin, hideDevOverlay, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = []; const check = checker(results);
const run = randomUUID().slice(0, 8);
const BROWSER_USERS = Number(process.env.MULTIUSER_BROWSERS || 5);
const API_USERS = Number(process.env.MULTIUSER_API || 5);
const FAIL_FN = `sp_multiuser_fail_${run}`;
const ERROR_SCREEN = /This page couldn.t load/;
const adminIds = []; const apis = []; let browser; let triggerInstalled = false;
const events = { pageErrorScreens: [], serverErrors: [], hung: [], pageErrors: [], consoleErrors: [], ops: { ok: 0, conflict: 0, failed: 0 } };
const samples = [];

const slug = (tag) => `mu-${run}-${tag}`;
const article = (title, s, extra = {}) => ({
  title, slug: s, subtitle: "Synthetic multi-user concurrency article.", category: "", author: "", authorImage: "", publishDate: "", readTime: 0, tags: [],
  featuredImage: "", featuredImageAlt: "", featuredImageCaption: "",
  seo: { title: "", description: "", canonical: "", robotsIndex: true, robotsFollow: true, ogTitle: "", ogDescription: "", ogImage: "", schemaType: "BlogPosting" },
  components: [], featured: false, featuredOrder: 0, authorId: "", categoryId: "", countryId: "", tagIds: [], legacySource: "", ...extra,
});
const withTimeout = (promise, ms, label) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`${label}: no response within ${ms} ms`)), ms))]);
/** One API call with status bookkeeping; a hang (no answer in 45 s) is recorded, never retried. */
async function call(api, method, url, data, label) {
  try {
    const response = await withTimeout(api[method](url, data === undefined ? undefined : { data }), 45_000, `${label} ${method.toUpperCase()} ${url}`);
    const body = await response.json().catch(() => null);
    const status = response.status();
    if (status >= 500) events.serverErrors.push({ label, method, url, status, message: body?.error?.message ?? null });
    if (status < 300) events.ops.ok++; else if (status === 409) events.ops.conflict++; else events.ops.failed++;
    return { status, body };
  } catch (error) {
    events.hung.push({ label, method, url, error: String(error?.message ?? error).split("\n")[0] });
    events.ops.failed++;
    return { status: 0, body: null };
  }
}
const row = async (id) => (await db`select id, title, slug, draft_version, published_version, status, created_by from cms_blog_posts where id = ${id}`)[0];

// PostgreSQL activity for this database, excluding this test's own connection: total, active, idle in transaction,
// and backends waiting on a lock. Sampled every 250 ms during the run.
let sampling = true;
const sampler = (async () => {
  while (sampling) {
    try {
      const [s] = await db`select count(*)::int total,
          count(*) filter (where state = 'active')::int active,
          count(*) filter (where state like 'idle in transaction%')::int idle_tx,
          count(*) filter (where wait_event_type = 'Lock')::int lock_waits
        from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()`;
      samples.push({ t: Date.now(), ...s });
    } catch { /* sampling is best effort */ }
    await new Promise((r) => setTimeout(r, 250));
  }
})();

/** Watches one browser page: error screens (with the route and the last requests), page errors, failed responses. */
function watch(page, user) {
  const recent = [];
  page.on("request", (req) => { recent.push(`${req.method()} ${new URL(req.url()).pathname}${new URL(req.url()).search}`); if (recent.length > 15) recent.shift(); });
  page.on("response", (res) => { if (res.status() >= 500) events.serverErrors.push({ label: `browser ${user}`, method: res.request().method(), url: new URL(res.url()).pathname, status: res.status() }); });
  page.on("pageerror", (error) => events.pageErrors.push({ user, route: new URL(page.url()).pathname, message: String(error?.message ?? error).split("\n")[0] }));
  page.on("console", (msg) => { if (msg.type() === "error") events.consoleErrors.push({ user, route: new URL(page.url()).pathname, text: msg.text().slice(0, 300) }); });
  return async (step) => {
    const text = await page.locator("body").innerText({ timeout: 5000 }).catch(() => "");
    if (ERROR_SCREEN.test(text)) events.pageErrorScreens.push({ user, step, route: new URL(page.url()).pathname, requests: [...recent] });
  };
}

/** One admin in a real browser. Returns the ids it created and the last title it saved successfully. */
async function browserAdmin(index, admin) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage(); page.setDefaultTimeout(60_000);
  page.on("dialog", (dialog) => void dialog.accept());
  const inspect = watch(page, index);
  const go = async (path, step) => { await page.goto(`${base}${path}`, { timeout: 180_000, waitUntil: "domcontentloaded" }); await hideDevOverlay(page); await inspect(step); };
  try {
    await browserLogin(page, base, admin); await inspect("login");
    await go("/admin/dashboard", "dashboard");
    await go("/admin/dashboard/blogs", "blog list");
    await go("/admin/dashboard/blogs/new", "new blog");
    await page.locator("[data-blog-block-id]").first().waitFor({ timeout: 120_000 });
    const title = `MU ${run} browser ${index}`;
    await page.getByLabel("Article title").fill(title);
    const save = page.getByRole("button", { name: "Save Draft" });
    await Promise.all([save.click(), save.click(), save.click()]);
    await page.getByText("Draft saved").first().waitFor({ timeout: 60_000 });
    await page.waitForURL(/\/admin\/dashboard\/blogs\/[0-9a-f-]{36}$/, { timeout: 60_000 });
    await inspect("after first save");
    const id = page.url().split("/").pop();
    await page.locator("[data-blog-block-id]").first().waitFor({ timeout: 60_000 });
    // Edit, save, and navigate to another admin screen while the save is still in flight.
    const edited = `${title} v2`;
    await page.getByLabel("Article title").fill(edited);
    const saved = page.waitForResponse((res) => res.url().includes(`/api/admin/blogs/${id}`) && res.request().method() === "PUT", { timeout: 60_000 }).catch(() => null);
    await page.keyboard.press("Control+s");
    await go("/admin/dashboard/posts", "navigate during save");
    const saveResponse = await saved;
    await go("/admin/dashboard/blogs", "blog list after save");
    await page.goBack({ timeout: 120_000 }).catch(() => {}); await inspect("back");
    await page.goForward({ timeout: 120_000 }).catch(() => {}); await inspect("forward");
    await go(`/admin/dashboard/blogs/${id}`, "reopen editor");
    await page.locator("[data-blog-block-id]").first().waitFor({ timeout: 60_000 });
    await inspect("editor reopened");
    // A save whose response the page never received (the author navigated away) may or may not have been applied;
    // either the first or the edited title is correct then, anything else is a lost or foreign update.
    const status = saveResponse?.status() ?? 0;
    return { id, accepted: status === 200 ? [edited] : status ? [title] : [title, edited], saveStatus: status };
  } finally { await context.close().catch(() => {}); }
}

try {
  await assertServerUsesTestDatabase(db, base);
  for (let i = 0; i < Math.max(BROWSER_USERS, API_USERS) + 1; i++) { const admin = await createTempAdmin(db); adminIds.push(admin); }
  for (let i = 0; i < API_USERS; i++) apis.push(await apiLogin(base, adminIds[i]));
  // Warm the dev server's route compilation once so the timing below measures concurrency, not first compilation.
  for (const path of ["/admin/dashboard", "/admin/dashboard/blogs", "/admin/dashboard/blogs/new", "/admin/dashboard/posts"]) await apis[0].get(path, { timeout: 180_000 });
  browser = await chromium.launch({ headless: true });

  const apiCreated = [];
  await check(`A1: ${API_USERS} admins create different drafts at the same time`, async () => {
    const responses = await Promise.all(apis.map((api, i) => call(api, "post", "/api/admin/blogs", article(`MU ${run} api ${i}`, slug(`api-${i}`)), `A1 user ${i}`)));
    responses.forEach((r, i) => { assert.equal(r.status, 201, `user ${i}: ${JSON.stringify(r.body)}`); apiCreated.push(r.body.data); });
    assert.equal(new Set(apiCreated.map((p) => p.id)).size, API_USERS, "distinct records");
  });

  let browserResults = [];
  await check(`B1 + A2/A5: ${BROWSER_USERS} browser admins work while ${API_USERS} API admins update drafts and load admin pages`, async () => {
    const lastTitles = new Map(apiCreated.map((p) => [p.id, p.title]));
    const apiLoop = Promise.all(apis.map(async (api, i) => {
      let current = apiCreated[i];
      for (let round = 0; round < 6; round++) {
        const title = `MU ${run} api ${i} round ${round}`;
        const r = await call(api, "put", `/api/admin/blogs/${current.id}`, { article: article(title, current.slug), expectedVersion: current.draftVersion }, `A2 user ${i}`);
        assert.equal(r.status, 200, `A2 user ${i} round ${round}: ${JSON.stringify(r.body)}`);
        current = r.body.data; lastTitles.set(current.id, title);
        // Page render + session check while other admins write.
        for (const path of ["/admin/dashboard", "/admin/dashboard/blogs", `/admin/dashboard/blogs/${current.id}`]) {
          const page = await withTimeout(api.get(path, { timeout: 60_000 }), 60_000, `A5 ${path}`).catch((error) => { events.hung.push({ label: `A5 user ${i}`, url: path, error: String(error.message) }); return null; });
          if (page) {
            const html = await page.text();
            if (page.status() >= 500 || ERROR_SCREEN.test(html)) events.pageErrorScreens.push({ user: `api ${i}`, route: path, status: page.status() });
          }
        }
        await call(api, "get", "/api/admin/me", undefined, `A5 user ${i}`);
        await call(api, "get", "/api/admin/blogs?status=all", undefined, `A5 user ${i}`);
      }
      apiCreated[i] = current;
    }));
    const settled = await Promise.allSettled([apiLoop, ...Array.from({ length: BROWSER_USERS }, (_, i) => browserAdmin(i, adminIds[i]))]);
    browserResults = settled.slice(1).map((s) => (s.status === "fulfilled" ? s.value : { error: String(s.reason?.message ?? s.reason).split("\n")[0] }));
    if (settled[0].status === "rejected") throw settled[0].reason;
    browserResults.forEach((r, i) => assert.ok(!r.error, `browser admin ${i}: ${r.error}`));
    for (const [id, title] of lastTitles) assert.equal((await row(id)).title, title, `API draft ${id} keeps its author's last save`);
    for (const r of browserResults) {
      const stored = await row(r.id);
      assert.ok(r.accepted.includes(stored.title), `browser draft ${r.id} holds "${stored.title}", expected one of ${JSON.stringify(r.accepted)} (save status ${r.saveStatus})`);
    }
  });

  await check(`A3: ${API_USERS} admins publish different posts at the same time`, async () => {
    const responses = await Promise.all(apis.map((api, i) => call(api, "post", `/api/admin/blogs/${apiCreated[i].id}/publish`, { expectedVersion: apiCreated[i].draftVersion }, `A3 user ${i}`)));
    // A draft without author/category may be refused as incomplete (4xx); it must never be a 5xx or a hang.
    responses.forEach((r, i) => assert.ok(r.status >= 200 && r.status < 500, `user ${i}: ${r.status} ${JSON.stringify(r.body)}`));
    for (let i = 0; i < API_USERS; i++) {
      const stored = await row(apiCreated[i].id);
      if (responses[i].status === 200) assert.equal(stored.status, "published", `post ${i} published`);
      else assert.notEqual(stored.status, "published", `refused post ${i} stays unpublished`);
    }
  });

  await check("A4: same-record concurrent saves: exactly one succeeds, the others get a 409 conflict", async () => {
    const target = await row(apiCreated[0].id);
    const attempts = await Promise.all(apis.map((api, i) => call(api, "put", `/api/admin/blogs/${target.id}`, { article: article(`MU ${run} race ${i}`, target.slug), expectedVersion: target.draft_version }, `A4 user ${i}`)));
    assert.deepEqual(attempts.map((r) => r.status).sort(), [200, ...Array(API_USERS - 1).fill(409)], JSON.stringify(attempts.map((r) => r.status)));
    const winner = attempts.findIndex((r) => r.status === 200);
    const after = await row(target.id);
    assert.equal(after.draft_version, target.draft_version + 1, "one revision written");
    assert.equal(after.title, `MU ${run} race ${winner}`, "the stored draft is the winner's, nothing silently overwritten");
  });

  await check("A6: a database error inside a write transaction returns 500 and releases its connection", async () => {
    await db.unsafe(`create or replace function ${FAIL_FN}() returns trigger language plpgsql as $$ begin if new.title like 'MUFAIL%' then raise exception 'simulated outage' using errcode = 'XX000'; end if; return new; end $$`);
    await db.unsafe(`create trigger ${FAIL_FN} before insert or update on cms_blog_posts for each row execute function ${FAIL_FN}()`);
    triggerInstalled = true;
    // Twice the pool size of failing writes: a connection leaked by a failed transaction would starve the next step.
    const failures = await Promise.all(Array.from({ length: 12 }, (_, i) => call(apis[i % API_USERS], "post", "/api/admin/blogs", article(`MUFAIL ${run} ${i}`, slug(`fail-${i}`)), `A6 fail ${i}`)));
    failures.forEach((r, i) => assert.equal(r.status, 500, `failure ${i}: ${r.status}`));
    events.serverErrors = events.serverErrors.filter((e) => !String(e.label).startsWith("A6 fail"));
    events.ops.failed -= failures.length;
    await db.unsafe(`drop trigger if exists ${FAIL_FN} on cms_blog_posts`); await db.unsafe(`drop function if exists ${FAIL_FN}()`); triggerInstalled = false;
    const after = await Promise.all(apis.map((api, i) => call(api, "get", "/api/admin/blogs?status=all", undefined, `A6 after ${i}`)));
    after.forEach((r) => assert.equal(r.status, 200));
    assert.equal((await db`select count(*)::int n from cms_blog_posts where title like ${`MUFAIL ${run}%`}`)[0].n, 0, "nothing written by failed saves");
  });

  await check("A7: a write + render burst three times the connection pool size completes without hangs or 5xx", async () => {
    const before = events.serverErrors.length + events.hung.length;
    const jobs = Array.from({ length: 15 }, (_, i) => {
      const api = apis[i % API_USERS];
      return i % 3 === 0 ? call(api, "post", "/api/admin/blogs", article(`MU ${run} burst ${i}`, slug(`burst-${i}`)), `A7 ${i}`)
        : i % 3 === 1 ? withTimeout(api.get("/admin/dashboard/blogs"), 45_000, "A7 render").then((r) => r.status()).catch(() => 0)
          : call(api, "get", "/api/admin/blogs?status=all", undefined, `A7 ${i}`);
    });
    const out = await Promise.all(jobs);
    out.forEach((r, i) => assert.ok((typeof r === "number" ? r : r.status) > 0 && (typeof r === "number" ? r : r.status) < 500, `job ${i}: ${JSON.stringify(r)}`));
    assert.equal(events.serverErrors.length + events.hung.length, before);
  });

  await check("A8: country-post creates, blog saves and admin renders at three times the pool size all complete", async () => {
    const [country] = await db`select id from countries order by sort_order, name limit 1`;
    assert.ok(country, "the test database has a country");
    const post = (i) => ({ title: `MU ${run} country post ${i}`, slug: slug(`cp-${i}`), countryId: country.id, shortDescription: "", featuredImage: "", mainContent: "", universityIds: [], sections: [],
      seoTitle: "", seoDescription: "", seoKeywords: "", canonicalUrl: "", socialImage: "", status: "draft", publishedAt: null });
    const jobs = [];
    for (let i = 0; i < 15; i++) {
      const api = apis[i % API_USERS];
      jobs.push(call(api, "post", "/api/admin/posts", post(i), `A8 post ${i}`));
      if (i % 3 === 0) jobs.push(call(api, "post", "/api/admin/blogs", article(`MU ${run} a8 blog ${i}`, slug(`a8-${i}`)), `A8 blog ${i}`));
      if (i % 5 === 0) jobs.push(withTimeout(api.get("/admin/dashboard/posts"), 45_000, "A8 render").then((r) => ({ status: r.status() })).catch(() => ({ status: 0 })));
    }
    const out = await Promise.all(jobs);
    out.forEach((r, i) => assert.ok(r.status >= 200 && r.status < 300, `job ${i}: ${r.status} ${JSON.stringify(r.body ?? "")}`));
    assert.equal((await db`select count(*)::int n from cms_pages where slug like ${`mu-${run}-cp-%`}`)[0].n, 15, "one country post per request");
  });

  await check("D: no duplicate records, no admin error screen, no 5xx or hung request during the run", async () => {
    const dupes = await db`select title, count(*)::int n from cms_blog_posts where slug like ${`mu-${run}%`} or title like ${`MU ${run}%`} group by title having count(*) > 1`;
    assert.deepEqual([...dupes], [], `no duplicated record: ${JSON.stringify(dupes)}`);
    const browserDrafts = await db`select count(*)::int n from cms_blog_posts where title like ${`MU ${run} browser%`}`;
    assert.equal(browserDrafts[0].n, BROWSER_USERS, "one record per browser admin despite repeated clicks and Back/Forward");
    assert.deepEqual(events.pageErrorScreens, [], "no 'This page couldn't load' screen");
    assert.deepEqual(events.serverErrors, [], "no unexpected 5xx");
    assert.deepEqual(events.hung, [], "no hung request");
  });

  await check("D: the server's database connections settle after the run (no leaked or idle-in-transaction connection)", async () => {
    await new Promise((r) => setTimeout(r, 1500));
    const [s] = await db`select count(*) filter (where state like 'idle in transaction%')::int idle_tx, count(*) filter (where state = 'active')::int active
      from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()`;
    assert.equal(s.idle_tx, 0, "no connection left idle in a transaction");
    assert.equal(s.active, 0, "no query still running");
  });
} catch (error) {
  console.log("setup error", String(error?.message ?? error).split("\n")[0]);
  process.exitCode = 1;
} finally {
  sampling = false; await sampler;
  try {
    if (triggerInstalled) { await db.unsafe(`drop trigger if exists ${FAIL_FN} on cms_blog_posts`); await db.unsafe(`drop function if exists ${FAIL_FN}()`); }
    const ids = adminIds.map((a) => a.id);
    if (ids.length) {
      await db`delete from cms_blog_posts where created_by in ${db(ids)}`;
      await db`delete from cms_audit_logs where entity_id in (select id from cms_pages where created_by in ${db(ids)} and slug like ${`mu-${run}-%`})`;
      await db`delete from cms_pages where created_by in ${db(ids)} and slug like ${`mu-${run}-%`}`;
    }
  } catch (error) { console.log("cleanup error", String(error?.message ?? error).split("\n")[0]); process.exitCode = 1; }
  for (const api of apis) await api.dispose().catch(() => {});
  await browser?.close().catch(() => {});
  await removeTempAdmins(db, adminIds.map((a) => a.id)).catch((error) => { console.log("admin cleanup error", error.message); process.exitCode = 1; });
  const [left] = await db`select (select count(*)::int from cms_blog_posts where slug like ${`mu-${run}%`} or title like ${`MU%${run}%`}) posts,
    (select count(*)::int from cms_pages where slug like ${`mu-${run}-%`}) country_posts,
    (select count(*)::int from admin_users where id in ${db(adminIds.length ? adminIds.map((a) => a.id) : [randomUUID()])}) admins`.catch(() => [{ posts: -1, admins: -1 }]);
  await release();
  const peak = samples.reduce((m, s) => ({ total: Math.max(m.total, s.total), active: Math.max(m.active, s.active), idle_tx: Math.max(m.idle_tx, s.idle_tx), lock_waits: Math.max(m.lock_waits, s.lock_waits) }), { total: 0, active: 0, idle_tx: 0, lock_waits: 0 });
  const passed = results.filter((r) => r.result === "PASS").length;
  const failed = results.filter((r) => r.result === "FAIL").length;
  const summary = { run, users: { browser: BROWSER_USERS, api: API_USERS }, passed, failed, operations: events.ops, peakDbConnections: peak, samples: samples.length,
    pageErrorScreens: events.pageErrorScreens, serverErrors: events.serverErrors, hung: events.hung,
    pageErrors: events.pageErrors.slice(0, 20), consoleErrors: events.consoleErrors.slice(0, 20), residual: left, results };
  fs.mkdirSync("work", { recursive: true });
  fs.writeFileSync("work/cms-multiuser-concurrency-results.json", JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ passed, failed, operations: events.ops, peakDbConnections: peak, errorScreens: events.pageErrorScreens.length, serverErrors: events.serverErrors.length, hung: events.hung.length, residual: left }, null, 2));
  if (failed) process.exitCode = 1;
}
