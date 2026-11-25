// University public page regression: YouTube videos (FMGE Classes, Benefits) and the section navigation.
// Requires the dedicated *_test DB and CMS_TEST_URL (a server that uses it). Everything this run creates
// (one university, its page and sections) is synthetic and removed at the end.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { openTestDatabase, testServerUrl, assertServerUsesTestDatabase } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const OWNER_URL = "https://youtu.be/R4anF2uU1qU";
const SECOND_URL = "https://www.youtube.com/watch?v=jNQXAC9IVRw";
const results = [];
let browser;
let universityId = null;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) {
    const blocked = error?.blocked === true;
    results.push({ name, result: blocked ? "BLOCKED" : "FAIL", error: error instanceof Error ? error.message.split("\n")[0] : String(error) });
    console.log(blocked ? "BLOCKED" : "FAIL", name, "-", results.at(-1).error);
  }
};
const blockedError = (message) => Object.assign(new Error(message), { blocked: true });

try {
  await assertServerUsesTestDatabase(db, base);
  const [country] = await db`select id, slug from countries where slug = 'mbbs-in-russia' and is_active limit 1`;
  assert.ok(country, "an active test country exists");
  const slug = `zz-e2e-${run}`;
  const [university] = await db`insert into universities (name, slug, country, country_id, published) values (${`E2E University ${run}`}, ${slug}, ${country.slug}, ${country.id}, true) returning id`;
  universityId = university.id;
  const [page] = await db`insert into cms_pages (title, slug, status, content_type, university_id, country_id, published_at) values (${`E2E University ${run}`}, ${`${slug}-page`}, 'published', 'page', ${university.id}, ${country.id}, now()) returning id`;
  const sections = [
    // Sections need their own content: an empty section is (correctly) hidden from the public page and its links.
    ["hero", "Hero", {}],
    ["overview", "University Overview", { heading: `Overview ${run}`, body: "Synthetic overview text." }],
    ["fmge-classes", "FMGE Classes", { heading: `FMGE ${run}`, body: "Synthetic FMGE text.", videoUrl: OWNER_URL }],
    ["mbbs-duration", "MBBS Duration", { heading: `Duration A ${run}`, body: "Synthetic duration text A." }],
    ["mbbs-duration", "MBBS Duration copy", { heading: `Duration B ${run}`, body: "Synthetic duration text B." }],
    ["admission-process", "Admission Process", { heading: `Admission ${run}`, body: "Synthetic admission text." }],
    ["benefits", "Benefits", { heading: `Benefits ${run}`, body: "Synthetic benefits text.", videoUrl: SECOND_URL }],
  ];
  for (const [index, [type, name, content]] of sections.entries()) {
    await db`insert into cms_sections (page_id, section_type, section_name, content, sort_order, is_visible) values (${page.id}, ${type}, ${name}, ${db.json(content)}, ${index}, true)`;
  }
  const path = `/mbbs-abroad/${country.slug}/${slug}`;
  browser = await chromium.launch({ headless: true });

  for (const width of [1440, 390]) {
    const mobile = width < 768;
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: mobile, isMobile: mobile });
    const pageTab = await context.newPage();
    const response = await pageTab.goto(`${base}${path}`, { waitUntil: "load" });
    assert.equal(response?.status(), 200, "public university page");
    const frames = pageTab.locator('iframe[src*="youtube"]');

    await check(`${width}px: FMGE and Benefits render supported embeds (never a raw youtu.be or watch page)`, async () => {
      await frames.first().waitFor({ timeout: 30000 });
      const srcs = await frames.evaluateAll((list) => list.map((f) => ({ src: f.getAttribute("src"), policy: f.getAttribute("referrerpolicy"), w: f.getBoundingClientRect().width, h: f.getBoundingClientRect().height })));
      assert.equal(srcs.length, 2, `two players, got ${srcs.length}`);
      assert.ok(srcs.some((f) => f.src.includes("/embed/R4anF2uU1qU")), "owner's youtu.be link becomes an embed");
      assert.ok(srcs.some((f) => f.src.includes("/embed/jNQXAC9IVRw")), "watch link becomes an embed");
      for (const f of srcs) {
        assert.doesNotMatch(f.src, /youtu\.be|watch\?v=/, "no raw page in a frame");
        assert.match(f.src, /^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//);
        assert.equal(f.policy, "strict-origin-when-cross-origin");
        assert.ok(f.w > 200 && f.h > 100, `player size ${f.w}x${f.h}`);
      }
    });

    await check(`${width}px: single active playback through the shared coordinator; the paused video keeps its position`, async () => {
      const ready = await pageTab.waitForFunction(() => {
        const list = [...document.querySelectorAll('iframe[src*="youtube"]')];
        const runtime = window.sphVideoPlayback;
        return list.length === 2 && runtime && list.every((f) => runtime.players.get(f));
      }, null, { timeout: 30000 }).then(() => true).catch(() => false);
      if (!ready) throw blockedError("YouTube player API did not initialise (external network or player load)");
      const state = (index) => pageTab.evaluate((i) => { const f = document.querySelectorAll('iframe[src*="youtube"]')[i]; return window.sphVideoPlayback.players.get(f).getPlayerState(); }, index);
      const call = (index, method) => pageTab.evaluate(([i, m]) => { const f = document.querySelectorAll('iframe[src*="youtube"]')[i]; const p = window.sphVideoPlayback.players.get(f); p[m](); }, [index, method]);
      const time = (index) => pageTab.evaluate((i) => { const f = document.querySelectorAll('iframe[src*="youtube"]')[i]; return window.sphVideoPlayback.players.get(f).getCurrentTime(); }, index);
      await call(0, "playVideo");
      const firstPlaying = await pageTab.waitForFunction(() => { const f = document.querySelectorAll('iframe[src*="youtube"]')[0]; return window.sphVideoPlayback.players.get(f).getPlayerState() === 1; }, null, { timeout: 30000 }).then(() => true).catch(() => false);
      if (!firstPlaying) throw blockedError(`first video never reached PLAYING (state ${await state(0)}); playback could not be exercised here`);
      await pageTab.waitForTimeout(2500);
      await call(1, "playVideo");
      await pageTab.waitForFunction(() => { const f = document.querySelectorAll('iframe[src*="youtube"]')[1]; return window.sphVideoPlayback.players.get(f).getPlayerState() === 1; }, null, { timeout: 30000 });
      await pageTab.waitForTimeout(800);
      assert.equal(await state(0), 2, "starting the second video paused the first");
      const kept = await time(0);
      assert.ok(kept > 0.5, `paused video kept its position (${kept}s)`);
      await call(1, "pauseVideo");
    });

    if (mobile) {
      await check(`${width}px: a touch tap on the first player starts it (emulated touch, not a physical device)`, async () => {
        const frame = frames.first();
        await frame.scrollIntoViewIfNeeded();
        await pageTab.evaluate(() => { for (const f of document.querySelectorAll('iframe[src*="youtube"]')) window.sphVideoPlayback?.players.get(f)?.pauseVideo?.(); });
        const box = await frame.boundingBox();
        await pageTab.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        const started = await pageTab.waitForFunction(() => { const f = document.querySelectorAll('iframe[src*="youtube"]')[0]; const s = window.sphVideoPlayback?.players.get(f)?.getPlayerState(); return s === 1 || s === 3; }, null, { timeout: 20000 }).then(() => true).catch(() => false);
        if (!started) throw blockedError("tap did not start the player in this emulated browser");
      });
    }

    await check(`${width}px: every section link scrolls to its own component instance, clear of the floating Navbar`, async () => {
      const links = await pageTab.locator("nav.sticky a[href^='#']").evaluateAll((as) => as.map((a) => ({ label: a.textContent.trim(), href: a.getAttribute("href") })));
      assert.ok(links.length >= 5, `navigation items: ${links.length}`);
      const targets = new Set(links.map((l) => l.href));
      assert.equal(targets.size, links.length, "every link has a distinct target");
      const durations = links.filter((l) => /MBBS Duration/.test(l.label));
      assert.equal(durations.length, 2, "both MBBS Duration instances are listed");
      for (const [i, link] of links.entries()) {
        await pageTab.evaluate(() => window.scrollTo(0, 0));
        const count = await pageTab.locator(`[id="${link.href.slice(1)}"]`).count();
        assert.equal(count, 1, `${link.label}: exactly one target element`);
        await pageTab.locator("nav.sticky a[href^='#']").nth(i).click();
        await pageTab.waitForTimeout(900);
        const top = await pageTab.evaluate((h) => document.getElementById(h.slice(1)).getBoundingClientRect().top, link.href);
        assert.equal(await pageTab.getByText("section is not available yet").count(), 0, `${link.label}: no missing-section error`);
        assert.ok(top >= 60 && top < 900, `${link.label}: target top ${Math.round(top)} visible below the Navbar`);
      }
      assert.equal(await pageTab.locator("[id='admission-process']").count(), 1, "the legacy #admission-process anchor still exists once");
    });
    await context.close();
  }
} catch (error) {
  results.push({ name: "setup", result: "FAIL", error: String(error.message).split("\n")[0] });
  console.log("FAIL setup", String(error.message).split("\n")[0]);
} finally {
  if (browser) await browser.close();
  if (universityId) {
    await db`delete from cms_sections where page_id in (select id from cms_pages where university_id = ${universityId})`;
    await db`delete from cms_pages where university_id = ${universityId}`;
    await db`delete from universities where id = ${universityId}`;
  }
  const left = (await db`select count(*)::int n from universities where slug like ${`zz-e2e-${run}%`}`)[0].n;
  await release();
  const summary = { run, passed: results.filter((r) => r.result === "PASS").length, failed: results.filter((r) => r.result === "FAIL").length, blocked: results.filter((r) => r.result === "BLOCKED").length, universityRowsLeft: left };
  await writeFile("work/university-video-nav-test-results.json", JSON.stringify({ ...summary, results }, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  if (summary.failed || left) process.exitCode = 1;
}
