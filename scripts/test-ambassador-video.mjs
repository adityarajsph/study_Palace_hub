// Homepage Ambassador YouTube video, end-to-end on the isolated test server/database:
//  - the original video (65sJUo-Blqg) is unchanged on the public homepage and loaded into the editor
//  - the field accepts watch / youtu.be / shorts / embed links and converts them to the embed URL;
//    other links are refused (editor message + API 400)
//  - the editor preview iframe uses the saved URL with a referrer policy YouTube accepts
//  - until the section is scrolled into view only the video's still image is shown (no YouTube player is created
//    at page load - homepage performance, PROGRESS.md T1); in view the player is created and starts muted
//  - publishing a new URL changes the public iframe
//  - an empty URL shows "Video unavailable" instead of a broken iframe
// Creates one temporary admin and removes the __homepage document it created.
//   npm run test:ambassador-video
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiLogin, browserLogin, checker, createTempAdmin, hideDevOverlay, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = [];
const check = checker(results);
const adminIds = [];
let browser;
const ORIGINAL = "https://www.youtube.com/embed/65sJUo-Blqg?rel=0&modestbranding=1";
const NEW_ID = "GQE1qhbj-ag";
// The Ambassador player (other homepage sections embed YouTube videos too, some with the same IDs).
const TITLE = "Big Moment: Indian Ambassador at SamSMU";
const AMBASSADOR = `iframe[title="${TITLE}"]`;
const POSTER = "[data-video-poster=ambassador]";
const homepageRow = async () => (await db`select id, status from cms_pages where slug = '__homepage'`)[0] ?? null;

try {
  await assertServerUsesTestDatabase(db, base);
  assert.equal(await homepageRow(), null, "the isolated test DB must not already contain a homepage document");
  const admin = await createTempAdmin(db); adminIds.push(admin.id);
  browser = await chromium.launch({ headless: true });
  const visitor = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const ambassadorFrame = () => visitor.locator(AMBASSADOR);
  const openHome = async () => { await visitor.goto(`${base}/`, { waitUntil: "load", timeout: 180_000 }); await hideDevOverlay(visitor); };
  // Scrolls the Ambassador section into view and returns its player once it has been created.
  const scrollToPlayer = async () => {
    await visitor.locator(POSTER).scrollIntoViewIfNeeded();
    await ambassadorFrame().waitFor({ state: "attached", timeout: 15_000 });
    return ambassadorFrame();
  };

  await check("public homepage: the original Ambassador video, embeddable referrer policy, starts muted when scrolled into view", async () => {
    await openHome();
    assert.equal(await ambassadorFrame().count(), 0, "no player before the section is reached");
    assert.equal(await visitor.locator(POSTER).count(), 1, "still image shown before scrolling");
    assert.ok((await visitor.locator(POSTER).getAttribute("style"))?.includes("img.youtube.com/vi/65sJUo-Blqg/"), "still image of the original video");
    const frame = await scrollToPlayer();
    assert.equal(await frame.count(), 1);
    const src = new URL(await frame.getAttribute("src"));
    assert.equal(`${src.origin}${src.pathname}`, new URL(ORIGINAL).origin + new URL(ORIGINAL).pathname, "original video");
    for (const [key, value] of [...new URL(ORIGINAL).searchParams, ["autoplay", "1"], ["mute", "1"], ["enablejsapi", "1"]]) {
      assert.equal(src.searchParams.get(key), value, `original video, muted autoplay (${key}=${value})`);
    }
    assert.equal(await frame.getAttribute("referrerpolicy"), "strict-origin-when-cross-origin");
    assert.equal(await visitor.locator(POSTER).count(), 0, "still image replaced by the player");
  });

  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.on("dialog", (dialog) => dialog.accept());
  await browserLogin(page, base, admin);
  const settings = page.getByTestId("component-settings");
  await page.goto(`${base}/admin/dashboard/main-page`, { timeout: 180_000 });
  await page.getByTestId("component-counts").waitFor({ timeout: 180_000 });
  await hideDevOverlay(page);
  const row = page.locator('li[data-component-type="ambassador"]').first();
  await row.locator("button").first().click();
  await settings.and(page.locator(`[data-section-id="${await row.getAttribute("data-section-id")}"]`)).waitFor();
  const input = settings.getByLabel(/^YouTube video URL/);

  await check("editor: the original URL is loaded, a YouTube field (not a plain link) with validation", async () => {
    assert.equal(await input.inputValue(), ORIGINAL);
    await input.fill("https://vimeo.com/76979871");
    await settings.getByText(/Not a YouTube video link/).first().waitFor();
    await input.fill("javascript:alert(1)");
    await settings.getByText(/Not a YouTube video link/).first().waitFor();
  });

  await check("editor: watch / youtu.be / shorts links convert to the embed URL in the preview (with a referrer policy YouTube accepts)", async () => {
    for (const value of [`https://www.youtube.com/watch?v=${NEW_ID}`, `https://youtu.be/${NEW_ID}`, `https://www.youtube.com/shorts/${NEW_ID}`]) {
      await input.fill(value);
      await page.waitForFunction((id) => [...document.querySelectorAll("[data-home-page=editor] iframe")].some((frame) => frame.getAttribute("src")?.startsWith(`https://www.youtube.com/embed/${id}?rel=0&modestbranding=1`)), NEW_ID, { timeout: 10_000 });
    }
    const frame = page.locator(`[data-home-page=editor] iframe[src*="${NEW_ID}"]`).first();
    assert.equal(await frame.getAttribute("referrerpolicy"), "strict-origin-when-cross-origin");
  });

  await check("publishing a new URL changes the public video; an empty URL shows 'Video unavailable', never a broken iframe", async () => {
    await input.fill(`https://www.youtube.com/watch?v=${NEW_ID}`);
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    const confirmation = page.getByRole("alertdialog");
    await confirmation.waitFor();
    await confirmation.getByRole("button", { name: "Publish", exact: true }).click();
    const started = Date.now();
    while ((await homepageRow())?.status !== "published" && Date.now() - started < 60_000) await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal((await homepageRow())?.status, "published");
    await openHome();
    const frame = await scrollToPlayer();
    assert.equal(await frame.count(), 1, "new video on the public homepage");
    assert.ok((await frame.getAttribute("src")).startsWith(`https://www.youtube.com/embed/${NEW_ID}?rel=0&modestbranding=1`));
    assert.equal(await visitor.locator('iframe[src*="65sJUo-Blqg"]').count(), 0, "original video replaced");

    const api = await apiLogin(base, admin);
    const current = await (await api.get("/api/admin/homepage")).json();
    const sections = current.data.saved.sections;
    const bad = sections.map((section) => section.type === "ambassador" ? { ...section, data: { ...section.data, videoUrl: "https://vimeo.com/76979871" } } : section);
    assert.equal((await api.put("/api/admin/homepage", { data: { action: "draft", expectedVersion: current.data.version, sections: bad } })).status(), 400, "vimeo refused");
    const empty = sections.map((section) => section.type === "ambassador" ? { ...section, data: { ...section.data, videoUrl: "" } } : section);
    assert.equal((await api.put("/api/admin/homepage", { data: { action: "publish", expectedVersion: current.data.version, sections: empty } })).status(), 200);
    await openHome();
    assert.equal(await visitor.locator("[data-video-unavailable]").count(), 1, "fallback shown");
    assert.equal(await visitor.locator(POSTER).count(), 0, "no still image without a video");
    assert.equal(await visitor.locator(AMBASSADOR).count(), 0, "no iframe without a video");
    const latest = await (await api.get("/api/admin/homepage")).json();
    assert.equal((await api.put("/api/admin/homepage", { data: { action: "unpublish", expectedVersion: latest.data.version } })).status(), 200);
    await openHome();
    assert.ok((await (await scrollToPlayer()).getAttribute("src")).startsWith(ORIGINAL), "original video after unpublish");
    await api.dispose();
  });
} finally {
  if (browser) await browser.close();
  const row = await homepageRow();
  if (row) { await db`delete from cms_audit_logs where entity_id = ${row.id}`; await db`delete from cms_pages where id = ${row.id} and created_by in ${db(adminIds.length ? adminIds : ["00000000-0000-0000-0000-000000000000"])}`; }
  await removeTempAdmins(db, adminIds);
  const left = await homepageRow();
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  await mkdir("work", { recursive: true });
  await writeFile("work/ambassador-video-test-results.json", JSON.stringify({ passed, failed: results.length - passed, results, homepageLeft: Boolean(left) }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, homepageLeft: Boolean(left) }, null, 2));
  if (results.some((item) => item.result === "FAIL") || left) process.exitCode = 1;
}
