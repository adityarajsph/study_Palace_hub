/**
 * API documentation (Swagger UI / OpenAPI) verification — 2026-11-18.
 *
 * Verifies, on the isolated test environment ONLY (guard-verified):
 *   1. /api/docs serves Swagger UI (self-hosted assets load, no external origins).
 *   2. /api/openapi.json is a valid OpenAPI 3.0.3 document covering every implemented
 *      operation (compared against graph/repo-graph.json routes.handlers).
 *   3. Representative endpoints through the spec's own contract using the same session
 *      cookie mechanism the UI uses: public GET, authenticated GET, create, update,
 *      delete, invalid payload, missing required field, unauthorized, permission error,
 *      duplicate record, invalid resource id, pagination/filtering, and a multipart
 *      file upload. Synthetic records only; everything created here is cleaned up.
 *   4. The sandbox gating banner is present (mutations enabled only on the test server).
 *
 * Run: node --env-file=.env.test scripts/test-api-docs.mjs
 */
import { openTestDatabase, assertServerUsesTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { createTempAdmin, removeTempAdmins, apiLogin } from "./lib/test-admins.mjs";
import { request } from "playwright";
import { readFileSync } from "node:fs";

const results = [];
/** Boolean check collector (same output shape as scripts/lib/test-admins.mjs#checker). */
const check = (name, ok) => {
  results.push(ok ? { name, result: "PASS" } : { name, result: "FAIL", error: "assertion failed" });
  console.log(ok ? "PASS" : "FAIL", name);
  if (!ok) process.exitCode = 1;
};
const base = testServerUrl();

const { db, release } = await openTestDatabase();
try {
  await assertServerUsesTestDatabase(db, base);

  // ── 1. Swagger UI page ──────────────────────────────────────────────────────
  const page = await (await request.newContext({ baseURL: base })).get("/api/docs");
  check("GET /api/docs returns 200 HTML", page.status() === 200 && (page.headers()["content-type"] ?? "").includes("text/html"));
  const html = await page.text();
  check("UI uses same-origin spec URL", html.includes('url: "/api/openapi.json"'));
  check("UI uses self-hosted bundle (no CDN)", html.includes("/api/docs/static/swagger-ui-bundle.js") && !/https?:\/\/(?!localhost)/.test(html.match(/<script[^>]*src="([^"]+)"/)?.[1] ?? ""));
  check("Sandbox banner present on test server", html.includes("SANDBOX"));
  check("supportedSubmitMethods includes mutations on test server", html.includes('"post"'));
  const bundle = await (await request.newContext({ baseURL: base })).get("/api/docs/static/swagger-ui-bundle.js");
  check("Swagger bundle asset served (200, JS)", bundle.status() === 200 && (bundle.headers()["content-type"] ?? "").includes("javascript"));
  const css = await (await request.newContext({ baseURL: base })).get("/api/docs/static/swagger-ui.css");
  check("Swagger CSS asset served", css.status() === 200);
  const traversal = await (await request.newContext({ baseURL: base })).get("/api/docs/static/../../package.json");
  check("Static route rejects non-allowlisted paths", traversal.status() === 404);

  // ── 2. Spec validity + coverage vs graph ────────────────────────────────────
  const specResponse = await (await request.newContext({ baseURL: base })).get("/api/openapi.json");
  check("GET /api/openapi.json returns 200", specResponse.status() === 200);
  const spec = await specResponse.json();
  check("OpenAPI version 3.0.3", spec.openapi === "3.0.3");
  check("Spec has security schemes (cookie session)", Boolean(spec.components?.securitySchemes?.adminSessionCookie?.name === "sp_admin_session"));

  const graph = JSON.parse(readFileSync(new URL("../graph/repo-graph.json", import.meta.url), "utf8"));
  // The three documentation routes themselves are intentionally NOT documented in the spec.
  const DOCS_ROUTES = ["/api/docs", "/api/docs/static/[...file]", "/api/openapi.json"];
  const implemented = new Set();
  for (const h of graph.routes.handlers) {
    if (DOCS_ROUTES.includes(h.url)) continue;
    for (const m of h.methods) implemented.add(`${m} ${h.url.replace(/\[([a-zA-Z]+)\]/g, "{$1}")}`);
  }
  const documented = new Set();
  for (const [path, item] of Object.entries(spec.paths)) for (const m of Object.keys(item)) documented.add(`${m.toUpperCase()} ${path}`);
  const missing = [...implemented].filter((x) => !documented.has(x));
  const extra = [...documented].filter((x) => !implemented.has(x));
  check(`Coverage: all ${implemented.size} implemented operations documented (missing: ${missing.length})`, missing.length === 0);
  if (missing.length) console.log("  MISSING:", missing);
  check(`No incorrectly documented operations (extra: ${extra.length})`, extra.length === 0);
  if (extra.length) console.log("  EXTRA:", extra);
  const opCount = [...documented].length;
  check(`Documented operations = ${opCount} (expected 128 = implemented ${implemented.size})`, opCount === implemented.size);

  // ── 3. Representative endpoint tests (real API through the same contract) ───
  // Public GET
  const pub = await (await request.newContext({ baseURL: base })).get("/api/content/countries");
  check("Public GET /api/content/countries → 200 (no auth)", pub.status() === 200);

  // Unauthorized
  const anon = await (await request.newContext({ baseURL: base })).get("/api/admin/countries");
  check("Unauthenticated admin GET → 401", anon.status() === 401);

  // Permission error: admin with no roles
  const noRoleAdmin = await createTempAdmin(db, { role: null });
  try {
    const noRole = await apiLogin(base, noRoleAdmin);
    const denied = await noRole.get("/api/admin/countries?page=1&pageSize=5");
    check("Authenticated but permission-less admin GET /api/admin/countries → 403", denied.status() === 403);
  } finally {
    await removeTempAdmins(db, [noRoleAdmin.id]);
  }

  // Full-permission admin for the rest
  const admin = await createTempAdmin(db); // content_admin
  let countryId, leadId, mediaId;
  let mediaUploadPassed = false;
  try {
    const api = await apiLogin(base, admin);
    check("Authenticated GET /api/admin/me → 200 with permissions", (await (await api.get("/api/admin/me")).json()).data.permissions.length > 0);

    // List + pagination/filter
    const listed = await api.get("/api/admin/countries?status=active&page=1&pageSize=3&sort=name");
    const listedBody = await listed.json();
    check("Authenticated GET countries list 200 + pagination envelope", listed.status() === 200 && listedBody.pagination.pageSize === 3 && Array.isArray(listedBody.data));

    // Create (valid) — synthetic record
    const slug = `zz-test-probe-country-${Date.now().toString(36)}`;
    const created = await api.post("/api/admin/countries", { data: { name: "ZZ Test Probe Country", slug, isActive: false, sortOrder: 9999, shortDescription: "synthetic api-docs test record" } });
    const createdBody = await created.json().catch(() => ({}));
    countryId = createdBody.data?.id;
    check("POST create country → 201", created.status() === 201 && Boolean(countryId));

    // Duplicate
    const dup = await api.post("/api/admin/countries", { data: { name: "ZZ Test Dup", slug, isActive: false, sortOrder: 9999 } });
    check("Duplicate slug → 409", dup.status() === 409);

    // Invalid payload / missing required fields
    const invalid = await api.post("/api/admin/countries", { data: { name: "No Slug", isActive: false } });
    check("Missing required field → 400", invalid.status() === 400);
    const badType = await api.post("/api/admin/countries", { data: { name: "Bad", slug: "zz-bad-probe", isActive: "yes", sortOrder: 1 } });
    check("Invalid field type → 400", badType.status() === 400);

    // Update
    const updated = await api.patch(`/api/admin/countries/${countryId}`, { data: { name: "ZZ Test Probe Country (edited)", slug, isActive: false, sortOrder: 9998 } });
    check("PATCH update country → 200", updated.status() === 200);

    // Nonexistent resource id: DELETE is supported by this route and must not match a real record.
    const notFound = await api.delete(`/api/admin/countries/${crypto.randomUUID()}`);
    check("Nonexistent country DELETE → 404", notFound.status() === 404);

    // File upload (multipart) — the same decodable 1×1 PNG used by test-security-regression.mjs.
    const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000970485973000003e8000003e801b57b526b0000000d49444154089963609864ff1f00033801d1640bad8f0000000049454e44ae426082", "hex");
    const form = new FormData();
    form.append("file", new File([png], "probe.png", { type: "image/png" }));
    form.append("altText", "synthetic api-docs probe image");
    form.append("folder", "/");
    const uploaded = await api.post("/api/admin/media", { multipart: form });
    const uploadedBody = await uploaded.json().catch(() => ({}));
    mediaId = uploadedBody.data?.id;
    mediaUploadPassed = uploaded.status() === 201 && Boolean(mediaId)
      && uploadedBody.data?.originalMimeType === "image/png"
      && /^image\/(png|webp)$/.test(uploadedBody.data?.mimeType ?? "")
      && /^\/uploads\/cms\/[0-9a-f-]{36}\.(png|webp)$/.test(uploadedBody.data?.fileUrl ?? "");

    // CSRF: mutation without Origin header is rejected
    const csrf = await api.post("/api/admin/countries", { data: { name: "CSRF", slug: "zz-csrf-probe", isActive: false, sortOrder: 9999 }, headers: { Origin: "https://evil.example" } });
    check("Cross-origin mutation → 403 (CSRF protection intact)", csrf.status() === 403);

    // Leads list (pagination/filter path) + lead update via synthetic lead
    const leadCreated = await db`insert into leads (id, lead_type, form_key, idempotency_key, full_name, email, status)
      values (${crypto.randomUUID()}, 'contact', 'contact', ${crypto.randomUUID()}, 'API Docs Probe', 'api-docs-probe@test.invalid', 'new') returning id, updated_at`;
    leadId = leadCreated[0].id;
    const leadsList = await api.get("/api/admin/leads?page=1&status=new");
    check("Leads list with filter → 200", leadsList.status() === 200);
    const leadPatch = await api.patch(`/api/admin/leads/${leadId}`, { data: { status: "contacted", expectedUpdatedAt: new Date(leadCreated[0].updated_at).toISOString() } });
    check("Lead PATCH with optimistic concurrency → 200", leadPatch.status() === 200);
    const leadStale = await api.patch(`/api/admin/leads/${leadId}`, { data: { status: "closed", expectedUpdatedAt: "2000-01-01T00:00:00.000Z" } });
    check("Stale expectedUpdatedAt → 409", leadStale.status() === 409);

    // Delete (created country; media)
    const deleted = await api.delete(`/api/admin/countries/${countryId}`);
    check("DELETE country → 200", deleted.status() === 200);
    countryId = null;
    let mediaDeleted = null;
    if (mediaId) {
      mediaDeleted = await api.delete(`/api/admin/media/${mediaId}`);
      if (mediaDeleted.status() === 200) mediaId = null;
    }
    check("Multipart media upload → 201; unreferenced media DELETE → 200", mediaUploadPassed && mediaDeleted?.status() === 200);
  } finally {
    if (mediaId) await db`delete from cms_media where id = ${mediaId}`.catch(() => {});
    if (countryId) {
      await db`delete from cms_content where slug like 'zz-test-probe-country-%'`.catch(() => {});
      await db`delete from countries where slug like 'zz-test-probe-country-%'`.catch(() => {});
    }
    if (leadId) {
      await db`delete from lead_notifications where lead_id = ${leadId}`.catch(() => {});
      await db`delete from leads where id = ${leadId}`.catch(() => {});
    }
    await removeTempAdmins(db, [admin.id]);
  }

  const failed = results.filter((r) => r.result !== "PASS");
  console.log(`\nAPI docs verification: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) { console.log("FAILED:"); for (const f of failed) console.log(" -", f.name); process.exitCode = 1; }
} finally {
  await release().catch(() => {});
}
