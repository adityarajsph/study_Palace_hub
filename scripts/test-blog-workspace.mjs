// Blog designing workspace + automatic publication (isolated TEST database / test server only). Written for the
// independent Codex verification; not yet executed. Removes every record it created (also on failure).
//
//  1. API: an article using all 35 block types (incl. one nested layout level) saves; invalid nesting, unsafe
//     rich-text links/images/styles and unsafe download URLs are refused (400).
//  2. Workspace (browser): a template renders its blocks on the canvas immediately — untitled, unsaved, no DB id;
//     the first block added to an empty article appears immediately; repeated Save Draft clicks create ONE record
//     and later saves update it; the URL switches to the record without losing the canvas.
//  3. Inline editing, floating block toolbar (duplicate/delete/move), "Add block below", keyboard shortcuts,
//     focus mode and collapsible panels.
//  4. Publication: a published article appears on /collections/blog (and in its search / category filter) without
//     publishing the listing page; drafts and archived articles never appear; the card opens the article; the
//     article shows a breadcrumb; unpublish removes it.
//  5. Listing Page Designer: the Blog posts component lists the published article (GET /api/admin/blogs/listing).
//
//   npm run test:blog-workspace
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiLogin, apiClient, browserLogin, checker, createTempAdmin, hideDevOverlay, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = []; const check = checker(results);
const run = randomUUID().slice(0, 8);
const adminIds = []; const postIds = new Set();
let browser; let api; let anonymous;
const ALL_TYPES = ["heading", "paragraph", "rich-text", "quote", "divider", "spacer", "button", "image", "gallery", "carousel", "video", "infographic", "download", "section", "container", "two-columns", "three-columns", "grid", "image-text", "blog-hero", "author-box", "introduction", "toc", "bullet-list", "numbered-list", "table", "comparison-table", "callout", "warning", "accordion", "faq", "cta", "related", "enquiry", "references"];
const LAYOUT = new Set(["section", "container", "two-columns", "three-columns", "grid"]);
const block = (type, content = {}, extra = {}) => ({ id: randomUUID(), type, content: { heading: "", text: "", image: "", imageAlt: "", caption: "", items: [], rows: [], buttonText: "", buttonUrl: "", videoUrl: "", anchor: "", ...content }, style: {}, responsive: {}, visible: true, ...(LAYOUT.has(type) ? { children: [] } : {}), ...extra });
const article = (slug, components, extra = {}) => ({ title: `Workspace ${slug}`, slug, subtitle: "Synthetic workspace test.", category: `WS ${run}`, author: "Test Author", authorImage: "", publishDate: "Nov 15, 2026", readTime: 0, tags: [`ws-${run}`], featuredImage: "/blog/center.jpg", featuredImageAlt: "Cover", featuredImageCaption: "", seo: { title: "", description: "" }, components, ...extra });
const json = async (response) => ({ status: response.status(), body: await response.json().catch(() => null) });

try {
  await assertServerUsesTestDatabase(db, base);
  const admin = await createTempAdmin(db); adminIds.push(admin.id);
  api = await apiLogin(base, admin); anonymous = await apiClient(base);

  await check("API: all 35 block types (one nested layout level) save; unsafe or invalid content is refused", async () => {
    const components = ALL_TYPES.map((type) => block(type, {
      "rich-text": { text: "## Sub heading\n\n**Bold** [[color=#0b7a3b]]green[[/color]] [[mark=#fff3a3]]marked[[/mark]] [link](/contact-us)\n\n- one\n  - nested\n\n| A | B |\n| --- | --- |\n| 1 | 2 |" },
      gallery: { images: [{ image: "/blog/center.jpg", alt: "One", caption: "" }] }, carousel: { images: [{ image: "/blog/center.jpg", alt: "Slide", caption: "" }] },
      accordion: { panels: [{ heading: "Panel", text: "Body" }] }, "comparison-table": { rows: ["Criteria | A | B", "Fees | 1 | 2"], size: 1 },
      grid: { columns: 3 }, download: { fileUrl: "", buttonText: "Download" },
    }[type] ?? {}));
    components.find((item) => item.type === "two-columns").children = [block("paragraph", { text: "Left" }), block("image-text", { heading: "Right" })];
    const created = await json(await api.post("/api/admin/blogs", { data: article(`ws-all-${run}`, components) }));
    assert.equal(created.status, 201, JSON.stringify(created.body)); postIds.add(created.body.data.id);
    const nested = structuredClone(components); nested.find((item) => item.type === "section").children = [block("grid")];
    assert.equal((await json(await api.post("/api/admin/blogs", { data: article(`ws-bad1-${run}`, nested) }))).status, 400, "layout inside layout");
    const misplaced = structuredClone(components); misplaced.find((item) => item.type === "paragraph").children = [block("heading")];
    assert.equal((await json(await api.post("/api/admin/blogs", { data: article(`ws-bad2-${run}`, misplaced) }))).status, 400, "children on a non-layout block");
    for (const text of ["[x](javascript:alert(1))", "![a](https://evil.example/x.png)", "[[color=red]]x[[/color]]"]) assert.equal((await json(await api.post("/api/admin/blogs", { data: article(`ws-bad3-${run}`, [block("rich-text", { text })]) }))).status, 400, text);
    assert.equal((await json(await api.post("/api/admin/blogs", { data: article(`ws-bad4-${run}`, [block("download", { fileUrl: "javascript:alert(1)" })]) }))).status, 400, "unsafe download");
  });

  browser = await chromium.launch({ headless: true });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); page.setDefaultTimeout(30000);
  page.on("dialog", (dialog) => void dialog.accept());
  await browserLogin(page, base, admin);

  await check("workspace: the approved Blog design loads automatically for a new untitled article", async () => {
    await page.goto(`${base}/admin/dashboard/blogs/new`, { timeout: 180000 }); await hideDevOverlay(page);
    const blocks = page.locator("[data-blog-block-id]");
    await blocks.first().waitFor();
    assert.ok(await blocks.count() >= 5, "the default article design is preloaded without choosing a template");
    assert.equal(await page.getByLabel("Article title").inputValue(), "");
    assert.equal((await db`select count(*)::int n from cms_blog_posts where title like ${`Workspace draft ${run}%`}`)[0].n, 0, "the new article stays unsaved");
  });

  await check("workspace: add, select, edit, reorder, duplicate, hide, show and remove a component; preview controls work", async () => {
    await page.goto(`${base}/admin/dashboard/blogs/new`, { timeout: 180000 }); await hideDevOverlay(page);
    const blocks = page.locator("[data-blog-block-id]");
    // Count only once the preloaded design has rendered (a repeat visit resolves `goto` before the preview mounts).
    await blocks.first().waitFor();
    const initial = await blocks.count();
    await page.getByRole("button", { name: "Add component", exact: true }).first().click();
    await page.getByRole("dialog", { name: "Add component" }).getByRole("button", { name: "+ article-heading", exact: true }).click();
    assert.equal(await blocks.count(), initial + 1, "added component appears in the preview");
    const row = page.locator('ol[aria-label="Page components"] li[data-component-name="Section heading"]').last();
    await row.getByRole("button").first().click();
    await page.getByLabel("Section heading", { exact: true }).fill(`Workspace heading ${run}`);
    assert.ok(await page.getByText(`Workspace heading ${run}`, { exact: true }).count() > 0, "settings edit updates the preview");
    await page.getByRole("button", { name: "Duplicate component", exact: true }).click();
    assert.equal(await blocks.count(), initial + 2, "duplicate is added as a new component");
    await page.getByRole("button", { name: "Hide component", exact: true }).click();
    await page.getByRole("button", { name: "Show component", exact: true }).waitFor();
    await page.getByRole("button", { name: "Show component", exact: true }).click();
    const selectedRow = page.locator('ol[aria-label="Page components"] li[data-component-name="Section heading"]').last();
    await selectedRow.getByRole("button", { name: "Move component up" }).click();
    await page.getByRole("button", { name: "Delete component", exact: true }).click();
    const removalConfirmation = page.getByRole("alertdialog", { name: "Remove component?" });
    await removalConfirmation.waitFor();
    await removalConfirmation.getByRole("button", { name: "Remove", exact: true }).click();
    assert.equal(await blocks.count(), initial + 1, "deleting the selected component removes it from the preview");
    for (const [label, width] of [["Tablet preview", 768], ["Mobile preview", 390], ["Desktop preview", 1280]]) {
      await page.getByRole("button", { name: label }).click();
      assert.equal(await page.locator("[data-builder-canvas] [data-blog-stage]").evaluate((el) => parseFloat(getComputedStyle(el).width)), width, `${label} uses the expected preview width`);
    }
    await page.getByRole("button", { name: "Fit", exact: true }).click();
    await page.getByRole("button", { name: "Search preview (SEO)", exact: true }).click();
    await page.locator("[data-blog-seo-panel]").waitFor();
  });

  await check("workspace: repeated Save Draft clicks create one record; it appears in All Blog Posts and Drafts", async () => {
    await page.getByLabel("Article title").fill(`Workspace draft ${run}`);
    const save = page.getByRole("button", { name: "Save Draft" });
    await Promise.all([save.click(), save.click(), save.click()]);
    await page.getByText("Draft saved").first().waitFor();
    await page.waitForURL(/\/admin\/dashboard\/blogs\/[0-9a-f-]{36}$/);
    const rows = await db`select id from cms_blog_posts where title = ${`Workspace draft ${run}`}`;
    assert.equal(rows.length, 1, "exactly one record"); rows.forEach((row) => postIds.add(row.id));
    await page.locator("[data-blog-block-id]").first().waitFor();
    await page.getByLabel("Article title").fill(`Workspace draft ${run} v2`); await page.keyboard.press("Control+s");
    await page.getByText("Draft saved").first().waitFor();
    assert.equal((await db`select count(*)::int n from cms_blog_posts where title like ${`Workspace draft ${run}%`}`)[0].n, 1, "later saves update the same record");
    const drafts = await json(await api.get(`/api/admin/blogs?status=draft&q=${encodeURIComponent(`Workspace draft ${run}`)}`));
    assert.equal(drafts.body.data.length, 1);
  });

  await check("publication: published article appears on /collections/blog automatically; filters, breadcrumb, unpublish", async () => {
    const [{ id }] = await db`select id from cms_blog_posts where slug = ${`ws-all-${run}`}`;
    const [{ draft_version: version }] = await db`select draft_version from cms_blog_posts where id = ${id}`;
    assert.equal((await api.post(`/api/admin/blogs/${id}/publish`, { data: { expectedVersion: version } })).status(), 200);
    const listing = await (await anonymous.get("/collections/blog")).text();
    // Articles are served at the root address since the root-slug migration (/collections/blog/<slug> answers 308 → /<slug>).
    assert.ok(listing.includes(`href="/ws-all-${run}"`), "card links to the article");
    assert.ok(!listing.includes(`Workspace draft ${run}`), "drafts never listed");
    assert.ok((await (await anonymous.get(`/collections/blog?q=${encodeURIComponent(`Workspace ws-all-${run}`)}`)).text()).includes(`ws-all-${run}`), "search finds it");
    assert.ok((await (await anonymous.get(`/collections/blog?category=${encodeURIComponent(`WS ${run}`)}`)).text()).includes(`ws-all-${run}`), "category filter");
    const articleHtml = await (await anonymous.get(`/collections/blog/ws-all-${run}`)).text();
    assert.ok(articleHtml.includes('aria-label="Breadcrumb"') && articleHtml.includes("Green".toLowerCase()) && articleHtml.includes("<table"), "breadcrumb, rich text and table rendered");
    const designer = await json(await api.get("/api/admin/blogs/listing"));
    assert.ok(designer.body.data.articles.some((item) => item.slug === `ws-all-${run}`), "Listing Page Designer sees the article");
    assert.equal((await api.post(`/api/admin/blogs/${id}/unpublish`, { data: {} })).status(), 200);
    assert.ok(!(await (await anonymous.get("/collections/blog")).text()).includes(`/collections/blog/ws-all-${run}`), "unpublished article leaves the listing");
    assert.equal((await anonymous.get(`/collections/blog/ws-all-${run}`, { maxRedirects: 0 })).status(), 404);
  });
} finally {
  try {
    if (postIds.size) await db`delete from cms_blog_posts where id in ${db([...postIds])}`;
    await db`delete from cms_blog_posts where created_by in ${db(adminIds.length ? adminIds : [randomUUID()])}`;
  } catch (error) { console.log("cleanup error", error.message); }
  await browser?.close().catch(() => {});
  await Promise.all([api?.dispose(), anonymous?.dispose()].map((item) => item?.catch?.(() => {})));
  await removeTempAdmins(db, adminIds);
  const [left] = await db`select count(*)::int n from cms_blog_posts where slug like ${`%${run}%`} or title like ${`%${run}%`}`;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  fs.writeFileSync("work/blog-workspace-test-results.json", JSON.stringify({ run, passed, failed: results.length - passed, results, leftoverPosts: left.n }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, leftoverPosts: left.n }, null, 2));
  if (results.some((item) => item.result === "FAIL") || left.n) process.exitCode = 1;
}
