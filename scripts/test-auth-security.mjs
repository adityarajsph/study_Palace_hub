// Admin authentication and authorization, end-to-end against the isolated test server/database:
// login (generic errors, cookie flags, no secrets in responses), login rate limiting (per account
// and per IP), server-side sessions (logout revocation, expired session, expired/forged/tampered
// token, disabled admin, privilege removal), RBAC on Lead Management (anonymous, no permission,
// read-only, lead manager), CSRF on mutations, unauthorized publishing, and that passwords never
// appear in the server log. Uses temporary @test.invalid admins and a temporary role, all removed.
//   npm run test:auth-security
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import fs from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiClient, apiLogin, checker, createTempAdmin, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = [];
const check = checker(results);
const adminIds = [];
const leadKeys = [];
const passwords = [];
const tempRole = `test_leads_reader_${randomUUID().slice(0, 8)}`;
// Client addresses (documentation range 2001:db8::/32): a random segment per run plus a counter, so every
// call is unique. The former random pick from 250 TEST-NET-2 addresses could return the address the IP
// rate-limit check had just blocked, and a later login then failed with 429 (seen 2026-11-14).
const ipRun = Math.floor(Math.random() * 0xffff).toString(16);
let ipCounter = 0;
const ip = () => `2001:db8:${ipRun}::${(ipCounter += 1).toString(16)}, 10.0.0.1`;
const SESSION_COOKIE = "sp_admin_session";
const newAdmin = async (options) => { const admin = await createTempAdmin(db, options); adminIds.push(admin.id); passwords.push(admin.password); return admin; };
const sessionCookie = async (api) => (await api.storageState()).cookies.find((cookie) => cookie.name === SESSION_COOKIE);
const withCookie = (value, extra = {}) => apiClient(base, { Cookie: `${SESSION_COOKIE}=${value}`, ...extra });
const sign = (payload) => {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${createHmac("sha256", process.env.CMS_SESSION_SECRET).update(encoded).digest("base64url")}`;
};
const startedAt = new Date();
const statusOf = async (api, method, path, data) => (await api.fetch(path, { method, ...(data ? { data } : {}) })).status();

try {
  await assertServerUsesTestDatabase(db, base);
  assert.ok(process.env.CMS_SESSION_SECRET?.length >= 32, "CMS_SESSION_SECRET must be set in .env.test");

  // A lead to read and update (created through the public API like a visitor would).
  const visitor = await apiClient(base, { "x-forwarded-for": ip() });
  const leadKey = randomUUID(); leadKeys.push(leadKey);
  const created = await visitor.post("/api/leads", { data: { form: "contact", idempotencyKey: leadKey, formPage: "/contact-us", fields: { firstName: "Security", lastName: "Test", phone: "+91 98765 43210", email: "security-test@test.invalid", city: "", state: "", branch: "", message: "RBAC check" } } });
  assert.equal(created.status(), 201, await created.text());
  const [{ id: leadId, updated_at: leadUpdatedAt }] = await db`select id, updated_at from leads where idempotency_key = ${leadKey}`;
  await visitor.dispose();

  await check("login: wrong password and unknown account get the same generic 401; no password or hash in any response", async () => {
    const admin = await newAdmin();
    const api = await apiClient(base, { "x-forwarded-for": ip() });
    const wrong = await api.post("/api/admin/login", { data: { email: admin.email, password: "not-the-password" } });
    const unknown = await api.post("/api/admin/login", { data: { email: `${randomUUID()}@test.invalid`, password: "not-the-password" } });
    assert.equal(wrong.status(), 401); assert.equal(unknown.status(), 401);
    assert.equal(await wrong.text(), await unknown.text(), "same message for both");
    const ok = await api.post("/api/admin/login", { data: { email: admin.email, password: admin.password } });
    assert.equal(ok.status(), 200);
    const body = await ok.text();
    assert.ok(!body.includes(admin.password) && !body.includes("scrypt$") && !body.includes(SESSION_COOKIE), "no secrets in the body");
    const me = await (await api.get("/api/admin/me")).json();
    assert.equal(me.data.email, admin.email);
    assert.ok(!JSON.stringify(me).includes("password"), "/me has no password fields");
    await api.dispose();
  });

  await check("session cookie: HttpOnly, SameSite=Lax, path /, 7-day lifetime, signed (sub, sid, exp) and backed by a server-side session row", async () => {
    const admin = await newAdmin();
    const api = await apiClient(base, { "x-forwarded-for": ip() });
    const response = await api.post("/api/admin/login", { data: { email: admin.email, password: admin.password } });
    const header = response.headersArray().filter((item) => item.name.toLowerCase() === "set-cookie").map((item) => item.value).join("\n");
    assert.match(header, /sp_admin_session=/); assert.match(header, /HttpOnly/i); assert.match(header, /SameSite=lax/i); assert.match(header, /Path=\//i); assert.match(header, /Max-Age=604800;/i);
    const cookie = await sessionCookie(api);
    const payload = JSON.parse(Buffer.from(cookie.value.split(".")[0], "base64url").toString());
    assert.deepEqual(Object.keys(payload).sort(), ["exp", "sid", "sub"]);
    assert.equal(payload.sub, admin.id);
    const [row] = await db`select admin_id, revoked_at, expires_at from admin_sessions where id = ${payload.sid}`;
    assert.equal(row.admin_id, admin.id); assert.equal(row.revoked_at, null);
    assert.ok(Math.abs(new Date(row.expires_at).getTime() - payload.exp) < 5_000, "cookie and row expire together");
    assert.ok(Math.abs(payload.exp - Date.now() - 604_800_000) < 60_000, "seven days from sign-in");
    await api.dispose();
  });

  await check("login rate limit (account): 5 failures lock the account for 15 minutes even with the right password (429 + Retry-After, audited)", async () => {
    const admin = await newAdmin();
    const api = await apiClient(base, { "x-forwarded-for": ip() });
    for (let attempt = 0; attempt < 5; attempt += 1) assert.equal((await api.post("/api/admin/login", { data: { email: admin.email, password: `wrong-${attempt}` } })).status(), 401);
    const blocked = await api.post("/api/admin/login", { data: { email: admin.email, password: admin.password } });
    assert.equal(blocked.status(), 429);
    assert.ok(Number(blocked.headers()["retry-after"]) > 0, "Retry-After header");
    assert.ok(!(await sessionCookie(api)), "no session issued while locked");
    const [{ n }] = await db`select count(*)::int n from cms_audit_logs where action = 'admin.login_blocked' and created_at >= ${startedAt}`;
    assert.ok(n >= 1, "blocked attempt audited");
    const stored = await db`select email_hash from admin_login_attempts where email_hash is not null order by created_at desc limit 5`;
    assert.ok(stored.every((row) => !String(row.email_hash).includes("@")), "attempts store hashes, not email addresses");
    await api.dispose();
  });

  await check("login rate limit (IP): 30 failures from one IP across accounts block that IP, other IPs are unaffected", async () => {
    const address = ip();
    const api = await apiClient(base, { "x-forwarded-for": address });
    for (let attempt = 0; attempt < 30; attempt += 1) await api.post("/api/admin/login", { data: { email: `${randomUUID()}@test.invalid`, password: "wrong" } });
    const admin = await newAdmin();
    assert.equal((await api.post("/api/admin/login", { data: { email: admin.email, password: admin.password } })).status(), 429);
    const other = await apiClient(base, { "x-forwarded-for": ip() });
    assert.equal((await other.post("/api/admin/login", { data: { email: admin.email, password: admin.password } })).status(), 200);
    await api.dispose(); await other.dispose();
  });

  await check("logout revokes the session server-side: the old cookie is refused afterwards (401)", async () => {
    const admin = await newAdmin();
    const api = await apiLogin(base, admin, { "x-forwarded-for": ip() });
    const cookie = await sessionCookie(api);
    const replay = await withCookie(cookie.value);
    assert.equal((await replay.get("/api/admin/me")).status(), 200);
    assert.equal((await api.post("/api/admin/logout")).status(), 200);
    assert.equal((await replay.get("/api/admin/me")).status(), 401, "copied cookie no longer works");
    const sid = JSON.parse(Buffer.from(cookie.value.split(".")[0], "base64url").toString()).sid;
    assert.ok((await db`select revoked_at from admin_sessions where id = ${sid}`)[0].revoked_at, "row revoked");
    assert.ok((await db`select count(*)::int n from cms_audit_logs where action = 'admin.logout' and admin_id = ${admin.id}`)[0].n >= 1, "logout audited");
    const page = await replay.get("/admin/dashboard", { maxRedirects: 0 });
    assert.ok([302, 303, 307, 308].includes(page.status()) || page.url().includes("/admin/login"), "protected page redirects to login");
    await api.dispose(); await replay.dispose();
  });

  await check("expired session row, expired token, forged signature and tampered payload are all refused (401)", async () => {
    const admin = await newAdmin();
    const api = await apiLogin(base, admin, { "x-forwarded-for": ip() });
    const cookie = await sessionCookie(api);
    const payload = JSON.parse(Buffer.from(cookie.value.split(".")[0], "base64url").toString());
    // Token whose own expiry passed (validly signed, live session row).
    const expiredToken = await withCookie(sign({ ...payload, exp: Date.now() - 1_000 }));
    assert.equal((await expiredToken.get("/api/admin/me")).status(), 401, "expired token");
    // Forged signature.
    const forged = await withCookie(`${cookie.value.split(".")[0]}.${Buffer.from("forged-signature-forged-signature").toString("base64url")}`);
    assert.equal((await forged.get("/api/admin/me")).status(), 401, "forged signature");
    // Payload swapped to another admin with the original signature.
    const other = await newAdmin();
    const swapped = Buffer.from(JSON.stringify({ ...payload, sub: other.id })).toString("base64url");
    const tampered = await withCookie(`${swapped}.${cookie.value.split(".")[1]}`);
    assert.equal((await tampered.get("/api/admin/me")).status(), 401, "tampered payload");
    // A correctly signed token for a session id that does not exist.
    const unknownSession = await withCookie(sign({ sub: admin.id, sid: randomUUID(), exp: Date.now() + 60_000 }));
    assert.equal((await unknownSession.get("/api/admin/me")).status(), 401, "unknown session id");
    // Server-side expiry.
    assert.equal((await api.get("/api/admin/me")).status(), 200);
    await db`update admin_sessions set expires_at = now() - interval '1 minute' where id = ${payload.sid}`;
    assert.equal((await api.get("/api/admin/me")).status(), 401, "expired session row");
    for (const client of [api, expiredToken, forged, tampered, unknownSession]) await client.dispose();
  });

  await check("disabled admin: existing sessions stop working immediately and sign-in is refused", async () => {
    const admin = await newAdmin();
    const api = await apiLogin(base, admin, { "x-forwarded-for": ip() });
    assert.equal((await api.get("/api/admin/me")).status(), 200);
    await db`update admin_users set is_active = false where id = ${admin.id}`;
    assert.equal((await api.get("/api/admin/me")).status(), 401, "session refused");
    const again = await apiClient(base, { "x-forwarded-for": ip() });
    assert.equal((await again.post("/api/admin/login", { data: { email: admin.email, password: admin.password } })).status(), 401, "login refused");
    await api.dispose(); await again.dispose();
  });

  await check("privilege change takes effect on the next request (role removed -> 403 on the API, page redirects)", async () => {
    const admin = await newAdmin({ role: "lead_manager" });
    const api = await apiLogin(base, admin, { "x-forwarded-for": ip() });
    assert.equal((await api.get("/api/admin/leads")).status(), 200);
    await db`delete from admin_user_roles where user_id = ${admin.id}`;
    assert.equal((await api.get("/api/admin/leads")).status(), 403);
    const page = await api.get("/admin/dashboard/leads", { maxRedirects: 0 });
    assert.ok([302, 303, 307, 308].includes(page.status()), `leads page redirects (got ${page.status()})`);
    await api.dispose();
  });

  await check("leads RBAC: anonymous 401, no permission 403, read-only can read but not update (403), lead_manager reads and updates", async () => {
    const anonymous = await apiClient(base);
    assert.equal(await statusOf(anonymous, "GET", "/api/admin/leads"), 401);
    assert.equal(await statusOf(anonymous, "GET", `/api/admin/leads/${leadId}`), 401);
    assert.equal(await statusOf(anonymous, "PATCH", `/api/admin/leads/${leadId}`, { status: "contacted" }), 401);
    assert.equal(await statusOf(anonymous, "POST", `/api/admin/leads/${leadId}/notify`), 401);
    const anonymousPage = await anonymous.get("/admin/dashboard/leads", { maxRedirects: 0 });
    assert.ok([302, 303, 307, 308].includes(anonymousPage.status()), "anonymous page redirects");

    const nobody = await newAdmin({ role: null });
    const noPerm = await apiLogin(base, nobody, { "x-forwarded-for": ip() });
    assert.equal(await statusOf(noPerm, "GET", "/api/admin/leads"), 403);
    assert.equal(await statusOf(noPerm, "GET", `/api/admin/leads/${leadId}`), 403);
    assert.equal(await statusOf(noPerm, "PATCH", `/api/admin/leads/${leadId}`, { status: "contacted" }), 403);

    await db`insert into admin_roles (name, description) values (${tempRole}, 'Temporary test role (leads.read only)')`;
    await db`insert into admin_role_permissions (role_id, permission_id) select r.id, p.id from admin_roles r, admin_permissions p where r.name = ${tempRole} and p.permission_key in ('leads.read', 'cms.dashboard.view')`;
    const readerAdmin = await newAdmin({ role: tempRole });
    const reader = await apiLogin(base, readerAdmin, { "x-forwarded-for": ip() });
    const list = await reader.get("/api/admin/leads");
    assert.equal(list.status(), 200);
    assert.equal((await list.json()).canUpdate, false, "read-only role cannot update");
    assert.equal((await reader.get(`/api/admin/leads/${leadId}`)).status(), 200);
    assert.equal(await statusOf(reader, "PATCH", `/api/admin/leads/${leadId}`, { status: "contacted", expectedUpdatedAt: new Date(leadUpdatedAt).toISOString() }), 403);
    assert.equal(await statusOf(reader, "POST", `/api/admin/leads/${leadId}/notify`), 403);

    const managerAdmin = await newAdmin({ role: "lead_manager" });
    const manager = await apiLogin(base, managerAdmin, { "x-forwarded-for": ip() });
    const detail = await (await manager.get(`/api/admin/leads/${leadId}`)).json();
    const update = await manager.patch(`/api/admin/leads/${leadId}`, { data: { status: "contacted", adminNotes: "Called back", expectedUpdatedAt: detail.data.updatedAt } });
    assert.equal(update.status(), 200, await update.text());
    assert.equal((await db`select status from leads where id = ${leadId}`)[0].status, "contacted");
    // A lead manager has no CMS publishing rights.
    assert.equal(await statusOf(manager, "PUT", "/api/admin/navbar", { action: "publish", expectedVersion: 0, sections: [] }), 403);
    assert.equal(await statusOf(manager, "PUT", "/api/admin/footer", { action: "publish", expectedVersion: 0, sections: [] }), 403);
    for (const client of [anonymous, noPerm, reader, manager]) await client.dispose();
  });

  await check("CSRF: lead updates, logout and public lead submissions refuse missing or cross-site Origin (403)", async () => {
    const managerAdmin = await newAdmin({ role: "lead_manager" });
    const manager = await apiLogin(base, managerAdmin, { "x-forwarded-for": ip() });
    const cookie = await sessionCookie(manager);
    const evil = await withCookie(cookie.value, { Origin: "https://attacker.example" });
    assert.equal(await statusOf(evil, "PATCH", `/api/admin/leads/${leadId}`, { status: "closed" }), 403);
    assert.equal(await statusOf(evil, "POST", `/api/admin/leads/${leadId}/notify`), 403);
    const { request } = await import("playwright");
    const noOrigin = await request.newContext({ baseURL: base, extraHTTPHeaders: { Cookie: `${SESSION_COOKIE}=${cookie.value}` } });
    assert.equal(await statusOf(noOrigin, "PATCH", `/api/admin/leads/${leadId}`, { status: "closed" }), 403);
    assert.equal(await statusOf(noOrigin, "POST", "/api/leads", { form: "newsletter", idempotencyKey: randomUUID(), formPage: "/", fields: { email: "x@test.invalid", consent: true } }), 403);
    assert.equal((await db`select status from leads where id = ${leadId}`)[0].status, "contacted", "unchanged");
    // A cross-site logout cannot end the session.
    await evil.post("/api/admin/logout");
    assert.equal((await manager.get("/api/admin/me")).status(), 200, "cross-site logout ignored");
    for (const client of [manager, evil, noOrigin]) await client.dispose();
  });

  await check("errors are generic and uncached: invalid lead id, unknown routes and bad bodies leak no stack traces or SQL", async () => {
    const managerAdmin = await newAdmin({ role: "lead_manager" });
    const manager = await apiLogin(base, managerAdmin, { "x-forwarded-for": ip() });
    for (const response of [await manager.get("/api/admin/leads/not-a-uuid"), await manager.get(`/api/admin/leads/${randomUUID()}`), await manager.patch(`/api/admin/leads/${leadId}`, { data: "{not json", headers: { "Content-Type": "application/json" } })]) {
      assert.ok(response.status() >= 400 && response.status() < 500, `client error (${response.status()})`);
      const text = await response.text();
      assert.doesNotMatch(text, /at \w+ \(|postgres|select |stack|drizzle/i);
    }
    const list = await manager.get("/api/admin/leads");
    assert.match(list.headers()["cache-control"] ?? "", /no-store/);
    await manager.dispose();
  });

  await check("server log never contains a test password", async () => {
    const logFile = process.env.TEST_SERVER_LOG;
    if (!logFile || !fs.existsSync(logFile)) { console.log("   (TEST_SERVER_LOG not set: skipped log scan)"); return; }
    const log = fs.readFileSync(logFile, "utf8");
    for (const password of passwords) assert.ok(!log.includes(password), "password found in server log");
    assert.ok(!/sp_admin_session=[A-Za-z0-9_-]{20,}\./.test(log), "session token found in server log");
  });
} finally {
  await db`delete from leads where idempotency_key in ${db(leadKeys.length ? leadKeys : [randomUUID()])}`;
  await removeTempAdmins(db, adminIds);
  // Sign-in audit rows of this run that name no admin (blocked / unknown-account attempts).
  await db`delete from cms_audit_logs where admin_id is null and action in ('admin.login_blocked', 'admin.login_failed') and created_at >= ${startedAt}`;
  await db`delete from admin_roles where name = ${tempRole}`;
  const leftAdmins = adminIds.length ? (await db`select count(*)::int n from admin_users where id in ${db(adminIds)}`)[0].n : 0;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  await mkdir("work", { recursive: true });
  await writeFile("work/auth-security-test-results.json", JSON.stringify({ passed, failed: results.length - passed, results, leftAdmins }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, leftAdmins }, null, 2));
  if (results.some((item) => item.result === "FAIL") || leftAdmins) process.exitCode = 1;
}
