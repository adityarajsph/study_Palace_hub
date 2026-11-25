// University Page Builder: custom slug, Public URL panel and SEO preview use the root-level URL `/{slug}`.
//   npm run test:server   (separate terminal: localhost:3200, isolated test database)
//   node --env-file=.env.test scripts/test-university-builder-url.mjs
// Synthetic country/university only (slug prefix ub-<run>), removed in `finally`; every other record is fingerprinted
// before and after. Screenshots + results: work/root-slug-migration/university-builder/.
import assert from "node:assert/strict";
import fs from "node:fs";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { chromium } from "playwright";
import { openTestDatabase, testServerUrl, assertServerUsesTestDatabase } from "./lib/test-safety.mjs";

const base = testServerUrl();
const OUT = "work/root-slug-migration/university-builder";
fs.mkdirSync(OUT, { recursive: true });
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const P = `ub-${run}`;
const results = [];
const created = { admins: [], countries: [], universities: [], events: [] };
let browser, ctx, page;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { results.push({ name, result: "FAIL", error: error.message }); console.error("FAIL", name, error.message); await page?.screenshot({ path: `${OUT}/fail-${results.length}.png` }).catch(() => {}); }
};
const api = async (method, url, data) => {
  const response = await ctx.request.fetch(`${base}${url}`, { method, data, headers: { origin: base, "content-type": "application/json" } });
  let body = null; try { body = await response.json(); } catch { /* not JSON */ }
  return { status: response.status(), body };
};
const raw = (url) => ctx.request.fetch(`${base}${url}`, { method: "GET", maxRedirects: 0 });
const fingerprint = async () => (await db`
  select 'u' t, id::text, slug, updated_at::text u from universities union all select 'p', id::text, slug, updated_at::text from cms_pages
  union all select 'b', id::text, slug, updated_at::text from cms_blog_posts union all select 'e', id::text, slug, updated_at::text from cms_events
  union all select 'a', id::text, slug, updated_at::text from cms_gallery_albums union all select 'c', id::text, slug, '' from countries
  union all select 'r', id::text, old_path, new_path from cms_page_redirects`).map((r) => `${r.t}:${r.id}:${r.slug}:${r.u}`).sort();
const details = () => page.getByTestId("university-details");
const panel = () => details().getByTestId("root-url-panel");
/** On phones the page entries live in the "Components" tab of the bottom bar. */
const showComponents = async () => { if ((page.viewportSize()?.width ?? 1440) < 768) await page.getByRole("button", { name: "Components", exact: true }).last().click(); };
const openDetails = async () => { await showComponents(); await page.getByRole("button", { name: "University details" }).first().click(); await details().waitFor(); };
const openSeo = async () => { await showComponents(); await page.getByRole("button", { name: "Search preview (SEO)" }).first().click(); await page.getByTestId("seo-settings").waitFor(); };
const slugInput = () => details().getByLabel("University Slug *");
const panelState = async (state) => page.waitForFunction((s) => document.querySelector('[data-testid="university-details"] [data-testid="root-url-panel"] [role="status"]')?.getAttribute("data-state") === s, state, { timeout: 30000 });
async function publish() {
  await page.getByRole("button", { name: /Publish Page|Update Published Page/ }).first().click();
  const confirmBox = page.getByText("I have reviewed all inherited and flagged content");
  if (await confirmBox.isVisible({ timeout: 3000 }).catch(() => false)) {
    await confirmBox.click();
    await page.getByRole("button", { name: /publish/i }).last().click();
  }
  await page.getByText("University page published. The public page is live.").waitFor({ timeout: 60000 });
}

let before = [];
try {
  await assertServerUsesTestDatabase(db, base);
  const id = randomUUID(), password = randomBytes(24).toString("hex"), salt = randomBytes(16);
  await db`insert into admin_users (id,email,password_hash) values (${id},${`${id}@test.invalid`},${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id,role_id) select ${id},id from admin_roles where name='content_admin'`; created.admins.push(id);
  browser = await chromium.launch({ headless: true });
  ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await ctx.newPage();
  await page.goto(`${base}/admin/login`, { waitUntil: "networkidle", timeout: 180000 }); await page.getByLabel("Email Address").fill(`${id}@test.invalid`); await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click(); await page.waitForURL(/\/admin\/dashboard/, { timeout: 180000 });
  before = await fingerprint();

  const country = await api("POST", "/api/admin/countries", { name: `UB Country ${run}`, slug: `${P}-country`, isActive: true, sortOrder: 0 });
  assert.equal(country.status, 201, JSON.stringify(country.body)); created.countries.push(country.body.data.id);
  const uni = await api("POST", "/api/admin/universities", { name: `UB University ${run}`, slug: `${P}-uni`, countryId: country.body.data.id, featuredImage: "/home/globe-image.png", published: false, sortOrder: 0 });
  assert.equal(uni.status, 201, JSON.stringify(uni.body)); created.universities.push(uni.body.data.id);
  const ev = await api("POST", "/api/admin/events", { title: `UB taken ${run}`, slug: `${P}-taken`, startAt: "2027-06-15T10:00", endAt: "2027-06-15T12:00", timezone: "Asia/Kolkata", city: "X", featuredImage: "", featuredImageAlt: "", components: [] });
  assert.equal(ev.status, 200, JSON.stringify(ev.body)); created.events.push(ev.body.data.id);
  const uniId = uni.body.data.id;

  await page.goto(`${base}/admin/dashboard/universities/${uniId}/builder`, { waitUntil: "load" });
  await page.getByTestId("component-counts").waitFor({ state: "attached", timeout: 120000 });

  await check("1-3. existing slug loads; Public URL panel in University details shows the root URL; no nested path", async () => {
    await openDetails();
    assert.equal(await slugInput().inputValue(), `${P}-uni`);
    await panel().waitFor();
    const text = await panel().innerText();
    assert.ok(text.includes(`${base}/${P}-uni`), text); assert.ok(!text.includes("/mbbs-abroad/"), text);
    await panelState("current");
    await page.screenshot({ path: `${OUT}/after-details-desktop.png` });
  });
  await check("4. SEO Search preview shows {origin}/{slug} (root), not /mbbs-abroad/{country}/{slug}", async () => {
    await openSeo();
    assert.equal(await page.getByTestId("seo-preview-url").innerText(), `${base}/${P}-uni`);
    await page.screenshot({ path: `${OUT}/after-seo-desktop.png` });
  });
  await check("5. editing the slug updates the Public URL panel and the SEO preview immediately; taken slug flagged", async () => {
    await openDetails();
    await slugInput().fill(`${P}-taken`);
    await panelState("taken");
    assert.match(await panel().innerText(), /Already in use/);
    await slugInput().fill("admin"); await panelState("reserved");
    await slugInput().fill("Bad Slug"); await panelState("invalid");
    await slugInput().fill(`${P}-renamed`); await panelState("available");
    assert.ok((await panel().innerText()).includes(`${base}/${P}-renamed`));
    await openSeo();
    assert.equal(await page.getByTestId("seo-preview-url").innerText(), `${base}/${P}-renamed`);
  });
  await check("8. Save Draft with a slug owned by another content type is refused server-side; nothing persisted", async () => {
    await openDetails(); await slugInput().fill(`${P}-taken`);
    await page.getByRole("button", { name: "Save Draft" }).click();
    await page.getByText(/already used by the Event/).first().waitFor({ timeout: 30000 });
    assert.equal((await db`select slug from universities where id=${uniId}`)[0].slug, `${P}-uni`);
    assert.equal(await slugInput().inputValue(), `${P}-taken`, "editor keeps the unsaved value");
  });
  await check("6. Save Draft persists the new slug in the draft only; the live URL does not move before Publish", async () => {
    await slugInput().fill(`${P}-renamed`);
    await page.getByRole("button", { name: "Save Draft" }).click();
    await page.getByText("Draft saved. Your preview is updated.").waitFor({ timeout: 60000 });
    assert.equal((await db`select slug from universities where id=${uniId}`)[0].slug, `${P}-uni`);
    const [v] = await db`select v.snapshot from cms_page_versions v join cms_pages p on p.id=v.page_id where p.university_id=${uniId} order by v.version_number desc limit 1`;
    assert.equal(v.snapshot.university.slug, `${P}-renamed`);
  });
  await check("7. Publish → record slug updated; /{slug} renders this university with self-canonical; old URLs 308 in one hop", async () => {
    await publish();
    const [row] = await db`select slug, name, country_id, published from universities where id=${uniId}`;
    assert.deepEqual([row.slug, row.name, row.country_id, row.published], [`${P}-renamed`, `UB University ${run}`, country.body.data.id, true]);
    const live = await raw(`/${P}-renamed`); assert.equal(live.status(), 200);
    const html = await live.text(); assert.ok(html.includes(`UB University ${run}`));
    assert.equal(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1], `${base}/${P}-renamed`);
    for (const old of [`/mbbs-abroad/${P}-country/${P}-renamed`, `/universities/${P}-renamed`, `/${P}-uni`, `/universities/${P}-uni`]) {
      const r = await raw(old); assert.equal(r.status(), 308, old); assert.equal(r.headers().location, `/${P}-renamed`, old);
    }
    await openDetails(); await panelState("current");
    assert.ok(await panel().getByRole("link", { name: "Open published page" }).isVisible());
    assert.equal(await panel().getByRole("link", { name: "Open published page" }).getAttribute("href"), `/${P}-renamed`);
    await panel().getByText(/Earlier URLs redirecting here \(1\)/).click();
    assert.match(await panel().innerText(), new RegExp(`/${P}-uni`), "earlier URL listed as redirecting here");
  });
  await check("saving unrelated fields never changes the published slug", async () => {
    await details().getByLabel("City").fill("Synthetic City");
    await page.getByRole("button", { name: "Save Draft" }).click();
    await page.getByText("Draft saved. Your preview is updated.").waitFor({ timeout: 60000 });
    assert.equal((await db`select slug from universities where id=${uniId}`)[0].slug, `${P}-renamed`);
  });
  await check("unpublished page stays private: after unpublishing the record, /{slug} is 404 and old URLs do not redirect into it", async () => {
    const r = await api("PATCH", `/api/admin/universities/${uniId}`, { name: `UB University ${run}`, slug: `${P}-renamed`, countryId: country.body.data.id, featuredImage: "/home/globe-image.png", published: false, sortOrder: 1 });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await raw(`/${P}-renamed`)).status(), 404);
    assert.notEqual((await raw(`/${P}-uni`)).status(), 308);
  });
  await check("mobile width (390 px): the Public URL panel and SEO preview are usable without horizontal overflow", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload(); await page.getByTestId("component-counts").waitFor({ state: "attached", timeout: 120000 });
    await openDetails(); await panel().scrollIntoViewIfNeeded(); assert.ok(await panel().isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "no horizontal page overflow");
    await page.screenshot({ path: `${OUT}/after-details-mobile.png` });
    await openSeo(); assert.ok((await page.getByTestId("seo-preview-url").innerText()).endsWith(`/${P}-renamed`));
  });
} catch (error) {
  results.push({ name: "setup", result: "FAIL", error: error.message }); console.error("FAIL setup", error.message);
  await page?.screenshot({ path: `${OUT}/fail-setup.png` }).catch(() => {});
  console.error("page text:", (await page?.locator("body").innerText().catch(() => ""))?.slice(0, 400));
} finally {
  const del = async (url) => { try { await api("DELETE", url); } catch { /* SQL below */ } };
  for (const id of created.events) await del(`/api/admin/events/${id}`);
  for (const id of created.universities) await del(`/api/admin/universities/${id}`);
  for (const id of created.countries) await del(`/api/admin/countries/${id}`);
  await db`delete from cms_page_redirects where old_path like ${`%${P}%`} or new_path like ${`%${P}%`}`;
  await db`delete from cms_events where slug like ${`${P}%`}`;
  await db`delete from cms_pages where university_id in (select id from universities where slug like ${`${P}%`})`;
  await db`delete from universities where slug like ${`${P}%`}`; await db`delete from countries where slug like ${`${P}%`}`;
  for (const id of created.admins) { await db`delete from admin_user_roles where user_id=${id}`; await db`delete from admin_users where id=${id}`.catch(() => {}); }
  const residue = (await db`select (select count(*) from universities where slug like ${`${P}%`}) + (select count(*) from countries where slug like ${`${P}%`}) + (select count(*) from cms_events where slug like ${`${P}%`}) + (select count(*) from cms_page_redirects where old_path like ${`%${P}%`} or new_path like ${`%${P}%`}) as n`)[0].n;
  const unchanged = JSON.stringify(before) === JSON.stringify(await fingerprint());
  results.push({ name: "9. cleanup: no residue; every pre-existing record unchanged", result: Number(residue) === 0 && unchanged ? "PASS" : "FAIL", error: Number(residue) === 0 && unchanged ? undefined : `residue=${residue} unchanged=${unchanged}` });
  await browser?.close(); await release();
  const passed = results.filter((r) => r.result === "PASS").length;
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ generatedAt: new Date().toISOString(), base, run, passed, total: results.length, results }, null, 2));
  console.log(`${passed}/${results.length} passed`);
  process.exitCode = passed === results.length ? 0 : 1;
}
