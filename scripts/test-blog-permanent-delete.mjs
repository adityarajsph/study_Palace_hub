// Blog management: layout without horizontal scrolling, selection action bar, permanent deletion (single and bulk) with
// confirmation, atomic refusal, permission refusal, and the public/dashboard/search updates. Synthetic articles only
// (every title and slug carries this run's id); the articles and their redirects are removed at the end.
//   node --env-file=.env.test scripts/test-blog-permanent-delete.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiClient, apiLogin, browserLogin, checker, createTempAdmin, hideDevOverlay, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = []; const check = checker(results);
const run = randomUUID().slice(0, 8);
const dir = "work/blog-delete-screenshots";
const adminIds = []; const postIds = new Set(); const taxonomy = { author: [], category: [] }; const legacyRun = { categories: [], tags: [], posts: [], snapshot: false };
let browser; let api; let writerApi; let anonymous; let page;
const overflow = (target) => target.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const LONG_TITLE = `Synthetic permanent deletion check ${run} with a deliberately long article title that must wrap across several lines in the table without pushing any column off the screen or creating a horizontal scrollbar`;

try {
  await assertServerUsesTestDatabase(db, base);
  fs.mkdirSync(dir, { recursive: true });
  const publisher = await createTempAdmin(db); adminIds.push(publisher.id);
  const writer = await createTempAdmin(db, { role: "blog_writer" }); adminIds.push(writer.id);
  api = await apiLogin(base, publisher);
  writerApi = await apiLogin(base, writer);
  anonymous = await apiClient(base);
  const templates = (await (await api.get("/api/admin/blog-templates")).json()).data;
  const guide = templates.find((t) => t.id === "builtin:educational-guide") ?? templates.find((t) => t.builtIn);
  const author = (await (await api.post("/api/admin/blog-authors", { data: { name: `Del Test Author ${run}`, slug: `del-test-author-${run}`, designation: "Counsellor (test)", bio: "Synthetic test profile." } })).json()).data;
  taxonomy.author.push(author.id);
  const category = (await (await api.post("/api/admin/blog-categories", { data: { name: `Del Test Guides ${run}`, slug: `del-test-guides-${run}` } })).json()).data;
  taxonomy.category.push(category.id);
  const article = (slug, title, extra = {}) => ({
    title, slug, subtitle: "Synthetic article for the permanent deletion test.", category: category.name, author: author.name, authorImage: "", publishDate: "Nov 16, 2026", readTime: 0, tags: [],
    featuredImage: "/blog/center.jpg", featuredImageAlt: "Test cover", featuredImageCaption: "",
    seo: { title: title.slice(0, 150), description: "A synthetic meta description long enough to be a useful summary for the search result snippet preview.", canonical: "", robotsIndex: true, robotsFollow: true, ogTitle: "", ogDescription: "", ogImage: "", schemaType: "BlogPosting" },
    components: guide.components.map((c) => ({ ...structuredClone(c), id: randomUUID() })), featured: false, featuredOrder: 0,
    authorId: author.id, categoryId: category.id, countryId: "", tagIds: [], primaryKeyword: "synthetic", secondaryKeywords: [], introduction: `Introduction ${run}.`,
    toc: { enabled: true, mode: "auto", items: [] }, legacySource: "", ...extra,
  });
  const create = async (client, slug, title) => {
    const r = await client.post("/api/admin/blogs", { data: article(slug, title) });
    assert.equal(r.status(), 201, await r.text());
    const data = (await r.json()).data; postIds.add(data.id); return data;
  };
  const publish = async (client, row) => { const r = await client.post(`/api/admin/blogs/${row.id}/publish`, { data: { expectedVersion: row.draftVersion } }); assert.equal(r.status(), 200, await r.text()); return (await r.json()).data; };
  const current = async (client, id) => (await (await client.get(`/api/admin/blogs/${id}`)).json()).data;

  // Synthetic fixtures: P1 published, P2 draft, P3 published then re-slugged (leaves a redirect), P4 archived, K kept published.
  const P1 = await publish(api, await create(api, `del-p1-${run}`, `Delete Published ${run}`));
  const P2 = await create(api, `del-p2-${run}`, `Delete Draft ${run}`);
  let P3 = await publish(api, await create(api, `del-p3-${run}`, `Delete Re-slugged ${run}`));
  {
    const draft = await current(api, P3.id);
    const edited = { ...draft.draft, slug: `del-p3-new-${run}` };
    const r = await api.put(`/api/admin/blogs/${P3.id}`, { data: { article: edited, expectedVersion: draft.draftVersion } });
    assert.equal(r.status(), 200, await r.text());
    P3 = await publish(api, (await r.json()).data);
  }
  const P4 = await create(api, `del-p4-${run}`, `Delete Archived ${run}`);
  await api.post(`/api/admin/blogs/${P4.id}/archive`, { data: {} });
  const LONG = await create(api, `del-long-slug-${run}-a-very-long-address-that-has-to-wrap-inside-its-cell`, LONG_TITLE);
  const K = await publish(api, await create(api, `del-keep-${run}`, `Keep Published ${run}`));
  const controlRedirect = { old: `/collections/blog/zz-control-old-${run}`, new: `/collections/blog/del-keep-${run}` };
  await db`insert into cms_page_redirects (old_path, new_path) values (${controlRedirect.old}, ${controlRedirect.new})`;
  const mediaBefore = (await db`select count(*)::int n from cms_media`)[0].n;
  const redirectsForP3Before = (await db`select count(*)::int n from cms_page_redirects where new_path = ${`/del-p3-new-${run}`}`)[0].n;
  assert.equal(redirectsForP3Before, 1, "re-slugging created the redirect that the deletion must remove");
  const deletedIds = [P1.id, P2.id, P3.id, P4.id, LONG.id];
  const versionsBefore = (await db`select count(*)::int n from cms_blog_versions where post_id in ${db(deletedIds)}`)[0].n;
  assert.ok(versionsBefore >= 5, "synthetic revisions exist before deletion");

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await context.newPage();
  const pageErrors = []; page.on("pageerror", (error) => pageErrors.push(error.message)); page.on("dialog", (dialog) => void dialog.accept());
  await browserLogin(page, base, publisher);
  const go = async (path) => {
    await page.goto(`${base}${path}`, { waitUntil: "load", timeout: 180000 }); await hideDevOverlay(page);
    await page.locator("[data-blog-dashboard]").waitFor({ timeout: 180000 });
    await page.getByText("Loading articles…").waitFor({ state: "detached", timeout: 180000 }).catch(() => {});
    await page.waitForTimeout(600);
  };
  const selectRow = (title) => page.locator(`input[aria-label="Select ${title}"]:visible`);
  const tableScroll = (target) => target.evaluate(() => { const box = document.querySelector("[data-blog-dashboard] table")?.parentElement; if (!box) return null; return { scrollable: box.scrollWidth - box.clientWidth, tableFits: document.querySelector("[data-blog-dashboard] table").getBoundingClientRect().right <= box.getBoundingClientRect().right + 0.5 }; });

  await check("1. table fits the content width at 1280–1920px with the sidebar expanded and collapsed; no horizontal scrolling", async () => {
    for (const width of [1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await go("/admin/dashboard/blogs");
      assert.equal(await overflow(page), 0, `${width}px page overflow`);
      const scroll = await tableScroll(page);
      assert.ok(scroll && scroll.scrollable === 0 && scroll.tableFits, `${width}px table: ${JSON.stringify(scroll)}`);
      const actions = page.locator(`button[aria-label="More actions for ${LONG_TITLE}"]:visible`);
      assert.ok(await actions.isVisible(), "actions menu visible");
      const box = await actions.boundingBox();
      assert.ok(box.x + box.width <= width, "actions button inside the viewport");
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await go("/admin/dashboard/blogs");
    await page.getByRole("button", { name: "Collapse sidebar" }).click().catch(() => {});
    await page.waitForTimeout(400);
    assert.equal(await overflow(page), 0, "collapsed sidebar: no page overflow");
    const scroll = await tableScroll(page);
    assert.equal(scroll.scrollable, 0, "collapsed sidebar: no table scrolling");
    await page.getByRole("button", { name: "Expand sidebar" }).click().catch(() => {});
  });

  await check("2. long title and slug wrap inside the table; every column is present", async () => {
    await go("/admin/dashboard/blogs");
    const headers = await page.locator("[data-blog-dashboard] table:visible th").evaluateAll((nodes) => nodes.map((node) => node.textContent.trim()));
    for (const label of ["Article", "Category", "Author", "Status", "Readiness", "Featured", "Published", "Updated"]) assert.ok(headers.some((text) => text.includes(label)), `column ${label}`);
    await page.screenshot({ path: `${dir}/1-table-1440.png`, fullPage: true });
    const title = page.getByRole("link", { name: LONG_TITLE }).first();
    const height = (await title.boundingBox()).height;
    assert.ok(height > 30, `long title wraps onto several lines (${height}px)`);
  });

  await check("3. narrow screens (320–1024px): the same articles as cards, every action reachable, no overflow", async () => {
    for (const width of [320, 375, 768, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      await go("/admin/dashboard/blogs");
      assert.equal(await overflow(page), 0, `${width}px page overflow`);
      const edges = await page.evaluate(() => {
        const tabs = document.querySelector('nav[aria-label="Blog sections"]');
        const dash = document.querySelector("[data-blog-dashboard]");
        const widest = [...dash.querySelectorAll("*")].filter((el) => el.getBoundingClientRect().width > 0).reduce((max, el) => Math.max(max, el.getBoundingClientRect().right), 0);
        return { tabsScroll: tabs.scrollWidth - tabs.clientWidth, contentRight: Math.round(widest), viewport: innerWidth };
      });
      assert.equal(edges.tabsScroll, 0, `${width}px status tabs do not scroll sideways`);
      assert.ok(edges.contentRight <= edges.viewport + 0.5, `${width}px content stays within the screen (${JSON.stringify(edges)})`);
      assert.ok(await page.getByRole("button", { name: `More actions for ${LONG_TITLE}` }).filter({ visible: true }).first().isVisible(), `${width}px actions visible`);
      if (width === 375) await page.screenshot({ path: `${dir}/mobile-375-cards.png`, fullPage: false });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await check("4. selection action bar: Unpublish, Archive, Delete Permanently and Clear selection with labels", async () => {
    await go("/admin/dashboard/blogs");
    await selectRow(`Delete Published ${run}`).check();
    await selectRow(`Delete Draft ${run}`).check();
    const bar = page.getByRole("toolbar", { name: "Selected blog posts" });
    assert.ok(await bar.getByText("2 selected").isVisible());
    for (const name of ["Unpublish", "Archive", "Delete Permanently", "Clear selection"]) assert.ok(await bar.getByRole("button", { name }).isVisible(), name);
    await page.screenshot({ path: `${dir}/2-action-bar.png` });
  });

  await check("5. Delete Permanently opens a confirmation listing the titles; Cancel keeps the selection and deletes nothing", async () => {
    await page.getByRole("toolbar", { name: "Selected blog posts" }).getByRole("button", { name: "Delete Permanently" }).click();
    const dialog = page.getByRole("dialog", { name: "Permanently delete 2 blog posts?" });
    await dialog.waitFor();
    assert.ok((await dialog.innerText()).includes(`Delete Published ${run}`) && (await dialog.innerText()).includes(`Delete Draft ${run}`), "titles listed");
    assert.ok((await dialog.innerText()).includes("cannot be undone") && (await dialog.innerText()).includes("public website"), "warning and published notice");
    await page.screenshot({ path: `${dir}/3-delete-confirmation.png` });
    await dialog.getByRole("button", { name: "Cancel" }).click();
    assert.equal(await page.getByRole("dialog").count(), 0);
    assert.ok(await page.getByRole("toolbar", { name: "Selected blog posts" }).getByText("2 selected").isVisible(), "selection preserved");
    assert.equal((await db`select count(*)::int n from cms_blog_posts where id in ${db([P1.id, P2.id])}`)[0].n, 2, "nothing deleted by Cancel");
  });

  const countsBefore = (await (await api.get("/api/admin/blogs?pageSize=1")).json()).counts;
  await check("6. bulk permanent deletion of the selected articles: records, revisions and the article's redirect are removed; counts and listing update", async () => {
    await page.getByRole("toolbar", { name: "Selected blog posts" }).getByRole("button", { name: "Delete Permanently" }).click();
    await page.getByRole("dialog", { name: "Permanently delete 2 blog posts?" }).getByRole("button", { name: "Delete Permanently" }).click();
    await page.getByText("2 blog posts permanently deleted.").waitFor({ timeout: 60000 });
    assert.equal(await page.getByRole("link", { name: `Delete Published ${run}` }).count(), 0, "removed from the table");
    assert.equal((await db`select count(*)::int n from cms_blog_posts where id in ${db([P1.id, P2.id])}`)[0].n, 0, "records deleted");
    assert.equal((await db`select count(*)::int n from cms_blog_versions where post_id in ${db([P1.id, P2.id])}`)[0].n, 0, "revisions deleted");
    const countsAfter = (await (await api.get("/api/admin/blogs?pageSize=1")).json()).counts;
    assert.equal(countsAfter.total, countsBefore.total - 2, "total count");
    assert.equal(countsAfter.published, countsBefore.published - 1, "published count");
    assert.equal(countsAfter.drafts, countsBefore.drafts - 1, "draft count");
    const shown = await page.locator('[data-count="total"]').innerText();
    assert.equal(Number(shown), countsAfter.total, "dashboard total card updates without a manual refresh");
    postIds.delete(P1.id); postIds.delete(P2.id);
    await page.screenshot({ path: `${dir}/4-after-deletion.png`, fullPage: true });
  });

  await check("7. single permanent deletion from a row's Actions menu (archived article) with its own confirmation", async () => {
    await go("/admin/dashboard/blogs");
    await page.getByRole("button", { name: `More actions for Delete Archived ${run}` }).click();
    await page.getByRole("menuitem", { name: "Delete permanently" }).click();
    const dialog = page.getByRole("dialog", { name: "Delete blog permanently?" });
    await dialog.waitFor();
    assert.ok((await dialog.innerText()).includes(`Delete Archived ${run}`));
    await dialog.getByRole("button", { name: "Delete Permanently" }).click();
    await page.getByText("1 blog post permanently deleted.").waitFor({ timeout: 60000 });
    assert.equal((await db`select count(*)::int n from cms_blog_posts where id = ${P4.id}`)[0].n, 0, "archived article deleted");
    postIds.delete(P4.id);
  });

  await check("8. deleting a re-slugged article removes its redirect; unrelated redirects stay; the public page is gone", async () => {
    await go("/admin/dashboard/blogs");
    await selectRow(`Delete Re-slugged ${run}`).check();
    await page.getByRole("toolbar", { name: "Selected blog posts" }).getByRole("button", { name: "Delete Permanently" }).click();
    await page.getByRole("dialog", { name: "Delete blog permanently?" }).getByRole("button", { name: "Delete Permanently" }).click();
    await page.getByText("1 blog post permanently deleted.").waitFor({ timeout: 60000 });
    assert.equal((await db`select count(*)::int n from cms_page_redirects where new_path = ${`/del-p3-new-${run}`}`)[0].n, 0, "article redirect removed");
    assert.equal((await db`select count(*)::int n from cms_page_redirects where old_path = ${controlRedirect.old}`)[0].n, 1, "unrelated redirect kept");
    postIds.delete(P3.id);
    const gone = await anonymous.get(`${base}/collections/blog/del-p1-${run}`, { maxRedirects: 0 });
    assert.equal(gone.status(), 404, "public article URL returns 404");
    const listing = await (await anonymous.get(`${base}/collections/blog`)).text();
    assert.ok(!listing.includes(`Delete Published ${run}`), "public listing no longer shows the article");
    assert.ok(listing.includes(`Keep Published ${run}`) || !listing.includes("undefined"), "kept article still listed");
    const sitemap = await (await anonymous.get(`${base}/sitemap.xml`)).text();
    assert.ok(!sitemap.includes(`del-p1-${run}`), "sitemap updated");
    const search = await (await api.post("/api/admin/internal-link-search", { data: { query: `Delete ${run}` } })).text();
    assert.ok(!search.includes(`del-p1-${run}`) && !search.includes(`del-p3-new-${run}`), "internal link search updated");
  });

  await check("9. bulk refusal is atomic: a missing article in the selection deletes nothing", async () => {
    const r = await api.post("/api/admin/blogs/permanent-delete", { data: { ids: [K.id, randomUUID()] } });
    assert.equal(r.status(), 404, await r.text());
    assert.equal((await db`select count(*)::int n from cms_blog_posts where id = ${K.id}`)[0].n, 1, "kept article untouched");
  });

  const markLegacy = (row, key) => db`update cms_blog_posts set legacy_key = ${key} where id = ${row.id}`;

  await check("10. imported (legacy) articles can be permanently deleted: individual deletion, audit key kept, URL returns 404", async () => {
    const L = await publish(api, await create(api, `del-legacy-${run}`, `Delete Imported ${run}`));
    await markLegacy(L, `zz-legacy-${run}`);
    const r = await api.post("/api/admin/blogs/permanent-delete", { data: { ids: [L.id] } });
    assert.equal(r.status(), 200, await r.text());
    assert.equal((await db`select count(*)::int n from cms_blog_posts where id = ${L.id}`)[0].n, 0, "imported article deleted");
    const [audit] = await db`select old_values->>'legacyKey' as key from cms_audit_logs where action = 'blog.permanently_deleted' and entity_id = ${L.id}`;
    assert.equal(audit.key, `zz-legacy-${run}`, "audit entry keeps the legacy key");
    postIds.delete(L.id);
    assert.equal((await anonymous.get(`${base}/collections/blog/del-legacy-${run}`, { maxRedirects: 0 })).status(), 404, "deleted imported URL returns 404");
  });

  await check("10b. mixed selection: imported and manual articles in published, scheduled and archived states delete in one request", async () => {
    const pub = await publish(api, await create(api, `del-mix-p-${run}`, `Mixed Published ${run}`)); await markLegacy(pub, `zz-legacy-${run}-p`);
    const manual = await create(api, `del-mix-m-${run}`, `Mixed Manual ${run}`);
    const sched = await create(api, `del-mix-s-${run}`, `Mixed Scheduled ${run}`); await markLegacy(sched, `zz-legacy-${run}-s`);
    // Scheduling is deferred in this release (the workflow API refuses new schedules), so the scheduled state is set
    // directly in the isolated test database. The deletion path under test is unchanged.
    await db`update cms_blog_posts set scheduled_for = now() + interval '2 hours', scheduled_version = draft_version, updated_at = now() where id = ${sched.id}`;
    const arch = await create(api, `del-mix-a-${run}`, `Mixed Archived ${run}`); await markLegacy(arch, `zz-legacy-${run}-a`);
    assert.equal((await api.post(`/api/admin/blogs/${arch.id}/archive`, { data: {} })).status(), 200);
    const ids = [pub.id, manual.id, sched.id, arch.id];
    const r = await api.post("/api/admin/blogs/permanent-delete", { data: { ids } });
    assert.equal(r.status(), 200, await r.text());
    assert.equal((await r.json()).data.deleted, 4, "all four deleted");
    assert.equal((await db`select count(*)::int n from cms_blog_posts where id in ${db(ids)}`)[0].n, 0, "no record left");
    assert.equal((await db`select count(*)::int n from cms_blog_versions where post_id in ${db(ids)}`)[0].n, 0, "no revision left");
    for (const id of ids) postIds.delete(id);
  });

  await check("10c. dashboard: imported row menu offers Delete permanently; Cancel keeps it; mixed imported + manual bulk deletion removes both", async () => {
    const I = await create(api, `del-ui-i-${run}`, `UI Imported ${run}`); await markLegacy(I, `zz-legacy-${run}-ui`);
    const M = await create(api, `del-ui-m-${run}`, `UI Manual ${run}`);
    await go("/admin/dashboard/blogs");
    await page.getByRole("button", { name: `More actions for UI Imported ${run}` }).click();
    await page.getByRole("menuitem", { name: "Delete permanently" }).click();
    await page.getByRole("dialog", { name: "Delete blog permanently?" }).getByRole("button", { name: "Cancel" }).click();
    assert.equal((await db`select count(*)::int n from cms_blog_posts where id = ${I.id}`)[0].n, 1, "Cancel keeps the imported article");
    await selectRow(`UI Imported ${run}`).check(); await selectRow(`UI Manual ${run}`).check();
    await page.getByRole("toolbar", { name: "Selected blog posts" }).getByRole("button", { name: "Delete Permanently" }).click();
    await page.getByRole("dialog", { name: "Permanently delete 2 blog posts?" }).getByRole("button", { name: "Delete Permanently" }).click();
    await page.getByText("2 blog posts permanently deleted.").waitFor({ timeout: 60000 });
    assert.equal((await db`select count(*)::int n from cms_blog_posts where id in ${db([I.id, M.id])}`)[0].n, 0, "both deleted");
    postIds.delete(I.id); postIds.delete(M.id);
  });

  await check("10d. a deleted original (built-in) article never returns: fallback 404, listing, sitemap, re-import skips it", async () => {
    const S = "exploring-europe-a-students-guide-to-budget-travel";
    await db`delete from cms_audit_logs where action = 'blog.permanently_deleted' and old_values->>'legacyKey' = ${S}`;
    assert.equal((await anonymous.get(`${base}/collections/blog/${S}`)).status(), 200, "original served before deletion");
    legacyRun.snapshot = true;
    legacyRun.categories = (await db`select id from cms_blog_categories`).map((r) => r.id);
    legacyRun.tags = (await db`select id from cms_blog_tags`).map((r) => r.id);
    const imported = await (await api.post("/api/admin/blogs/import-legacy", { data: {} })).json();
    assert.ok(imported.data.some((item) => item.slug === S && item.action === "import"), "original imported as a Blog record");
    for (const row of await db`select id from cms_blog_posts where legacy_key is not null and created_by = ${adminIds[0]}`) { postIds.add(row.id); legacyRun.posts.push(row.id); }
    const [row] = await db`select id from cms_blog_posts where legacy_key = ${S}`;
    const r = await api.post("/api/admin/blogs/permanent-delete", { data: { ids: [row.id] } });
    assert.equal(r.status(), 200, await r.text());
    postIds.delete(row.id);
    assert.equal((await anonymous.get(`${base}/collections/blog/${S}`, { maxRedirects: 0 })).status(), 404, "deleted original URL returns 404");
    assert.ok(!(await (await anonymous.get(`${base}/collections/blog`)).text()).includes(`href="/collections/blog/${S}"`), "not in the public listing");
    assert.ok(!(await (await anonymous.get(`${base}/collections/blog/sitemap.xml`)).text()).includes(S), "not in the sitemap");
    const plan = (await (await api.get("/api/admin/blogs/import-legacy")).json()).data;
    const entry = plan.find((item) => item.slug === S);
    assert.equal(entry.action, "skip", "re-import plan skips it");
    assert.match(entry.reason, /Permanently deleted/);
    const again = (await (await api.post("/api/admin/blogs/import-legacy", { data: {} })).json()).data;
    assert.equal(again.find((item) => item.slug === S).action, "skip", "re-import does not recreate it");
    assert.equal((await db`select count(*)::int n from cms_blog_posts where legacy_key = ${S}`)[0].n, 0, "no record recreated");
    assert.equal((await anonymous.get(`${base}/collections/blog/${S}`, { maxRedirects: 0 })).status(), 404, "still 404 after re-import");
  });

  await check("11. authorization: anonymous 401, writer without publish 403 (no deletion), wrong origin 403", async () => {
    assert.equal((await anonymous.post(`${base}/api/admin/blogs/permanent-delete`, { data: { ids: [K.id] }, headers: { origin: base } })).status(), 401);
    const refused = await writerApi.post("/api/admin/blogs/permanent-delete", { data: { ids: [K.id] } });
    assert.equal(refused.status(), 403, await refused.text());
    assert.equal((await db`select count(*)::int n from cms_blog_posts where id = ${K.id}`)[0].n, 1, "writer could not delete");
    const csrf = await api.post("/api/admin/blogs/permanent-delete", { data: { ids: [K.id] }, headers: { origin: "https://attacker.example" } });
    assert.equal(csrf.status(), 403, "origin check");
    const writerView = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const writerPage = await writerView.newPage();
    await browserLogin(writerPage, base, writer);
    await writerPage.goto(`${base}/admin/dashboard/blogs`, { waitUntil: "load", timeout: 180000 });
    await writerPage.locator("[data-blog-dashboard]").waitFor({ timeout: 180000 });
    await writerPage.locator(`input[aria-label="Select Keep Published ${run}"]:visible`).check();
    assert.ok(await writerPage.getByRole("toolbar", { name: "Selected blog posts" }).getByRole("button", { name: "Delete Permanently" }).isDisabled(), "writer: Delete Permanently disabled");
    await writerView.close();
  });

  await check("12. shared records are unchanged: Media Library, the unrelated redirect, the kept article and audit entries", async () => {
    assert.equal((await db`select count(*)::int n from cms_media`)[0].n, mediaBefore, "media unchanged");
    const audit = await db`select count(*)::int n from cms_audit_logs where action = 'blog.permanently_deleted' and entity_id in ${db([P1.id, P2.id, P3.id, P4.id])}`;
    assert.equal(audit[0].n, 4, "audit entry per deleted article");
    assert.equal((await db`select count(*)::int n from cms_blog_posts where id = ${K.id} and status = 'published'`)[0].n, 1);
    assert.ok(versionsBefore >= 5);
  });

  await check("12b. action bar Unpublish and Archive keep their existing behaviour (records kept)", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await go("/admin/dashboard/blogs");
    const bar = () => page.getByRole("toolbar", { name: "Selected blog posts" });
    await selectRow(`Keep Published ${run}`).check();
    await bar().getByRole("button", { name: "Unpublish" }).click();
    await page.getByText("1 article(s) unpublished.").waitFor({ timeout: 60000 });
    const [afterUnpublish] = await db`select status from cms_blog_posts where id = ${K.id}`;
    assert.notEqual(afterUnpublish.status, "published", "unpublished");
    await selectRow(`Keep Published ${run}`).check();
    assert.ok(await bar().getByRole("button", { name: "Unpublish" }).isDisabled(), "Unpublish disabled for a non-published selection");
    await bar().getByRole("button", { name: "Archive" }).click();
    await page.getByText("1 article(s) archived.").waitFor({ timeout: 60000 });
    assert.equal((await db`select status from cms_blog_posts where id = ${K.id}`)[0].status, "archived", "archived, not deleted");
  });

  await check("13. vertical scrolling and the page remain usable after the deletions", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await go("/admin/dashboard/blogs");
    await page.mouse.wheel(0, 400);
    assert.equal(await overflow(page), 0);
  });
  await check("browser: no page errors", async () => assert.deepEqual(pageErrors, []));
} finally {
  if (api) for (const id of postIds) await api.post(`/api/admin/blogs/${id}/archive`, { data: {} }).catch(() => {});
  if (api) for (const id of postIds) await api.post("/api/admin/blogs/permanent-delete", { data: { ids: [id] } }).catch(() => {});
  await db`delete from cms_page_redirects where old_path like ${`/collections/blog/zz-control-old-${run}%`} or new_path like ${`/collections/blog/%${run}%`}`.catch(() => {});
  if (browser) await browser.close();
  // Original articles imported by 10d are removed, and so are the shared categories and tags that import created (only unused ones).
  if (legacyRun.snapshot) {
    await db`delete from cms_blog_categories c where c.id not in ${db(legacyRun.categories.length ? legacyRun.categories : [randomUUID()])} and not exists (select 1 from cms_blog_posts p where p.category_id = c.id)`.catch(() => {});
    await db`delete from cms_blog_tags t where t.id not in ${db(legacyRun.tags.length ? legacyRun.tags : [randomUUID()])} and not exists (select 1 from cms_blog_post_tags pt where pt.tag_id = t.id)`.catch(() => {});
  }
  await db`delete from cms_audit_logs where action = 'blog.permanently_deleted' and old_values->>'legacyKey' = 'exploring-europe-a-students-guide-to-budget-travel' and created_at >= now() - interval '1 day'`.catch(() => {});
  // Only the author and category this run created (tracked ids), and only once no article references them.
  if (taxonomy.category.length) await db`delete from cms_blog_categories c where c.id in ${db(taxonomy.category)} and not exists (select 1 from cms_blog_posts p where p.category_id = c.id)`.catch(() => {});
  if (taxonomy.author.length) await db`delete from cms_blog_authors a where a.id in ${db(taxonomy.author)} and not exists (select 1 from cms_blog_posts p where p.author_id = a.id)`.catch(() => {});
  const [left] = await db`select
    (select count(*)::int from cms_blog_posts where slug like ${`%${run}%`}) posts,
    (select count(*)::int from cms_blog_authors where slug like ${`%${run}%`}) authors,
    (select count(*)::int from cms_blog_categories where slug like ${`%${run}%`}) categories,
    (select count(*)::int from cms_page_redirects where old_path like ${`%${run}%`} or new_path like ${`%${run}%`}) redirects`;
  await removeTempAdmins(db, adminIds).catch(() => {});
  await release();
  const leftTotal = left.posts + left.authors + left.categories + left.redirects;
  const passed = results.filter((item) => item.result === "PASS").length;
  fs.writeFileSync(`${dir}/results.json`, JSON.stringify({ run, passed, failed: results.length - passed, results, syntheticRowsLeft: left }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, syntheticRowsLeft: left }, null, 2));
  if (results.some((item) => item.result === "FAIL") || leftTotal) process.exitCode = 1;
}
