// Image-rendering regression for the University Page Builder and public university pages:
// valid, empty, missing, null, whitespace-only and malformed image values; testimonials without
// photos; error isolation; Live Preview, full-screen preview and the published page.
// Unit checks need nothing; the browser part runs ONLY on the isolated test database/server with a
// temporary fixture university that is deleted afterwards.   npm run test:university-images
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import fs from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const results = [];
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { results.push({ name, result: "FAIL", error: error.message.split("\n")[0] }); console.log("FAIL", name, "-", error.message.split("\n")[0]); }
};

// ---------- 1. unit: which values next/image may receive ----------
const require = createRequire(import.meta.url);
const ts = require("typescript");
const sourcePath = path.resolve("lib/image-source.ts");
const compiled = ts.transpileModule(fs.readFileSync(sourcePath, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const imageModule = new Module(sourcePath);
imageModule.filename = sourcePath;
imageModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
imageModule._compile(compiled, sourcePath);
const { imageSource } = imageModule.exports;
await check("unit: valid image sources are kept (local paths, HTTPS URLs, static imports)", () => {
  assert.equal(imageSource("/uploads/cms/a.jpg"), "/uploads/cms/a.jpg");
  assert.equal(imageSource("  /home/team.jpg  "), "/home/team.jpg", "surrounding spaces are trimmed");
  assert.equal(imageSource("https://images.unsplash.com/photo.jpg"), "https://images.unsplash.com/photo.jpg");
  const staticImport = { src: "/_next/static/media/x.jpg", width: 10, height: 10 };
  assert.equal(imageSource(staticImport), staticImport);
});
await check("unit: empty, whitespace, missing, null and malformed values are rejected", () => {
  for (const value of ["", "   ", "\n\t", undefined, null, {}, { src: "" }, 0, false, "not-a-path.jpg", "//evil.example/x.jpg", "javascript:alert(1)", "http://insecure.example/x.jpg", "data:image/png;base64,AAAA"]) {
    assert.equal(imageSource(value), undefined, `${JSON.stringify(value)} must be rejected`);
  }
});

// ---------- 2. browser on the isolated test database ----------
const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const adminId = randomUUID();
const password = randomBytes(24).toString("hex");
const universityId = randomUUID();
const pageId = randomUUID();
const slug = `zz-image-regression-${run}`;
const audit = {};
let browser;
let fixtureCreated = false;
const IMAGE_ERROR = /empty string \(""\) was passed to the src|missing required "src"|Failed to parse src|Invalid src prop|is not configured under images/i;

try {
  await assertServerUsesTestDatabase(db, base);
  const [media] = await db`select file_url from cms_media order by created_at limit 1`;
  assert.ok(media, "the test database needs one Media Library image");
  const photo = media.file_url;
  const [country] = await db`select id, name, slug from countries where is_active order by sort_order limit 1`;
  // 16 standard components; image fields cover every variant (valid, "", whitespace, missing, null).
  const sections = [
    ["hero", "Hero", { title: `Image hero ${run}`, imageUrl: "   " }],
    // An unconfigured remote host makes next/image throw: proves one failing component cannot hide the others.
    ["overview", "Overview", { titleGreen: `Overview ${run}`, paragraphs: ["Overview text"], imageUrl: "https://unconfigured.example.com/photo.jpg" }],
    ["accreditation", "Accreditation", { heading: `Accreditation ${run}`, items: [{ title: "With logo", description: "d", imageUrl: photo }, { title: "Blank logo", description: "d", imageUrl: "   " }, { title: "No logo", description: "d" }] }],
    ["fmge-classes", "FMGE Classes", { title: `FMGE ${run}`, imageUrl: "" }],
    ["why-choose-us", "Why Choose Us", { titleGreen: `Why ${run}`, imageUrl: "   " }],
    ["eligibility", "Eligibility", { heading: `Eligibility ${run}`, items: [{ title: "Criterion", description: "d" }] }],
    ["mbbs-duration", "MBBS Duration", { titleGreen: `Duration ${run}`, items: [{ title: "Stage", description: "d", duration: "2 YEARS" }] }],
    ["admission-process", "Admission Process", { title: `Admission ${run}`, imageUrl: "", items: [{ title: "Apply", description: "d" }] }],
    ["documents", "Documents", { titleGreen: `Documents ${run}`, imageUrl: photo, items: [{ title: "Passport", description: "" }] }],
    ["benefits", "Benefits", { titleGreen: `Benefits ${run}`, imageUrl: null }],
    ["fees-structure", "Fee Structure", { titleGreen: `Fees ${run}`, feeCards: [{ year: "1st Year", rows: [{ label: "Tuition", value: "1" }], total: "1", highlight: true }] }],
    ["faculty", "Faculty", { title: `Faculty ${run}`, items: [{ title: "With photo", description: "d", imageUrl: photo }, { title: "Blank photo", description: "d", imageUrl: "" }, { title: "Null photo", description: "d", imageUrl: null }] }],
    ["hostel-facilities", "Hostel & Facilities", { title: `Hostel ${run}`, imageUrl: "  ", items: [{ title: "Room", description: "d", imageUrl: "   " }, { title: "Gym", description: "d", imageUrl: photo }] }],
    ["events", "Events", { titleMain: `Events ${run}`, imageUrl: "", items: [{ title: "Fair", description: "d", imageUrl: " " }, { title: "Expo", description: "d", imageUrl: photo }, { title: "Talk", description: "d", imageUrl: null }] }],
    ["testimonials", "Student Testimonials", { heading: `Students ${run}`, testimonials: [
      { name: "Priya Sharma", role: "MBBS Year 2", quote: "Valid photo", image: photo },
      { name: "Arjun Mehta", role: "MBBS Year 3", quote: "Empty photo", image: "" },
      { name: "Sara Khan", role: "MBBS Year 1", quote: "Whitespace photo", image: "   " },
      { name: "Dr. Leo Das", role: "Graduate", quote: "Missing photo field" },
      { name: "", role: "", quote: "Null photo, no name", image: null },
    ] }],
    ["faq", "FAQ", { heading: `FAQ ${run}`, faqs: [{ question: "Question?", answer: "Answer" }] }],
  ].map(([type, name, data], index) => ({ id: randomUUID(), type, name, data, index }));

  await db.begin(async (tx) => {
    await tx`insert into universities (id, name, slug, country, country_id, published, city, featured_image) values (${universityId}, ${`Image Regression University ${run}`}, ${slug}, ${country.name}, ${country.id}, false, 'Fixture City', ${photo})`;
    await tx`insert into cms_pages (id, title, slug, status, content_type, university_id, country_id) values (${pageId}, ${`Image Regression University ${run}`}, ${`university-${universityId}`}, 'draft', 'page', ${universityId}, ${country.id})`;
    for (const section of sections) await tx`insert into cms_sections (id, page_id, section_type, section_name, content, sort_order, is_visible) values (${section.id}, ${pageId}, ${section.type}, ${section.name}, ${tx.json(section.data)}, ${section.index + 1}, true)`;
  });
  fixtureCreated = true;
  const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${adminId}, ${`${adminId}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id, role_id) select ${adminId}, id from admin_roles where name = 'content_admin'`;

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const consoleErrors = [];
  const watch = (target, tab) => {
    target.on("pageerror", (error) => consoleErrors.push({ tab, text: error.message }));
    target.on("console", (message) => { if (message.type() === "error") consoleErrors.push({ tab, text: message.text() }); });
  };
  watch(page, "builder");
  page.on("dialog", (dialog) => void dialog.accept());
  const imageErrors = (tab, { allowUnconfigured = false } = {}) => consoleErrors.filter((item) => item.tab === tab && IMAGE_ERROR.test(item.text) && !(allowUnconfigured && /unconfigured\.example\.com/.test(item.text)));

  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(`${adminId}@test.invalid`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL("**/admin/dashboard");
  const builderUrl = `${base}/admin/dashboard/universities/${universityId}/builder`;
  await page.goto(builderUrl);
  await page.getByTestId("component-counts").waitFor({ state: "attached", timeout: 120000 });
  await page.waitForTimeout(2500);
  const canvas = page.locator("[data-builder-canvas]");
  const frame = (section) => canvas.locator(`[data-section-id="${section.id}"]`);
  const byType = (type) => sections.find((section) => section.type === type);
  const settings = page.getByTestId("component-settings");
  const select = async (section) => { await page.locator(`li[data-section-id="${section.id}"]`).locator("button").first().click(); await settings.and(page.locator(`[data-section-id="${section.id}"]`)).waitFor(); return settings; };
  const testimonialCards = (scope) => scope.locator("section[aria-labelledby=student-testimonials-title] article");

  await check("Live Preview: a failing image is contained to its own component; the other 15 render", async () => {
    const overview = byType("overview");
    await frame(overview).locator("[data-editor-placeholder=error]").waitFor({ timeout: 15000 });
    for (const section of sections.filter((item) => item.type !== "overview")) {
      const target = frame(section);
      assert.equal(await target.getAttribute("data-section-state"), "content", `${section.name} state`);
      assert.equal(await target.locator("[data-editor-placeholder]").count(), 0, `${section.name} must render, not a placeholder`);
      const box = await target.boundingBox();
      assert.ok(box && box.height > 40, `${section.name} renders`);
      audit[section.type] = { editorPreview: "rendered" };
    }
    audit.overview = { editorPreview: "contained error placeholder (unconfigured remote host)" };
  });

  await check("Live Preview: no empty/missing src errors for blank, whitespace, missing or null image values", async () => {
    assert.deepEqual(imageErrors("builder", { allowUnconfigured: true }), []);
    assert.equal(await canvas.locator("img[src=''], img:not([src])").count(), 0, "no <img> without a source");
  });

  await check("Testimonials: mixed photos render 1 photo and 4 placeholders with initials or an icon", async () => {
    const cards = testimonialCards(canvas);
    assert.equal(await cards.count(), 5);
    assert.equal(await cards.locator("img").count(), 1, "only the valid photo is an image");
    assert.equal(await cards.locator("[data-testimonial-photo=placeholder]").count(), 4);
    const placeholders = await cards.locator("[data-testimonial-photo=placeholder]").evaluateAll((nodes) => nodes.map((node) => node.textContent.trim()));
    assert.deepEqual(placeholders, ["AM", "SK", "LD", ""], "initials (titles skipped); the unnamed student gets an icon");
    assert.equal(await cards.nth(4).locator("[data-testimonial-photo=placeholder] svg").count(), 1);
  });

  await check("Clearing the failing image in the CMS recovers that component without a reload", async () => {
    const overview = byType("overview");
    const panel = await select(overview);
    await panel.getByRole("button", { name: "Remove selected image" }).click();
    await page.waitForTimeout(800);
    assert.equal(await frame(overview).locator("[data-editor-placeholder]").count(), 0, "Overview renders again");
    assert.ok(await frame(overview).getByText(`Overview ${run}`).count() > 0);
  });

  await check("Typing blank, whitespace or malformed image values never breaks the editor or preview", async () => {
    const before = consoleErrors.length;
    const hero = byType("hero");
    let panel = await select(hero);
    for (const value of ["", "   ", "not-a-valid-path", "/uploads/cms/half-typed"]) {
      await panel.getByLabel("Hero background image", { exact: true }).fill(value);
      await page.waitForTimeout(400);
      assert.equal(await frame(hero).locator("[data-editor-placeholder]").count(), 0, `hero with "${value}"`);
    }
    await panel.getByLabel("Hero background image", { exact: true }).fill("   ");
    const documents = byType("documents");
    panel = await select(documents);
    await panel.getByLabel("Documents photo", { exact: true }).fill("   ");
    await page.waitForTimeout(400);
    await panel.getByLabel("Documents photo", { exact: true }).fill(photo);
    const testimonials = byType("testimonials");
    panel = await select(testimonials);
    await panel.getByLabel("Student photo", { exact: true }).first().fill("");
    await page.waitForTimeout(600);
    assert.equal(await testimonialCards(canvas).locator("[data-testimonial-photo=placeholder]").count(), 5, "clearing the only photo shows a placeholder");
    await panel.getByLabel("Student photo", { exact: true }).first().fill(photo);
    await page.waitForTimeout(600);
    assert.equal(await testimonialCards(canvas).locator("img").count(), 1);
    const added = consoleErrors.slice(before).filter((item) => IMAGE_ERROR.test(item.text));
    assert.deepEqual(added, []);
  });

  await check("Save Draft accepts cleared, whitespace and null photos (stored as \"\") and reloads intact", async () => {
    const response = page.waitForResponse((item) => item.url().endsWith(`/api/admin/universities/${universityId}/page`) && item.request().method() === "PUT");
    await page.getByRole("button", { name: "Save Draft" }).click();
    const saved = await response;
    assert.equal(saved.status(), 200, await saved.text());
    const [version] = await db`select snapshot from cms_page_versions where page_id = ${pageId} order by version_number desc limit 1`;
    const stored = Object.fromEntries(version.snapshot.sections.map((section) => [section.type, section.data]));
    assert.deepEqual(stored.testimonials.testimonials.map((item) => item.image), [photo, "", "", "", ""]);
    assert.equal(stored.hero.imageUrl, "", "whitespace hero image saved as no image");
    assert.equal(stored.accreditation.items[1].imageUrl, "");
    await page.reload();
    await page.getByTestId("component-counts").waitFor({ state: "attached" });
    await page.waitForTimeout(1500);
    assert.equal(await testimonialCards(canvas).count(), 5);
    assert.equal(await testimonialCards(canvas).locator("[data-testimonial-photo=placeholder]").count(), 4);
    assert.equal(await canvas.locator("[data-editor-placeholder]").count(), 0, "every component renders after reload");
  });

  await check("Full-screen preview renders all 16 components without image errors", async () => {
    const previewPromise = context.waitForEvent("page");
    await page.getByRole("button", { name: "Preview Page" }).click();
    const preview = await previewPromise;
    watch(preview, "preview");
    await preview.waitForURL(/builder\?preview=1/);
    await preview.getByText("Private draft preview", { exact: false }).waitFor();
    await preview.waitForTimeout(2000);
    for (const section of sections) {
      if (section.type === "hero") { assert.ok(await preview.getByText(`Image hero ${run}`).count() > 0); continue; }
      if (section.type === "testimonials") continue;
      assert.ok(await preview.locator(`#${section.type}`).count() > 0, `${section.name} in full-screen preview`);
    }
    assert.equal(await testimonialCards(preview).locator("[data-testimonial-photo=placeholder]").count(), 4);
    assert.equal(await preview.locator("img[src=''], img:not([src])").count(), 0);
    assert.deepEqual(imageErrors("preview"), []);
    await preview.close();
  });

  await check("Published page handles missing images safely and shows all 16 components", async () => {
    await page.getByRole("button", { name: "Publish Page" }).click();
    await page.getByText("University page published.", { exact: false }).waitFor({ timeout: 30000 });
    const publicPage = await context.newPage();
    watch(publicPage, "public");
    const response = await publicPage.goto(`${base}/mbbs-abroad/${country.slug}/${slug}`);
    assert.equal(response.status(), 200);
    await publicPage.waitForTimeout(2000);
    for (const section of sections) {
      const shown = section.type === "hero" ? await publicPage.getByText(`Image hero ${run}`).count() > 0
        : section.type === "testimonials" ? await testimonialCards(publicPage).count() === 5
        : await publicPage.locator(`#${section.type}`).count() > 0;
      audit[section.type] = { ...audit[section.type], published: shown };
      assert.ok(shown, `${section.name} on the published page`);
    }
    assert.equal(await testimonialCards(publicPage).locator("[data-testimonial-photo=placeholder]").count(), 4);
    await publicPage.locator("section[aria-labelledby=student-testimonials-title]").screenshot({ path: "work/testimonial-photo-fallback.png" });
    assert.equal(await publicPage.locator("img[src=''], img:not([src])").count(), 0);
    assert.doesNotMatch(await publicPage.locator("body").innerText(), /editor only/i);
    assert.deepEqual(imageErrors("public"), []);
    await publicPage.close();
  });

  await check("browser: no unexpected page errors", async () => {
    const unexpected = consoleErrors.filter((item) => !/unconfigured\.example\.com/.test(item.text) && !/Failed to load resource/i.test(item.text));
    assert.deepEqual(unexpected.map((item) => `${item.tab}: ${item.text.slice(0, 160)}`), []);
  });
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
    const leftovers = (await db`select (select count(*)::int from universities where id = ${universityId}) universities, (select count(*)::int from cms_pages where id = ${pageId}) pages`)[0];
    await release();
    const passed = results.filter((item) => item.result === "PASS").length;
    await writeFile("work/university-image-regression-results.json", JSON.stringify({ run, passed, failed: results.length - passed, results, audit, leftovers }, null, 2));
    console.log(JSON.stringify({ passed, failed: results.length - passed, leftovers }, null, 2));
    if (results.some((item) => item.result === "FAIL")) process.exitCode = 1;
  }
}
