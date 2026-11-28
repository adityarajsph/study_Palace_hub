// Blog CMS admin UI browser test (isolated TEST database / test server only).
// Covers the All Blog Posts dashboard (real counts, filters, row actions), the Blog section screens (authors,
// categories, tags, redirects, legacy import dry run), the automatically preloaded design, the simplified editor
// panels (components, SEO, Blog details, schedule, revision history, responsive preview), the public listing,
// article and author pages, and horizontal overflow at 320–1920 px. Saves the 23 review screenshots to
// work/blog-editor-screenshots/. Removes every record it created (also on failure).
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiLogin, browserLogin, checker, createTempAdmin, hideDevOverlay, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = []; const check = checker(results);
// Scheduled publishing is deferred for this release: the schedule check is recorded as DEFERRED, never PASS or FAIL.
const SCHEDULING_ENABLED = process.env.SCHEDULED_PUBLISHING_ENABLED === "true";
const deferredCheck = (name, fn) => SCHEDULING_ENABLED ? check(name, fn) : results.push({ name, result: "DEFERRED", reason: "scheduled publishing deferred for this release" });
const run = randomUUID().slice(0, 8);
const dir = "work/blog-editor-screenshots";
const adminIds = []; const postIds = new Set(); const taxonomy = { author: [], category: [], tag: [] };
const widths = [320, 375, 390, 768, 1024, 1280, 1440, 1920];
let browser; let api;
const shot = (page, name, options = {}) => page.screenshot({ path: `${dir}/${name}.png`, fullPage: true, ...options });
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

try {
  await assertServerUsesTestDatabase(db, base);
  fs.mkdirSync(dir, { recursive: true });
  const admin = await createTempAdmin(db); adminIds.push(admin.id);
  api = await apiLogin(base, admin);
  const mk = async (url, data) => { const r = await api.post(url, { data }); assert.equal(r.status(), 201, await r.text()); return (await r.json()).data; };
  const author = await mk("/api/admin/blog-authors", { name: `UI Test Author ${run}`, slug: `ui-test-author-${run}`, designation: "Counsellor (test)", bio: "Synthetic test profile used by the admin UI test." }); taxonomy.author.push(author.id);
  const category = await mk("/api/admin/blog-categories", { name: `UI Guides ${run}`, slug: `ui-guides-${run}` }); taxonomy.category.push(category.id);
  const tag = await mk("/api/admin/blog-tags", { name: `UI Tag ${run}`, slug: `ui-tag-${run}` }); taxonomy.tag.push(tag.id);
  const templates = (await (await api.get("/api/admin/blog-templates")).json()).data;
  const guide = templates.find((t) => t.id === "builtin:educational-guide") ?? templates.find((t) => t.builtIn);
  const article = (n, overrides = {}) => {
    const components = guide.components.map((c) => ({ ...structuredClone(c), id: randomUUID() }));
    const text = components.find((c) => ["paragraph", "rich-text"].includes(c.type)); if (text) text.content.text = `Synthetic UI article ${n} ${run} body text for the review screenshots.`;
    return { title: `UI Article ${n} ${run}`, slug: `ui-article-${n.toLowerCase()}-${run}`, subtitle: `Synthetic article ${n} for the admin UI test.`, category: "", author: "", authorImage: "", publishDate: "Nov 14, 2026", readTime: 0, tags: [],
      featuredImage: "/blog/center.jpg", featuredImageAlt: "Test cover", featuredImageCaption: "",
      seo: { title: `UI article ${n} ${run}`, description: "A synthetic meta description that is long enough to be a useful summary for the search result snippet preview.", canonical: "", robotsIndex: true, robotsFollow: true, ogTitle: "", ogDescription: "", ogImage: "", schemaType: "BlogPosting" },
      components, featured: false, featuredOrder: 0, authorId: author.id, categoryId: category.id, countryId: "", tagIds: [tag.id], primaryKeyword: "synthetic ui article", secondaryKeywords: [], introduction: `Introduction for UI article ${n}.`,
      toc: { enabled: true, mode: "auto", items: [] }, legacySource: "", ...overrides };
  };
  const A = await mk("/api/admin/blogs", article("A")); postIds.add(A.id);
  const pub = await api.post(`/api/admin/blogs/${A.id}/publish`, { data: { expectedVersion: A.draftVersion } }); assert.equal(pub.status(), 200, await pub.text());
  const B = await mk("/api/admin/blogs", article("B")); postIds.add(B.id);

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage(); page.setDefaultTimeout(30000);
  page.on("dialog", (dialog) => void dialog.accept());
  await browserLogin(page, base, admin);
  const go = async (path) => { await page.goto(`${base}${path}`, { timeout: 180000, waitUntil: "domcontentloaded" }); await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {}); await hideDevOverlay(page); };
  const acceptConfirmation = async (label) => { const dialog = page.getByRole("alertdialog"); await dialog.waitFor(); await dialog.getByRole("button", { name: label, exact: true }).click(); };

  await check("dashboard: summary cards show real counts; filters, row menu, archive and restore work", async () => {
    await go("/admin/dashboard/blogs");
    await page.getByRole("link", { name: `UI Article A ${run}`, exact: true }).waitFor();
    const apiCounts = (await (await api.get("/api/admin/blogs?pageSize=1")).json()).counts;
    for (const key of ["total", "published", "drafts", "archived"]) assert.equal(await page.locator(`[data-count="${key}"]`).innerText(), String(apiCounts[key]), key);
    await page.getByLabel("Category filter").selectOption(category.id);
    await page.getByRole("link", { name: `UI Article B ${run}`, exact: true }).waitFor();
    await page.locator("[data-blog-dashboard] tbody tr", { hasText: "Loading" }).waitFor({ state: "detached" });
    assert.equal(await page.locator("[data-blog-dashboard] tbody tr").count(), 2, "category filter shows the two synthetic articles");
    await shot(page, "01-blog-management-dashboard");
    await page.getByRole("button", { name: `More actions for UI Article B ${run}` }).click();
    await page.getByRole("menuitem", { name: "Archive" }).click();
    await acceptConfirmation("Archive article");
    await page.getByText(`UI Article B ${run}: archive done.`).waitFor();
    assert.equal((await db`select status from cms_blog_posts where id=${B.id}`)[0].status, "archived");
    await page.getByRole("button", { name: `More actions for UI Article B ${run}` }).click();
    await page.getByRole("menuitem", { name: "Restore as draft" }).click();
    await page.getByText(`UI Article B ${run}: restore done.`).waitFor();
    assert.equal((await db`select status from cms_blog_posts where id=${B.id}`)[0].status, "draft");
    await page.getByRole("button", { name: "Clear filters" }).click();
  });

  await check("Blog section screens: every tab loads real data (authors, categories, tags, redirects, legacy import dry run)", async () => {
    await go("/admin/dashboard/blogs?status=published");
    assert.equal(await page.getByRole("navigation", { name: "Blog sections" }).getByRole("link", { name: "Published" }).getAttribute("aria-current"), "page");
    await page.getByRole("link", { name: `UI Article A ${run}`, exact: true }).waitFor();
    await go("/admin/dashboard/blogs/authors");
    const row = page.locator("tr", { hasText: author.name }); await row.waitFor();
    assert.match(await row.innerText(), /\t2\t/, "usage counts the two articles");
    await go("/admin/dashboard/blogs/tags");
    await page.getByRole("button", { name: "Add tag" }).click();
    await page.getByLabel("Name").fill(`UI Created Tag ${run}`);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByText("The tag was saved.").waitFor();
    await page.getByRole("status").filter({ hasText: "Blog tag saved successfully." }).waitFor();
    await shot(page, "24-success-toast");
    const [created] = await db`select id from cms_blog_tags where slug=${`ui-created-tag-${run}`}`; assert.ok(created); taxonomy.tag.push(created.id);
    await page.getByRole("button", { name: "Add tag" }).click();
    const invalidName = "N".repeat(121);
    await page.getByLabel("Name").fill(invalidName);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByText("Please correct 1 highlighted field.").first().waitFor();
    assert.equal(await page.getByLabel("Name").getAttribute("aria-invalid"), "true", "invalid authoring fields are highlighted accessibly");
    const validationAlerts = page.getByRole("alert").filter({ hasText: "Please correct 1 highlighted field." });
    await validationAlerts.first().waitFor();
    assert.equal(await validationAlerts.count(), 2, "the inline validation message and its accessible toast are both announced");
    await shot(page, "25-inline-validation-error-toast");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("row", { name: new RegExp(`UI Created Tag ${run}`) }).getByRole("button", { name: "Delete" }).click();
    const deleteConfirmation = page.getByRole("alertdialog", { name: "Delete tag?" });
    await deleteConfirmation.waitFor();
    await deleteConfirmation.getByRole("button", { name: "Delete permanently", exact: true }).click();
    await page.getByText("The tag was deleted.").waitFor();
    await go("/admin/dashboard/blogs/categories"); await page.locator("tr", { hasText: category.name }).waitFor();
    await go("/admin/dashboard/blogs/redirects"); await page.getByRole("button", { name: "Add 301 redirect" }).waitFor();
    await go("/admin/dashboard/blogs/import"); await page.getByText("Dry run — nothing has been imported yet.").waitFor();
    await page.locator("[data-blog-import] tbody tr").first().waitFor();
  });

  await check("new article: approved design loads automatically without template selection", async () => {
    await go("/admin/dashboard/blogs/new");
    assert.equal(await page.getByLabel("Article title").inputValue(), "");
    assert.ok(await page.locator("[data-blog-block-id]").count() >= 5, "professional components are preloaded");
    await page.getByRole("button", { name: "Blog details", exact: true }).click();
    const authorUrl = await page.getByRole("link", { name: "+ Add Author" }).getAttribute("href");
    assert.equal(authorUrl, "/admin/dashboard/blogs/authors", "Add Author opens the existing author manager");
    const authorSelect = page.getByLabel("authorId");
    await page.waitForFunction((name) => [...document.querySelectorAll('select[aria-label="authorId"] option')].some((option) => option.textContent?.includes(name)), author.name);
    const authorOptions = await authorSelect.locator("option").allTextContents();
    assert.ok(authorOptions.some((option) => option.includes(author.name)), "the existing author profile is available in the selector");
    await shot(page, "26-author-profile-dropdown");
    await page.getByRole("button", { name: "Search preview (SEO)", exact: true }).click();
    await page.locator("[data-blog-seo-panel]").waitFor();
    await shot(page, "02-blog-creation-interface");
  });

  await check("simplified editor: Blog details, SEO, selected component settings and responsive preview controls", async () => {
    await go(`/admin/dashboard/blogs/${A.id}`);
    await page.getByRole("button", { name: "Blog details", exact: true }).waitFor();
    await shot(page, "03-complete-visual-editor");
    const preview = page.getByRole("region", { name: "Full page preview" });
    const before = await preview.boundingBox();
    await page.getByRole("button", { name: "Search preview (SEO)", exact: true }).click();
    const snippet = page.locator("[data-blog-seo-panel] section[aria-label='Search preview']");
    assert.match(await snippet.innerText(), new RegExp(`UI article A ${run}`));
    await snippet.screenshot({ path: `${dir}/12-seo-snippet-preview.png` });
    const after = await preview.boundingBox();
    assert.ok(before && after && after.width > 400, "SEO settings do not squeeze the central preview");
    await page.getByRole("button", { name: "Blog details", exact: true }).click();
    await page.getByLabel("Author (name shown on the article)", { exact: true }).waitFor();
    await page.getByLabel("Author (name shown on the article)", { exact: true }).fill(author.name);
    await shot(page, "14-page-settings");
    const firstComponent = page.locator('ol[aria-label="Page components"] li[data-component-name]').first();
    const selectComponent = firstComponent.getByRole("button").first();
    await selectComponent.click();
    assert.equal(await selectComponent.getAttribute("aria-pressed"), "true", "selecting the list row opens that component's settings");
    assert.equal(await page.locator('aside[aria-label="Settings"]').getByText("Select a component in the list or in the preview to edit it.", { exact: true }).count(), 0);
    await page.getByRole("button", { name: "Public view", exact: true }).click();
    for (const [label, screenshotName] of [["Desktop preview", "16-desktop-preview"], ["Tablet preview", "17-tablet-preview"], ["Mobile preview", "18-mobile-preview"]]) {
      const previewSize = page.getByRole("button", { name: label });
      await previewSize.click();
      assert.equal(await previewSize.getAttribute("aria-pressed"), "true");
      await shot(page, screenshotName);
    }
    await page.getByRole("button", { name: "Fit", exact: true }).click();
  });

  await deferredCheck("schedule from the Publish tab (exact revision), revision history listed, cancel schedule", async () => {
    await go(`/admin/dashboard/blogs/${B.id}?panel=publish`);
    const panel = page.locator("[data-blog-publish-panel]"); await panel.waitFor();
    const future = new Date(Date.now() + 3 * 24 * 3600 * 1000); const local = `${future.toISOString().slice(0, 10)}T10:30`;
    await panel.getByLabel("Publication date and time").fill(local);
    await panel.getByLabel("Timezone").selectOption("UTC");
    await panel.getByRole("button", { name: "Schedule this revision" }).click();
    await panel.getByText("Scheduled", { exact: true }).first().waitFor();
    const [row] = await db`select scheduled_for, scheduled_version, draft_version, status from cms_blog_posts where id=${B.id}`;
    assert.equal(row.scheduled_for.toISOString(), `${local}:00.000Z`); assert.equal(row.scheduled_version, row.draft_version); assert.notEqual(row.status, "published");
    await panel.locator("section[aria-label='Scheduled publishing']").scrollIntoViewIfNeeded();
    await shot(page, "19-scheduled-publishing-interface");
    await panel.locator("section[aria-label='Revision history']").scrollIntoViewIfNeeded();
    assert.ok(await panel.locator("section[aria-label='Revision history'] li").count() >= 1);
    await panel.locator("section[aria-label='Revision history']").screenshot({ path: `${dir}/20-revision-history.png` });
    await panel.getByRole("button", { name: "Cancel schedule" }).first().click();
    await panel.getByText("Schedule cancelled").first().waitFor();
    assert.equal((await db`select scheduled_for from cms_blog_posts where id=${B.id}`)[0].scheduled_for, null);
  });

  await check("public listing, published article and author profile render the CMS article", async () => {
    const pub = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await pub.goto(`${base}/collections/blog`, { timeout: 180000 }); await hideDevOverlay(pub);
    assert.ok((await pub.locator("body").innerText()).includes(`UI Article A ${run}`), "listing shows the published article");
    assert.ok(!(await pub.locator("body").innerText()).includes(`UI Article B ${run}`), "draft not listed");
    await shot(pub, "21-public-blog-listing");
    await pub.goto(`${base}/collections/blog/${A.slug}`, { timeout: 180000 }); await hideDevOverlay(pub);
    await pub.getByRole("heading", { name: `UI Article A ${run}` }).first().waitFor();
    await shot(pub, "22-full-published-article");
    await pub.goto(`${base}/collections/blog/author/${author.slug}`, { timeout: 180000 }); await hideDevOverlay(pub);
    assert.equal((await pub.locator("#author-name").innerText()).trim(), author.name);
    assert.ok((await pub.locator("body").innerText()).includes(`UI Article A ${run}`));
    await shot(pub, "23-public-author-profile");
    await pub.close();
  });

  await check(`no horizontal overflow at ${widths.join(", ")} px (dashboard, editor, public article)`, async () => {
    const problems = [];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ["/admin/dashboard/blogs", `/admin/dashboard/blogs/${A.id}`, `/collections/blog/${A.slug}`]) {
        await go(path); await page.waitForTimeout(300);
        const extra = await overflow(page); if (extra > 1) problems.push(`${width}px ${path}: +${extra}px`);
      }
    }
    assert.deepEqual(problems, []);
  });
} finally {
  try {
    if (postIds.size) {
      const ids = [...postIds];
      for (const id of ids) await api?.post(`/api/admin/blogs/${id}/unpublish`, { data: {} }).catch(() => {});
      await db`delete from cms_page_redirects where created_by in ${db(adminIds)}`;
      await db`delete from cms_blog_posts where id in ${db(ids)}`;
    }
    await db`delete from cms_blog_posts where created_by in ${db(adminIds)}`;
    for (const [table, ids] of [["cms_blog_tags", taxonomy.tag], ["cms_blog_categories", taxonomy.category], ["cms_blog_authors", taxonomy.author]]) if (ids.length) await db`delete from ${db(table)} where id in ${db(ids)}`;
    await db`delete from cms_blog_tags where slug = ${`ui-created-tag-${run}`}`;
  } catch (error) { console.log("cleanup error", error.message); }
  await browser?.close().catch(() => {});
  await api?.dispose().catch(() => {});
  await removeTempAdmins(db, adminIds);
  const [left] = await db`select (select count(*)::int from cms_blog_posts where slug like ${`%${run}`}) posts, (select count(*)::int from cms_blog_authors where slug like ${`%${run}`}) authors, (select count(*)::int from cms_blog_tags where slug like ${`%${run}`}) tags, (select count(*)::int from cms_blog_categories where slug like ${`%${run}`}) categories`;
  await release();
  const passed = results.filter((r) => r.result === "PASS").length;
  const failed = results.filter((r) => r.result === "FAIL").length;
  const deferred = results.filter((r) => r.result === "DEFERRED").length;
  fs.writeFileSync("work/blog-admin-ui-test-results.json", JSON.stringify({ run, passed, failed, deferred, results, left }, null, 2));
  console.log(JSON.stringify({ passed, failed, deferred, left }, null, 2));
  if (results.some((r) => r.result === "FAIL") || Object.values(left).some(Boolean)) process.exitCode = 1;
}
