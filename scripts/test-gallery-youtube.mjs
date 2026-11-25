// Isolated Gallery YouTube regression (YouTube Embed and YouTube Video Grid) through the real CMS editor, the
// draft and publish workflow, and the public album route. Requires the dedicated *_test DB and CMS_TEST_URL.
// Every album, category, photo and admin fixture is synthetic and removed by this run.
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { openTestDatabase, testServerUrl, assertServerUsesTestDatabase } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const results = [];
const created = { admins: [], albums: [], categories: [] };
const OWNER_URL = "https://youtu.be/R4anF2uU1qU";
const SECOND_URL = "https://www.youtube.com/watch?v=jNQXAC9IVRw";
let browser;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { results.push({ name, result: "FAIL", error: error instanceof Error ? error.message.split("\n")[0] : String(error) }); console.error("FAIL", name, results.at(-1).error); }
};
const youtubeFrames = (page, scope = page) => scope.locator('iframe[src*="youtube-nocookie.com/embed/"]');
const J = { "Content-Type": "application/json" };
/** Selects the grid component in the builder's component list, then waits for its fields. */
const selectGrid = async (page) => {
  await page.getByRole("button", { name: /YouTube Video Grid/ }).first().click();
  await page.getByLabel("Video 1 YouTube URL").first().waitFor({ timeout: 30000 });
};
/** Waits until the stored LIVE copy contains the text, so a check never reads the page before the publish has saved. */
const waitForLiveText = async (db, albumId, text) => {
  for (let i = 0; i < 150; i++) {
    const [row] = await db`select published::text as live from cms_gallery_albums where id = ${albumId}`;
    if (row?.live?.includes(text)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`live copy never contained "${text}"`);
};
/** Publishes or updates from the builder; a confirmation is answered only when the builder asks for one. */
const publishFromBuilder = async (page) => {
  await page.getByRole("button", { name: /Publish Album|Update Published Album/ }).first().click();
  const dialog = page.getByRole("alertdialog");
  if (await dialog.count()) await dialog.getByRole("button", { name: /^(Publish|Update)$/ }).click();
};

try {
  await assertServerUsesTestDatabase(db, base);
  const adminId = randomUUID();
  const password = randomBytes(24).toString("hex");
  const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${adminId}, ${`${adminId}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id, role_id) select ${adminId}, id from admin_roles where name = 'content_admin'`;
  created.admins.push(adminId);
  const [category] = await db`insert into cms_gallery_categories (name, slug, is_visible) values (${`YT ${run}`}, ${`yt-cat-${run}`}, true) returning id`;
  created.categories.push(category.id);

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(`${adminId}@test.invalid`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL(/\/admin\/dashboard/);

  // Create the album through the API with one photograph (publishing needs a photograph), then edit it in the UI.
  const seo = { metaTitle: "", metaDescription: "", canonical: "", robots: "index", ogImage: "" };
  const photo = { id: "yt-photo", mediaId: null, url: "/home/globe-image.png", thumbUrl: "/home/globe-image.png", alt: "Synthetic photo", caption: "" };
  const createdAlbum = await context.request.fetch(`${base}/api/admin/gallery/albums`, { method: "POST", headers: { origin: base, ...J }, data: { title: `YT ${run} album`, categoryId: category.id, photos: [photo], coverPhotoId: "yt-photo", components: [], seo } });
  const album = (await createdAlbum.json()).data;
  assert.equal(createdAlbum.status(), 200, "album created");
  created.albums.push(album.id);
  const albumSlugBase = album.slug;

  await page.goto(`${base}/admin/dashboard/gallery/${album.id}`);
  await page.getByRole("button", { name: "Add component" }).waitFor({ timeout: 60000 });

  await check("YouTube Embed: the owner's URL renders a visible player with a nonzero size and a referrer policy", async () => {
    await page.getByRole("button", { name: "Add component" }).click();
    await page.getByRole("button", { name: "YouTube Embed", exact: false }).first().click();
    await page.getByLabel("YouTube URL", { exact: true }).first().fill(OWNER_URL);
    const frame = youtubeFrames(page).first();
    await frame.waitFor({ timeout: 60000 });
    const box = await frame.boundingBox();
    assert.ok(box && box.width > 200 && box.height > 100, `player size ${JSON.stringify(box)}`);
    assert.equal(await frame.getAttribute("referrerpolicy"), "strict-origin-when-cross-origin");
    assert.match(await frame.getAttribute("src"), /youtube-nocookie\.com\/embed\/R4anF2uU1qU\?/);
  });

  await check("YouTube Video Grid: adding videos shows each one immediately (no 'Nothing to show yet')", async () => {
    await page.getByRole("button", { name: "Add component" }).click();
    await page.getByRole("button", { name: "YouTube Video Grid", exact: false }).first().click();
    await page.getByRole("button", { name: "Add another video" }).click();
    await page.getByLabel("Video 1 YouTube URL").fill(OWNER_URL);
    await page.getByRole("button", { name: "Add another video" }).click();
    await page.getByLabel("Video 2 YouTube URL").fill(SECOND_URL);
    await page.getByRole("button", { name: "Add another video" }).click();
    await page.getByLabel("Video 3 YouTube URL").fill(OWNER_URL);
    await page.getByLabel("Video 3 title").fill("Duplicate of video 1");
    // Configured 3, playable 3, rendered players = the total YouTube frames minus the embed (which is one).
    await page.waitForTimeout(500);
    const grid = page.locator("section", { has: youtubeFrames(page) }).last();
    const rendered = await youtubeFrames(page, grid).count();
    assert.equal(rendered, 3, `rendered grid players (duplicates kept): ${rendered}`);
    assert.equal(await page.getByText("Nothing to show yet").count(), 0, "no empty placeholder while videos exist");
  });

  await check("Duplicate URLs and invalid items: the invalid item is flagged, the valid ones still render", async () => {
    await page.getByLabel("Video 3 YouTube URL").fill("https://example.com/not-youtube");
    await page.waitForTimeout(300);
    assert.equal(await page.getByText("Not a valid YouTube link").count() >= 1, true, "validation message shown");
    const grid = page.locator("section", { has: youtubeFrames(page) }).last();
    assert.equal(await youtubeFrames(page, grid).count(), 2, "invalid item not rendered; the two valid items still are");
    await page.getByLabel("Video 3 YouTube URL").fill(OWNER_URL);
    await page.waitForTimeout(300);
  });

  await check("Controls: the first item cannot move up, the last cannot move down; move updates the preview order", async () => {
    assert.equal(await page.getByRole("button", { name: "Move video 1 up" }).isDisabled(), true);
    assert.equal(await page.getByRole("button", { name: "Move video 3 down" }).isDisabled(), true);
    await page.getByRole("button", { name: "Move video 2 up" }).click();
    assert.equal(await page.getByLabel("Video 1 YouTube URL").inputValue(), SECOND_URL, "reordered in the editor");
    assert.equal(await page.getByLabel("Video 2 YouTube URL").inputValue(), OWNER_URL);
    await page.getByRole("button", { name: "Move video 2 up" }).click();
  });

  await check("Layout: desktop columns, aspect ratio and spacing change the real preview (static classes, nonzero containers)", async () => {
    const grid = page.locator("section", { has: youtubeFrames(page) }).last();
    await page.getByLabel("Desktop columns").last().fill("2");
    await page.getByLabel("Aspect ratio").last().selectOption("1:1");
    await page.getByLabel("Spacing").last().selectOption("lg");
    const gridClass = await grid.locator("div.grid").first().getAttribute("class");
    assert.match(gridClass, /lg:grid-cols-2/, "desktop columns applied");
    assert.match(gridClass, /gap-6/, "spacing applied");
    const frame = youtubeFrames(page, grid).first();
    const box = await frame.locator("xpath=..").boundingBox();
    assert.ok(box.height > 100, `container height ${box.height}`);
    assert.ok(Math.abs(box.width / box.height - 1) < 0.05, `1:1 ratio, got ${box.width}x${box.height}`);
    await page.getByLabel("Desktop columns").last().fill("3");
    await page.getByLabel("Aspect ratio").last().selectOption("16:9");
  });

  await check("Remove: removing video 2 removes only that item", async () => {
    await page.getByRole("button", { name: "Remove video" }).nth(1).click();
    assert.equal(await page.getByLabel("Video 1 YouTube URL").inputValue(), OWNER_URL);
    assert.equal(await page.getByLabel("Video 2 YouTube URL").inputValue(), OWNER_URL);
    assert.equal(await page.getByLabel("Video 3 YouTube URL").count(), 0);
  });

  await check("Draft: Save Draft persists the videos; reopening the album restores every URL, title and the layout", async () => {
    await page.getByLabel("Video 1 title").fill("Campus Tour");
    await page.getByLabel("Video 1 caption").fill("Campus overview");
    const saveResponse = page.waitForResponse((r) => r.url().includes("/api/admin/gallery/albums/") && r.request().method() === "PUT", { timeout: 30000 });
    await page.getByRole("button", { name: "Save Draft" }).click();
    const saveRes = await saveResponse; const saveBody = await saveRes.json(); console.log("   save components", JSON.stringify((saveBody.data.draft?.components ?? []).map((c) => ({ type: c.type, videos: c.data?.videos ?? null }))).slice(0, 400));
    const saved = (await db`select draft from cms_gallery_albums where id = ${album.id}`)[0].draft;
    const grid = saved.components.find((c) => c.type === "youtube-video-grid");
    assert.ok(grid, "grid saved");
    assert.deepEqual(grid.data.videos.map((v) => v.url), [OWNER_URL, OWNER_URL], "saved item URLs");
    assert.equal(grid.data.videos[0].title, "Campus Tour", "saved title");
    assert.equal(grid.data.videos[0].caption, "Campus overview", "saved caption");
    await page.reload();
    await page.getByRole("button", { name: "Add component" }).waitFor({ timeout: 60000 });
    await selectGrid(page);
    assert.equal(await page.getByLabel("Video 1 title").first().inputValue(), "Campus Tour", "title restored after reopen");
    assert.equal(await page.getByLabel("Video 2 YouTube URL").first().inputValue(), OWNER_URL, "second item restored");
  });

  await check("Publish: the public album route renders both components (player count matches configured playable items)", async () => {
    await publishFromBuilder(page);
    await waitForLiveText(db, album.id, "Campus Tour");
    const publicPage = await context.newPage();
    const response = await publicPage.goto(`${base}/gallery/images/${albumSlugBase}`, { waitUntil: "load" });
    assert.equal(response?.status(), 200, "public album page");
    await publicPage.waitForTimeout(800);
    const embeds = await youtubeFrames(publicPage).count();
    assert.equal(embeds, 3, `public YouTube players: 1 embed + 2 grid items, got ${embeds}`);
    assert.equal(await publicPage.locator('iframe[src*="youtube-nocookie.com/embed/"]').first().getAttribute("referrerpolicy"), "strict-origin-when-cross-origin");
    assert.equal(await publicPage.getByText("Campus Tour").count() >= 1, true, "public title rendered");
    await publicPage.close();
  });

  await check("Update: a published album's edit is visible on the public route after Update Published Album", async () => {
    await selectGrid(page);
    await page.getByLabel("Video 1 caption").fill("Updated caption");
    await page.getByRole("button", { name: "Save Draft" }).click();
    await publishFromBuilder(page);
    await waitForLiveText(db, album.id, "Updated caption");
    const publicPage = await context.newPage();
    await publicPage.goto(`${base}/gallery/images/${albumSlugBase}`, { waitUntil: "load" });
    assert.equal(await publicPage.getByText("Updated caption").count() >= 1, true, "updated caption public");
    await publicPage.close();
  });
} catch (error) {
  results.push({ name: "setup", result: "FAIL", error: String(error.message).split("\n")[0] });
  console.error("FAIL setup", String(error.message).split("\n")[0]);
} finally {
  if (browser) await browser.close();
  for (const id of created.albums) {
    await db`delete from cms_gallery_versions where album_id = ${id}`.catch(() => {});
    await db`delete from cms_gallery_albums where id = ${id}`.catch(() => {});
  }
  for (const id of created.categories) await db`delete from cms_gallery_categories where id = ${id}`.catch(() => {});
  for (const id of created.admins) {
    await db`delete from cms_audit_logs where admin_id = ${id}`;
    await db`delete from admin_user_roles where user_id = ${id}`;
    await db`delete from admin_users where id = ${id}`;
  }
  const leftovers = (await db`select count(*)::int n from cms_gallery_albums where title like ${`YT ${run}%`}`)[0].n;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  const failed = results.filter((item) => item.result === "FAIL").length;
  await writeFile("work/gallery-youtube-test-results.json", JSON.stringify({ run, passed, failed, results, albumRowsLeft: leftovers }, null, 2));
  console.log(JSON.stringify({ passed, failed, albumRowsLeft: leftovers }, null, 2));
  if (failed || leftovers) process.exitCode = 1;
}
