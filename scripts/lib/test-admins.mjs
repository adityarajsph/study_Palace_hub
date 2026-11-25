// Temporary admin accounts for integration tests (isolated TEST database only). Every account uses
// an @test.invalid address and is removed with its sessions, role links and audit rows.
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { request } from "playwright";

export async function createTempAdmin(db, { role = "content_admin", active = true } = {}) {
  const id = randomUUID();
  const email = `${id}@test.invalid`;
  const password = randomBytes(24).toString("hex");
  const salt = randomBytes(16);
  const hash = `scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`;
  await db`insert into admin_users (id, email, password_hash, is_active) values (${id}, ${email}, ${hash}, ${active})`;
  if (role) await db`insert into admin_user_roles (user_id, role_id) select ${id}, id from admin_roles where name = ${role}`;
  return { id, email, password };
}

export async function removeTempAdmins(db, ids) {
  if (!ids.length) return;
  await db`delete from cms_audit_logs where admin_id in ${db(ids)}`;
  await db`delete from admin_sessions where admin_id in ${db(ids)}`;
  await db`update leads set assigned_to = null where assigned_to in ${db(ids)}`;
  await db`delete from admin_user_roles where user_id in ${db(ids)}`;
  await db`delete from admin_users where id in ${db(ids)} and email like '%@test.invalid'`;
}

/** API client with the same-origin header the admin API requires for mutations. */
export const apiClient = (base, extra = {}) => request.newContext({ baseURL: base, extraHTTPHeaders: { Origin: base, ...extra } });

/** Signs in through the real login API; returns the API client carrying the session cookie. */
export async function apiLogin(base, admin, extra = {}) {
  const api = await apiClient(base, extra);
  const response = await api.post("/api/admin/login", { data: { email: admin.email, password: admin.password } });
  if (response.status() !== 200) throw new Error(`login failed: ${response.status()} ${await response.text()}`);
  return api;
}

/** Browser login through the real form. */
export async function browserLogin(page, base, admin) {
  await page.goto(`${base}/admin/login`, { timeout: 180000 });
  await page.getByLabel("Email Address").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL("**/admin/dashboard", { timeout: 120000 });
}

export const hideDevOverlay = (page) => page.addStyleTag({ content: "nextjs-portal { display: none !important; }" }).catch(() => {});

export function checker(results) {
  return async (name, fn) => {
    try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
    catch (error) {
      const message = String(error?.message ?? error).split("\n")[0];
      results.push({ name, result: "FAIL", error: message }); console.log("FAIL", name, "-", message);
      if (process.env.TEST_DEBUG) console.log(String(error?.stack ?? error).slice(0, 3000));
    }
  };
}
