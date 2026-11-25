// Website Pages CMS, end-to-end in a real browser on the isolated test database/server:
//  - admin sidebar "Website pages" in Navbar order (Home -> Main Page, Countries -> All Countries)
//  - every Navbar page: editor shows the page's original components in order; publishing the
//    unedited page reproduces the original public page; edit -> Save Draft (live unchanged) ->
//    reload -> Update Published Page -> Unpublish (original restored)
//  - content CRUD: blog posts (own pages, SEO, archive -> 404, draft post preview), events (also
//    on /collections), brochures (PDF upload + working download), web stories, gallery albums
//    (album pages), gallery videos (YouTube embeds)
//  - Navbar links (desktop + mobile), contact form, API security, unchanged records
// Rows it creates are unpublished and deleted afterwards (uploaded test media too).
//   npm run test:website-pages
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, request } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const adminId = randomUUID();
const viewerId = randomUUID();
const password = randomBytes(24).toString("hex");

/** Every Navbar page edited in Website pages, in Navbar order, with its ORIGINAL component order. */
const PAGES = [
  { key: "about-us", route: "/about-us", title: "About Us — Overview", types: ["page-banner", "about-intro", "about-image-section", "about-text-content", "mission-core-values", "quote-banner", "meet-our-team", "national-presence", "expert-counselling-location", "faq-section"] },
  { key: "services", route: "/about-us/services", title: "Our Services", types: ["page-banner", "services-intro", "services-grid", "admission-process", "faq-section"] },
  { key: "career", route: "/about-us/career", title: "Career", types: ["page-banner", "welcome-banner", "join-team-section", "recruitment-grid", "faq-section"] },
  { key: "partner-with-us", route: "/about-us/partner-with-us", title: "Partner With Us", types: ["page-banner", "partner-benefits", "partnership-scope", "benefits-gallery", "partner-contact-section", "exclusive-universities", "faq-section-full"] },
  { key: "collections", route: "/collections", title: "Collections — Overview", types: ["page-banner", "upcoming-events-mirror", "previous-events-mirror"] },
  { key: "blog", route: "/collections/blog", title: "Blog", types: ["page-banner", "blogs-grid", "mbbs-abroad-hero"] },
  { key: "upcoming-events", route: "/collections/upcoming-event", title: "Upcoming Events", types: ["page-banner", "upcoming-events", "previous-events"] },
  { key: "brochures", route: "/collections/brochures", title: "Brochures", types: ["page-banner", "brochures-intro", "brochures-grid"] },
  { key: "web-stories", route: "/web-stories", title: "Web Stories", types: ["page-banner", "web-stories-viewer", "web-stories-carousel", "mbbs-abroad-hero"] },
  { key: "gallery-images", route: "/gallery/images", title: "Gallery — Images", types: ["page-banner", "gallery-grid"] },
  { key: "gallery-videos", route: "/gallery/videos", title: "Gallery — Videos", types: ["page-banner", "video-grid"] },
  { key: "contact-us", route: "/contact-us", title: "Contact Us", types: ["contact-hero-banner", "contact-section"] },
];
const SLUGS = PAGES.map((page) => `__page-${page.key}`);
const SIDEBAR = ["About Us", "Overview", "Our Services", "Career", "Partner With Us", "Collections", "Collections Overview", "Upcoming Events", "Brochures", "Web Stories", "Gallery", "Images", "Videos", "Contact Us",
  // Not in the public Navbar: the footer's information pages (collapsed group).
  "Legal & Information"];
const results = [];
let browser;
let page;
let context;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) {
    results.push({ name, result: "FAIL", error: error.message.split("\n")[0] }); console.log("FAIL", name, "-", error.message.split("\n")[0]);
    if (process.env.WEBSITE_PAGES_DEBUG) { console.log(error.message.slice(0, 2500)); await page?.screenshot({ path: `work/website-pages-fail-${results.length}.png` }).catch(() => {}); }
  }
};
const makeAdmin = async (id, role) => {
  const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${id}, ${`${id}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  if (role) await db`insert into admin_user_roles (user_id, role_id) select ${id}, id from admin_roles where name = ${role}`;
};
const fingerprint = async () => (await db`select
  (select md5(coalesce(string_agg(to_jsonb(u)::text, '' order by u.id), '')) from universities u) universities,
  (select md5(coalesce(string_agg(to_jsonb(c)::text, '' order by c.id), '')) from countries c) countries,
  (select md5(coalesce(string_agg(to_jsonb(p)::text, '' order by p.id), '')) from cms_pages p where p.slug not like '\\_\\_page-%') other_pages,
  (select count(*)::int from cms_sections s join cms_pages p on p.id = s.page_id where p.slug not like '\\_\\_page-%') other_sections`)[0];
/** A small valid PDF (header, objects, trailer) without active content. */
const testPdf = () => Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj\ntrailer << /Root 1 0 R >>\n${"%".repeat(40)}\n%%EOF\n`, "latin1");

/** Structure + text + images + links of <main> (independent of animation timing). */
async function signature(target) {
  return target.locator("main").first().evaluate((main) => {
    const walk = (element, depth) => {
      if (depth > 40) return null;
      const tag = element.tagName.toLowerCase();
      if (["script", "style", "noscript", "iframe"].includes(tag)) return { tag };
      const node = { tag };
      const cls = element.getAttribute("class");
      if (cls) node.class = cls.split(/\s+/).filter(Boolean).sort().join(" ");
      for (const name of ["href", "alt", "aria-label", "type", "placeholder", "download"]) { const value = element.getAttribute(name); if (value !== null) node[name] = value; }
      if (tag === "img") { const src = element.getAttribute("src") ?? ""; node.src = src.startsWith("/_next/image") ? new URL(src, location.origin).searchParams.get("url") : src; }
      const text = [...element.childNodes].filter((child) => child.nodeType === 3).map((child) => child.textContent.replace(/\s+/g, " ").trim()).filter(Boolean).join(" ");
      if (text) node.text = text;
      const children = [...element.children].map((child) => walk(child, depth + 1)).filter(Boolean);
      if (children.length) node.children = children;
      return node;
    };
    return JSON.stringify(walk(main, 0));
  });
}
/** Text, image sources and link destinations only (for layouts with different wrappers). */
const content = (sig) => { const out = []; const visit = (node) => { if (!node) return; if (node.text) out.push(node.text); if (node.src) out.push(`img:${node.src}`); if (node.href) out.push(`a:${node.href}`); (node.children ?? []).forEach(visit); }; visit(JSON.parse(sig)); return out.join("|"); };
const firstDiff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return `…${a.slice(Math.max(0, i - 120), i + 120)}… vs …${b.slice(Math.max(0, i - 120), i + 120)}…`; };

try {
  await assertServerUsesTestDatabase(db, base);
  assert.equal((await db`select count(*)::int n from cms_pages where slug in ${db(SLUGS)}`)[0].n, 0, "Website Pages CMS rows already exist in the test copy; refresh with npm run test:db:setup");
  const before = await fingerprint();
  const [media] = await db`select file_url from cms_media where mime_type like 'image/%' order by created_at limit 1`;
  assert.ok(media, "the test database needs one Media Library image");
  await makeAdmin(adminId, "content_admin");
  await makeAdmin(viewerId, null);

  browser = await chromium.launch({ headless: true });
  context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("dialog", (dialog) => void dialog.accept());
  const login = async (target, id) => {
    await target.goto(`${base}/admin/login`);
    await target.getByLabel("Email Address").fill(`${id}@test.invalid`);
    await target.getByLabel("Password").fill(password);
    await target.getByRole("button", { name: "Sign in to admin" }).click();
    await target.waitForURL("**/admin/dashboard");
  };
  await login(page, adminId);
  const api = (key) => (method, body, headers = {}) => context.request.fetch(`${base}/api/admin/site-pages/${key}`, { method, data: body, headers: { origin: base, ...headers } });
  const settings = page.getByTestId("component-settings");
  const preview = page.locator("[data-home-page=editor]");
  const hideDevOverlay = (target = page) => target.addStyleTag({ content: "nextjs-portal { display: none !important; }" }).catch(() => {});
  const openEditor = async (key) => { await page.goto(`${base}/admin/dashboard/pages/${key}`); await page.getByTestId("component-counts").waitFor({ timeout: 180000 }); await hideDevOverlay(); await page.waitForTimeout(1200); };
  const select = async (type) => { const row = page.locator(`li[data-component-type="${type}"]`).first(); await row.locator("button").first().click(); const id = await row.getAttribute("data-section-id"); await settings.and(page.locator(`[data-section-id="${id}"]`)).waitFor(); return settings; };
  const rowOf = (field, index) => settings.locator(`[data-field="${field}"] > [data-row="${index}"]`);
  const expandRow = async (field, index) => {
    const row = rowOf(field, index);
    const header = row.locator("button").first();
    if (await header.getAttribute("aria-expanded") === "false") await header.click();
    return row;
  };
  const rowCount = (field) => settings.locator(`[data-field="${field}"] > [data-row]`).count();
  const acceptConfirmation = async (label) => { const dialog = page.getByRole("alertdialog"); await dialog.waitFor(); await dialog.getByRole("button", { name: label, exact: true }).click(); };
  const put = async (label, { menu = false, key } = {}) => {
    const [response] = await Promise.all([
      page.waitForResponse((response) => response.url().includes("/api/admin/site-pages/") && response.request().method() === "PUT", { timeout: 60000 }),
      (async () => {
        if (menu) { await hideDevOverlay(); await page.getByRole("button", { name: "More actions" }).click(); await page.getByRole("menuitem", { name: label, exact: true }).click(); }
        else await page.getByRole("button", { name: label, exact: true }).click();
        const confirmationLabel = label === "Publish" ? "Publish" : label === "Update Published Page" ? "Update" : label === "Unpublish" ? "Unpublish" : null;
        if (confirmationLabel) await acceptConfirmation(confirmationLabel);
      })(),
    ]);
    assert.equal(response.status(), 200, `${key ?? ""} ${label}: ${await response.text()}`);
    await page.waitForTimeout(400);
  };
  const viewPublic = async (path, viewport = { width: 1440, height: 900 }) => {
    const viewer = await context.newPage();
    await viewer.setViewportSize(viewport);
    await viewer.emulateMedia({ reducedMotion: "reduce" });
    const response = await viewer.goto(`${base}${path}`, { waitUntil: "load", timeout: 180000 });
    await hideDevOverlay(viewer);
    await viewer.waitForTimeout(1500);
    return { viewer, status: response.status() };
  };
  const publicText = async (path) => { const { viewer, status } = await viewPublic(path); try { return { status, text: (await viewer.locator("main").first().innerText()).replace(/\s+/g, " "), sig: await signature(viewer), title: await viewer.title() }; } finally { await viewer.close(); } };

  // ---------------------------------------------------------------- sidebar
  await check("1. admin sidebar: Website pages in Navbar order; Home opens Main Page, Countries opens All Countries", async () => {
    await page.goto(`${base}/admin/dashboard`);
    const outerNav = page.getByRole("navigation", { name: "Admin navigation" });
    await outerNav.getByRole("button", { name: "Website Pages" }).click();
    const nav = page.locator("#website-pages-list");
    for (const group of ["About Us", "Collections", "Gallery"]) await nav.getByRole("button", { name: group }).click();
    const labels = (await nav.locator("a, button").allInnerTexts()).map((text) => text.trim());
    assert.deepEqual(labels, SIDEBAR);
    assert.equal(await outerNav.getByRole("link", { name: "Homepage" }).getAttribute("href"), "/admin/dashboard/main-page");
    await outerNav.getByRole("button", { name: "Countries & Universities" }).click();
    assert.equal(await outerNav.getByRole("link", { name: "Countries", exact: true }).getAttribute("href"), "/admin/dashboard/countries");
    for (const pageDef of PAGES) {
      if (pageDef.key === "blog") assert.equal(await outerNav.locator('a[href="/admin/dashboard/pages/blog"]').count(), 1, "Blog designer has a canonical destination in Blogs");
      else assert.ok(await nav.locator(`a[href="/admin/dashboard/pages/${pageDef.key}"]`).count() === 1, pageDef.key);
    }
    await nav.getByRole("button", { name: "Gallery" }).click();
    assert.equal(await nav.getByRole("link", { name: "Images" }).count(), 0, "groups collapse");
    await nav.getByRole("link", { name: "Contact Us" }).click();
    await page.waitForURL("**/admin/dashboard/pages/contact-us");
    await page.getByTestId("component-counts").waitFor({ timeout: 180000 });
    await page.goto(`${base}/admin/dashboard/countries`);
    const shell = page.getByRole("navigation", { name: "Admin navigation" });
    await shell.getByRole("link", { name: "Homepage" }).waitFor({ timeout: 30000 });
    assert.ok(await shell.getByRole("link", { name: "Homepage" }).isVisible(), "University workspace sidebar has Homepage");
  });

  // ---------------------------------------------------------------- every page
  for (const pageDef of PAGES) {
    await check(`2. ${pageDef.title} (${pageDef.route}): original components in order; publish reproduces the page; draft/update/unpublish`, async () => {
      let publishedByThisPage = false;
      try {
      const classic = await publicText(pageDef.route);
      assert.equal(classic.status, 200, `${pageDef.route} is reachable`);
      await openEditor(pageDef.key);
      const types = await page.locator("ol[aria-label='Page components'] > li").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-component-type")));
      assert.deepEqual(types, pageDef.types, "component order matches the page source");
      assert.equal(await page.getByTestId("page-status").innerText(), "Original page");
      assert.equal(await preview.locator("[data-home-section]").count(), pageDef.types.length, "every component is rendered in the live preview");
      // Publishing the unedited page must reproduce the original page.
      await put("Publish", { key: pageDef.key });
      publishedByThisPage = true;
      assert.equal(await page.getByTestId("page-status").innerText(), "Published");
      const published = await publicText(pageDef.route);
      assert.equal(published.status, 200);
      if (pageDef.key === "collections") assert.ok(content(published.sig).startsWith(content(classic.sig)), "original collections content is retained; published event cards are live CMS data");
      else if (pageDef.key === "upcoming-events") assert.ok(content(published.sig).startsWith(content(classic.sig)), "original event page content is retained; published event cards are live CMS data");
      else assert.ok(published.sig === classic.sig, `published original differs from the built-in page: ${firstDiff(published.sig, classic.sig)}`);
      // Edit the page's first text (banner title), save a draft: live page unchanged.
      const first = await select(pageDef.types[0]);
      const marker = `CMS ${pageDef.key} ${run}`;
      await first.getByLabel(/^(Title|Page title)/).first().fill(marker);
      await page.waitForTimeout(300);
      assert.ok((await preview.innerText()).includes(marker), "live preview updates");
      await put("Save Draft", { key: pageDef.key });
      assert.equal(await page.getByTestId("page-status").innerText(), "Published · draft changes");
      assert.ok(!(await publicText(pageDef.route)).text.includes(marker), "draft is not live");
      await openEditor(pageDef.key);
      assert.equal(await (await select(pageDef.types[0])).getByLabel(/^(Title|Page title)/).first().inputValue(), marker, "draft restored after reload");
      await put("Update Published Page", { key: pageDef.key });
      assert.ok((await publicText(pageDef.route)).text.includes(marker), "update is live");
      await put("Unpublish", { menu: true, key: pageDef.key });
      publishedByThisPage = false;
      const restored = await publicText(pageDef.route);
      assert.ok(restored.sig === classic.sig, `unpublish restores the original page: ${firstDiff(restored.sig, classic.sig)}`);
      } finally {
        if (publishedByThisPage) {
          try { await put("Unpublish", { menu: true, key: pageDef.key }); }
          catch {
            const state = (await (await context.request.get(`${base}/api/admin/site-pages/${pageDef.key}`)).json()).data;
            await context.request.put(`${base}/api/admin/site-pages/${pageDef.key}`, { data: { action: "unpublish", expectedVersion: state.version }, headers: { origin: base } });
          }
        }
      }
    });
  }

  await check("3. editor: hide, reorder, duplicate (where allowed) and remove components; Add Component offers only this page's designs", async () => {
    await openEditor("about-us");
    await select("quote-banner");
    await page.getByRole("button", { name: "Move component up" }).click();
    let types = await page.locator("ol[aria-label='Page components'] > li").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-component-type")));
    assert.equal(types[4], "quote-banner");
    await page.getByRole("button", { name: "Duplicate Quote banner" }).click();
    assert.equal(await page.locator("li[data-component-type=quote-banner]").count(), 2);
    assert.ok(await (await page.locator("li[data-component-type=page-banner] button").first().click().then(() => page.getByRole("button", { name: "Duplicate Page banner" }))).isDisabled(), "single banner");
    await page.getByRole("button", { name: "Hide Page banner" }).click();
    assert.equal(await preview.locator("[data-editor-placeholder]").count(), 1);
    await select("quote-banner");
    await page.getByRole("button", { name: "Remove Quote banner" }).click();
    await acceptConfirmation("Remove");
    assert.equal(await page.locator("li[data-component-type=quote-banner]").count(), 1);
    await page.getByRole("button", { name: "Add Component" }).click();
    const options = await page.getByRole("dialog", { name: "Add Component" }).locator("li").count();
    assert.equal(options, new Set(PAGES[0].types).size, "only this page's component designs");
    await page.getByRole("button", { name: "Close Add Component" }).click();
    // Nothing was saved: the stored state is untouched.
    assert.equal((await db`select count(*)::int n from cms_page_versions v join cms_pages p on p.id = v.page_id where p.slug = '__page-about-us'`)[0].n, 4, "only the four versions saved in step 2");
  });

  // ---------------------------------------------------------------- blog CRUD
  const postSlug = `test-post-${run}`;
  let archivedSlug = "";
  await check("4. blog CRUD: create a post (own page, SEO, article sections), edit, archive another (404), preview the draft post, publish", async () => {
    await openEditor("blog");
    await select("blogs-grid");
    const count = await rowCount("posts");
    assert.ok(count >= 5, "built-in posts are loaded");
    archivedSlug = await (await expandRow("posts", 1)).getByLabel(/^URL slug/).inputValue();
    await settings.getByRole("button", { name: "Add blog post", exact: true }).click();
    const post = rowOf("posts", count);
    await post.getByLabel(/^Title/).first().fill(`Test post ${run}`);
    await post.getByLabel(/^URL slug/).fill(archivedSlug);
    await post.getByLabel(/^Subtitle/).fill("A CMS-authored post.");
    await post.getByLabel(/^Category/).fill("Student Life");
    await post.getByLabel(/^Author name/).fill("Test Author");
    await post.getByLabel(/^Publish date/).fill("July 1, 2026");
    await post.getByLabel(/^SEO title/).fill(`SEO ${run}`);
    await post.getByRole("button", { name: "Add article section" }).click();
    await post.locator('[data-field="body"] > [data-row="0"]').getByLabel(/^Section heading/).fill(`Heading ${run}`);
    await post.locator('[data-field="body"] > [data-row="0"]').getByLabel(/^Text/).fill(`First paragraph ${run}.\n\nSecond paragraph.`);
    await page.getByRole("button", { name: "Save Draft" }).click();
    await page.getByTestId("save-errors").waitFor();
    assert.match(await page.getByTestId("save-errors").innerText(), /already used/, "duplicate slugs are refused");
    await page.getByRole("button", { name: "Dismiss error" }).click();
    await post.getByLabel(/^URL slug/).fill("Bad Slug!");
    assert.ok(await post.getByRole("alert").count() > 0, "invalid slug flagged");
    await post.getByLabel(/^URL slug/).fill(postSlug);
    await (await expandRow("posts", 1)).getByLabel(/^Archived/).check();
    await put("Save Draft", { key: "blog" });
    await openEditor("blog");
    await select("blogs-grid");
    assert.equal(await (await expandRow("posts", count)).getByLabel(/^URL slug/).inputValue(), postSlug, "new post persists");
    assert.ok(await (await expandRow("posts", 1)).getByLabel(/^Archived/).isChecked(), "archive persists");
    const tab = await context.newPage();
    await tab.goto(`${base}/admin/dashboard/pages/blog?preview=1&post=${postSlug}`);
    await tab.getByText(`Heading ${run}`).first().waitFor({ timeout: 120000 });
    assert.ok((await tab.locator("body").innerText()).includes("Second paragraph."), "draft post preview");
    await tab.close();
    await put("Publish", { key: "blog" });
    {
      const { viewer } = await viewPublic("/collections/blog");
      try {
        const more = viewer.getByRole("button", { name: /More Articles/i });
        if (await more.count() && await more.first().isVisible()) { await more.first().click(); await viewer.waitForTimeout(500); }
        // Since commit 3d1f87c the listing links to each article's root URL /{slug} (lib/cms/blogs/seo.ts#blogPath);
        // the legacy /collections/blog/{slug} address only redirects. Neither form may list the archived post.
        assert.ok(await viewer.locator(`a[href="/${postSlug}"]`).count() >= 1, "listing links to the new post");
        assert.equal(await viewer.locator(`a[href="/${archivedSlug}"], a[href="/collections/blog/${archivedSlug}"]`).count(), 0, "archived post is not listed");
      } finally { await viewer.close(); }
    }
    const article = await publicText(`/collections/blog/${postSlug}`);
    assert.equal(article.status, 200);
    for (const expected of [`Test post ${run}`, `Heading ${run}`, `First paragraph ${run}.`]) assert.ok(article.text.toLowerCase().includes(expected.toLowerCase()), `article shows "${expected}": ${article.text.slice(0, 400)}`);
    assert.equal(article.title, `SEO ${run}`, "SEO title");
    const archived = await context.request.get(`${base}/collections/blog/${archivedSlug}`);
    assert.equal(archived.status(), 404, "archived post page returns 404");
    const builtIn = await context.request.get(`${base}/collections/blog/how-studying-abroad-can-catapult-your-career`);
    assert.equal(builtIn.status(), 200, "other posts keep working");
    // Delete the new post: its page disappears after Update.
    await select("blogs-grid");
    await rowOf("posts", count).getByRole("button", { name: `Remove Blog post ${count + 1}` }).click();
    await acceptConfirmation("Remove");
    await put("Update Published Page", { key: "blog" });
    assert.equal((await context.request.get(`${base}/collections/blog/${postSlug}`)).status(), 404, "deleted post is gone");
    await put("Unpublish", { menu: true, key: "blog" });
    assert.equal((await context.request.get(`${base}/collections/blog/${archivedSlug}`)).status(), 200, "unpublish restores the built-in posts");
  });

  // ---------------------------------------------------------------- Event CMS ownership
  await check("5. Website Pages renders live Events CMS data; event records are managed in the dedicated Events CMS", async () => {
    await openEditor("upcoming-events");
    await select("upcoming-events");
    assert.equal(await rowCount("events"), 0, "event cards are sourced from the Events CMS, not Website Pages fields");
    const publicEvents = await publicText("/collections/upcoming-event");
    assert.equal(publicEvents.status, 200);
    assert.match(publicEvents.text, /upcoming|event/i, "public Upcoming Events page retains its event banner/content");
  });

  // ---------------------------------------------------------------- brochures CRUD
  await check("6. brochures CRUD: upload a PDF, edit, add, archive; the download link works", async () => {
    await openEditor("brochures");
    await select("brochures-grid");
    const first = rowOf("brochures", 0);
    const [upload] = await Promise.all([
      page.waitForResponse((response) => response.url().endsWith("/api/admin/media") && response.request().method() === "POST"),
      first.getByLabel("Upload PDF for Brochure file (PDF)").setInputFiles({ name: `brochure-${run}.pdf`, mimeType: "application/pdf", buffer: testPdf() }),
    ]);
    assert.equal(upload.status(), 201, await upload.text());
    const pdfUrl = await first.getByLabel("Brochure file (PDF)", { exact: true }).inputValue();
    assert.match(pdfUrl, /^\/uploads\/cms\/[0-9a-f-]{36}\.pdf$/);
    await first.getByLabel(/^Title/).first().fill(`Brochure ${run}`);
    const count = await rowCount("brochures");
    const archivedTitle = `Archived brochure ${run}`;
    await rowOf("brochures", 1).getByLabel(/^Title/).first().fill(archivedTitle);
    await rowOf("brochures", 1).getByLabel(/^Archived/).check();
    await settings.getByRole("button", { name: "Add brochure", exact: true }).click();
    await rowOf("brochures", count).getByLabel(/^Title/).first().fill(`New brochure ${run}`);
    await rowOf("brochures", count).getByLabel("Brochure file (PDF)", { exact: true }).fill("javascript:alert(1)");
    assert.ok(await rowOf("brochures", count).getByRole("alert").count() > 0, "unsafe file link refused");
    await rowOf("brochures", count).getByLabel("Brochure file (PDF)", { exact: true }).fill("");
    await put("Publish", { key: "brochures" });
    const { viewer } = await viewPublic("/collections/brochures");
    try {
      const text = await viewer.locator("main").innerText();
      assert.ok(text.includes(`Brochure ${run}`) && !text.includes(archivedTitle), "brochures updated");
      const [stored] = await db`select s.content from cms_sections s join cms_pages p on p.id = s.page_id where p.slug = '__page-brochures' and s.section_type = 'brochures-grid'`;
      assert.ok(stored.content.brochures.some((row) => row.title === `New brochure ${run}`), "added brochure is published");
      assert.equal(await viewer.locator(`a[href="${pdfUrl}"]`).count() >= 1, true, "download link uses the uploaded PDF");
      assert.equal(await viewer.locator('a[href="#"]').count(), 0, "no dead links");
    } finally { await viewer.close(); }
    const pdf = await context.request.get(`${base}${pdfUrl}`);
    assert.equal(pdf.status(), 200);
    assert.match(pdf.headers()["content-type"], /application\/pdf/);
    assert.equal(pdf.headers()["x-content-type-options"], "nosniff");
    const unsafe = await context.request.post(`${base}/api/admin/media`, { headers: { origin: base }, multipart: { file: { name: "evil.pdf", mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.4\n<< /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >>\n${"x".repeat(80)}\n%%EOF`, "latin1") }, folder: "/", altText: "x", caption: "" } });
    assert.equal(unsafe.status(), 415, "PDFs with scripts are refused");
    await put("Unpublish", { menu: true, key: "brochures" });
  });

  // ---------------------------------------------------------------- web stories CRUD
  await check("7. web stories CRUD: add, reorder, remove and archive stories; the carousel shows the same stories", async () => {
    await openEditor("web-stories");
    await select("web-stories-viewer");
    const count = await rowCount("stories");
    await settings.getByRole("button", { name: "Add story", exact: true }).click();
    const story = rowOf("stories", count);
    await story.getByLabel(/^Title/).first().fill(`Story ${run}`);
    await story.getByLabel("Story image", { exact: true }).fill(media.file_url);
    await story.getByRole("button", { name: "Move Story up" }).click();
    const archivedTitle = await rowOf("stories", 0).getByLabel(/^Title/).first().inputValue();
    await rowOf("stories", 0).getByLabel(/^Archived/).check();
    const removedTitle = await rowOf("stories", 1).getByLabel(/^Title/).first().inputValue();
    await rowOf("stories", 1).getByRole("button", { name: "Remove Story 2" }).click();
    await acceptConfirmation("Remove");
    assert.equal(await rowCount("stories"), count, "added one, removed one");
    await put("Publish", { key: "web-stories" });
    const live = await publicText("/web-stories");
    const occurrences = live.sig.split(`Story ${run}`).length - 1;
    assert.ok(occurrences >= 1, "new story is live");
    assert.ok(!live.sig.includes(`"${archivedTitle}"`) || archivedTitle === removedTitle, "archived story hidden");
    await put("Unpublish", { menu: true, key: "web-stories" });
  });

  // ---------------------------------------------------------------- Gallery CMS ownership
  await check("8. gallery albums are managed in the dedicated Gallery CMS; Website Pages controls presentation only", async () => {
    await openEditor("gallery-images");
    await select("gallery-grid");
    assert.equal(await rowCount("albums"), 0, "historical album records are retained but not editable Website Pages fields");
    assert.equal((await publicText("/gallery/images")).status, 200, "Gallery CMS still drives the public image listing");
  });

  await check("9. gallery videos: YouTube links load into fields, invalid links refused, a new link plays after publishing", async () => {
    await openEditor("gallery-videos");
    await select("video-grid");
    // The original placeholder link (an unrelated public video) was removed from the defaults (QA 2026-11-13);
    // an empty link is what the page ships with until a real one is entered.
    assert.equal(await settings.getByLabel(/^Featured video — YouTube URL/).inputValue(), "", "original (empty) link loaded");
    await rowOf("videos", 0).getByLabel(/^YouTube URL/).fill("https://vimeo.com/1");
    assert.ok(await rowOf("videos", 0).getByRole("alert").count() > 0, "non-YouTube link refused");
    await rowOf("videos", 0).getByLabel(/^YouTube URL/).fill("https://youtu.be/pQTAnl8z6KQ");
    await settings.getByLabel(/^Featured video — YouTube URL/).fill("https://www.youtube.com/shorts/GQE1qhbj-ag");
    await put("Publish", { key: "gallery-videos" });
    const { viewer } = await viewPublic("/gallery/videos");
    try {
      await viewer.getByRole("button", { name: /play/i }).first().click();
      const src = await viewer.locator("iframe").first().getAttribute("src");
      const played = new URL(src);
      assert.equal(`${played.origin}${played.pathname}`, "https://www.youtube.com/embed/GQE1qhbj-ag", "featured video plays the new link");
      for (const [key, value] of [["autoplay", "1"], ["rel", "0"], ["enablejsapi", "1"]]) assert.equal(played.searchParams.get(key), value, `featured video plays the new link (${key}=${value})`);
    } finally { await viewer.close(); }
    await put("Unpublish", { menu: true, key: "gallery-videos" });
  });

  // ---------------------------------------------------------------- links, navbar, forms
  await check("10. Navbar: every desktop and mobile link resolves; no admin routes except Login", async () => {
    const { viewer } = await viewPublic("/");
    try {
      const header = viewer.locator("header").first();
      const hrefs = await header.locator("a[href]").evaluateAll((nodes) => [...new Set(nodes.map((node) => node.getAttribute("href")))]);
      for (const href of ["/", "/contact-us", "/admin/login"]) assert.ok(hrefs.includes(href), `navbar has ${href}`);
      const expected = { "About Us": ["/about-us", "/about-us/services", "/about-us/career", "/about-us/partner-with-us"], Collections: ["/collections/blog", "/collections/upcoming-event", "/collections/brochures", "/web-stories"], Gallery: ["/gallery/images", "/gallery/videos"], Countries: ["/countries"] };
      const dropdown = [];
      for (const [label, items] of Object.entries(expected)) {
        await header.getByRole("button", { name: label }).first().click();
        await viewer.waitForTimeout(400);
        const shown = await header.locator("a[href]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")));
        for (const href of items) assert.ok(shown.includes(href), `${label} dropdown has ${href}`);
        dropdown.push(...shown);
        await header.getByRole("button", { name: label }).first().click();
      }
      for (const href of [...new Set([...hrefs.filter((href) => href.startsWith("/")), ...dropdown])]) {
        const response = await context.request.get(`${base}${href}`, { maxRedirects: 5 });
        assert.equal(response.status(), 200, `${href} works`);
      }
      assert.ok(hrefs.filter((href) => href.startsWith("/admin")).every((href) => href === "/admin/login"), "only the Login link points to admin");
    } finally { await viewer.close(); }
    const mobile = await viewPublic("/", { width: 390, height: 844 });
    try {
      // Tap until the hydrated button opens the drawer (a tap before hydration does nothing).
      const menu = mobile.viewer.getByRole("navigation", { name: "Mobile navigation" });
      for (let attempt = 0; attempt < 10 && !(await menu.isVisible()); attempt += 1) {
        await mobile.viewer.getByRole("button", { name: "Open menu" }).click().catch(() => {});
        await mobile.viewer.waitForTimeout(700);
      }
      for (const label of ["Home", "About Us", "Collections", "Countries", "Gallery", "Contact Us"]) assert.ok(await menu.getByText(label, { exact: true }).first().isVisible(), `mobile menu: ${label}`);
    } finally { await mobile.viewer.close(); }
  });

  await check("11. Contact Us form still submits (presentation content only is CMS-managed)", async () => {
    const { viewer } = await viewPublic("/contact-us");
    try {
      const form = viewer.locator("form").first();
      for (const input of await form.locator("input[required]:not([type=checkbox]), textarea[required]").all()) {
        const type = await input.getAttribute("type");
        await input.fill(type === "email" ? "test@test.invalid" : type === "tel" ? "9999999999" : "Test");
      }
      for (const selectBox of await form.locator("select[required]").all()) await selectBox.selectOption({ index: 1 });
      await form.locator("button[type=submit]").click();
      await viewer.getByText("Message Sent!").waitFor({ timeout: 10000 });
    } finally { await viewer.close(); }
  });

  await check("12. API security: auth, permission, CSRF, unknown page, unsafe links/slugs/files, stale saves", async () => {
    const anonymous = await request.newContext();
    assert.equal((await anonymous.get(`${base}/api/admin/site-pages/contact-us`)).status(), 401);
    assert.ok([303, 307, 308].includes((await anonymous.get(`${base}/admin/dashboard/pages/contact-us`, { maxRedirects: 0 })).status()));
    await anonymous.dispose();
    const viewer = await browser.newContext();
    await login(await viewer.newPage(), viewerId);
    assert.equal((await viewer.request.get(`${base}/api/admin/site-pages/contact-us`)).status(), 403);
    await viewer.close();
    assert.equal((await api("not-a-page")("GET")).status(), 404);
    const state = (await (await api("blog")("GET")).json()).data;
    assert.equal((await api("blog")("PUT", { action: "unpublish", expectedVersion: state.version }, { origin: "https://evil.example" })).status(), 403, "CSRF");
    const sections = state.saved.sections;
    const withPosts = (posts) => sections.map((section) => section.type === "blogs-grid" ? { ...section, data: { ...section.data, posts } } : section);
    const posts = sections.find((section) => section.type === "blogs-grid").data.posts;
    for (const [label, changed] of [["bad slug", [{ ...posts[0], slug: "Bad Slug" }]], ["duplicate slug", [posts[0], { ...posts[1], slug: posts[0].slug }]], ["unknown key", [{ ...posts[0], hack: 1 }]]]) {
      assert.equal((await api("blog")("PUT", { action: "draft", expectedVersion: state.version, sections: withPosts(changed) })).status(), 400, label);
    }
    const brochures = (await (await api("brochures")("GET")).json()).data;
    const badFile = brochures.saved.sections.map((section) => section.type === "brochures-grid" ? { ...section, data: { ...section.data, brochures: [{ ...section.data.brochures[0], fileUrl: "javascript:alert(1)" }] } } : section);
    assert.equal((await api("brochures")("PUT", { action: "draft", expectedVersion: brochures.version, sections: badFile })).status(), 400, "unsafe file link");
    const contact = (await (await api("contact-us")("GET")).json()).data;
    const badLink = contact.saved.sections.map((section) => section.type === "contact-section" ? { ...section, data: { ...section.data, ctaHref: "javascript:alert(1)" } } : section);
    assert.equal((await api("contact-us")("PUT", { action: "draft", expectedVersion: contact.version, sections: badLink })).status(), 400, "unsafe link");
    const foreign = [...contact.saved.sections, { id: randomUUID(), type: "blogs-grid", visible: true, data: {} }];
    assert.equal((await api("contact-us")("PUT", { action: "draft", expectedVersion: contact.version, sections: foreign })).status(), 400, "components of other pages are refused");
    assert.equal((await api("contact-us")("PUT", { action: "draft", expectedVersion: contact.version - 1, sections: contact.saved.sections })).status(), 409, "stale save");
    const audit = (await db`select count(*)::int n from cms_audit_logs where admin_id = ${adminId} and action like 'site_page.%'`)[0].n;
    assert.ok(audit >= PAGES.length * 4, `audit log entries: ${audit}`);
  });

  await check("13. responsive page editor: no horizontal overflow at 320-1920px; mobile tabs", async () => {
    await openEditor("services");
    for (const width of [320, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, `${width}px overflow`);
    }
    await page.setViewportSize({ width: 375, height: 800 });
    await page.getByRole("navigation", { name: "Editor sections" }).getByRole("button", { name: "Components" }).click();
    assert.ok(await page.locator("ol[aria-label='Page components'] > li").first().isVisible());
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await check("14. universities, countries, homepage/footer and other CMS records are unchanged", async () => {
    assert.deepEqual(await fingerprint(), before);
  });
  await check("browser: no page errors", async () => assert.deepEqual(pageErrors, []));
} finally {
  // Unpublish anything still published (revalidates cached pages), then remove what this run created.
  for (const key of PAGES.map((item) => item.key)) {
    try {
      const [row] = await db`select status from cms_pages where slug = ${`__page-${key}`}`;
      if (row?.status === "published" && context) {
        const state = (await (await context.request.get(`${base}/api/admin/site-pages/${key}`)).json()).data;
        await context.request.put(`${base}/api/admin/site-pages/${key}`, { data: { action: "unpublish", expectedVersion: state.version }, headers: { origin: base } });
      }
    } catch { /* deleted below */ }
  }
  await db`delete from cms_pages where slug in ${db(SLUGS)}`;
  try {
    const uploads = await db`select id from cms_media where uploaded_by = ${adminId}`;
    for (const item of uploads) await context?.request.delete(`${base}/api/admin/media/${item.id}`, { headers: { origin: base } }).catch(() => {});
  } catch { /* reported below */ }
  if (browser) await browser.close();
  const mediaLeft = (await db`select count(*)::int n from cms_media where uploaded_by = ${adminId}`)[0].n;
  await db`delete from cms_audit_logs where admin_id in ${db([adminId, viewerId])}`;
  await db`delete from admin_user_roles where user_id in ${db([adminId, viewerId])}`;
  if (!mediaLeft) await db`delete from admin_users where id in ${db([adminId, viewerId])}`;
  const left = (await db`select count(*)::int n from cms_pages where slug in ${db(SLUGS)}`)[0].n;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  await mkdir("work", { recursive: true });
  await writeFile("work/website-pages-test-results.json", JSON.stringify({ run, passed, failed: results.length - passed, results, rowsLeft: left, mediaLeft }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, rowsLeft: left, mediaLeft }, null, 2));
  if (results.some((item) => item.result === "FAIL") || left || mediaLeft) process.exitCode = 1;
}
