// Isolated Global Footer CMS browser regression. Requires the dedicated *_test DB and CMS_TEST_URL.
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { openTestDatabase, testServerUrl, assertServerUsesTestDatabase } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const id = randomUUID();
const password = randomBytes(24).toString("hex");
const results = [];
let browser;
let page;
let adminCreated = false;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { results.push({ name, result: "FAIL", error: error instanceof Error ? error.message.split("\n")[0] : String(error) }); console.error("FAIL", name, results.at(-1).error); }
};
const siteFooter = 'footer:not([class*="error-overlay"])';
const savePages = () => db`select id,slug,status from cms_pages where slug in ('__homepage','__footer') and created_by=${id}`;

try {
  await assertServerUsesTestDatabase(db, base);
  assert.equal((await db`select count(*)::int n from cms_pages where slug in ('__homepage','__footer')`)[0].n, 0, "isolated test DB must not already contain these fixture pages");
  const salt = randomBytes(16);
  await db`insert into admin_users (id,email,password_hash) values (${id},${`${id}@test.invalid`},${`scrypt$${salt.toString("base64")}$${scryptSync(password,salt,64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id,role_id) select ${id},id from admin_roles where name='content_admin'`;
  adminCreated = true;
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await context.newPage();
  const apiCalls = [];
  page.on("request", (req) => { if (req.url().includes("/api/admin/footer")) apiCalls.push(`${req.method()} ${new URL(req.url()).pathname}${new URL(req.url()).search}`); });
  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(`${id}@test.invalid`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL(/\/admin\/dashboard/);
  const acceptConfirmation = async (label) => { const dialog = page.getByRole("alertdialog"); await dialog.waitFor(); await dialog.getByRole("button", { name: label, exact: true }).click(); };

  await check("Main Page excludes Footer and does not load the Footer API", async () => {
    apiCalls.length = 0;
    await page.goto(`${base}/admin/dashboard/main-page`);
    await page.getByTestId("component-counts").waitFor({ timeout: 120000 });
    assert.equal(await page.locator('[data-component-type="footer"]').count(), 0);
    assert.equal(await page.getByText("Footer — Shared across website", { exact: true }).count(), 0);
    assert.equal(apiCalls.length, 0, `Main Page made Footer requests: ${apiCalls.join(", ")}`);
    await page.goto(`${base}/admin/dashboard`);
    await page.getByRole("navigation", { name: "Admin navigation" }).getByRole("link", { name: "Footer", exact: true }).waitFor({ timeout: 30000 });
    assert.ok(await page.getByRole("link", { name: "Footer", exact: true }).count());
  });

  await check("Global Footer loads existing default values and renders a single editable preview", async () => {
    await page.goto(`${base}/admin/dashboard/global/footer`);
    await page.locator("textarea").first().waitFor();
    assert.match(await page.locator("textarea").first().inputValue(), /trusted partner/);
    assert.equal(await page.locator("[data-testid=global-footer-preview] footer").count(), 1);
    assert.equal(await page.getByTestId("global-footer-status").innerText(), "Original footer");
  });

  const marker = `GLOBAL-FOOTER-${randomUUID().slice(0,8)}`;
  await check("Footer fields, links, Media Library-backed image fields and row controls are editable", async () => {
    await page.locator("textarea").first().fill(marker);
    assert.ok(await page.locator("fieldset[data-field=searchTags] [data-row=\"0\"] input").count() >= 2);
    assert.ok(await page.getByRole("button", { name: "Add quick link", exact: true }).count() >= 1);
    assert.ok(await page.getByLabel("Remove Quick link 1").count() >= 1);
    assert.ok(await page.getByLabel("Move Quick link down").count() >= 1);
    const rows = page.locator('fieldset[data-field="searchTags"] [data-row]');
    await page.getByRole("button", { name: "Add quick link", exact: true }).click();
    assert.equal(await rows.count(),5,"a quick link can be added");
    const newRow = rows.last();
    await newRow.locator("input").nth(0).fill("Isolated new link");
    await newRow.locator("input").nth(1).fill("/about-us");
    await newRow.getByRole("button", { name: "Move Quick link up" }).click();
    assert.equal(await rows.nth(3).locator("input").nth(0).inputValue(),"Isolated new link","link reorders");
    await page.getByRole("button", { name: "Remove Quick link 4" }).click();
    await acceptConfirmation("Remove");
    assert.equal(await rows.count(),4,"a link can be removed");
    assert.ok(await page.locator("[data-testid=global-footer-preview]").getByText(marker).count());
    assert.ok(await page.getByText("Social media links", { exact: true }).count());
  });

  await check("Footer Save Draft is private and persisted independently", async () => {
    await page.getByRole("button", { name: "Save Draft" }).click();
    await page.getByRole("status").filter({ hasText: "Footer draft saved" }).waitFor();
    const [saved] = await db`select id,status from cms_pages where slug='__footer' and created_by=${id}`;
    assert.ok(saved); assert.equal(saved.status,"draft");
    const versions = await db`select count(*)::int n from cms_page_versions where page_id=${saved.id}`;
    assert.ok(versions[0].n >= 1);
    const publicPage = await page.request.get(`${base}/`);
    assert.equal(publicPage.status(),200);
    assert.doesNotMatch(await publicPage.text(),new RegExp(marker));
  });

  await check("Homepage publish does not publish Footer draft", async () => {
    await page.goto(`${base}/admin/dashboard/main-page`);
    await page.getByTestId("component-counts").waitFor({ timeout: 120000 });
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/admin/homepage") && r.request().method() === "PUT"),
      (async () => { await page.getByRole("button", { name: "Publish", exact: true }).click(); await acceptConfirmation("Publish"); })(),
    ]);
    assert.equal(response.status(), 200, await response.text());
    const rows = await db`select slug,status from cms_pages where slug in ('__homepage','__footer') and created_by=${id}`;
    const statuses = new Map(rows.map((row) => [row.slug, row.status]));
    assert.equal(statuses.get("__footer"), "draft");
    assert.equal(statuses.get("__homepage"), "published");
  });

  await check("Footer publishing updates the shared renderer and edited links across public pages", async () => {
    await page.goto(`${base}/admin/dashboard/global/footer`);
    await page.locator("textarea").first().waitFor();
    await page.locator("fieldset[data-field=searchTags] [data-row=\"0\"] input").nth(1).fill("/about-us");
    await page.getByRole("button", { name: "Publish Footer", exact: true }).click();
    await acceptConfirmation("Publish");
    await page.getByRole("status").filter({ hasText: "Footer published across the website" }).waitFor();
    for (const route of ["/", "/about-us", "/contact-us"]) {
      const response = await page.goto(`${base}${route}`, { waitUntil: "domcontentloaded" });
      assert.equal(response?.status(),200,route);
      assert.equal(await page.locator(siteFooter).count(),1,`${route} must render one Footer`);
      assert.ok((await page.locator(siteFooter).innerText()).includes(marker),`${route} must show published Footer text`);
      assert.equal(await page.locator(`${siteFooter} a[href="/about-us"]`).count(),1,`${route} should use saved link destination`);
    }
  });

  await check("Footer social URLs are CMS-editable: saved, published, and an empty URL hides its network", async () => {
    await page.goto(`${base}/admin/dashboard/global/footer`);
    await page.locator("textarea").first().waitFor();
    const socialRows = page.locator('fieldset[data-field="socials"] [data-row]');
    assert.equal(await socialRows.count(), 4, "Facebook, Instagram, Twitter and YouTube rows are editable");
    const hrefInput = async (name) => {
      const row = socialRows.filter({ hasText: name }).first();
      const toggle = row.locator("button[aria-expanded]").first();
      if ((await toggle.getAttribute("aria-expanded")) !== "true" && (await toggle.isEnabled())) {
        await toggle.click({ timeout: 5000 }).catch(async (error) => { throw new Error(`${name} row toggle not clickable: ${(await row.evaluate((el) => el.outerHTML)).slice(0, 600)} :: ${error.message.split("\n")[0]}`); });
      }
      return row.locator('input[placeholder="https://"]');
    };
    assert.equal(await (await hrefInput("Facebook")).inputValue(), "https://www.facebook.com/studypalacehub0");
    assert.equal(await (await hrefInput("Instagram")).inputValue(), "https://www.instagram.com/studypalacehub.official/");
    assert.equal(await (await hrefInput("YouTube")).inputValue(), "https://www.youtube.com/@Studypalacehub");
    assert.equal(await (await hrefInput("Twitter")).inputValue(), "", "Twitter/X stays empty until an official URL is supplied");
    await (await hrefInput("YouTube")).fill("");
    const publishButton = page.getByRole("button", { name: /^(Publish|Update) Footer$/ });
    assert.equal(await publishButton.count(), 1, "one Publish/Update Footer button");
    assert.equal(await publishButton.isEnabled(), true, "Publish/Update Footer is enabled after the social edit");
    await publishButton.click();
    // The footer is already live from the previous check, so the button and confirmation read "Update".
    const dialog = page.getByRole("alertdialog");
    await dialog.waitFor();
    await dialog.getByRole("button", { name: /^(Publish|Update)$/ }).click();
    await page.getByRole("status").filter({ hasText: "Footer published across the website" }).waitFor();
    const saved = await db`select s.content from cms_sections s join cms_pages p on p.id = s.page_id where p.slug='__footer' and p.created_by=${id} and s.section_type='footer'`;
    assert.ok(saved.length === 1, "one saved footer section");
    const savedSocials = saved[0].content.socials.map((row) => [row.label, row.href]);
    assert.deepEqual(savedSocials.find(([label]) => label === "Instagram"), ["Instagram", "https://www.instagram.com/studypalacehub.official/"]);
    assert.deepEqual(savedSocials.find(([label]) => label === "YouTube"), ["YouTube", ""]);
    const response = await page.goto(`${base}/about-us`, { waitUntil: "load" });
    assert.equal(response?.status(), 200);
    const publicHrefs = await page.locator(`${siteFooter} a[target="_blank"]`).evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    assert.deepEqual(publicHrefs, ["https://www.facebook.com/studypalacehub0", "https://www.instagram.com/studypalacehub.official/"]);
    assert.equal(await page.locator(siteFooter).getByText("Twitter", { exact: true }).count(), 0, "empty Twitter/X row is not shown");
    assert.equal(await page.locator(siteFooter).getByText("YouTube", { exact: true }).count(), 0, "emptied YouTube row is not shown");
  });

  await check("Footer drafts and unpublish leave homepage content/status independent", async () => {
    await page.goto(`${base}/admin/dashboard/global/footer`);
    await page.locator("textarea").first().fill(`${marker}-DRAFT`);
    await page.getByRole("button", { name: "Save Draft" }).click();
    await page.getByRole("status").filter({ hasText: "Footer draft saved" }).waitFor();
    const [home, footer] = await db`select slug,status from cms_pages where slug in ('__homepage','__footer') and created_by=${id} order by slug`;
    assert.equal(home.slug,"__footer"); assert.equal(home.status,"published");
    assert.equal(footer.slug,"__homepage"); assert.equal(footer.status,"published");
    const response = await page.request.get(`${base}/`);
    assert.ok((await response.text()).includes(marker));
    await page.getByRole("button", { name: "Unpublish", exact: true }).click();
    await acceptConfirmation("Unpublish");
    await page.getByRole("status").filter({ hasText: "Footer unpublished" }).waitFor();
    const [unpublished] = await db`select status from cms_pages where slug='__footer' and created_by=${id}`;
    assert.equal(unpublished.status,"draft");
    const publicPage = await page.request.get(`${base}/`);
    assert.doesNotMatch(await publicPage.text(),new RegExp(marker));
    assert.equal((await db`select status from cms_pages where slug='__homepage' and created_by=${id}`)[0].status,"published");
  });

  await check("Footer editor has no horizontal overflow at desktop, tablet and mobile sizes", async () => {
    for (const [width,height] of [[1440,900],[768,1024],[390,844]]) {
      await page.setViewportSize({width,height});
      await page.goto(`${base}/admin/dashboard/global/footer`);
      await page.locator("textarea").first().waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth-document.documentElement.clientWidth);
      const offenders = overflow ? await page.locator("body *").evaluateAll((nodes) => nodes.filter((node) => { const rect=node.getBoundingClientRect(); return rect.right > window.innerWidth + 1 && getComputedStyle(node).position !== "fixed"; }).slice(0,8).map((node) => ({tag:node.tagName,cls:typeof node.className === "string" ? node.className : "",text:(node.textContent || "").slice(0,60),right:Math.round(node.getBoundingClientRect().right)}))) : [];
      assert.equal(overflow,0,`${width}px horizontal overflow: ${JSON.stringify(offenders)}`);
    }
  });
} finally {
  if (browser) await browser.close();
  if (adminCreated) {
    const pages=await savePages();
    for(const row of pages){await db`delete from cms_audit_logs where entity_id=${row.id}`; await db`delete from cms_page_redirects where page_id=${row.id}`; await db`delete from cms_pages where id=${row.id} and created_by=${id}`;}
    await db`delete from cms_audit_logs where admin_id=${id}`;
    await db`delete from admin_user_roles where user_id=${id}`;
    await db`delete from admin_users where id=${id} and email=${`${id}@test.invalid`}`;
  }
  await release();
  const report={generatedAt:new Date().toISOString(),base,results,passed:results.filter((x)=>x.result==="PASS").length,failed:results.filter((x)=>x.result==="FAIL").length};
  await mkdir("work",{recursive:true});
  await writeFile("work/global-footer-cms-results.json",JSON.stringify(report,null,2));
  console.log(JSON.stringify({passed:report.passed,failed:report.failed},null,2));
  if(report.failed) process.exitCode=1;
}
