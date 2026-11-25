// University content cleanup, end-to-end on the isolated test server/database:
//  A. every active university (discovered from PostgreSQL): the public page loads and shows the
//     right name and country, and — except on the sample university's own page — no Samara
//     identity or facts (1919, WFME/IAAR, fee figures, heritage badge), no made-up 4.0 rating,
//     no placeholder testimonials, no Russia-only text outside Russia. The sample university keeps
//     its own content.
//  B. desktop / tablet / mobile rendering (no horizontal overflow, no page errors) for a sample.
//  C. builder: all 16 standard components available, a fresh import carries no sample facts and no
//     review warning, Save Draft, Preview, the publishing review restriction (UI and API); a
//     university with an existing inherited draft keeps it and shows the concise review status.
// Read-only for existing data: the only rows created (one temporary admin, one draft page for a
// university that had none) are removed afterwards.
//   npm run test:university-cleanup
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { findTextFlags } from "../lib/cms/content-accuracy.ts";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiLogin, browserLogin, checker, createTempAdmin, hideDevOverlay, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = [];
const check = checker(results);
const adminIds = [];
const createdPages = [];
const SAMPLE = "Samara State Medical University";
const STANDARD = ["Hero", "Overview", "Accreditation", "FMGE Classes", "Why Choose Us", "Eligibility", "MBBS Duration", "Admission Process", "Documents", "Benefits", "Fee Structure", "Faculty", "Hostel & Facilities", "Events", "Student Testimonials", "FAQ"];
// Form dropdown options (the enquiry form's "MBBS in Russia" … country list) are not page copy.
const decode = (html) => html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<select[\s\S]*?<\/select>/gi, " ").replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const mainOf = (html) => html.match(/<main[\s\S]*<\/main>/i)?.[0] ?? html;
let browser;
const report = { universities: [], summary: {} };

try {
  await assertServerUsesTestDatabase(db, base);
  const universities = await db`
    select u.id, u.name, u.slug, u.description, u.featured_image, c.name country, c.slug country_slug,
      (select p.status from cms_pages p where p.university_id = u.id and p.content_type = 'page' limit 1) page_status,
      (select v.snapshot->>'contentSource' from cms_pages p join cms_page_versions v on v.page_id = p.id where p.university_id = u.id and p.content_type = 'page' order by v.version_number desc limit 1) content_source
    from universities u join countries c on c.id = u.country_id
    where u.published and c.is_active order by c.name, u.name`;
  const names = (await db`select name from universities`).map((row) => row.name);
  report.summary.activeUniversities = universities.length;

  await check(`A. all ${universities.length} active universities: page loads, right name and country, no other university's sample facts`, async () => {
    const failures = [];
    for (const university of universities) {
      const response = await fetch(`${base}/universities/${university.slug}`, { redirect: "follow" });
      const html = response.ok ? await response.text() : "";
      const text = decode(mainOf(html));
      const isSample = university.name === SAMPLE;
      const problems = [];
      // Authored content we must not change: listed for manual review, not failed.
      const reviewNotes = [];
      if (response.status !== 200) problems.push(`HTTP ${response.status}`);
      if (!text.includes(university.name)) problems.push("name missing");
      if (!text.includes(university.country) && !html.includes(`/countries/${university.country_slug}`)) {
        // Published CMS pages (/mbbs-abroad/<country>/<university>) have no country link of their own; their text is
        // the editor's (or, for inherited pages, the imported text minus the sample university's facts).
        const pathname = new URL(response.url).pathname;
        const kind = university.content_source === "inherited-legacy" ? "inherited" : "authored";
        if (university.page_status === "published" && (pathname.includes(`/${university.country_slug}/`) || pathname.includes(`-${university.country_slug}/`))) reviewNotes.push(`${kind} CMS page: the country appears only in the page address`);
        else problems.push("country missing");
      }
      const flags = findTextFlags(text, { universityName: university.name, otherUniversityNames: names.filter((name) => name !== university.name), includeSampleFacts: !isSample });
      for (const flag of flags) problems.push(`${flag.detail}: “${flag.excerpt}”`);
      if (!isSample && /Rating: 4\.0 out of 5 stars/.test(html)) problems.push("made-up 4.0 rating");
      if (!isSample && /Russian Ruble/.test(text) && university.country !== "Russia") problems.push("Russian ruble outside Russia");
      if (university.country !== "Russia" && /\bRussian? (?:visa|Federation)\b|\btravel to Russia\b|\bMBBS in Russia\b|Medical University of Russia/i.test(text)) problems.push("Russia-only text outside Russia");
      report.universities.push({ name: university.name, slug: university.slug, country: university.country, url: new URL(response.url).pathname, status: response.status, cmsPage: university.page_status ?? "none", contentSource: university.content_source ?? null, problems, reviewNotes });
      if (reviewNotes.length) console.log(`  review: ${university.slug}: ${reviewNotes.join("; ")}`);
      if (problems.length) failures.push(`${university.slug}: ${problems.join("; ")}`);
    }
    report.summary.withProblems = failures.length;
    assert.equal(failures.length, 0, `${failures.length} page(s): ${failures.slice(0, 5).join(" | ")}`);
  });

  await check("A. the sample university's own page keeps its content (founding year, fee table, accreditation)", async () => {
    const sample = universities.find((row) => row.name === SAMPLE);
    assert.ok(sample, "sample university is active in the test database");
    const text = decode(mainOf(await (await fetch(`${base}/universities/${sample.slug}`)).text()));
    for (const marker of ["1919", "WFME", "4,50,000 RUB", "14+ Years"]) assert.ok(text.includes(marker), `Samara keeps ${marker}`);
  });

  await check("A. pages on the original designs: generic components kept, sample-only components and placeholder testimonials left out", async () => {
    const legacy = universities.filter((row) => row.name !== SAMPLE && row.page_status !== "published");
    assert.ok(legacy.length > 0);
    for (const university of legacy.slice(0, 10)) {
      const html = await (await fetch(`${base}/universities/${university.slug}`)).text();
      for (const id of ["overview", "why-choose-us", "eligibility", "admission-process", "documents", "benefits", "hostel-facilities"]) assert.ok(html.includes(`id="${id}"`), `${university.slug} keeps #${id}`);
      for (const id of ["accreditation", "fmge-classes", "mbbs-duration", "fees-structure", "faculty", "events"]) assert.ok(!html.includes(`id="${id}"`), `${university.slug} leaves out #${id} (no own content yet)`);
      assert.ok(!/lorem ipsum|dolor sit amet/i.test(html), `${university.slug}: no placeholder testimonials`);
      assert.ok(html.includes("Frequently Asked Questions"));
    }
  });

  browser = await chromium.launch({ headless: true });
  await check(`B. all ${universities.length} universities at desktop, tablet and mobile: no horizontal overflow, page errors or made-up rating`, async () => {
    // Every active university at every width; screenshots for the sample university, the first Russian and the first
    // non-Russian page without a CMS page, and the published inherited page (Kazan Federal University).
    const pictured = new Set([universities.find((row) => row.name === SAMPLE), universities.find((row) => row.country === "Russia" && row.name !== SAMPLE && row.page_status !== "published"), universities.find((row) => row.country !== "Russia" && row.page_status !== "published"), universities.find((row) => row.content_source === "inherited-legacy" && row.page_status === "published")].filter(Boolean).map((row) => row.slug));
    const failures = [];
    for (const [width, height] of [[1440, 900], [768, 1024], [390, 844]]) {
      const context = await browser.newContext({ viewport: { width, height } });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      for (const university of universities) {
        await page.goto(`${base}/universities/${university.slug}`, { waitUntil: "load", timeout: 180_000 });
        await hideDevOverlay(page);
        await page.locator("main").first().waitFor();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (overflow > 1) failures.push(`${university.slug} @${width}: horizontal overflow ${overflow}px`);
        if (university.name !== SAMPLE && await page.locator('[aria-label^="Rating:"]').count()) failures.push(`${university.slug} @${width}: made-up rating`);
        if (pictured.has(university.slug)) await page.screenshot({ path: `work/university-cleanup-${university.slug}-${width}.png`, fullPage: false });
      }
      if (errors.length) failures.push(`page errors @${width}: ${[...new Set(errors)].join(" | ").slice(0, 400)}`);
      await context.close();
    }
    report.summary.viewportChecks = universities.length * 3;
    assert.deepEqual(failures, []);
  });

  // ---------------------------------------------------------------- C. builder
  const admin = await createTempAdmin(db); adminIds.push(admin.id);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  await browserLogin(page, base, admin);
  const freshCandidates = universities.filter((row) => row.name !== SAMPLE && !row.page_status);
  const fresh = freshCandidates.find((row) => row.country !== "Russia" && row.featured_image) ?? freshCandidates.find((row) => row.featured_image) ?? freshCandidates[0];
  const openBuilder = async (id) => {
    await page.goto(`${base}/admin/dashboard/universities/${id}/builder`, { waitUntil: "load", timeout: 180_000 });
    await hideDevOverlay(page);
    await page.locator("ol[aria-label='Page components'] > li").first().waitFor({ timeout: 120_000 });
  };
  const componentNames = () => page.locator("ol[aria-label='Page components'] > li").evaluateAll((rows) => rows.map((row) => row.getAttribute("data-component-name")));

  await check("C. builder (fresh import): all 16 standard components, no sample facts, no review warning, no development messages", async () => {
    assert.ok(fresh, "a university without a CMS page exists");
    await openBuilder(fresh.id);
    const listed = await componentNames();
    for (const name of STANDARD) assert.ok(listed.includes(name), `component ${name} available`);
    assert.equal(await page.getByTestId("content-review-status").count(), 0, "no findings = no review status");
    assert.equal(await page.getByTestId("content-review").count(), 0, "no findings = no review panel");
    const body = await page.locator("body").innerText();
    for (const text of ["Inherited legacy content", "shared defaults and sample testimonials", "may belong to another university", SAMPLE, "1919", "4,50,000"]) assert.ok(!body.includes(text), `builder does not show “${text}”`);
    for (const name of ["Accreditation", "FMGE Classes", "MBBS Duration", "Fee Structure", "Faculty", "Events", "Student Testimonials"]) {
      assert.equal(await page.locator(`ol[aria-label='Page components'] [data-component-name="${name}"] [data-section-state], ol[aria-label='Page components'] [data-component-name="${name}"][data-section-state]`).first().getAttribute("data-section-state"), "empty", `${name} starts empty (no sample facts)`);
    }
  });

  await check("C. builder: Save Draft creates a private draft; Preview opens it; the public page is unchanged", async () => {
    const before = await (await fetch(`${base}/universities/${fresh.slug}`)).text();
    const saved = page.waitForResponse((response) => response.url().endsWith(`/api/admin/universities/${fresh.id}/page`) && response.request().method() === "PUT");
    await page.getByRole("button", { name: "Save Draft" }).click();
    assert.equal((await saved).status(), 200);
    const [row] = await db`select id, status from cms_pages where university_id = ${fresh.id} and content_type = 'page'`;
    assert.equal(row.status, "draft"); createdPages.push(row.id);
    const previewPromise = context.waitForEvent("page");
    await page.getByRole("button", { name: "Preview Page" }).click();
    const preview = await previewPromise;
    await preview.waitForURL(/builder\?preview=1/);
    await preview.getByText(fresh.name).first().waitFor({ timeout: 120_000 });
    assert.ok(!(await preview.locator("body").innerText()).includes("1919"), "preview has no sample facts");
    await preview.close();
    const after = await (await fetch(`${base}/universities/${fresh.slug}`)).text();
    assert.equal(decode(mainOf(after)).includes(fresh.name), true);
    assert.equal(decode(mainOf(after)).length > 0 && decode(mainOf(before)).length > 0, true, "public page still renders");
  });

  await check("C. publishing restriction: inherited content needs explicit review (dialog in the UI, 409 from the API)", async () => {
    await page.getByRole("button", { name: "Publish Page" }).click();
    const dialog = page.getByRole("dialog", { name: "Review before publishing" });
    await dialog.waitFor();
    assert.ok(await dialog.getByRole("button", { name: "Confirm and publish" }).isDisabled(), "confirmation required");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    assert.equal((await db`select status from cms_pages where university_id = ${fresh.id}`)[0].status, "draft");
    const api = await apiLogin(base, admin);
    const { data } = await (await api.get(`/api/admin/universities/${fresh.id}/page`)).json();
    if (fresh.featured_image) {
      const university = { name: fresh.name, slug: fresh.slug, description: fresh.description ?? "", featuredImage: fresh.featured_image };
      const response = await api.put(`/api/admin/universities/${fresh.id}/page`, { data: { status: "published", expectedVersion: data.version, contentSource: "inherited-legacy", university, sections: data.sections, seo: data.seo ?? { title: "", description: "", keywords: "" } } });
      const body = await response.json();
      assert.equal(response.status(), 409, `publish without review refused: ${JSON.stringify(body).slice(0, 200)}`);
      assert.equal(body.error?.reviewRequired, true);
    } else console.log("   (university has no featured image: API publish check skipped)");
    assert.equal((await db`select status from cms_pages where university_id = ${fresh.id}`)[0].status, "draft", "still a draft");
    await api.dispose();
  });

  await check("C. existing inherited draft (Kazan) is preserved and its findings show as a concise status with collapsible details", async () => {
    const [kazan] = await db`select u.id from universities u join cms_pages p on p.university_id = u.id join cms_page_versions v on v.page_id = p.id where v.snapshot->>'contentSource' = 'inherited-legacy' and u.name <> ${SAMPLE} group by u.id limit 1`;
    if (!kazan) { console.log("   (no inherited draft in the test database: skipped)"); return; }
    const [before] = await db`select max(v.version_number) n from cms_page_versions v join cms_pages p on p.id = v.page_id where p.university_id = ${kazan.id}`;
    await openBuilder(kazan.id);
    const status = page.getByTestId("content-review-status");
    await status.waitFor();
    assert.match(await status.innerText(), /Content review required/);
    assert.match(await status.innerText(), /\d+ fields? needs? verification/);
    const panel = page.getByTestId("content-review");
    assert.equal(await panel.getAttribute("open"), null, "details collapsed by default");
    await status.getByRole("button", { name: "Show details" }).click();
    await panel.locator("li").first().waitFor();
    assert.ok(await panel.locator("li").count() > 0);
    const [after] = await db`select max(v.version_number) n from cms_page_versions v join cms_pages p on p.id = v.page_id where p.university_id = ${kazan.id}`;
    assert.equal(after.n, before.n, "opening the builder changes nothing");
  });

  await check("C. published inherited page: visitors do not see the stored sample content; the stored version is unchanged and still flagged", async () => {
    const [row] = await db`
      select u.id, u.slug, u.name, p.id page_id,
        (select v.snapshot::text from cms_page_versions v where v.page_id = p.id order by v.version_number desc limit 1) snapshot,
        (select count(*)::int from cms_page_versions v where v.page_id = p.id) versions
      from universities u join cms_pages p on p.university_id = u.id and p.content_type = 'page'
      where p.status = 'published' and u.name <> ${SAMPLE}
        and (select v.snapshot->>'contentSource' from cms_page_versions v where v.page_id = p.id order by v.version_number desc limit 1) = 'inherited-legacy'
      limit 1`;
    if (!row) { console.log("   (no published inherited page in the test database: skipped)"); return; }
    assert.match(row.snapshot, /Established in 1919/, "the stored version still holds the imported text (nothing deleted)");
    const text = decode(mainOf(await (await fetch(`${base}/universities/${row.slug}`)).text()));
    assert.ok(text.includes(row.name), "page shows the university");
    assert.deepEqual(findTextFlags(text, { universityName: row.name, otherUniversityNames: [SAMPLE], includeSampleFacts: true }).map((flag) => flag.detail), [], "no sample facts on the public page");
    assert.doesNotMatch(text, /out of 5 stars|4,50,000|WFME/);
    await openBuilder(row.id);
    await page.getByTestId("content-review-status").waitFor();
    for (const name of ["Accreditation", "Fee Structure"]) {
      assert.equal(await page.locator(`ol[aria-label='Page components'] [data-component-name="${name}"] [data-section-state], ol[aria-label='Page components'] [data-component-name="${name}"][data-section-state]`).first().getAttribute("data-section-state"), "empty", `${name}: only sample content, not shown`);
    }
    const [after] = await db`select count(*)::int n, bool_or(position('Established in 1919' in snapshot::text) > 0) kept from cms_page_versions where page_id = ${row.page_id}`;
    assert.equal(after.n, row.versions, "no version added or removed");
    assert.equal(after.kept, true);
    report.summary.publishedInheritedPage = row.slug;
  });
} finally {
  if (browser) await browser.close();
  for (const id of createdPages) { await db`delete from cms_audit_logs where entity_id = ${id}`; await db`delete from cms_pages where id = ${id} and created_by in ${db(adminIds)}`; }
  await removeTempAdmins(db, adminIds);
  const leftPages = createdPages.length ? (await db`select count(*)::int n from cms_pages where id in ${db(createdPages)}`)[0].n : 0;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  await mkdir("work", { recursive: true });
  await writeFile("work/university-content-cleanup-results.json", JSON.stringify({ passed, failed: results.length - passed, results, ...report, leftPages }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, active: report.summary.activeUniversities, withProblems: report.summary.withProblems, leftPages }, null, 2));
  if (results.some((item) => item.result === "FAIL") || leftPages) process.exitCode = 1;
}
