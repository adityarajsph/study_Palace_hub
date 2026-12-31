// Security regression suite for the University Page Builder, component templates and media
// upload APIs. Runs only against the isolated test server/database.   npm run test:security
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import http from "node:http";
import { rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID();
const writerId = randomUUID();
const noRoleId = randomUUID();
const password = randomBytes(24).toString("hex");
const universityIds = [];
const mediaIds = [];
const checks = [];
let cookie = "";
let noRoleCookie = "";
const check = (name, fn) => { fn(); checks.push(name); console.log("PASS", name); };

async function call(path, { method = "GET", body, raw, auth = cookie, origin = base, headers = {} } = {}) {
  const init = { method, redirect: "manual", headers: { ...(auth ? { cookie: auth } : {}), ...(origin ? { origin } : {}), ...headers } };
  if (raw !== undefined) init.body = raw;
  else if (body !== undefined) { init.body = JSON.stringify(body); init.headers["Content-Type"] = "application/json"; }
  const response = await fetch(base + path, init);
  const text = await response.text();
  return { status: response.status, headers: response.headers, text, json: text.startsWith("{") ? JSON.parse(text) : null };
}
const expectStatus = async (label, expected, path, options) => {
  const result = await call(path, options);
  assert.equal(result.status, expected, `${label}: expected ${expected}, got ${result.status} ${result.text.slice(0, 200)}`);
  return result;
};

try {
  await assertServerUsesTestDatabase(db, base);
  const salt = randomBytes(16);
  const hash = `scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`;
  for (const id of [writerId, noRoleId]) await db`insert into admin_users (id, email, password_hash) values (${id}, ${`${id}@test.invalid`}, ${hash})`;
  await db`insert into admin_user_roles (user_id, role_id) select ${writerId}, id from admin_roles where name = 'content_admin'`;
  const login = async (id) => {
    const result = await expectStatus("login", 200, "/api/admin/login", { method: "POST", body: { email: `${id}@test.invalid`, password }, auth: "" });
    return result.headers.get("set-cookie").split(";")[0];
  };
  cookie = await login(writerId);
  noRoleCookie = await login(noRoleId);
  const [russia] = await db`select id, slug from countries where slug = 'mbbs-in-russia'`;
  const created = await expectStatus("create fixture", 201, "/api/admin/universities", { method: "POST", body: { name: `Security Test University ${run}`, slug: `test-${run}-0`, countryId: russia.id, featuredImage: "/svg/card-image.png", published: false, sortOrder: 0 } });
  const universityId = created.json.data.id;
  universityIds.push(universityId);
  const page = `/api/admin/universities/${universityId}/page`;
  // A new university starts at draft version 1 marked "master-template". This suite tests authored and inherited pages,
  // so it removes that one version row of its fixture (template publishing is checked in section 7 on its own fixture).
  const initial = (await expectStatus("load new page", 200, page)).json.data;
  assert.equal(initial.version, 1, "a new university starts at draft version 1");
  assert.equal(initial.contentSource, "master-template", "a new university is marked as template content");
  const removed = await db`delete from cms_page_versions v using cms_pages p, universities u where v.page_id = p.id and p.university_id = u.id and u.id = ${universityId} and u.slug = ${`test-${run}-0`} and v.version_number = 1 returning v.id`;
  assert.equal(removed.length, 1, "exactly the initial version row of the fixture is removed");
  const loaded = (await expectStatus("load page", 200, page)).json.data;
  let version = loaded.version;
  const university = { name: `Security Test University ${run}`, slug: `test-${run}-0`, description: "Generic description", featuredImage: "/svg/card-image.png", logo: "", city: "", establishedYear: null, website: "", heroButtonText: "Apply Now", heroButtonUrl: "/contact-us" };
  const baseBody = () => ({ status: "draft", expectedVersion: version, university, sections: loaded.sections, seo: { title: "", description: "", keywords: "" } });
  const save = async (body, expected = 200) => {
    const result = await expectStatus(`save ${body.status}`, expected, page, { method: "PUT", body });
    if (result.status === 200) version = result.json.data.version;
    return result;
  };

  // 1. Authentication and permission-based authorization
  const anonymous = { auth: "" };
  for (const [label, path, options] of [
    ["page GET", page, anonymous], ["page PUT", page, { ...anonymous, method: "PUT", body: baseBody() }],
    ["templates GET", "/api/admin/component-templates", anonymous], ["templates POST", "/api/admin/component-templates", { ...anonymous, method: "POST", body: {} }],
    ["template DELETE", `/api/admin/component-templates/${randomUUID()}`, { ...anonymous, method: "DELETE" }], ["media POST", "/api/admin/media", { ...anonymous, method: "POST", raw: "x", headers: { "content-type": "multipart/form-data; boundary=x" } }],
  ]) await expectStatus(`anonymous ${label}`, 401, path, options);
  for (const [label, path, options] of [
    ["page GET", page, {}], ["page PUT", page, { method: "PUT", body: baseBody() }],
    ["templates POST", "/api/admin/component-templates", { method: "POST", body: {} }], ["template DELETE", `/api/admin/component-templates/${randomUUID()}`, { method: "DELETE" }]
  ]) await expectStatus(`no-permission ${label}`, 403, path, { ...options, auth: noRoleCookie });
  // Media APIs use the single-admin session gate (any active signed-in admin): covered by test:cloudinary-media-api C3/C17.
  checks.push("anonymous requests get 401 and admins without the permission get 403 on every builder/template API");

  // 2. CSRF: mutations need a same-site Origin
  await expectStatus("cross-site PUT", 403, page, { method: "PUT", body: baseBody(), origin: "https://attacker.example" });
  await expectStatus("PUT without Origin", 403, page, { method: "PUT", body: baseBody(), origin: null });
  await expectStatus("cross-site template POST", 403, "/api/admin/component-templates", { method: "POST", body: {}, origin: "https://attacker.example" });
  await expectStatus("cross-site login", 403, "/api/admin/login", { method: "POST", body: { email: "a@b.c", password: "x" }, auth: "", origin: "https://attacker.example" });
  const [cookieSetting = ""] = (await call("/api/admin/login", { method: "POST", body: { email: `${writerId}@test.invalid`, password }, auth: "" })).headers.getSetCookie();
  check("CSRF: cross-site or Origin-less mutations are refused; the session cookie is HttpOnly and SameSite=Lax", () => {
    assert.match(cookieSetting, /HttpOnly/i);
    assert.match(cookieSetting, /SameSite=lax/i);
  });

  // 3. Input validation and size limits
  await save({ ...baseBody(), sections: [{ ...loaded.sections[1], type: "arbitrary-component" }] }, 400);
  await save({ ...baseBody(), sections: [{ ...loaded.sections[1], data: { html: "<b>x</b>" } }] }, 400);
  await expectStatus("malformed JSON", 400, page, { method: "PUT", raw: "{not json", headers: { "Content-Type": "application/json" } });
  await expectStatus("oversized page body", 413, page, { method: "PUT", raw: JSON.stringify({ padding: "x".repeat(1_100_000) }), headers: { "Content-Type": "application/json" } });
  await expectStatus("oversized template body", 413, "/api/admin/component-templates", { method: "POST", raw: JSON.stringify({ padding: "x".repeat(300_000) }), headers: { "Content-Type": "application/json" } });
  checks.push("unknown components, unknown fields, malformed JSON and oversized bodies are rejected");

  // 4. Unsafe URLs (links, images, videos, website)
  const overview = loaded.sections.find((section) => section.type === "overview");
  const withOverview = (data) => ({ ...baseBody(), sections: loaded.sections.map((section) => section.id === overview.id ? { ...section, data } : section) });
  const unsafeLinks = ["javascript:alert(1)", "JAVASCRIPT:alert(1)", "data:text/html,<script>alert(1)</script>", "vbscript:msgbox(1)", "//attacker.example/x", "http://attacker.example/x", "\\\\attacker.example\\x"];
  for (const value of unsafeLinks) {
    await save(withOverview({ ctaHref: value }), 400);
    await save({ ...baseBody(), university: { ...university, heroButtonUrl: value } }, 400);
  }
  for (const value of ["/api/admin/me", "/api/admin/me.png", "/_next/static/media/x.png", "/admin/x.png", "/../secret.png", "javascript:alert(1)", "https://attacker.example/x.png", "/uploads/cms/x.html"]) {
    await save(withOverview({ imageUrl: value }), 400);
  }
  for (const value of ["https://attacker.example/embed/x", "javascript:alert(1)", "http://www.youtube.com/embed/x"]) {
    await save({ ...baseBody(), sections: loaded.sections.map((section) => section.type === "fmge-classes" ? { ...section, data: { videoUrl: value } } : section) }, 400);
  }
  await save({ ...baseBody(), university: { ...university, website: "javascript:alert(1)" } }, 400);
  checks.push("unsafe link, image, video and website URLs are rejected (javascript:, data:, vbscript:, protocol-relative, http, API/admin/build paths, traversal)");

  // 5. HTML/script injection is rendered as text
  const payload = `<script>window.__pwned=1</script><img src=x onerror="window.__pwned=1"> ${run}`;
  await save(withOverview({ titleGreen: payload, paragraphs: [payload] }));
  const published = await save({ ...withOverview({ titleGreen: payload, paragraphs: [payload] }), status: "published" });
  // Since the root-level URLs (commit 3d1f87c) a university page lives at /{universitySlug}; the legacy
  // /mbbs-abroad/{country}/{universitySlug} URL permanently redirects there.
  const legacy = await expectStatus("legacy university URL", 308, `/mbbs-abroad/${russia.slug}/test-${run}-0`, { auth: "" });
  assert.equal(new URL(legacy.headers.get("location") ?? "", base).pathname, `/test-${run}-0`, "legacy university URL redirects to its root URL");
  const publicHtml = (await expectStatus("public page", 200, `/test-${run}-0`, { auth: "" })).text;
  check("HTML/script injection in content is escaped on the public page", () => {
    assert.equal(published.status, 200);
    assert.ok(!publicHtml.includes("<script>window.__pwned=1</script>"), "raw script tag rendered");
    assert.ok(!/<img[^>]+onerror="window\.__pwned/.test(publicHtml), "raw event handler rendered");
    assert.ok(publicHtml.includes("&lt;script&gt;window.__pwned=1&lt;/script&gt;"), "payload rendered as escaped text");
  });

  // 6. Draft preview authorization and anti-framing headers
  const previewPath = `/admin/dashboard/universities/${universityId}/builder?preview=1`;
  const previewAnonymous = await call(previewPath, { auth: "" });
  const previewAdmin = await call(previewPath);
  const apiHeaders = (await call(page)).headers;
  check("draft preview requires an admin session and admin pages/APIs cannot be framed", () => {
    assert.ok([307, 308].includes(previewAnonymous.status) && /\/admin\/login/.test(previewAnonymous.headers.get("location") ?? ""), "anonymous preview redirects to login");
    assert.equal(previewAdmin.status, 200);
    for (const headers of [previewAdmin.headers, previewAnonymous.headers, apiHeaders]) {
      assert.equal(headers.get("x-frame-options"), "DENY");
      assert.match(headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
      assert.equal(headers.get("x-content-type-options"), "nosniff");
    }
  });

  // 7. Publishing needs no content review (decisions.md, 2026-12-31); content attribution stays server-owned
  const latestSnapshot = async (id) => (await db`select v.snapshot from cms_page_versions v join cms_pages p on p.id = v.page_id where p.university_id = ${id} order by v.version_number desc limit 1`)[0].snapshot;
  const templateSlug = `test-${run}-template`;
  const templateUniversity = await expectStatus("create template fixture", 201, "/api/admin/universities", { method: "POST", body: { name: `Security Template University ${run}`, slug: templateSlug, countryId: russia.id, featuredImage: "/svg/card-image.png", published: false, sortOrder: 0 } });
  const templateId = templateUniversity.json.data.id;
  universityIds.push(templateId);
  const templatePage = `/api/admin/universities/${templateId}/page`;
  const templateInitial = (await expectStatus("load template page", 200, templatePage)).json.data;
  await expectStatus("publish template content without review", 200, templatePage, { method: "PUT", body: { status: "published", expectedVersion: 1, contentSource: null, sections: templateInitial.sections, seo: { title: "", description: "", keywords: "" },
    university: { ...university, name: `Security Template University ${run}`, slug: templateSlug } } });
  const templateSnapshot = await latestSnapshot(templateId);
  await save({ ...baseBody(), contentSource: "inherited-legacy" });
  await save({ ...baseBody(), status: "published", contentSource: null });
  await save({ ...withOverview({ paragraphs: ["Located in the city of Samara, founded in 1919."] }), status: "published", contentSource: null });
  const latest = await latestSnapshot(universityId);
  check("template, inherited and flagged content publishes without a review, and attribution cannot be dropped by the client", () => {
    assert.equal(templateSnapshot.status, "published");
    assert.equal(templateSnapshot.contentSource, "master-template", "the client cannot drop the template marker");
    assert.equal(latest.status, "published");
    assert.equal(latest.contentSource, "inherited-legacy", "server keeps inherited attribution even when the client sends null");
    assert.equal(latest.review, undefined, "no review is recorded when nobody confirmed one");
  });

  // 8. Concurrent updates: serialized by the per-university lock, the last save wins, every save keeps its own version
  const versionBeforeRace = version;
  const racers = await Promise.all([1, 2].map(() => call(page, { method: "PUT", body: { ...baseBody(), status: "draft" } })));
  check("concurrent saves both succeed and each one is a separate version", () => {
    assert.deepEqual(racers.map((result) => result.status), [200, 200]);
    assert.deepEqual(racers.map((result) => result.json.data.version).sort((a, b) => a - b), [versionBeforeRace + 1, versionBeforeRace + 2]);
  });
  const stale = await save({ ...baseBody(), expectedVersion: 0 });
  assert.equal(stale.json.data.version, versionBeforeRace + 3, "a save from an outdated editor adds the newest version");

  // 9. Media upload security
  const multipart = (fileName, type, bytes) => {
    const boundary = `----sp${randomUUID()}`;
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fileName}"\r\nContent-Type: ${type}\r\n\r\n`), bytes,
      Buffer.from(`\r\n--${boundary}\r\nContent-Disposition: form-data; name="folder"\r\n\r\n/\r\n--${boundary}--\r\n`),
    ]);
    return { raw: body, headers: { "content-type": `multipart/form-data; boundary=${boundary}` } };
  };
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>`);
  const html = Buffer.from(`<html><script>alert(1)</script></html>`);
  // A real, decodable 1×1 PNG: uploads are fully decoded by the optimiser since 2026-11-14 (the earlier fixture
  // had a corrupt IDAT and was only accepted because the file signature alone was checked).
  const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000970485973000003e8000003e801b57b526b0000000d49444154089963609864ff1f00033801d1640bad8f0000000049454e44ae426082", "hex");
  // SVG uploads are allowed since 2026-11-14 when safe; this one has an onload handler and a script → refused (422).
  await expectStatus("unsafe SVG upload", 422, "/api/admin/media", { method: "POST", ...multipart("x.svg", "image/svg+xml", svg) });
  await expectStatus("HTML disguised as PNG", 415, "/api/admin/media", { method: "POST", ...multipart("x.png", "image/png", html) });
  /** Raw upload request: the server must answer from the headers alone, without receiving the body. */
  const rawUpload = (extraHeaders) => new Promise((resolve, reject) => {
    const url = new URL(`${base}/api/admin/media`);
    const req = http.request({ hostname: url.hostname, port: url.port, path: url.pathname, method: "POST", headers: { cookie, origin: base, "content-type": "multipart/form-data; boundary=x", ...extraHeaders } }, (res) => { res.resume(); resolve(res.statusCode); req.destroy(); });
    req.on("error", (error) => { if (!req.destroyed) reject(error); });
    req.write("--x\r\n");
    if (extraHeaders["transfer-encoding"]) req.end();
  });
  const oversizeStatus = await rawUpload({ "content-length": String(20 * 1024 * 1024) });
  const chunkedStatus = await rawUpload({ "transfer-encoding": "chunked" });
  const uploaded = await expectStatus("valid PNG upload", 201, "/api/admin/media", { method: "POST", ...multipart("../../evil name.png", "text/html", png) });
  mediaIds.push(uploaded.json.data.id);
  check("media uploads accept only sniffed raster images with a declared, bounded size", () => {
    assert.equal(oversizeStatus, 413, "oversized uploads are refused from the declared length");
    assert.equal(chunkedStatus, 411, "uploads without a declared length are refused before buffering");
    // The type comes from the file bytes, never the client header (text/html here). Since 2026-11-14 the optimiser may
    // store a smaller lossless WebP; the sniffed upload type is recorded as originalMimeType.
    assert.equal(uploaded.json.data.originalMimeType, "image/png", "uploaded type comes from the file bytes, not the client header");
    assert.match(uploaded.json.data.mimeType, /^image\/(?:png|webp)$/, "stored type is an image type chosen by the server");
    assert.match(uploaded.json.data.fileUrl, /^\/uploads\/cms\/[0-9a-f-]{36}\.(?:png|webp)$/, "stored name is server-generated");
    assert.ok(!/[\\/]/.test(uploaded.json.data.originalName), "client path segments are stripped");
  });
  await expectStatus("delete uploaded media", 200, `/api/admin/media/${uploaded.json.data.id}`, { method: "DELETE" });

  // 10. Template API safety
  const heroTemplate = await call("/api/admin/component-templates", { method: "POST", body: { name: `Hero ${run}`, sourceUniversityId: universityId, confirmedGeneric: true, section: loaded.sections[0] } });
  const unconfirmed = await call("/api/admin/component-templates", { method: "POST", body: { name: `T ${run}`, sourceUniversityId: universityId, confirmedGeneric: false, section: loaded.sections[1] } });
  const named = await call("/api/admin/component-templates", { method: "POST", body: { name: `T ${run}`, sourceUniversityId: universityId, confirmedGeneric: true, section: { ...loaded.sections[1], data: { titleGreen: `About Security Test University ${run}` } } } });
  check("templates refuse Hero banners, unconfirmed content and university-specific text", () => {
    assert.equal(heroTemplate.status, 400);
    assert.equal(unconfirmed.status, 400);
    assert.equal(named.status, 400);
  });

  // 11. Error handling: no internal details leak; errors are not cached
  const notFound = await call(`/api/admin/universities/${randomUUID()}/page`);
  const badId = await call("/api/admin/universities/not-a-uuid/page");
  const refused = await save({ ...baseBody(), sections: [{ ...loaded.sections[1], type: "arbitrary-component" }] }, 400);
  const errorBodies = [notFound, badId, refused, heroTemplate].map((result) => result.text);
  check("errors are generic, uncached and leak no stack traces or SQL", () => {
    assert.equal(notFound.status, 404);
    assert.equal(badId.status, 404);
    assert.equal(notFound.headers.get("cache-control"), "no-store");
    for (const body of errorBodies) assert.ok(!/\bat \S+\.(?:ts|js):\d+|select |insert |postgres/i.test(body), `error body leaks internals: ${body.slice(0, 160)}`);
  });
} finally {
  // Files of media this run created (main file, optimiser thumbnail, kept original) — also after an aborted run.
  if (mediaIds.length) {
    for (const media of await db`select storage_key, storage_provider, optimization from cms_media where id in ${db(mediaIds)}`) {
      if (media.storage_provider !== "local") continue;
      for (const key of [media.storage_key, media.optimization?.thumbKey, media.optimization?.originalKey].filter(Boolean)) {
        if (/^[0-9a-f-]{36}(?:-thumb|-original)?\.[a-z]+$/i.test(key)) await rm(path.join("public", "uploads", "cms", key), { force: true });
        // Kept originals are private: lib/cms/storage.ts stores "private/<key>" under storage/cms-private.
        if (/^private\/[0-9a-f-]{36}-original\.[a-z]+$/i.test(key)) await rm(path.join("storage", "cms-private", key.slice("private/".length)), { force: true });
      }
    }
  }
  await db.begin(async (tx) => {
    if (universityIds.length) await tx`delete from universities where id in ${tx(universityIds)}`;
    // Also covers a fixture that was created but whose response could not be read (this run's unique slug).
    await tx`delete from universities where slug = ${`test-${run}-0`}`;
    if (mediaIds.length) await tx`delete from cms_media where id in ${tx(mediaIds)}`;
    await tx`delete from cms_component_templates where created_by in ${tx([writerId, noRoleId])}`;
    await tx`delete from cms_audit_logs where admin_id in ${tx([writerId, noRoleId])}`;
    await tx`delete from admin_user_roles where user_id in ${tx([writerId, noRoleId])}`;
    await tx`delete from admin_users where id in ${tx([writerId, noRoleId])}`;
  });
  await release();
  await writeFile("work/security-regression-results.json", JSON.stringify({ checks }, null, 2));
  console.log(JSON.stringify({ passed: checks.length, checks }, null, 2));
}
