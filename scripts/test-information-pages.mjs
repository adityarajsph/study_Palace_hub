// Privacy Policy, Refund Policy and Social Awareness (Website pages › Legal & Information),
// end-to-end on the isolated test server/database:
//  - unpublished: each route returns 200 with a neutral "being prepared" notice, noindex, and no
//    placeholder or invented policy text; the footer links point to the three routes
//  - admin: sidebar group, editor with the placeholder draft, rich text editing, Save Draft
//    (public page unchanged)
//  - publishing is refused while "[TO BE PROVIDED: …]" placeholders remain
//  - publishing approved (test) content renders headings, rich text, links and lists in order;
//    unsafe rich content (javascript: links, unknown blocks) is refused; unpublish restores the notice
// Uses one temporary admin; removes the __page-<key> documents it created.
//   npm run test:information-pages
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiLogin, browserLogin, checker, createTempAdmin, hideDevOverlay, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = [];
const check = checker(results);
const tag = randomUUID().slice(0, 6);
const PAGES = [["privacy-policy", "/privacy-policy", "Privacy Policy"], ["refund-policy", "/refund-policy", "Refund Policy"], ["social-awareness", "/social-awareness", "Social Awareness"]];
const SLUGS = PAGES.map(([key]) => `__page-${key}`);
const adminIds = [];
let browser;
const doc = (...content) => ({ type: "doc", content });
const paragraph = (...content) => ({ type: "paragraph", content });
const text = (value, marks) => ({ type: "text", text: value, ...(marks ? { marks } : {}) });

try {
  await assertServerUsesTestDatabase(db, base);
  assert.equal((await db`select count(*)::int n from cms_pages where slug in ${db(SLUGS)}`)[0].n, 0, "information page documents already exist in the test database");
  const admin = await createTempAdmin(db); adminIds.push(admin.id);
  browser = await chromium.launch({ headless: true });
  const visitor = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const openPublic = async (path) => { const response = await visitor.goto(`${base}${path}`, { waitUntil: "load", timeout: 180_000 }); await hideDevOverlay(visitor); return response; };

  await check("unpublished: 200, neutral 'being prepared' notice, noindex, no placeholder text, link to Contact Us", async () => {
    for (const [, path, title] of PAGES) {
      const response = await openPublic(path);
      assert.equal(response.status(), 200, path);
      await visitor.locator("[data-information-pending]").waitFor();
      assert.match(await visitor.locator("main").innerText(), new RegExp(title));
      assert.ok(!(await visitor.content()).includes("TO BE PROVIDED"), `${path}: no placeholders`);
      assert.match(await visitor.locator('meta[name="robots"]').getAttribute("content"), /noindex/);
      assert.equal(await visitor.locator("[data-information-pending] a").getAttribute("href"), "/contact-us");
      assert.equal(await visitor.locator("header").count(), 1); assert.equal(await visitor.locator("footer").count(), 1);
    }
  });

  await check("footer: Privacy Policy, Refund Policy and Social Awareness link to their pages", async () => {
    await openPublic("/");
    for (const [, path, title] of PAGES) assert.equal(await visitor.locator("footer").getByRole("link", { name: title, exact: true }).getAttribute("href"), path);
  });

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  await browserLogin(page, base, admin);
  const api = await apiLogin(base, admin);
  const pageApi = (key) => `/api/admin/site-pages/${key}`;

  await check("admin: Website pages › Legal & Information lists the three pages and opens the editor with the placeholder draft", async () => {
    const outerNav = page.getByRole("navigation", { name: "Admin navigation" });
    await outerNav.getByRole("button", { name: "Website Pages" }).click();
    const nav = page.locator("#website-pages-list");
    await nav.getByRole("button", { name: "Legal & Information" }).click();
    for (const [key, , title] of PAGES) assert.equal(await nav.getByRole("link", { name: title, exact: true }).getAttribute("href"), `/admin/dashboard/pages/${key}`);
    await nav.getByRole("link", { name: "Privacy Policy", exact: true }).click();
    await page.getByTestId("component-counts").waitFor({ timeout: 180_000 });
    await hideDevOverlay(page);
    assert.match(await page.locator("body").innerText(), /TO BE PROVIDED/, "placeholders are visible to the editor");
    assert.equal(await page.locator('li[data-component-type="policy-content"]').count(), 1);
  });

  await check("rich text editing + Save Draft: stored as a draft, the public page still shows the notice", async () => {
    const row = page.locator('li[data-component-type="policy-content"]').first();
    await row.locator("button").first().click();
    const editor = page.getByTestId("component-settings").locator(".ProseMirror").first();
    await editor.waitFor({ timeout: 60_000 });
    await editor.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type(`Draft wording ${tag}`);
    await page.getByRole("button", { name: "Save Draft", exact: true }).click();
    const started = Date.now();
    let saved;
    do { [saved] = await db`select p.status, v.snapshot::text as snapshot from cms_pages p join cms_page_versions v on v.page_id = p.id where p.slug = '__page-privacy-policy' order by v.version_number desc limit 1`; if (saved?.snapshot.includes(tag)) break; await new Promise((resolve) => setTimeout(resolve, 400)); } while (Date.now() - started < 30_000);
    assert.ok(saved?.snapshot.includes(`Draft wording ${tag}`), "rich text saved");
    assert.equal(saved.status, "draft");
    await openPublic("/privacy-policy");
    await visitor.locator("[data-information-pending]").waitFor();
    assert.ok(!(await visitor.content()).includes(tag));
  });

  await check("publishing is refused while placeholders remain (400, nothing published)", async () => {
    for (const [key] of PAGES) {
      const current = await (await api.get(pageApi(key))).json();
      const sections = current.data.saved?.sections ?? null;
      const draft = sections ?? [
        { id: randomUUID(), type: "page-banner", visible: true, data: { title: "x", subtitle: "", backgroundImage: "", overlayOpacity: 0.5 } },
        { id: randomUUID(), type: "policy-content", visible: true, data: { lastUpdated: "[TO BE PROVIDED: date]", sections: [] } },
      ];
      const response = await api.put(pageApi(key), { data: { action: "publish", expectedVersion: current.data.version, sections: draft } });
      assert.equal(response.status(), 400, key);
      assert.match(JSON.stringify(await response.json()), /TO BE PROVIDED/);
    }
    assert.equal((await db`select count(*)::int n from cms_pages where slug in ${db(SLUGS)} and status = 'published'`)[0].n, 0);
  });

  await check("unsafe rich content is refused (javascript: link, unknown block)", async () => {
    const current = await (await api.get(pageApi("refund-policy"))).json();
    const make = (body) => [
      { id: randomUUID(), type: "page-banner", visible: true, data: { title: "Refund Policy", subtitle: "", backgroundImage: "", overlayOpacity: 0.5 } },
      { id: randomUUID(), type: "policy-content", visible: true, data: { lastUpdated: "", sections: [{ heading: "H", body, image: "", imageAlt: "" }] } },
    ];
    const bad = [doc(paragraph(text("x", [{ type: "link", attrs: { href: "javascript:alert(1)" } }]))), doc({ type: "script", content: [text("alert(1)")] })];
    for (const body of bad) assert.equal((await api.put(pageApi("refund-policy"), { data: { action: "draft", expectedVersion: current.data.version, sections: make(body) } })).status(), 400);
  });

  await check("publishing approved content renders sections in order with rich text, links and lists; indexable; unpublish restores the notice", async () => {
    const current = await (await api.get(pageApi("social-awareness"))).json();
    const sections = [
      { id: randomUUID(), type: "page-banner", visible: true, data: { title: `Social Awareness ${tag}`, subtitle: "", backgroundImage: "", overlayOpacity: 0.5 } },
      { id: randomUUID(), type: "policy-content", visible: true, data: { lastUpdated: `Updated ${tag}`, sections: [
        { heading: `First ${tag}`, body: doc(paragraph(text("See "), text("our contact page", [{ type: "link", attrs: { href: "/contact-us" } }]), text(".")), { type: "bulletList", content: [{ type: "listItem", content: [paragraph(text(`Point A ${tag}`))] }, { type: "listItem", content: [paragraph(text(`Point B ${tag}`))] }] }), image: "", imageAlt: "" },
        { heading: `Second ${tag}`, body: doc({ type: "heading", attrs: { level: 3 }, content: [text(`Sub ${tag}`)] }, paragraph(text(`Body ${tag}`))), image: "", imageAlt: "" },
      ] } },
    ];
    const published = await api.put(pageApi("social-awareness"), { data: { action: "publish", expectedVersion: current.data.version, sections } });
    assert.equal(published.status(), 200, await published.text());
    await openPublic("/social-awareness");
    const body = visitor.locator("[data-policy-content]");
    await body.waitFor({ timeout: 30_000 });
    const content = await body.innerText();
    assert.ok(content.indexOf(`First ${tag}`) < content.indexOf(`Second ${tag}`), "section order");
    assert.match(content, new RegExp(`Updated ${tag}`));
    assert.equal(await body.locator('a[href="/contact-us"]').count(), 1);
    assert.equal(await body.locator("li").count(), 2);
    assert.equal(await body.locator("h3", { hasText: `Sub ${tag}` }).count(), 1);
    assert.equal(await visitor.locator("[data-information-pending]").count(), 0);
    assert.equal(await visitor.locator('meta[name="robots"][content*="noindex"]').count(), 0, "published page is indexable");
    // The other pages stay unpublished.
    await openPublic("/refund-policy");
    await visitor.locator("[data-information-pending]").waitFor();
    // Unpublish.
    const after = await (await api.get(pageApi("social-awareness"))).json();
    assert.equal((await api.put(pageApi("social-awareness"), { data: { action: "unpublish", expectedVersion: after.data.version } })).status(), 200);
    await openPublic("/social-awareness");
    await visitor.locator("[data-information-pending]").waitFor();
  });
  await api.dispose();
} finally {
  if (browser) await browser.close();
  const rows = await db`select id from cms_pages where slug in ${db(SLUGS)} and created_by in ${db(adminIds.length ? adminIds : [randomUUID()])}`;
  for (const row of rows) { await db`delete from cms_audit_logs where entity_id = ${row.id}`; await db`delete from cms_pages where id = ${row.id}`; }
  await removeTempAdmins(db, adminIds);
  const [{ n: left }] = await db`select count(*)::int n from cms_pages where slug in ${db(SLUGS)}`;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  await mkdir("work", { recursive: true });
  await writeFile("work/information-pages-test-results.json", JSON.stringify({ passed, failed: results.length - passed, results, documentsLeft: left }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, documentsLeft: left }, null, 2));
  if (results.some((item) => item.result === "FAIL") || left) process.exitCode = 1;
}
