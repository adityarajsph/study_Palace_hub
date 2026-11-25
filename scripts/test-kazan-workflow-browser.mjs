// End-to-end Kazan University Page Builder workflow against a local server and database.
// Every Kazan row the workflow can touch is snapshotted as JSON inside PostgreSQL and
// restored exactly in `finally`; the restore itself is verified. Other universities are
// fingerprinted and must be unchanged.
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { chromium, request } from "playwright";

const base = testServerUrl();
assert.equal(new URL(base).hostname, "localhost", "Browser tests are restricted to localhost");
const slug = "kazan-federal-university";
const run = randomUUID().slice(0, 8);
// Guarded connection to the isolated *_test database; holds the run-wide test lock.
const { db, release: releaseTestDatabase } = await openTestDatabase();
const adminId = randomUUID();
const email = `${adminId}@test.invalid`;
const password = randomBytes(24).toString("hex");
const checks = [];
const errors = [];
let browser;
let target;
let snapshot;
/** Original test-copy state when Kazan had to be made private first (restored exactly at the end). */
let originalState = null;
let restoreVerified = false;
const check = (name, fn) => { fn(); checks.push(name); console.log("PASS", name); };
const normal = (text) => text.replace(/\s+/g, " ").trim();
const othersFingerprint = async () => (await db`select md5(string_agg(to_jsonb(u)::text, '' order by id)) f from universities u where slug <> ${slug}`)[0].f;
const kazanState = async (universityId) => (await db`select
  (select to_jsonb(u) from universities u where u.id = ${universityId}) university,
  (select to_jsonb(p) from cms_pages p where p.university_id = ${universityId}) page,
  (select coalesce(jsonb_agg(to_jsonb(s) order by s.sort_order, s.id), '[]'::jsonb) from cms_sections s join cms_pages p on p.id = s.page_id where p.university_id = ${universityId}) sections,
  (select coalesce(jsonb_agg(to_jsonb(seo)), '[]'::jsonb) from cms_seo seo join cms_pages p on p.id = seo.page_id where p.university_id = ${universityId}) seo,
  (select coalesce(max(v.version_number), 0) from cms_page_versions v join cms_pages p on p.id = v.page_id where p.university_id = ${universityId}) max_version,
  (select count(*)::int from cms_page_redirects r join cms_pages p on p.id = r.page_id where p.university_id = ${universityId}) redirects`)[0];
async function mainText(page, url) {
  const response = await page.goto(url, { waitUntil: "domcontentloaded" });
  const text = normal(await page.locator("main").first().innerText().catch(() => page.locator("body").innerText()));
  const headings = (await page.locator("main h2").allInnerTexts()).map(normal).filter(Boolean);
  return { status: response?.status() ?? 0, text, headings };
}

try {
  // Abort before any mutation unless the server under test reads the test database.
  await assertServerUsesTestDatabase(db, base);
  [target] = await db`select u.id, u.name, u.description, u.featured_image, c.slug country_slug, c.name country_name from universities u join countries c on c.id = u.country_id where u.slug = ${slug}`;
  assert.ok(target, "Kazan university record must exist");
  assert.ok(target.featured_image, "Kazan needs its existing featured image to publish");
  snapshot = await kazanState(target.id);
  assert.ok(snapshot.page, "Kazan must already have its private inherited draft page");
  if (snapshot.page.status === "published") {
    // The test database is a copy of development, where Kazan may already be published. Make the
    // TEST copy private exactly as the Unpublish action does (page -> draft, new private version);
    // the original published state is restored and verified in `finally`.
    originalState = snapshot;
    await db.begin(async (tx) => {
      const [latest] = await tx`select v.snapshot from cms_page_versions v where v.page_id = ${snapshot.page.id} order by v.version_number desc limit 1`;
      await tx`update cms_pages set status = 'draft', published_at = null where id = ${snapshot.page.id}`;
      await tx`insert into cms_page_versions (page_id, version_number, snapshot) values (${snapshot.page.id}, ${snapshot.max_version + 1}, ${tx.json({ ...latest.snapshot, status: "draft" })})`;
    });
    snapshot = await kazanState(target.id);
  }
  assert.equal(snapshot.page.status, "draft", "Stop rather than alter a published Kazan page");
  assert.equal(snapshot.university.published, true, "Kazan must be a published university record");
  const othersBefore = await othersFingerprint();
  const [{ n: publishedPagesAtStart }] = await db`select count(*)::int n from cms_pages where content_type = 'page' and status = 'published'`;
  const [other] = await db`select u.slug from universities u join countries c on c.id = u.country_id where u.published and c.is_active and u.slug <> ${slug} and c.id = (select country_id from universities where slug = ${slug}) order by u.sort_order, u.name limit 1`;
  const cmsUrl = `${base}/mbbs-abroad/${target.country_slug}/${slug}`;
  const legacyUrl = `${base}/universities/${slug}`;

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push({ tab: "builder", error: error.message }));
  const legacy = await mainText(page, legacyUrl);
  const otherBefore = other ? await mainText(page, `${base}/universities/${other.slug}`) : null;
  assert.equal(legacy.status, 200);

  const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${adminId}, ${email}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id, role_id) select ${adminId}, id from admin_roles where name = 'content_admin'`;
  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL("**/admin/dashboard");
  const builderUrl = `${base}/admin/dashboard/universities/${target.id}/builder`;
  await page.goto(builderUrl);
  // Kazan's saved inherited draft still contains the sample university's text: the concise status shows it.
  await page.getByTestId("content-review-status").waitFor();
  await page.getByTestId("save-state").waitFor();

  // 1. Existing frontend content appears in the CMS, and every section is editable.
  // Builder layout: components are listed on the left; selecting one shows its settings panel.
  const cards = page.locator("ol[aria-label='Page components'] > li");
  const settingsPanel = page.getByTestId("component-settings");
  const selectRow = async (row) => { const id = await row.getAttribute("data-section-id"); await row.locator("button").first().click(); await settingsPanel.and(page.locator(`[data-section-id="${id}"]`)).waitFor(); return settingsPanel; };
  const card = async (name) => selectRow(page.locator(`li[data-component-name="${name}"]`).first());
  await cards.first().waitFor();
  const labels = await cards.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-component-name")));
  const overviewParagraphs = await (await card("Overview")).getByLabel("Paragraphs").inputValue();
  const eligibilityIntro = await (await card("Eligibility")).getByLabel(/^Intro/).inputValue();
  const stageDuration = await (await card("MBBS Duration")).getByLabel(/^Duration/).first().inputValue();
  const hostelTitles = await (await card("Hostel & Facilities")).getByLabel("Title").count();
  // Every dialog is logged; `dialogAction` decides the answer, so prompt counts (no loops) can be asserted.
  const dialogLog = [];
  let dialogAction = "dismiss";
  page.on("dialog", (dialog) => { dialogLog.push(dialog.type()); void (dialogAction === "accept" ? dialog.accept() : dialog.dismiss()); });
  const dialogsDuring = async (action, fn) => { dialogAction = action; const start = dialogLog.length; await fn(); await page.waitForTimeout(700); return dialogLog.slice(start); };

  // Component audit: previously hardcoded legacy content. [component, field, legacy text it must show, edit, kind]
  const AUDIT = [
    ["Overview", /^Badge figure/, "14+ Years", `Badge ${run}`],
    ["Overview", /^Badge text/, "Academic Excellence", `Badge text ${run}`],
    ["Accreditation", /^Checklist(?! heading)/, "postgraduate", `Checklist ${run}`, "list"],
    ["FMGE Classes", /^Quote/, "Structured guidance", `FMGE quote ${run}`],
    ["FMGE Classes", /^Career pathways heading/, "Global Career Pathways", `Pathways ${run}`],
    ["FMGE Classes", /^Career pathways paragraphs/, "ECFMG", `Pathway paragraph ${run}`, "list"],
    ["FMGE Classes", /^Standards label/, "International standards", `Standards ${run}`],
    ["Why Choose Us", /^Training card title \(green\)/, "Advanced Clinical", `Training ${run}`],
    ["Why Choose Us", /^Training card title \(blue\)/, "Training & Labs", `Labs ${run}`],
    ["Why Choose Us", /^Training card intro/, "clinical training", `Training intro ${run}`],
    ["Why Choose Us", /^Training card highlights/, "simulation", `Highlight ${run}`, "list"],
    ["Eligibility", /^Footer note/, "MBBS abroad", `Footer ${run} emphasis`],
    ["Eligibility", /^Highlighted words/, "MBBS abroad", "emphasis"],
    ["Benefits", /^Video title/, target.name, `Video ${run}`],
    ["Benefits", /^Video badge/, "Study Palace Hub", `Video badge ${run}`],
    ["Benefits", /^Watch label/, "Watch", `Watch ${run}`],
    ["Hostel & Facilities", /^Mess highlights/, "Authentic Indian", `Mess point ${run}`, "list"],
    ["Student Testimonials", /^Heading/, "What Our Students Say", `Students say ${run}`],
    ["Student Testimonials", /^Intro text/, "happy students", `Testimonials intro ${run}`],
    ["FAQ", /^Section heading/, "Frequently Asked Questions", `FAQ heading ${run}`],
  ];
  const IMAGE_SLOTS = [["Overview", "Introduction image"], ["Documents", "Documents photo"], ["Admission Process", "Background image"], ["Hostel & Facilities", "Mess photo"], ["FMGE Classes", "Video thumbnail"], ["Benefits", "Video thumbnail"], ["Why Choose Us", "Training card photo"], ["Events", "Event image"]];
  const auditField = async (component, label) => (await card(component)).getByLabel(label).first();
  const prefilled = [];
  for (const [component, label, legacyText] of AUDIT) prefilled.push({ component, label: String(label), value: await (await auditField(component, label)).inputValue(), legacyText });
  const imageSlots = [];
  for (const [component, label] of IMAGE_SLOTS) imageSlots.push({ component, label, count: await (await card(component)).getByText(label, { exact: true }).count() });
  const fmgeVideo = await (await auditField("FMGE Classes", /^YouTube video URL/)).inputValue();
  check("previously hardcoded legacy content is shown in editable fields", () => {
    for (const field of prefilled) assert.ok(field.value.toLowerCase().includes(field.legacyText.toLowerCase()), `${field.component} ${field.label} should show legacy "${field.legacyText}", got "${field.value.slice(0, 80)}"`);
    for (const slot of imageSlots) assert.ok(slot.count >= 1, `${slot.component} is missing its ${slot.label} control`);
    assert.match(fmgeVideo, /youtube\.com/, "FMGE video URL is editable");
  });
  const replacedHeadings = prefilled.filter((field) => /Heading|green|Section heading/.test(field.label)).map((field) => field.value);

  const editable = [];
  for (let index = 0; index < await cards.count(); index += 1) {
    const controls = await (await selectRow(cards.nth(index))).locator("textarea, select, input:not([type=checkbox])").count();
    editable.push({ label: labels[index], controls });
  }
  check("existing Kazan frontend content appears in the CMS", () => {
    assert.equal(labels.length, 18);
    assert.ok(overviewParagraphs.includes(target.name), "overview copy");
    assert.ok(eligibilityIntro.includes(target.name), "eligibility intro (previously missing) is shown");
    assert.match(stageDuration, /YEAR/i, "duration figure is editable separately");
    assert.ok(hostelTitles >= 3, "hostel facilities are editable cards");
  });
  check("all existing sections are editable", () => {
    for (const { label, controls } of editable) {
      if (label === "Free Counselling") assert.equal(controls, 1, "counselling form has only its label");
      else assert.ok(controls > 1, `${label} has no editable content fields`);
    }
  });
  const duplicateControls = {
    detailsHeroButton: await page.getByLabel("Hero button text").count(),
    faqGenericHeading: await (await card("FAQ")).getByRole("textbox", { name: "FAQ heading", exact: true }).count(),
    faqGenericBody: await (await card("FAQ")).getByRole("textbox", { name: "FAQ body", exact: true }).count(),
    heroLanguages: await (await card("Hero")).getByLabel(/^Languages/).count(),
    heroCtaLink: await (await card("Hero")).getByLabel("CTA link").count(),
    documentDescriptions: await (await card("Documents")).getByLabel(/^Description/).count(),
  };
  check("editor has no duplicate or dead controls", () => assert.deepEqual(duplicateControls, { detailsHeroButton: 0, faqGenericHeading: 0, faqGenericBody: 0, heroLanguages: 1, heroCtaLink: 0, documentDescriptions: 0 }));

  // 2. Unsaved-change protection.
  const overviewMarker = `Overview edit ${run}`;
  const introMarker = `Eligibility intro edit ${run}`;
  await (await card("Overview")).getByLabel("Paragraphs").fill(`${overviewParagraphs}\n${overviewMarker}`);
  await (await card("Eligibility")).getByLabel(/^Intro/).fill(introMarker);
  for (const [component, label, , edit, kind] of AUDIT) {
    const field = await auditField(component, label);
    await field.fill(kind === "list" ? `${await field.inputValue()}\n${edit}` : edit);
  }
  await page.getByTestId("save-state").filter({ hasText: "Unsaved changes" }).waitFor();
  const linkDialogs = await dialogsDuring("dismiss", () => page.getByRole("link", { name: `${target.country_name} universities` }).click());
  const unloadDialogs = await dialogsDuring("dismiss", () => page.close({ runBeforeUnload: true }));
  const backStay1 = await dialogsDuring("dismiss", () => page.evaluate(() => history.back()));
  const backStay2 = await dialogsDuring("dismiss", () => page.evaluate(() => history.back()));
  const stillEdited = await (await card("Eligibility")).getByLabel(/^Intro/).inputValue();
  check("leaving with unsaved changes asks for confirmation (links, close, Back)", () => {
    assert.deepEqual(linkDialogs, ["confirm"]);
    assert.deepEqual(unloadDialogs, ["beforeunload"]);
    assert.deepEqual(backStay1, ["confirm"], "Back asks exactly once");
    assert.deepEqual(backStay2, ["confirm"], "staying re-arms the guard: the next Back asks again, exactly once");
    assert.ok(!page.isClosed() && page.url() === builderUrl, "admin stays in the editor on the same URL");
    assert.equal(stillEdited, introMarker, "unsaved edits survive the cancelled Back");
  });

  // 3. Draft save and reload preserve content.
  const saveResponse = page.waitForResponse((response) => response.url().endsWith(`/api/admin/universities/${target.id}/page`) && response.request().method() === "PUT");
  await page.getByRole("button", { name: "Save Draft" }).click();
  const saved = await saveResponse;
  assert.equal(saved.status(), 200, `Draft save failed: ${await saved.text()}`);
  await page.getByText("Draft saved. Your preview is updated.").waitFor();
  const afterSave = await kazanState(target.id);
  await page.reload();
  await page.getByTestId("content-review-status").waitFor();
  check("draft save and reload preserve content", () => {
    assert.equal(afterSave.max_version, snapshot.max_version + 1);
    assert.deepEqual(afterSave.sections, snapshot.sections, "draft must not touch live sections");
    assert.equal(afterSave.page.status, "draft");
  });
  assert.ok((await (await card("Overview")).getByLabel("Paragraphs").inputValue()).includes(overviewMarker));
  assert.equal(await (await card("Eligibility")).getByLabel(/^Intro/).inputValue(), introMarker);
  assert.equal(await page.getByTestId("save-state").innerText(), "All changes saved");
  const reloaded = [];
  for (const [component, label, , edit, kind] of AUDIT) reloaded.push({ component, label: String(label), edit, kind, value: await (await auditField(component, label)).inputValue() });
  const guardAfterSave = await page.evaluate(() => Boolean(history.state?.spBuilderGuard));
  check("every audited field persists after save and reload", () => {
    for (const field of reloaded) {
      if (field.kind === "list") assert.ok(field.value.split("\n").includes(field.edit), `${field.component} ${field.label} lost its edit`);
      else assert.equal(field.value, field.edit, `${field.component} ${field.label} lost its edit`);
    }
    assert.equal(guardAfterSave, false, "saving removes the Back guard entry");
  });
  /** Audited edits as they appear on a rendered page (CSS text-transform makes some uppercase). */
  const auditedOn = (text) => {
    const lower = text.toLowerCase();
    return AUDIT.filter(([, label]) => String(label) !== String(/^Highlighted words/)).map(([component, label, , edit]) => ({ component, label: String(label), found: lower.includes(edit.toLowerCase()) }));
  };
  const emphasisOn = async (target) => target.locator("strong", { hasText: "emphasis" }).count();

  // Approved templates: university-specific content is refused; generic content is reusable as a copy.
  const templateName = `Generic FAQ ${run}`;
  await (await card("Overview")).getByRole("button", { name: "Save Overview as template" }).click();
  await page.getByRole("checkbox", { name: /I approve this content/ }).check();
  await page.getByRole("button", { name: "Approve template" }).click();
  const refusal = await page.getByRole("dialog").getByRole("alert").innerText();
  await page.getByRole("button", { name: "Cancel" }).click();
  await (await card("FAQ")).getByRole("button", { name: "Save FAQ as template" }).click();
  await page.getByLabel(/^Template name/).fill(templateName);
  await page.getByRole("checkbox", { name: /I approve this content/ }).check();
  await page.getByRole("button", { name: "Approve template" }).click();
  await page.getByText(`Template “${templateName}” approved.`, { exact: false }).waitFor();
  await page.getByRole("button", { name: "Add component" }).first().click();
  await page.getByRole("button", { name: "Approved templates", exact: true }).click();
  await page.getByRole("button", { name: `Add template ${templateName}` }).click();
  const cardsWithCopy = await cards.count();
  const copiedQuestion = await (await selectRow(cards.last())).getByLabel(/^Question/).first().inputValue();
  const [templateBefore] = await db`select to_jsonb(t) j from cms_component_templates t where name = ${templateName}`;
  await (await selectRow(cards.last())).getByLabel(/^Question/).first().fill(`Edited copy ${run}?`);
  const originalFaqQuestion = await (await card("FAQ")).getByLabel(/^Question/).first().inputValue();
  const [templateAfterEdit] = await db`select to_jsonb(t) j from cms_component_templates t where name = ${templateName}`;
  // Removing a component that has content asks for confirmation first.
  await dialogsDuring("accept", async () => (await selectRow(cards.last())).getByRole("button", { name: "Remove FAQ", exact: true }).click());
  check("approved templates refuse university facts and insert editable copies", () => {
    assert.match(refusal, new RegExp(`mentions ${target.name}`));
    assert.equal(cardsWithCopy, 19, "template adds a new component without replacing existing ones");
    assert.ok(copiedQuestion, "template content is copied into the page editor");
  });
  check("editing an inserted template copy changes neither the template nor the source component", () => {
    assert.deepEqual(templateAfterEdit.j, templateBefore.j, "saved template row is unchanged");
    assert.equal(templateBefore.j.content.faqs[0].question, copiedQuestion);
    assert.notEqual(originalFaqQuestion, `Edited copy ${run}?`, "the page's own FAQ component is independent of the copy");
  });
  assert.equal(await page.getByTestId("save-state").innerText(), "All changes saved", "removing the copy restores the saved state");

  // 4. Full-screen preview: new tab, saved draft, original designs, admin-only.
  const previewPromise = context.waitForEvent("page");
  await page.getByRole("button", { name: "Preview Page" }).click();
  const preview = await previewPromise;
  preview.on("pageerror", (error) => errors.push({ tab: "preview", error: error.message }));
  await preview.waitForURL(/builder\?preview=1/);
  await preview.getByText("Private draft preview", { exact: false }).waitFor();
  const previewText = normal(await preview.locator("main").first().innerText());
  const previewAudit = auditedOn(previewText);
  const previewEmphasis = await emphasisOn(preview);
  const keptHeadings = legacy.headings.filter((heading) => !replacedHeadings.some((replaced) => replaced && heading.toLowerCase().includes(replaced.toLowerCase())));
  const heroSubtitle = target.description || `Enroll at ${target.name} with expert guidance, ensuring a smooth application process.`;
  const anonymous = await browser.newContext();
  const anonymousPage = await anonymous.newPage();
  await anonymousPage.goto(`${builderUrl}?preview=1`);
  const anonymousUrl = anonymousPage.url();
  const anonymousApi = await (await request.newContext()).get(`${base}/api/admin/universities/${target.id}/page`);
  await anonymous.close();
  check("full-screen preview shows the complete saved draft with the original designs", () => {
    assert.equal(preview.url(), `${builderUrl}?preview=1`);
    assert.ok(previewText.includes(overviewMarker) && previewText.includes(introMarker), "saved edits");
    for (const field of previewAudit) {
      // A testimonials heading/intro without any testimonials is not shown to visitors (no placeholder quotes:
      // decisions.md, "University pages: production content cleanup"); the edits themselves persist (checked above).
      if (field.component === "Student Testimonials") { assert.ok(!field.found, `preview shows an empty ${field.component} component (${field.label})`); continue; }
      assert.ok(field.found, `preview does not render ${field.component} ${field.label}`);
    }
    assert.equal(previewEmphasis, 1, "eligibility footer emphasis rendered in the original style");
    for (const heading of keptHeadings) assert.ok(previewText.includes(heading), `legacy section heading missing from preview: ${heading}`);
    assert.equal(previewText.split(heroSubtitle).length - 1, 1, "hero subtitle/description rendered once");
  });
  check("draft preview requires admin authorization", () => {
    assert.match(anonymousUrl, /\/admin\/login/);
    assert.equal(anonymousApi.status(), 401);
  });
  await preview.close();

  // 5. Publishing changes only the intended university page.
  // Content accuracy: Samara-specific inherited text is flagged and publishing needs explicit review.
  const reviewPanel = page.getByTestId("content-review");
  // The findings panel is collapsed by default; the status line's "Show details" opens it.
  await page.getByTestId("content-review-status").getByRole("button", { name: "Show details" }).click();
  await reviewPanel.locator("ul").waitFor();
  const reviewPanelText = await reviewPanel.innerText();
  // Affected components carry a warning marker in the component list; the selected one lists its items.
  const inlineWarnings = await cards.locator("[title$='need review']").count();
  const selectedWarning = await (await card("Overview")).getByRole("note").filter({ hasText: "Needs verification" }).count();
  await page.getByRole("button", { name: "Publish Page" }).click();
  const reviewDialog = page.getByRole("dialog", { name: "Review before publishing" });
  await reviewDialog.waitFor();
  const confirmDisabled = await reviewDialog.getByRole("button", { name: "Confirm and publish" }).isDisabled();
  const versionsBeforeConfirm = (await kazanState(target.id)).max_version;
  await reviewDialog.getByRole("button", { name: "Cancel" }).click();
  const versionsAfterCancel = (await kazanState(target.id)).max_version;
  await page.getByRole("button", { name: "Publish Page" }).click();
  await reviewDialog.getByRole("checkbox", { name: /I have reviewed all inherited and flagged content/ }).check();
  await reviewDialog.getByRole("button", { name: "Confirm and publish" }).click();
  await page.getByText("University page published.", { exact: false }).waitFor();
  const [reviewRecord] = await db`select v.snapshot->'review' review, v.snapshot->>'contentSource' source from cms_page_versions v join cms_pages p on p.id = v.page_id where p.university_id = ${target.id} order by v.version_number desc limit 1`;
  check("inherited content is flagged and cannot be published without explicit review", () => {
    assert.match(reviewPanelText, /Samara State Medical University/, "Samara mentions are listed for review");
    assert.match(reviewPanelText, /1919|WFME|Fee figure/, "sample facts are listed for review");
    assert.ok(inlineWarnings >= 3, "affected components show inline warnings");
    assert.equal(selectedWarning, 1, "the selected component lists its review items");
    assert.equal(confirmDisabled, true, "publishing stays disabled until the review is confirmed");
    assert.equal(versionsAfterCancel, versionsBeforeConfirm, "cancelling the review publishes nothing");
    assert.equal(reviewRecord.source, "inherited-legacy");
    assert.ok(reviewRecord.review?.confirmedBy && reviewRecord.review?.confirmedAt, "the confirmed review is recorded");
  });
  const publishedPage = await context.newPage();
  const published = await mainText(publishedPage, cmsUrl);
  const publishedAudit = auditedOn(published.text);
  const publishedEmphasis = await emphasisOn(publishedPage);
  const legacyRedirect = await (await request.newContext()).get(legacyUrl, { maxRedirects: 0 });
  const otherAfterPublish = other ? await mainText(publishedPage, `${base}/universities/${other.slug}`) : null;
  const [{ n: publishedPages }] = await db`select count(*)::int n from cms_pages where content_type = 'page' and status = 'published'`;
  const publishedPagesBefore = publishedPagesAtStart;
  check("publishing changes only the intended university page", () => {
    assert.equal(published.status, 200);
    assert.ok(published.text.includes(overviewMarker) && published.text.includes(introMarker));
    assert.deepEqual(publishedAudit, previewAudit, "published page renders the same audited content as the preview");
    for (const field of publishedAudit) {
      // Same rule as the preview: no testimonials component without testimonials (no placeholder quotes).
      if (field.component === "Student Testimonials") { assert.ok(!field.found, `published page shows an empty ${field.component} component (${field.label})`); continue; }
      assert.ok(field.found, `published page does not render ${field.component} ${field.label}`);
    }
    assert.equal(publishedEmphasis, 1);
    for (const heading of keptHeadings) assert.ok(published.text.includes(heading), `published page lost legacy section: ${heading}`);
    assert.equal(published.text.split(heroSubtitle).length - 1, 1, "published hero subtitle/description rendered once");
    assert.ok([307, 308].includes(legacyRedirect.status()), "legacy URL forwards to the CMS page");
    assert.equal(publishedPages, publishedPagesBefore + 1, "only Kazan's CMS page is newly published");
    if (otherBefore) assert.equal(otherAfterPublish.text, otherBefore.text, `${other.slug} public page changed`);
  });
  assert.equal(await othersFingerprint(), othersBefore, "no other university record may change on publish");

  // 6. Unpublishing the CMS page keeps the university listed.
  await dialogsDuring("accept", async () => {
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Unpublish" }).click();
    await page.getByText("CMS page unpublished.", { exact: false }).waitFor();
  });
  const afterUnpublish = await kazanState(target.id);
  const cmsAfter = await (await request.newContext()).get(cmsUrl, { maxRedirects: 0 });
  const listing = await (await request.newContext()).get(`${base}/api/content/countries/${target.country_slug}/universities`);
  const listed = (await listing.json()).data;
  const legacyAfter = await mainText(publishedPage, legacyUrl);
  check("unpublishing the CMS page does not remove the university from listings", () => {
    assert.equal(afterUnpublish.page.status, "draft");
    assert.equal(afterUnpublish.university.published, true, "university record stays published");
    assert.equal(cmsAfter.status(), 404, "CMS page is private again");
    assert.ok(listed.some((row) => row.slug === slug), "university remains in the public listing API");
    assert.equal(legacyAfter.status, 200);
    assert.equal(legacyAfter.text, legacy.text, "standard public page is back exactly as before");
  });
  assert.equal(await othersFingerprint(), othersBefore, "no other university record may change on unpublish");

  // 7. Back/Forward: a clean page goes back with no prompt; a dirty page asks exactly once and then leaves.
  const versionsBeforeLeave = (await kazanState(target.id)).max_version;
  const cleanBack = await dialogsDuring("dismiss", async () => { await page.evaluate(() => history.back()); await page.waitForURL((url) => !url.href.startsWith(builderUrl)); });
  const cleanBackUrl = page.url();
  const forward = await dialogsDuring("dismiss", async () => { await page.evaluate(() => history.forward()); await page.waitForURL(builderUrl); });
  await (await card("Overview")).getByLabel(/^Badge figure/).waitFor();
  await (await card("Overview")).getByLabel(/^Badge figure/).fill(`Unsaved ${run}`);
  await page.getByTestId("save-state").filter({ hasText: "Unsaved changes" }).waitFor();
  const leaveBack = await dialogsDuring("accept", async () => { await page.evaluate(() => history.back()); await page.waitForURL((url) => !url.href.startsWith(builderUrl)); });
  const leaveUrl = page.url();
  const versionsAfterLeave = (await kazanState(target.id)).max_version;
  check("browser Back/Forward protection has no loops and keeps history intact", () => {
    assert.deepEqual(cleanBack, [], "no prompt when everything is saved");
    assert.equal(cleanBackUrl, `${base}/admin/dashboard`, "Back from a saved page reaches the previous page in one step");
    assert.deepEqual(forward, [], "Forward returns to the editor without prompts");
    assert.deepEqual(leaveBack, ["confirm"], "one confirmation, no second beforeunload prompt");
    assert.equal(leaveUrl, `${base}/admin/dashboard`, "confirmed Back leaves to the previous page");
    assert.equal(versionsAfterLeave, versionsBeforeLeave, "leaving does not save");
  });
  assert.deepEqual(errors, [], `Browser page errors: ${JSON.stringify(errors)}`);
} finally {
  if (browser) await browser.close();
  let restoreError = null;
  try {
    if (target && snapshot && JSON.stringify(await kazanState(target.id)) !== JSON.stringify(snapshot)) {
      // Restore Kazan exactly (row JSON round-trips through PostgreSQL, preserving timestamps).
      await db.begin(async (tx) => {
        await tx`update universities u set name = r.name, slug = r.slug, country = r.country, country_id = r.country_id, description = r.description, featured_image = r.featured_image, logo = r.logo, established_year = r.established_year, university_type = r.university_type, city = r.city, website = r.website, tuition_fee = r.tuition_fee, published = r.published, sort_order = r.sort_order, seo_title = r.seo_title, seo_description = r.seo_description, created_at = r.created_at, updated_at = r.updated_at from jsonb_populate_record(null::universities, ${tx.json(snapshot.university)}) r where u.id = r.id`;
        await tx`update cms_pages p set title = r.title, slug = r.slug, description = r.description, status = r.status, created_by = r.created_by, updated_by = r.updated_by, published_at = r.published_at, created_at = r.created_at, updated_at = r.updated_at, country_id = r.country_id, featured_image = r.featured_image, content_type = r.content_type, university_id = r.university_id from jsonb_populate_record(null::cms_pages, ${tx.json(snapshot.page)}) r where p.id = r.id`;
        await tx`delete from cms_sections where page_id = ${snapshot.page.id}`;
        if (snapshot.sections.length) await tx`insert into cms_sections select * from jsonb_populate_recordset(null::cms_sections, ${tx.json(snapshot.sections)})`;
        await tx`delete from cms_seo where page_id = ${snapshot.page.id}`;
        if (snapshot.seo.length) await tx`insert into cms_seo select * from jsonb_populate_recordset(null::cms_seo, ${tx.json(snapshot.seo)})`;
        await tx`delete from cms_page_redirects where page_id = ${snapshot.page.id} and created_by = ${adminId}`;
        await tx`delete from cms_page_versions where page_id = ${snapshot.page.id} and version_number > ${snapshot.max_version}`;
      });
    }
    if (target && snapshot) restoreVerified = JSON.stringify(await kazanState(target.id)) === JSON.stringify(snapshot);
    if (restoreVerified && originalState) {
      // Undo the test-only preparation: back to the published state copied from development.
      await db`update cms_pages set status = ${originalState.page.status}, published_at = ${originalState.page.published_at} where id = ${originalState.page.id}`;
      await db`delete from cms_page_versions where page_id = ${originalState.page.id} and version_number > ${originalState.max_version}`;
      restoreVerified = JSON.stringify(await kazanState(target.id)) === JSON.stringify(originalState);
    }
  } catch (error) {
    restoreError = error instanceof Error ? error.message : String(error);
  }
  await db`delete from cms_component_templates where created_by = ${adminId}`;
  await db`delete from cms_audit_logs where admin_id = ${adminId}`;
  await db`delete from admin_user_roles where user_id = ${adminId}`;
  await db`delete from admin_users where id = ${adminId}`;
  await releaseTestDatabase();
  const report = { checks, errors, kazanRestoredExactly: restoreVerified, restoreError };
  await writeFile("work/kazan-workflow-results.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  assert.ok(!target || restoreVerified, "Kazan rows must be restored exactly");
}
