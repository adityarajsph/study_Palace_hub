// Security headers and Content-Security-Policy (TASK 2 in CLAUDE.md), against the isolated test server/database:
//  1. response headers on public pages, admin pages, admin/public APIs and static assets;
//  2. a real browser on every public page template (390 and 1440 px, scrolled to the end so lazy content such as
//     YouTube players is created) and on the main admin screens (temporary admin): no CSP violation, and the
//     homepage video players are created from youtube.com (embedding allowed; actual playback is YouTube's and
//     is not claimed here).
// Only a temporary @test.invalid admin is created (and removed).   npm run test:security-headers
// CMS_TEST_URL=http://localhost:3201 targets a local production build (`next start`) reading the test database.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { browserLogin, checker, createTempAdmin, hideDevOverlay, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = [];
const check = checker(results);
const adminIds = [];
const report = { base, headers: {}, violations: [], pagesVisited: 0 };
let browser;

const STATIC_PUBLIC = ["/", "/about-us", "/about-us/career", "/about-us/partner-with-us", "/about-us/services", "/collections", "/collections/blog",
  "/collections/brochures", "/collections/upcoming-event", "/contact-us", "/countries", "/gallery/images", "/gallery/videos", "/mbbs-abroad", "/posts",
  "/privacy-policy", "/refund-policy", "/social-awareness", "/universities", "/web-stories"];

const headersOf = async (path) => {
  const response = await fetch(`${base}${path}`, { redirect: "manual" });
  return { status: response.status, get: (name) => response.headers.get(name) };
};
const directives = (csp) => Object.fromEntries((csp ?? "").split(";").map((part) => part.trim()).filter(Boolean).map((part) => { const [name, ...values] = part.split(/\s+/); return [name, values]; }));

/** Collects CSP violations reported by the page (event) and the console. */
const watchViolations = async (context, sink) => {
  await context.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => window.__cspViolations.push(`${event.effectiveDirective} blocked ${event.blockedURI || "(inline)"}`));
  });
  context.on("console", (message) => { if (/Content Security Policy|violates the following/i.test(message.text())) sink.push(`console: ${message.text().slice(0, 240)}`); });
};
const scrollToEnd = async (page) => {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += Math.round(window.innerHeight * 0.8)) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
    window.scrollTo(0, document.body.scrollHeight);
  });
  await page.waitForTimeout(1500);
};

try {
  await assertServerUsesTestDatabase(db, base);
  const [university] = await db`select u.slug from universities u join countries c on c.id = u.country_id where u.published and c.is_active and u.slug = 'kazan-federal-university'`;
  const [country] = await db`select slug from countries where is_active order by sort_order, name limit 1`;
  const [post] = await db`select p.slug, c.slug country_slug from cms_pages p left join countries c on c.id = p.country_id where p.content_type = 'post' and p.status = 'published' limit 1`;
  const dynamicPublic = [`/universities/${university?.slug ?? "samara-state-medical-university"}`, `/countries/${country.slug}`, ...(post ? [`/posts/${post.slug}`] : [])];
  const publicRoutes = [...STATIC_PUBLIC, ...dynamicPublic];

  await check("1a. public pages: CSP, frame, sniffing, referrer and permissions headers; no X-Powered-By", async () => {
    const failures = [];
    for (const path of publicRoutes) {
      const response = await headersOf(path);
      const csp = directives(response.get("content-security-policy"));
      const problems = [];
      if (!csp["default-src"]?.includes("'self'")) problems.push("default-src");
      if (!(csp["frame-ancestors"]?.length === 1 && csp["frame-ancestors"][0] === "'self'")) problems.push("frame-ancestors");
      if (!(csp["object-src"]?.[0] === "'none'")) problems.push("object-src");
      if (!(csp["base-uri"]?.[0] === "'self'")) problems.push("base-uri");
      if (!(csp["form-action"]?.[0] === "'self'")) problems.push("form-action");
      if (csp["script-src"]?.some((source) => source === "*" || source === "https:" || source === "http:")) problems.push("script-src wildcard");
      if (response.get("x-frame-options") !== "SAMEORIGIN") problems.push("x-frame-options");
      if (response.get("x-content-type-options") !== "nosniff") problems.push("nosniff");
      if (response.get("referrer-policy") !== "strict-origin-when-cross-origin") problems.push("referrer-policy");
      if (!/camera=\(\)/.test(response.get("permissions-policy") ?? "") || /autoplay|fullscreen/.test(response.get("permissions-policy") ?? "")) problems.push("permissions-policy");
      if (response.get("x-powered-by")) problems.push("x-powered-by present");
      report.headers[path] = { status: response.status, csp: response.get("content-security-policy"), hsts: response.get("strict-transport-security") };
      if (problems.length) failures.push(`${path} (${response.status}): ${problems.join(", ")}`);
    }
    assert.deepEqual(failures, []);
  });

  await check("1b. admin pages and admin API: frame-ancestors 'none', DENY, same-origin referrer, full CSP", async () => {
    const failures = [];
    for (const path of ["/admin/login", "/admin/dashboard", "/admin/dashboard/main-page", "/api/admin/me", "/api/admin/leads"]) {
      const response = await headersOf(path);
      const csp = directives(response.get("content-security-policy"));
      const problems = [];
      if (!(csp["frame-ancestors"]?.length === 1 && csp["frame-ancestors"][0] === "'none'")) problems.push("frame-ancestors");
      if (!(csp["object-src"]?.[0] === "'none'") || !csp["script-src"]) problems.push("CSP incomplete");
      if (response.get("x-frame-options") !== "DENY") problems.push("x-frame-options");
      if (response.get("referrer-policy") !== "same-origin") problems.push("referrer-policy");
      if (response.get("x-content-type-options") !== "nosniff") problems.push("nosniff");
      if (response.get("x-powered-by")) problems.push("x-powered-by present");
      report.headers[path] = { status: response.status, csp: response.get("content-security-policy") };
      if (problems.length) failures.push(`${path} (${response.status}): ${problems.join(", ")}`);
    }
    // Protected resources are still protected (headers did not change auth behaviour).
    assert.equal((await headersOf("/api/admin/me")).status, 401, "anonymous admin API is refused");
    assert.ok([303, 307, 308].includes((await headersOf("/admin/dashboard")).status), "anonymous dashboard redirects to login");
    assert.deepEqual(failures, []);
  });

  await check("1c. public API and static assets carry nosniff; HSTS only on an HTTPS site", async () => {
    const api = await headersOf("/api/content/countries");
    assert.equal(api.status, 200);
    assert.equal(api.get("x-content-type-options"), "nosniff");
    const html = await (await fetch(`${base}/`)).text();
    const asset = html.match(/\/_next\/static\/[^"']+\.js/)?.[0];
    assert.ok(asset, "a static script is referenced");
    assert.equal((await headersOf(asset)).get("x-content-type-options"), "nosniff");
    const hsts = (await headersOf("/")).get("strict-transport-security");
    if (base.startsWith("http://")) report.hstsOnPlainHttp = hsts;
    // Over plain HTTP the header is ignored by browsers; it must be absent unless the site is configured as HTTPS.
    assert.ok(base.startsWith("https://") || hsts === null || process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://"), "HSTS sent for a non-HTTPS site");
  });

  browser = await chromium.launch();
  await check("2a. public pages in a browser (390 and 1440 px, scrolled through): no CSP violations", async () => {
    const failures = [];
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: width < 800 ? 844 : 900 } });
      const sink = [];
      await watchViolations(context, sink);
      for (const path of publicRoutes) {
        const page = await context.newPage();
        const response = await page.goto(`${base}${path}`, { waitUntil: "load", timeout: 180000 });
        await hideDevOverlay(page);
        await scrollToEnd(page);
        const found = [...await page.evaluate(() => window.__cspViolations), ...sink.splice(0)];
        report.pagesVisited += 1;
        if (found.length) { failures.push(`${path} @${width}: ${[...new Set(found)].join(" | ")}`); report.violations.push({ path, width, found }); }
        assert.ok(response.status() < 400 || path.startsWith("/posts/"), `${path} answered ${response.status()}`);
        await page.close();
      }
      await context.close();
    }
    assert.deepEqual(failures, []);
  });

  await check("2b. homepage video players are created from youtube.com when their section is reached (embedding allowed)", async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const sink = [];
    await watchViolations(context, sink);
    const page = await context.newPage();
    await page.goto(`${base}/`, { waitUntil: "load", timeout: 180000 });
    assert.equal(await page.locator("main iframe").count(), 0, "no video player before its section is reached");
    await scrollToEnd(page);
    await page.waitForTimeout(3000);
    const frames = page.frames().filter((frame) => /youtube\.com\/embed\//.test(frame.url()));
    assert.ok(frames.length >= 2, `YouTube frames created: ${frames.length}`);
    assert.deepEqual([...await page.evaluate(() => window.__cspViolations), ...sink], [], "no CSP violation while the players load");
    await context.close();
  });

  await check("2c. admin screens (signed in): no CSP violations", async () => {
    const admin = await createTempAdmin(db);
    adminIds.push(admin.id);
    const [kazan] = await db`select id from universities where slug = 'kazan-federal-university'`;
    const [russia] = await db`select id from countries where slug = 'mbbs-in-russia'`;
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const sink = [];
    await watchViolations(context, sink);
    const page = await context.newPage();
    await browserLogin(page, base, admin);
    const failures = [];
    const adminRoutes = ["/admin/dashboard", "/admin/dashboard/main-page", "/admin/dashboard/global/navbar", "/admin/dashboard/global/footer",
      "/admin/dashboard/media", "/admin/dashboard/leads", "/admin/dashboard/countries", "/admin/dashboard/universities", "/admin/dashboard/posts",
      "/admin/dashboard/pages/about-us", "/admin/dashboard/pages/gallery-videos",
      ...(kazan ? [`/admin/dashboard/universities/${kazan.id}/builder`] : []), ...(russia ? [`/admin/dashboard/countries/${russia.id}/edit-page`] : [])];
    for (const path of adminRoutes) {
      await page.goto(`${base}${path}`, { waitUntil: "load", timeout: 180000 });
      await hideDevOverlay(page);
      await page.waitForTimeout(2000);
      const found = [...await page.evaluate(() => window.__cspViolations), ...sink.splice(0)];
      report.pagesVisited += 1;
      if (found.length) { failures.push(`${path}: ${[...new Set(found)].join(" | ")}`); report.violations.push({ path, found }); }
    }
    await context.close();
    assert.deepEqual(failures, []);
  });
} finally {
  await browser?.close();
  await removeTempAdmins(db, adminIds).catch(() => {});
  await release();
  const passed = results.filter((result) => result.result === "PASS").length;
  const failed = results.length - passed;
  await mkdir("work/production-readiness", { recursive: true });
  await writeFile("work/production-readiness/security-headers-results.json", `${JSON.stringify({ passed, failed, results, ...report }, null, 2)}\n`);
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}
