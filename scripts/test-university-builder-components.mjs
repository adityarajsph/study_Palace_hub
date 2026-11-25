// University Page Builder: all 16 standard components, editor/public preview modes, counts,
// editing, save/reload, ordering, visibility, responsive layout and request/performance checks.
// Runs ONLY against the isolated test database and test server (scripts/lib/test-safety.mjs) using
// a temporary fixture university that is deleted afterwards.   npm run test:builder-components
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const adminId = randomUUID();
const password = randomBytes(24).toString("hex");
const universityId = randomUUID();
const pageId = randomUUID();
const slug = `zz-builder-components-${run}`;
const results = [];
const audit = {};
let browser;
let fixtureCreated = false;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { results.push({ name, result: "FAIL", error: error.message.split("\n")[0] }); console.log("FAIL", name, "-", error.message.split("\n")[0]); }
};

// The 16 standard components: [type, name in the builder, fixture data, state]. Two are hidden and two are empty.
const STANDARD = [
  ["hero", "Hero", { title: `Fixture hero ${run}`, subtitle: "Fixture subtitle" }],
  ["overview", "Overview", { titleGreen: `Overview green ${run}`, paragraphs: ["Overview paragraph"] }],
  ["accreditation", "Accreditation", { heading: `Accreditation heading ${run}`, items: [{ title: "Recognition A", description: "Recognition details" }] }],
  ["fmge-classes", "FMGE Classes", { title: `FMGE title ${run}`, intro: "FMGE intro", items: [{ title: "Mock tests", description: "" }] }],
  ["why-choose-us", "Why Choose Us", { titleGreen: `Why green ${run}`, subtitle: "Why intro", items: [{ title: "Reason one", description: "Reason details" }] }],
  ["eligibility", "Eligibility", { heading: `Eligibility heading ${run}`, items: [{ title: "Criterion one", description: "Criterion details" }] }],
  ["mbbs-duration", "MBBS Duration", { titleGreen: `Duration green ${run}`, items: [{ title: "Pre-clinical", description: "Years one and two", duration: "2 YEARS" }] }],
  ["admission-process", "Admission Process", { title: `Admission title ${run}`, items: [{ title: "Apply online", description: "Step details" }] }],
  ["documents", "Documents", { items: [] }, "empty"],
  ["benefits", "Benefits", {}, "empty"],
  ["fees-structure", "Fee Structure", { titleGreen: `Fees green ${run}`, feeCards: [{ year: "1st Year", rows: [{ label: "Tuition", value: "5000 USD" }], total: "5000 USD", highlight: true }] }],
  ["faculty", "Faculty", { title: `Faculty title ${run}`, items: [{ title: "Faculty member", description: "Bio", department: "Anatomy", designation: "Professor" }] }, "hidden"],
  ["hostel-facilities", "Hostel & Facilities", { title: `Hostel title ${run}`, items: [{ title: "Wi-Fi", description: "Facility details" }] }],
  ["events", "Events", { titleMain: `Events main ${run}`, items: [{ title: "Orientation", description: "Event details", date: "September" }] }, "hidden"],
  ["testimonials", "Student Testimonials", { heading: `Students say ${run}`, testimonials: [{ name: "Student A", role: "MBBS student", quote: "Helpful guidance", image: "" }] }],
  ["faq", "FAQ", { heading: `FAQ heading ${run}`, faqs: [{ question: `Fixture question ${run}?`, answer: "Fixture answer" }] }],
].map(([type, name, data, state], index) => ({ id: randomUUID(), type, name, data, state: state ?? "content", index }));
// Edit made through the settings panel for every component, and the text that must reach the preview.
const EDITS = {
  hero: ["Hero title", `Edited hero ${run}`], overview: ["Title (green part)", `Edited overview ${run}`],
  accreditation: ["Heading", `Edited accreditation ${run}`], "fmge-classes": ["Title", `Edited FMGE ${run}`],
  "why-choose-us": ["Title (green part)", `Edited why ${run}`], eligibility: ["Heading", `Edited eligibility ${run}`],
  "mbbs-duration": ["Title (green part)", `Edited duration ${run}`], "admission-process": ["Title", `Edited admission ${run}`],
  documents: ["Title (green part)", `Edited documents ${run}`], benefits: ["Title (green part)", `Edited benefits ${run}`],
  "fees-structure": ["Title (green part)", `Edited fees ${run}`], faculty: ["Title", `Edited faculty ${run}`],
  "hostel-facilities": ["Title", `Edited hostel ${run}`], events: ["Title (main)", `Edited events ${run}`],
  testimonials: ["Student name", `Edited student ${run}`], faq: ["Question", `Edited question ${run}`],
};
const featured = (await db`select file_url from cms_media order by created_at limit 1`)[0]?.file_url ?? null;

try {
  await assertServerUsesTestDatabase(db, base);
  const [country] = await db`select id, name, slug from countries where is_active order by sort_order limit 1`;
  await db.begin(async (tx) => {
    await tx`insert into universities (id, name, slug, country, country_id, published, city, featured_image) values (${universityId}, ${`Builder Fixture University ${run}`}, ${slug}, ${country.name}, ${country.id}, false, 'Fixture City', ${featured})`;
    await tx`insert into cms_pages (id, title, slug, status, content_type, university_id, country_id) values (${pageId}, ${`Builder Fixture University ${run}`}, ${`university-${universityId}`}, 'draft', 'page', ${universityId}, ${country.id})`;
    for (const section of STANDARD) await tx`insert into cms_sections (id, page_id, section_type, section_name, content, sort_order, is_visible) values (${section.id}, ${pageId}, ${section.type}, ${section.name === "Overview" ? "University Overview" : section.name}, ${tx.json(section.data)}, ${section.index + 1}, ${section.state !== "hidden"})`;
  });
  fixtureCreated = true;
  const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${adminId}, ${`${adminId}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id, role_id) select ${adminId}, id from admin_roles where name = 'content_admin'`;

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", (dialog) => void dialog.accept());
  const pagePath = `/api/admin/universities/${universityId}/page`;
  const requests = [];
  page.on("request", (request) => { const url = request.url().replace(base, ""); if (url.startsWith("/api/admin/")) requests.push(`${request.method()} ${url.split("?")[0]}`); });
  const count = (entry) => requests.filter((item) => item === entry).length;

  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(`${adminId}@test.invalid`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL("**/admin/dashboard");
  const builderUrl = `${base}/admin/dashboard/universities/${universityId}/builder`;
  const openBuilder = async () => { await page.goto(builderUrl); await page.getByTestId("component-counts").waitFor({ state: "attached", timeout: 120000 });
    // The Next.js development-mode indicator (absent in production) overlaps the mobile tab bar.
    await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
    await page.waitForTimeout(800); };
  await openBuilder();

  const canvas = page.locator("[data-builder-canvas]");
  const frames = canvas.locator("[data-preview-mode=editor] > [data-section-id]");
  const frame = (section) => canvas.locator(`[data-section-id="${section.id}"]`);
  const row = (name) => page.locator(`li[data-component-name="${name}"]`).first();
  const settings = page.getByTestId("component-settings");
  const select = async (section) => { await row(section.name).locator("button").first().click(); await settings.and(page.locator(`[data-section-id="${section.id}"]`)).waitFor(); return settings; };
  /** Polls until the deferred preview has caught up with the editor state. */
  const eventually = async (read, expected, message) => {
    let actual;
    for (let attempt = 0; attempt < 40; attempt += 1) { actual = await read(); if (JSON.stringify(actual) === JSON.stringify(expected)) return; await page.waitForTimeout(150); }
    assert.deepEqual(actual, expected, message);
  };
  const setView = async (mode) => { await page.getByRole("button", { name: mode === "editor" ? "Editor view" : "Public view" }).click(); await page.waitForTimeout(400); };

  await check("A. registry: all 16 standard types are listed, have an editor and a preview renderer", async () => {
    const coverage = await page.locator("ul[aria-label='Standard components'] > li").allTextContents();
    assert.equal(coverage.length, 16, "16 standard component types");
    assert.ok(coverage.every((line) => /1 on page/.test(line)), "every standard type has one instance on the fixture page");
    for (const section of STANDARD) {
      const panel = await select(section);
      const editable = await panel.locator("input:not([type=checkbox]), textarea, select").count();
      const state = await frame(section).getAttribute("data-section-state");
      audit[section.type] = { name: section.name, registered: true, inPage: true, visible: section.state !== "hidden", fixtureState: section.state, editable: editable > 1, editorPreview: state };
      assert.ok(editable > 1, `${section.name} has editable fields`);
      assert.equal(state, section.state, `${section.name} preview state`);
      if (section.state === "content") {
        const box = await frame(section).boundingBox();
        assert.ok(box && box.height > 40, `${section.name} renders with content in the editor preview`);
        assert.equal(await frame(section).locator("[data-editor-placeholder]").count(), 0);
      }
    }
  });

  await check("B. counts are calculated from the stored components (16 total, 14 visible, 2 hidden, 2 empty)", async () => {
    const [stored] = await db`select count(*)::int total, count(*) filter (where is_visible)::int visible from cms_sections where page_id = ${pageId}`;
    assert.deepEqual(stored, { total: 16, visible: 14 });
    assert.equal((await page.getByTestId("component-counts").innerText()).replace(/\s+/g, " "), "16 Total | 14 Visible | 2 Hidden | 2 Empty");
    assert.equal(await page.locator("ol[aria-label='Page components'] > li").count(), 16);
  });

  await check("C. editor preview shows every stored instance in order, with marked hidden/empty placeholders", async () => {
    await setView("editor");
    const order = await frames.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-section-id")));
    assert.deepEqual(order, STANDARD.map((section) => section.id));
    for (const section of STANDARD.filter((item) => item.state !== "content")) {
      const text = await frame(section).innerText();
      assert.match(text, section.state === "hidden" ? /Hidden · editor only/i : /Component has no content yet\. Click to edit\./);
    }
    // Click-to-edit from the preview opens that component's settings.
    const target = STANDARD.find((section) => section.type === "eligibility");
    await frame(target).click({ position: { x: 200, y: 60 } });
    await settings.and(page.locator(`[data-section-id="${target.id}"]`)).waitFor();
  });

  await check("D. public view shows only what visitors see: no placeholders, hidden or empty components", async () => {
    await setView("public");
    const preview = canvas.locator("[data-preview-mode=public]");
    assert.equal(await preview.locator("[data-editor-placeholder], [data-section-state]").count(), 0);
    const text = await preview.innerText();
    assert.doesNotMatch(text, /editor only|Component has no content yet/i);
    for (const section of STANDARD) {
      if (section.type === "hero" || section.type === "testimonials") continue;
      const present = await preview.locator(`#${section.type}`).count() > 0;
      assert.equal(present, section.state === "content", `${section.name} in public view`);
      audit[section.type].publicPreview = present;
    }
    audit.hero.publicPreview = await preview.getByText(`Fixture hero ${run}`).count() > 0;
    audit.testimonials.publicPreview = await preview.getByText("Helpful guidance").count() > 0;
    assert.ok(audit.hero.publicPreview && audit.testimonials.publicPreview);
    assert.equal(await preview.getByText(`Faculty title ${run}`).count(), 0, "hidden Faculty not public");
    await setView("editor");
  });

  await check("E. every component's fields can be edited and the edit reaches the editor preview", async () => {
    for (const section of STANDARD) {
      const [label, value] = EDITS[section.type];
      const panel = await select(section);
      const field = panel.getByLabel(label, { exact: true }).first();
      await field.fill(value);
      if (section.state === "hidden") { audit[section.type].edited = await field.inputValue() === value; continue; }
      await frame(section).getByText(value, { exact: false }).first().waitFor({ timeout: 8000 }).catch(() => { throw new Error(`${section.name}: edited "${label}" is not shown in the preview`); });
      audit[section.type].edited = true;
    }
    assert.match(await page.getByTestId("save-state").innerText(), /Unsaved changes/);
    // Filling the two empty components turns their placeholders into the real designs.
    for (const section of STANDARD.filter((item) => item.state === "empty")) assert.equal(await frame(section).getAttribute("data-section-state"), "content");
  });

  await check("F. edits persist after Save Draft and a full reload (one PUT, nothing retried)", async () => {
    const putsBefore = count(`PUT ${pagePath}`);
    await page.getByRole("button", { name: "Save Draft" }).click();
    await page.getByText("Draft saved. Your preview is updated.").waitFor();
    assert.equal(count(`PUT ${pagePath}`) - putsBefore, 1);
    await openBuilder();
    for (const section of STANDARD) {
      const [label, value] = EDITS[section.type];
      const panel = await select(section);
      assert.equal(await panel.getByLabel(label, { exact: true }).first().inputValue(), value, `${section.name} after reload`);
      audit[section.type].persisted = true;
    }
    const [version] = await db`select snapshot from cms_page_versions where page_id = ${pageId} order by version_number desc limit 1`;
    assert.equal(version.snapshot.sections.length, 16);
    assert.deepEqual(version.snapshot.sections.map((section) => section.id), STANDARD.map((section) => section.id), "section IDs preserved");
  });

  await check("G. reordering moves only the chosen component and keeps every other component's content", async () => {
    const [version] = await db`select snapshot from cms_page_versions where page_id = ${pageId} order by version_number desc limit 1`;
    const beforeData = Object.fromEntries(version.snapshot.sections.map((section) => [section.id, JSON.stringify(section.data)]));
    const hostel = STANDARD.find((section) => section.type === "hostel-facilities");
    await select(hostel);
    await row(hostel.name).getByRole("button", { name: "Move component up" }).click();
    const expected = STANDARD.map((section) => section.id);
    expected.splice(hostel.index, 1); expected.splice(hostel.index - 1, 0, hostel.id);
    const listOrder = () => page.locator("ol[aria-label='Page components'] > li").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-section-id")));
    await eventually(listOrder, expected, "list order");
    await eventually(() => frames.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-section-id"))), expected, "preview order follows the list");
    await page.getByRole("button", { name: "Save Draft" }).click();
    await page.getByText("Draft saved. Your preview is updated.").waitFor();
    const [saved] = await db`select snapshot from cms_page_versions where page_id = ${pageId} order by version_number desc limit 1`;
    assert.deepEqual(saved.snapshot.sections.map((section) => section.id), expected);
    for (const section of saved.snapshot.sections) assert.equal(JSON.stringify(section.data), beforeData[section.id], `${section.label} content unchanged`);
  });

  await check("H. hiding keeps a component editable but removes it from the public view", async () => {
    const overview = STANDARD.find((section) => section.type === "overview");
    await row(overview.name).getByRole("button", { name: "Hide Overview" }).click();
    await eventually(() => frame(overview).getAttribute("data-section-state"), "hidden", "hidden in the editor preview");
    const panel = await select(overview);
    await panel.getByLabel("Title (green part)", { exact: true }).fill(`Hidden but editable ${run}`);
    EDITS.overview[1] = `Hidden but editable ${run}`;
    assert.equal(await panel.getByLabel("Title (green part)", { exact: true }).inputValue(), `Hidden but editable ${run}`);
    await setView("public");
    assert.equal(await canvas.locator("[data-preview-mode=public] #overview").count(), 0);
    await setView("editor");
    assert.equal((await page.getByTestId("component-counts").innerText()).replace(/\s+/g, " "), "16 Total | 13 Visible | 3 Hidden");
    await row(overview.name).getByRole("button", { name: "Show Overview" }).click();
    await page.getByRole("button", { name: "Save Draft" }).click();
    await page.getByText("Draft saved. Your preview is updated.").waitFor();
  });

  await check("D2. the published page renders only visible components with content and no editor placeholders", async () => { try {
    await page.getByRole("button", { name: "Publish Page" }).click();
    await page.getByText("University page published.", { exact: false }).waitFor({ timeout: 30000 });
    const response = await page.goto(`${base}/mbbs-abroad/${country.slug}/${slug}`);
    assert.equal(response.status(), 200);
    const body = await page.locator("body").innerText();
    assert.doesNotMatch(body, /editor only|Component has no content yet/i);
    assert.equal(await page.locator("[data-editor-placeholder], [data-section-state]").count(), 0);
    for (const section of STANDARD) {
      const visibleWithContent = section.state !== "hidden";
      const [, value] = EDITS[section.type];
      const shown = await page.getByText(value, { exact: false }).count() > 0;
      audit[section.type].published = shown;
      assert.equal(shown, visibleWithContent, `${section.name} on the published page`);
    }
  } finally { await openBuilder(); } });

  await check("I. responsive layout: no horizontal overflow from 320px to 1920px; panels follow the breakpoint", async () => {
    const layout = {};
    audit.__layout = layout;
    try {
    for (const width of [320, 375, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
      await page.waitForTimeout(500);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const visible = async (label) => page.getByLabel(label, { exact: true }).first().isVisible();
      layout[width] = { overflow, components: await visible("Components"), preview: await visible("Live preview"), settings: await visible("Component settings"), tabs: await page.getByRole("navigation", { name: "Builder sections" }).isVisible() };
      assert.equal(overflow, 0, `${width}px overflow`);
      console.log("   ", width, JSON.stringify(layout[width]));
      if (width < 768) assert.ok(layout[width].tabs && [layout[width].components, layout[width].preview, layout[width].settings].filter(Boolean).length === 1, `${width}px shows one tab panel`);
      else if (width < 1280) assert.ok(!layout[width].tabs && layout[width].preview, `${width}px tablet/laptop layout`);
      else assert.ok(layout[width].components && layout[width].preview && layout[width].settings, `${width}px three panels`);
    }
    // Mobile: choosing a component opens the Edit tab; the Live Preview tab shows the canvas.
    await page.setViewportSize({ width: 375, height: 800 });
    await page.getByRole("navigation", { name: "Builder sections" }).getByRole("button", { name: "Components", exact: true }).click({ timeout: 5000 }).catch((error) => { throw new Error(`mobile Components tab: ${error.message.split(String.fromCharCode(10)).filter((line) => /intercept|not visible|not stable|waiting for/i.test(line)).slice(-3).join(" / ")}`); });
    await row("FAQ").locator("button").first().click({ timeout: 5000 }).catch((error) => { throw new Error(`mobile FAQ row: ${error.message.split(String.fromCharCode(10))[0]}`); });
    assert.ok(await settings.isVisible(), "mobile edit panel");
    await page.getByRole("navigation", { name: "Builder sections" }).getByRole("button", { name: "Live Preview" }).click({ timeout: 5000 });
    assert.ok(await canvas.isVisible(), "mobile preview panel");
    } finally { await page.setViewportSize({ width: 1440, height: 900 }); }
  });

  await check("J. no repeated requests; typing stays responsive while the preview updates", async () => {
    await openBuilder();
    const start = requests.length;
    const hero = STANDARD[0];
    const panel = await select(hero);
    await page.evaluate(() => { window.__longTasks = []; new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.__longTasks.push(entry.duration); }).observe({ type: "longtask", buffered: false }); });
    const field = panel.getByLabel("Hero title", { exact: true });
    await field.fill("");
    const text = `Performance check ${run} typed into the hero title`;
    const t0 = Date.now();
    // Input-to-next-painted-frame latency per keystroke, measured inside the page (no test-driver round trips).
    const latency = await field.evaluate(async (element, value) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      const times = [];
      for (const character of value) {
        const started = performance.now();
        setter.call(element, element.value + character);
        element.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        times.push(performance.now() - started);
      }
      times.sort((a, b) => a - b);
      const at = (share) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * share))]);
      return { median: at(0.5), p95: at(0.95), max: Math.round(times.at(-1)) };
    }, text);
    await frame(hero).getByText(text).waitFor({ timeout: 8000 });
    const settledMs = Date.now() - t0;
    const longTasks = await page.evaluate(() => window.__longTasks);
    const during = requests.slice(start);
    audit.__performance = { characters: text.length, keystrokeToPaintMs: latency, previewSettledMs: settledMs, longTasks: longTasks.length, longestTaskMs: Math.round(Math.max(0, ...longTasks)), apiRequestsWhileEditing: during.length };
    console.log("   ", JSON.stringify(audit.__performance));
    assert.deepEqual(during, [], "editing sends no API requests");
    const loads = requests.filter((item) => item === `GET ${pagePath}`).length;
    const pageLoads = 4; // initial + after save + after publish + this check
    assert.equal(loads, pageLoads, "one page GET per builder load");
    assert.ok(latency.p95 < 250, `p95 keystroke-to-paint ${latency.p95}ms (development build)`);
  });

  audit.__errors = errors;
  await check("browser: no page errors", async () => assert.deepEqual(errors, []));
} finally {
  if (browser) await browser.close();
  try {
    if (fixtureCreated) {
      await db`delete from cms_page_redirects where page_id = ${pageId}`;
      await db`delete from cms_pages where id = ${pageId}`;
      await db`delete from universities where id = ${universityId} and slug = ${slug}`;
    }
  } finally {
    await db`delete from cms_audit_logs where admin_id = ${adminId}`;
    await db`delete from admin_user_roles where user_id = ${adminId}`;
    await db`delete from admin_users where id = ${adminId}`;
    const leftovers = (await db`select (select count(*)::int from universities where id = ${universityId}) universities, (select count(*)::int from cms_pages where id = ${pageId}) pages, (select count(*)::int from cms_sections where page_id = ${pageId}) sections`)[0];
    await release();
    const passed = results.filter((item) => item.result === "PASS").length;
    await writeFile("work/university-builder-components-results.json", JSON.stringify({ run, universityId, passed, failed: results.length - passed, results, audit, leftovers }, null, 2));
    console.log(JSON.stringify({ passed, failed: results.length - passed, leftovers }, null, 2));
    if (results.some((item) => item.result === "FAIL")) process.exitCode = 1;
  }
}
