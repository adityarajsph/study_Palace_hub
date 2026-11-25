// Gallery layout regression through the real album builder: Cover Image replacement (visible confirm button,
// Media Library preservation, unrelated references kept), Album Header background image (independent reference),
// text alignment and formatting, the visible character limit, and the published page.
// Requires the *_test DB and CMS_TEST_URL. Album, category, media rows and admin are synthetic and removed.
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { openTestDatabase, testServerUrl, assertServerUsesTestDatabase } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const results = [];
const created = { admins: [], albums: [], categories: [], media: [] };
let browser;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { results.push({ name, result: "FAIL", error: error instanceof Error ? error.message.split("\n")[0] : String(error) }); console.log("FAIL", name, "-", results.at(-1).error); }
};
const J = { "Content-Type": "application/json" };
const SHORT = "GRAFEST & Cultural Fest highlights from the campus. ".repeat(8).trim().slice(0, 380);

try {
  await assertServerUsesTestDatabase(db, base);
  const adminId = randomUUID(); const password = randomBytes(24).toString("hex"); const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${adminId}, ${`${adminId}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id, role_id) select ${adminId}, id from admin_roles where name = 'content_admin'`;
  created.admins.push(adminId);
  const [category] = await db`insert into cms_gallery_categories (name, slug, is_visible) values (${`GL ${run}`}, ${`gl-cat-${run}`}, true) returning id`;
  created.categories.push(category.id);
  const media = {};
  for (const [key, url] of [["old", "/home/globe-image.png"], ["new", "/home/team-sam.jpg"], ["bg", "/home/mbbs-abroad-georgia.jpg"]]) {
    const [row] = await db`insert into cms_media (file_name, file_url, mime_type, file_size) values (${`gl-${run}-${key}.jpg`}, ${url}, 'image/jpeg', 1024) returning id`;
    media[key] = row.id; created.media.push(row.id);
  }

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(`${adminId}@test.invalid`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL(/\/admin\/dashboard/);

  const seo = { metaTitle: "", metaDescription: "", canonical: "", robots: "index", ogImage: "" };
  const old = { id: "old", mediaId: media.old, url: "/home/globe-image.png", thumbUrl: "/home/globe-image.png", alt: "Original cover", caption: "" };
  const components = [
    { id: "c-header", type: "album-header", visible: true, data: { background: "tint" } },
    { id: "c-cover", type: "cover-image", visible: true, data: { photoId: "old" } },
    { id: "c-short", type: "short-description", visible: true, data: { text: SHORT } },
    { id: "c-para", type: "paragraph", visible: true, data: { text: "First line of the paragraph.\nSecond line after a line break." } },
    { id: "c-grid", type: "photo-grid", visible: true, data: { photoIds: ["old"] } },
  ];
  const createdAlbum = await context.request.fetch(`${base}/api/admin/gallery/albums`, { method: "POST", headers: { origin: base, ...J }, data: { title: `GL ${run} album`, categoryId: category.id, photos: [old], coverPhotoId: "old", components, seo } });
  const album = (await createdAlbum.json()).data;
  assert.equal(createdAlbum.status(), 200, "album created");
  created.albums.push(album.id);
  await page.goto(`${base}/admin/dashboard/gallery/${album.id}`);
  await page.getByRole("button", { name: "Add component" }).waitFor({ timeout: 60000 });
  const select = (name) => page.getByRole("button", { name: new RegExp(`^\\d+\\s*${name}`) }).first().click().catch(() => page.getByRole("button", { name }).first().click());
  const chooseFromLibrary = async (fileName) => {
    await page.getByRole("button", { name: "Choose from Media Library" }).click();
    await page.getByRole("button", { name: `Use ${fileName}` }).click();
  };

  await check("Cover Image: the confirm button is readable, and confirming shows the new photograph at once", async () => {
    await select("Cover Image");
    await page.getByRole("button", { name: "Replace image" }).click();
    await chooseFromLibrary(`gl-${run}-new.jpg`);
    const confirm = page.getByRole("button", { name: "Use this photograph" });
    const colours = await confirm.evaluate((el) => { const s = getComputedStyle(el); return { bg: s.backgroundColor, fg: s.color }; });
    assert.notEqual(colours.bg, colours.fg, `button text and background differ (${colours.fg} on ${colours.bg})`);
    assert.notEqual(colours.bg, "rgb(255, 255, 255)", "the confirm button is not white on white");
    await confirm.click();
    await page.waitForTimeout(500);
    const coverSrc = await page.locator("figure img").first().getAttribute("src");
    assert.match(decodeURIComponent(coverSrc), /team-sam/, `cover now shows the replacement (${coverSrc})`);
  });

  await check("Cover Image: Cancel keeps the current photograph", async () => {
    await page.getByRole("button", { name: "Replace image" }).click();
    await page.getByRole("button", { name: "Cancel" }).last().click();
    assert.match(decodeURIComponent(await page.locator("figure img").first().getAttribute("src")), /team-sam/);
  });

  await check("Album Header: a background image renders behind the header and stays independent of the Cover Image", async () => {
    await select("Album Header");
    await page.getByLabel("Background style").selectOption("image");
    await page.getByRole("button", { name: "Choose image" }).click();
    await chooseFromLibrary(`gl-${run}-bg.jpg`);
    await page.getByRole("button", { name: /Use this photograph|Add to this slot/ }).click();
    await page.waitForTimeout(500);
    const header = page.locator("header.overflow-hidden:has(h1)").first(); // the album header, not the builder toolbar
    const bg = await header.locator("img").first().getAttribute("src");
    assert.match(decodeURIComponent(bg), /mbbs-abroad-georgia/, "header shows its own background image");
    assert.equal(await header.locator("h1").evaluate((el) => getComputedStyle(el).color), "rgb(255, 255, 255)", "title is white over the image");
    assert.match(decodeURIComponent(await page.locator("figure img").first().getAttribute("src")), /team-sam/, "Cover Image unchanged");
  });

  await check("Text: Justify alignment applies, line breaks are kept, and the short text shares the photo container", async () => {
    await select("Paragraph");
    await page.getByLabel("Alignment").last().selectOption("justify");
    await page.waitForTimeout(300);
    const para = page.locator("p", { hasText: "First line of the paragraph." }).first();
    assert.equal(await para.evaluate((el) => getComputedStyle(el).textAlign), "justify");
    assert.equal(await para.evaluate((el) => getComputedStyle(el).whiteSpace), "pre-line", "line breaks preserved");
    const shortBox = await page.locator("p", { hasText: "GRAFEST & Cultural Fest" }).first().evaluate((el) => el.parentElement.getBoundingClientRect().width);
    const gridBox = await page.locator("p", { hasText: "First line of the paragraph." }).first().evaluate((el) => el.parentElement.getBoundingClientRect().width);
    assert.ok(Math.abs(shortBox - gridBox) < 2, `short description container ${Math.round(shortBox)} = content container ${Math.round(gridBox)}`);
  });

  await check("Short Description: the 400-character limit is shown, never applied silently", async () => {
    await select("Short Description");
    const counter = page.locator("[data-char-count]").first();
    assert.match(await counter.innerText(), new RegExp(`${SHORT.length} / 400 characters`));
  });

  await check("Draft and publish: the replacement, header image and alignment persist; earlier media and references are kept", async () => {
    const saved = page.waitForResponse((r) => r.url().includes(`/api/admin/gallery/albums/${album.id}`) && r.request().method() === "PUT");
    await page.getByRole("button", { name: "Save Draft" }).click();
    assert.equal((await saved).status(), 200, "draft saved");
    const draft = (await db`select draft from cms_gallery_albums where id = ${album.id}`)[0].draft;
    const header = draft.components.find((c) => c.type === "album-header");
    const cover = draft.components.find((c) => c.type === "cover-image");
    const grid = draft.components.find((c) => c.type === "photo-grid");
    const photoUrl = (id) => draft.photos.find((p) => p.id === id)?.url ?? "";
    assert.match(photoUrl(header.data.backgroundPhotoId), /mbbs-abroad-georgia/, "header background reference saved");
    assert.match(photoUrl(cover.data.photoId), /team-sam/, "cover reference saved");
    assert.deepEqual(grid.data.photoIds, ["old"], "the photo grid still uses the original photograph");
    assert.ok(draft.photos.some((p) => p.id === "old"), "the original photograph stays in the album");
    assert.equal((await db`select count(*)::int n from cms_media where id = any(${[media.old, media.new, media.bg]})`)[0].n, 3, "every Media Library record is kept");
    await page.getByRole("button", { name: /Publish Album|Update Published Album/ }).first().click();
    const dialog = page.getByRole("alertdialog");
    if (await dialog.count()) await dialog.getByRole("button", { name: /^(Publish|Update)$/ }).click();
    for (let i = 0; i < 150; i++) { const [row] = await db`select status from cms_gallery_albums where id = ${album.id}`; if (row.status === "published") break; await new Promise((r) => setTimeout(r, 200)); }
    const pub = await context.newPage();
    assert.equal((await pub.goto(`${base}/gallery/images/${album.slug}`, { waitUntil: "load" }))?.status(), 200, "public album page");
    assert.match(decodeURIComponent(await pub.locator("header.overflow-hidden:has(h1) img").first().getAttribute("src")), /mbbs-abroad-georgia/, "public header background");
    assert.match(decodeURIComponent(await pub.locator("figure img").first().getAttribute("src")), /team-sam/, "public cover replacement");
    assert.equal(await pub.locator("p", { hasText: "First line of the paragraph." }).first().evaluate((el) => getComputedStyle(el).textAlign), "justify", "public alignment");
    assert.ok(await pub.getByText(SHORT.slice(-30)).count() >= 1, "the complete short description renders");
    await pub.close();
  });
} catch (error) {
  results.push({ name: "setup", result: "FAIL", error: String(error.message).split("\n")[0] });
  console.log("FAIL setup", String(error.message).split("\n")[0]);
} finally {
  if (browser) await browser.close();
  for (const id of created.albums) { await db`delete from cms_gallery_versions where album_id = ${id}`.catch(() => {}); await db`delete from cms_gallery_albums where id = ${id}`.catch(() => {}); }
  for (const id of created.categories) await db`delete from cms_gallery_categories where id = ${id}`.catch(() => {});
  for (const id of created.media) await db`delete from cms_media where id = ${id}`.catch(() => {});
  for (const id of created.admins) { await db`delete from cms_audit_logs where admin_id = ${id}`; await db`delete from admin_user_roles where user_id = ${id}`; await db`delete from admin_users where id = ${id}`; }
  const left = (await db`select count(*)::int n from cms_gallery_albums where title like ${`GL ${run}%`}`)[0].n;
  await release();
  const summary = { run, passed: results.filter((r) => r.result === "PASS").length, failed: results.filter((r) => r.result === "FAIL").length, albumRowsLeft: left };
  await writeFile("work/gallery-layout-test-results.json", JSON.stringify({ ...summary, results }, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  if (summary.failed || left) process.exitCode = 1;
}
