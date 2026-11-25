// Collections Overview shared-event editor regression (isolated *_test database + localhost test server).
// Run: node --env-file=.env.test scripts/test-collections-overview.mjs
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, request } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const adminId = randomUUID();
const password = randomBytes(24).toString("hex");
const collectionSlug = "__page-collections";
const upcomingSlug = "__page-upcoming-events";
const mediaId = randomUUID();
const mediaUrl = "/home/about-graduation.jpg";
const results = [];
let browser;
let context;
let page;
let failure;
let beforeCounts;
let afterCounts;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { results.push({ name, result: "FAIL", error: error.message.split("\n")[0] }); console.error("FAIL", name, "-", error.message.split("\n")[0]); if (page) { console.error("SETTINGS TEXT", await page.getByTestId("component-settings").innerText().catch(() => "unavailable")); console.error("SETTINGS INPUTS", await page.getByTestId("component-settings").locator("input,textarea").evaluateAll((nodes) => nodes.map((node) => [node.tagName, node.getAttribute("aria-label"), node.getAttribute("placeholder"), node.value, node.parentElement?.innerText.slice(0, 80)]).slice(0, 24)).catch(() => [])); } throw error; }
};
const counts = async () => (await db`select
  (select count(*)::int from countries) countries,
  (select count(*)::int from universities) universities,
  (select count(*)::int from cms_pages) pages,
  (select count(*)::int from cms_sections) sections,
  (select count(*)::int from cms_page_versions) versions,
  (select count(*)::int from cms_media) media,
  (select count(*)::int from admin_users) admins`)[0];
const fingerprint = async () => (await db`select
  (select md5(coalesce(string_agg(to_jsonb(c)::text, '' order by c.id), '')) from countries c) countries,
  (select md5(coalesce(string_agg(to_jsonb(u)::text, '' order by u.id), '')) from universities u) universities,
  (select md5(coalesce(string_agg(to_jsonb(p)::text, '' order by p.id), '')) from cms_pages p where p.slug not in (${collectionSlug}, ${upcomingSlug})) unrelated_pages`)[0];
const sourceState = async () => (await (await context.request.get(`${base}/api/admin/site-pages/upcoming-events`)).json()).data;
const pageState = async () => (await (await context.request.get(`${base}/api/admin/site-pages/collections`)).json()).data;
const put = (key, data) => context.request.put(`${base}/api/admin/site-pages/${key}`, { data, headers: { origin: base } });
const publicText = async (path) => {
  const view = await context.newPage();
  try { const response = await view.goto(`${base}${path}`, { waitUntil: "domcontentloaded", timeout: 90000 }); return { status: response?.status() ?? 0, text: (await view.locator("main").first().innerText()).replace(/\s+/g, " ") }; }
  finally { await view.close(); }
};

try {
  assert.equal(new URL(base).hostname, "localhost", "Browser tests are restricted to localhost");
  await assertServerUsesTestDatabase(db, base);
  assert.equal((await db`select count(*)::int n from cms_pages where slug in (${collectionSlug}, ${upcomingSlug})`)[0].n, 0, "Refusing to touch pre-existing event page CMS rows; clean the isolated test database first");
  beforeCounts = await counts();
  const beforeFingerprint = await fingerprint();
  const salt = randomBytes(16);
  const passwordHash = `scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`;
  await db`insert into admin_users (id,email,password_hash) values (${adminId},${`${adminId}@test.invalid`},${passwordHash})`;
  await db`insert into admin_user_roles (user_id,role_id) select ${adminId},id from admin_roles where name='content_admin'`;
  await db`insert into cms_media (id,file_name,file_url,mime_type,storage_key,storage_provider,uploaded_by,alt_text,folder) values (${mediaId},'collections-overview-test-image.jpg',${mediaUrl},'image/jpeg',${`collections-overview/${mediaId}.jpg`},'local',${adminId},'Isolated test image','/pages/collections-overview/')`;

  browser = await chromium.launch({ headless: true });
  context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  page = await context.newPage();
  const pageErrors = [];
  const dialogMessages = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("dialog", (dialog) => { dialogMessages.push(dialog.message()); void dialog.accept(); });
  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(`${adminId}@test.invalid`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL("**/admin/dashboard");

  const settings = page.getByTestId("component-settings");
  const select = async (type) => {
    const row = page.locator(`li[data-component-type="${type}"]`).first();
    await row.locator("button").first().click();
    await settings.waitFor();
    if (type.endsWith("-mirror")) await settings.locator(type.startsWith("upcoming") ? '[data-field="events"]' : '[data-field="groups"]').waitFor({ timeout: 30000 });
    return settings;
  };
  // The editor confirms destructive/visibility changes with the in-app modal (components/cms/AdminFeedbackProvider.tsx,
  // role="alertdialog"), not window.confirm: return its message and press its confirm (last) button.
  const confirmInApp = async () => {
    const dialog = page.getByRole("alertdialog");
    await dialog.waitFor({ timeout: 15000 });
    const message = await dialog.locator("#admin-confirm-message").innerText();
    await dialog.getByRole("button").last().click();
    await dialog.waitFor({ state: "detached", timeout: 15000 });
    return message;
  };
  const chooseImage = async (panel) => {
    await panel.getByRole("button", { name: "Choose image" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Choose an image" });
    await dialog.getByRole("button", { name: "collections-overview-test-image.jpg" }).click();
  };
  const bodyHas = async (path, marker) => { const response = await publicText(path); assert.equal(response.status, 200, `${path} status`); return response.text.includes(marker); };
  const waitForPut = (key) => page.waitForResponse((response) => response.url().includes(`/api/admin/site-pages/${key}`) && response.request().method() === "PUT", { timeout: 30000 });

  await check("Collections Overview exposes its three original components and fully editable banner", async () => {
    await page.goto(`${base}/admin/dashboard/pages/collections`);
    await page.getByTestId("component-counts").waitFor({ timeout: 90000 });
    assert.equal(await page.locator("ol[aria-label='Page components'] > li").count(), 3);
    const banner = await select("page-banner");
    assert.equal(await banner.getByLabel("Title", { exact: true }).inputValue(), "Events & Collections");
    assert.equal(await banner.getByLabel(/^Subtitle/).inputValue(), "Stay updated with our latest webinars, educational fairs, and events");
    await banner.getByLabel("Title", { exact: true }).fill(`Events QA ${run}`);
    await banner.getByLabel(/^Subtitle/).fill(`Collections shared events test ${run}`);
    await chooseImage(banner);
    assert.equal(await banner.getByLabel("Background image").inputValue(), mediaUrl);
    assert.equal(await banner.getByLabel("Photo opacity").inputValue(), "0.6");
  });

  let upcomingMarker = `Upcoming QA ${run}`;
  let pastMarker = `Past QA ${run}`;
  await check("Upcoming mirror edits canonical event data, supports add/reorder/duplicate/remove and Media Library images", async () => {
    // Fixtures (2026-11-24). The shared Upcoming Events page no longer ships built-in demo events or year groups
    // (UpcomingEventsGrid / PreviousEventsSection DEFAULT_CONTENT: "No demo events"; public pages show live Event
    // records). This test used to edit those 6 demo events and 2 demo year groups (12 + 8), so it now constructs the
    // same data itself: one UI edit makes the shared draft savable, then the saved originals are re-saved through the
    // admin API with 6 explicit upcoming events and 2 explicit year groups. The rows carry free-text dates, so nothing
    // depends on today's date. Only this run's __page-upcoming-events row is written (removed in `finally`).
    let panel = await select("upcoming-events-mirror");
    assert.ok(await panel.getByText("shared with Collections › Upcoming Events").count());
    let rows = panel.locator('[data-field="events"] > [data-row]');
    assert.equal(await rows.count(), 0, "the shared page starts without built-in demo events");
    await panel.getByRole("button", { name: "Add event", exact: true }).click();
    await rows.nth(0).getByLabel("Event title / city (card title)").fill(`Fixture seed ${run}`);
    const seedPut = waitForPut("upcoming-events");
    await panel.getByRole("button", { name: "Save shared event draft" }).click();
    const seedResponse = await seedPut;
    assert.equal(seedResponse.status(), 200, await seedResponse.text());
    const seeded = await sourceState();
    const upcomingFixture = (i) => ({ _id: randomUUID(), city: `Fixture event ${i + 1} ${run}`, date: `${10 + i},`, month: "July", time: "10:00 AM ONWARDS", venue: `Fixture venue ${i + 1}`, address: `Fixture address ${i + 1}`, image: "", imageAlt: "", category: i % 2 ? "Guidance" : "Medical", registerHref: "/contact-us", archived: false });
    const pastFixture = (year, i) => ({ _id: randomUUID(), city: `Fixture past ${year}-${i + 1} ${run}`, date: `${i + 1} JUNE`, venue: `Past fixture venue ${i + 1}`, address: `Past fixture address ${i + 1}`, image: "", imageAlt: "", registerHref: "", archived: false });
    const fixtureSections = seeded.saved.sections.map((section) => section.type === "upcoming-events"
      ? { ...section, data: { ...section.data, events: Array.from({ length: 6 }, (_, i) => upcomingFixture(i)) } }
      : section.type === "previous-events"
        ? { ...section, data: { ...section.data, groups: [{ year: "2025", events: Array.from({ length: 12 }, (_, i) => pastFixture("2025", i)) }, { year: "2024", events: Array.from({ length: 8 }, (_, i) => pastFixture("2024", i)) }] } }
        : section);
    assert.ok(fixtureSections.some((section) => section.type === "previous-events"), "the shared page has its previous-events component");
    const fixtureResponse = await put("upcoming-events", { action: "draft", expectedVersion: seeded.version, sections: fixtureSections });
    assert.equal(fixtureResponse.status(), 200, await fixtureResponse.text());
    await page.reload();
    await page.getByTestId("component-counts").waitFor({ timeout: 90000 });
    panel = await select("upcoming-events-mirror");
    rows = panel.locator('[data-field="events"] > [data-row]');
    assert.equal(await rows.count(), 6, "loads all existing upcoming events");
    assert.equal(await rows.nth(0).getByLabel("Event title / city (card title)").inputValue(), `Fixture event 1 ${run}`);
    const first = rows.nth(0);
    await first.getByLabel("Event title / city (card title)").fill(upcomingMarker);
    await first.locator("input").nth(1).fill("24,");
    await first.locator("input").nth(2).fill("June");
    await first.getByLabel("Time").fill("2:30 PM ONWARDS");
    await first.getByLabel("Venue").fill(`Test venue ${run}`);
    await first.getByLabel("Address").fill(`Test address ${run}`);
    await first.getByLabel("Registration / details link").fill("/contact-us");
    await first.getByLabel("Photo alt text").fill(`Accessible event photo ${run}`);
    await chooseImage(first);
    await panel.getByRole("button", { name: "Add event", exact: true }).click();
    const afterAdd = panel.locator('[data-field="events"] > [data-row]');
    assert.equal(await afterAdd.count(), 7);
    const added = afterAdd.nth(6);
    await added.getByLabel("Event title / city (card title)").fill(`Added event ${run}`);
    await added.locator("input").nth(1).fill("25,");
    await added.locator("input").nth(2).fill("June");
    await added.getByLabel("Time").fill("3:00 PM ONWARDS");
    await added.getByLabel("Venue").fill(`Added venue ${run}`);
    await added.getByLabel("Address").fill(`Added address ${run}`);
    await added.getByLabel("Category").fill("Medical");
    await added.getByLabel("Registration / details link").fill("/contact-us");
    await added.getByLabel(/^Archived/).click();
    assert.match(await confirmInApp(), /both Upcoming Events and Collections Overview/i, "archiving confirms its impact on both public pages");
    assert.equal(await added.getByLabel(/^Archived/).isChecked(), true, "archived after confirming");
    await added.getByRole("button", { name: "Move Event up" }).click();
    const reordered = panel.locator('[data-field="events"] > [data-row]');
    assert.equal(await reordered.nth(5).getByLabel("Event title / city (card title)").inputValue(), `Added event ${run}`);
    await reordered.nth(5).getByRole("button", { name: "Duplicate Event 6" }).click();
    assert.equal(await panel.locator('[data-field="events"] > [data-row]').count(), 8);
    await panel.locator('[data-field="events"] > [data-row]').nth(6).getByRole("button", { name: "Remove Event 7" }).click();
    assert.match(await confirmInApp(), /both Upcoming Events and Collections Overview/i, "removing a shared event confirms its impact on both public pages");
    assert.equal(await panel.locator('[data-field="events"] > [data-row]').count(), 7);
    const eventIds = await panel.locator('[data-field="events"] > [data-row]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-row")));
    assert.equal(new Set(eventIds).size, 7, "event cards remain distinct in the editor after reordering and duplication removal");
  });

  await check("Previous mirror edits every existing year-group event field and preserves source group design", async () => {
    const panel = await select("previous-events-mirror");
    const groups = panel.locator('[data-field="groups"] > [data-row]');
    assert.equal(await groups.count(), 2, "loads both previous-event year groups");
    assert.equal(await groups.nth(0).locator('[data-field="events"] > [data-row]').count(), 12);
    await groups.nth(1).getByRole("button").first().click();
    assert.equal(await groups.nth(1).locator('[data-field="events"] > [data-row]').count(), 8);
    const first = groups.nth(0).locator('[data-field="events"] > [data-row]').first();
    await first.getByLabel("Event title / city (card title)").fill(pastMarker);
    await first.getByLabel("Date (badge)").fill("24 JUNE");
    await first.getByLabel("Venue").fill(`Past venue ${run}`);
    await first.getByLabel("Address").fill(`Past address ${run}`);
    await first.getByLabel("Photo alt text").fill(`Past event photo ${run}`);
    await first.getByLabel("Event link").fill("/contact-us");
    await chooseImage(first);
  });

  await check("Save Draft saves both versions without changing public pages; reload and private preview retain canonical data", async () => {
    const [pagePut, eventPut] = [waitForPut("collections"), waitForPut("upcoming-events")];
    await page.getByRole("button", { name: "Save Draft" }).click();
    assert.equal((await (await pagePut).json()).data.status, "draft");
    assert.equal((await (await eventPut).json()).data.status, "draft");
    await page.reload();
    await page.getByTestId("component-counts").waitFor({ timeout: 90000 });
    const panel = await select("upcoming-events-mirror");
    assert.equal(await panel.locator('[data-field="events"] > [data-row]').count(), 7);
    assert.equal(await panel.locator('[data-field="events"] > [data-row]').nth(0).getByLabel("Event title / city (card title)").inputValue(), upcomingMarker);
    assert.equal(await panel.locator('[data-field="events"] > [data-row]').nth(0).getByLabel("Photo alt text").inputValue(), `Accessible event photo ${run}`);
    assert.equal(await bodyHas("/collections", upcomingMarker), false);
    assert.equal(await bodyHas("/collections/upcoming-event", upcomingMarker), false);
    const [popup] = await Promise.all([page.waitForEvent("popup"), page.getByRole("button", { name: "Full page preview" }).click()]);
    await popup.getByText(upcomingMarker, { exact: true }).first().waitFor({ timeout: 60000 });
    await popup.close();
  });

  await check("Collections page visibility/order publishes independently from shared event content", async () => {
    const panel = await select("previous-events-mirror");
    await panel.getByLabel("Show on Collections Overview").uncheck();
    const [response] = await Promise.all([waitForPut("collections"), page.getByRole("button", { name: "Publish", exact: true }).click()]);
    assert.equal(response.status(), 200, await response.text());
    assert.equal(await bodyHas("/collections", upcomingMarker), false, "events are still unpublished");
    assert.equal(await bodyHas("/collections/upcoming-event", pastMarker), false, "the upcoming page remains independent");
    assert.equal(await bodyHas("/collections", pastMarker), false, "Overview section visibility is private until the page is published");
    await page.reload();
    await page.getByTestId("component-counts").waitFor({ timeout: 90000 });
    await select("upcoming-events-mirror");
    const [publish] = await Promise.all([waitForPut("upcoming-events"), page.getByRole("button", { name: "Publish shared events", exact: true }).click()]);
    assert.equal(publish.status(), 200, await publish.text());
    assert.equal(await bodyHas("/collections", upcomingMarker), true);
    assert.equal(await bodyHas("/collections/upcoming-event", upcomingMarker), true);
    assert.equal(await bodyHas("/collections", pastMarker), false, "Overview visibility is page-specific");
    assert.equal(await bodyHas("/collections/upcoming-event", pastMarker), true, "the Upcoming Events page still shows its previous events");
  });

  await check("Published event revisions stay isolated from draft edits; republish updates both public pages; unpublish restores originals", async () => {
    await page.reload();
    await page.getByTestId("component-counts").waitFor({ timeout: 90000 });
    const panel = await select("upcoming-events-mirror");
    const events = panel.locator('[data-field="events"] > [data-row]');
    const draftMarker = `Draft only ${run}`;
    await events.nth(0).getByLabel("Event title / city (card title)").fill(draftMarker);
    const [draftResponse] = await Promise.all([waitForPut("upcoming-events"), panel.getByRole("button", { name: "Save shared event draft" }).click()]);
    assert.equal(draftResponse.status(), 200, await draftResponse.text());
    assert.equal(await bodyHas("/collections", upcomingMarker), true);
    assert.equal(await bodyHas("/collections", draftMarker), false);
    const [publishedResponse] = await Promise.all([waitForPut("upcoming-events"), page.getByRole("button", { name: "Publish shared event updates" }).click()]);
    assert.equal(publishedResponse.status(), 200, await publishedResponse.text());
    assert.equal(await bodyHas("/collections", draftMarker), true);
    assert.equal(await bodyHas("/collections/upcoming-event", draftMarker), true);
    const live = await sourceState();
    const unsafeSections = structuredClone(live.saved.sections);
    const upcoming = unsafeSections.find((section) => section.type === "upcoming-events");
    upcoming.data.events[0].registerHref = "javascript:alert(1)";
    assert.equal((await put("upcoming-events", { action: "draft", expectedVersion: live.version, sections: unsafeSections })).status(), 400, "unsafe URLs rejected server-side");
    const anonymous = await request.newContext();
    assert.equal((await anonymous.get(`${base}/api/admin/site-pages/upcoming-events`)).status(), 401);
    await anonymous.dispose();
    const duplicateIds = structuredClone(live.saved.sections);
    const duplicateEvents = duplicateIds.find((section) => section.type === "upcoming-events").data.events;
    duplicateEvents[1]._id = duplicateEvents[0]._id;
    assert.equal((await put("upcoming-events", { action: "draft", expectedVersion: live.version, sections: duplicateIds })).status(), 400, "duplicate stable event IDs are rejected");
    assert.equal((await put("upcoming-events", { action: "draft", expectedVersion: live.version - 1, sections: live.saved.sections })).status(), 409, "stale saves are rejected");
    const invalidMedia = structuredClone(live.saved.sections);
    invalidMedia.find((section) => section.type === "upcoming-events").data.events[0].image = `/uploads/cms/${randomUUID()}.jpg`;
    assert.equal((await put("upcoming-events", { action: "draft", expectedVersion: live.version, sections: invalidMedia })).status(), 400, "unregistered upload image rejected");
    const [unpublishResponse] = await Promise.all([waitForPut("upcoming-events"), page.getByRole("button", { name: "Unpublish shared events", exact: true }).click()]);
    assert.equal(unpublishResponse.status(), 200, await unpublishResponse.text());
    assert.equal(await bodyHas("/collections", draftMarker), false);
    assert.equal(await bodyHas("/collections/upcoming-event", draftMarker), false);
  });

  await check("CMS page/version records persist expected edits and unrelated catalog/page records are unchanged", async () => {
    const shared = await sourceState();
    const overview = await pageState();
    assert.equal(shared.saved.sections.find((section) => section.type === "upcoming-events").data.events.length, 7);
    const storedEvents = shared.saved.sections.find((section) => section.type === "upcoming-events").data.events;
    assert.ok(storedEvents.every((event) => typeof event._id === "string" && event._id.length > 0), "stable event IDs persist in the canonical event document");
    assert.equal(new Set(storedEvents.map((event) => event._id)).size, 7, "event IDs are unique after reorder/duplicate/remove");
    assert.equal(shared.saved.sections.find((section) => section.type === "previous-events").data.groups[0].events.length, 12);
    assert.equal(overview.saved.sections.find((section) => section.type === "page-banner").data.title, `Events QA ${run}`);
    assert.equal(overview.saved.sections.find((section) => section.type === "previous-events-mirror").visible, false);
    assert.ok(shared.version >= 5, "draft/publish revisions were versioned");
    assert.deepEqual(await fingerprint(), beforeFingerprint);
  });

  await check("responsive editor has no horizontal overflow at 320, 390, 768, 1024, 1440 and 1920px", async () => {
    for (const width of [320, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, `${width}px overflow`);
    }
    assert.deepEqual(pageErrors, [], `Browser errors: ${pageErrors.join(" | ")}`);
  });
} catch (error) {
  failure = error;
} finally {
  if (context) {
    for (const [key, slug] of [["upcoming-events", upcomingSlug], ["collections", collectionSlug]]) {
      try {
        const [row] = await db`select id,status from cms_pages where slug=${slug}`;
        if (row?.status === "published") {
          const state = (await (await context.request.get(`${base}/api/admin/site-pages/${key}`)).json()).data;
          await put(key, { action: "unpublish", expectedVersion: state.version });
        }
      } catch { /* rows are removed below; the test result still reports failed publication cleanup via leftover counts */ }
    }
  }
  await db`delete from cms_pages where slug in (${collectionSlug}, ${upcomingSlug})`;
  await db`delete from cms_media where id=${mediaId}`;
  await db`delete from cms_audit_logs where admin_id=${adminId}`;
  await db`delete from admin_sessions where admin_id=${adminId}`;
  await db`delete from admin_user_roles where user_id=${adminId}`;
  await db`delete from admin_users where id=${adminId}`;
  if (browser) await browser.close();
  afterCounts = await counts();
  const remainingPages = (await db`select count(*)::int n from cms_pages where slug in (${collectionSlug}, ${upcomingSlug})`)[0].n;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  const failed = results.length - passed + (failure ? 1 : 0);
  await mkdir("work", { recursive: true });
  await writeFile("work/collections-overview-test-results.json", JSON.stringify({ run, passed, failed, results, beforeCounts, afterCounts, remainingPages, cleanup: { temporaryCmsPages: remainingPages === 0, mediaDeleted: !afterCounts || beforeCounts.media === afterCounts.media, adminDeleted: !afterCounts || beforeCounts.admins === afterCounts.admins }, error: failure?.message ?? null }, null, 2));
  console.log(JSON.stringify({ passed, failed, beforeCounts, afterCounts, remainingPages, error: failure?.message ?? null }, null, 2));
}

if (failure) process.exitCode = 1;
