import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  apiError,
  clientIp,
  createAdminSession,
  originIsValid,
  privacyHash,
} from "@/lib/cms/auth";
import { fakeVerify, verifyPassword } from "@/lib/cms/password";
import { loginSchema } from "@/lib/cms/validation";

export const runtime = "nodejs";

/**
 * Brute-force protection: failed attempts are recorded with a keyed hash of the email and IP (never
 * the password or the raw values). Too many recent failures for one account, or from one IP, block
 * further attempts for the window — with the same response whether or not the account exists.
 */
const WINDOW_MINUTES = 15;
const MAX_FAILURES_PER_ACCOUNT = 5;
const MAX_FAILURES_PER_IP = 30;

async function audit(adminId: string | null, action: string, details: Record<string, unknown>) {
  try {
    await getDb().execute(sql`
      insert into public.cms_audit_logs (admin_id, action, entity_type, entity_id, new_values)
      values (${adminId}, ${action}, 'admin_user', ${adminId}, ${JSON.stringify(details)}::jsonb)
    `);
  } catch (error) {
    console.error("admin login: audit failed", error instanceof Error ? error.message : "Unknown error");
  }
}

export async function POST(request: Request) {
  if (!originIsValid(request)) return apiError("Invalid request origin", 403);
  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Enter a valid email and password", 400);
  const { email, password } = parsed.data;
  const emailHash = privacyHash("login-email", email.trim().toLowerCase());
  const ipHash = privacyHash("login-ip", clientIp(request));
  if (!emailHash) {
    console.error("admin login: CMS_SESSION_SECRET is missing or shorter than 32 characters");
    return apiError("Sign-in is temporarily unavailable. Please try again later.", 503);
  }

  let admin: { id: string; passwordHash: string } | undefined;
  try {
    const db = getDb();
    // Housekeeping for the security tables (cheap: both are small and indexed by time).
    await db.execute(sql`delete from public.admin_login_attempts where created_at < now() - interval '1 day'`);
    await db.execute(sql`delete from public.admin_sessions where expires_at < now() - interval '1 day'`);
    const [counts] = await db.execute(sql<{ account: number; ip: number }>`
      select
        (select count(*)::int from public.admin_login_attempts where email_hash = ${emailHash} and not succeeded and created_at > now() - make_interval(mins => ${WINDOW_MINUTES})) as account,
        (select count(*)::int from public.admin_login_attempts where ${ipHash}::text is not null and ip_hash = ${ipHash} and not succeeded and created_at > now() - make_interval(mins => ${WINDOW_MINUTES})) as ip
    `);
    if (Number(counts.account) >= MAX_FAILURES_PER_ACCOUNT || Number(counts.ip) >= MAX_FAILURES_PER_IP) {
      await audit(null, "admin.login_blocked", { reason: Number(counts.account) >= MAX_FAILURES_PER_ACCOUNT ? "account" : "ip" });
      const response = apiError(`Too many sign-in attempts. Please wait ${WINDOW_MINUTES} minutes and try again.`, 429);
      response.headers.set("Retry-After", String(WINDOW_MINUTES * 60));
      return response;
    }
    [admin] = await db.execute(sql<{ id: string; passwordHash: string }>`
      select id, password_hash as "passwordHash"
      from public.admin_users
      where email = ${email}
        and coalesce((to_jsonb(admin_users)->>'is_active')::boolean, true)
      limit 1
    `);
  } catch (error) {
    console.error("admin login: database error", error instanceof Error ? error.message : error);
    return apiError("Sign-in is temporarily unavailable. Please try again later.", 503);
  }

  // same message and similar timing whether the email or the password is wrong
  let ok = false;
  if (admin) ok = await verifyPassword(password, admin.passwordHash);
  else await fakeVerify(password);
  try {
    await getDb().execute(sql`insert into public.admin_login_attempts (email_hash, ip_hash, succeeded) values (${emailHash}, ${ipHash}, ${Boolean(admin && ok)})`);
  } catch (error) {
    console.error("admin login: attempt not recorded", error instanceof Error ? error.message : "Unknown error");
  }
  if (!admin || !ok) {
    await audit(admin?.id ?? null, "admin.login_failed", { reason: "invalid_credentials" });
    return apiError("Invalid email or password", 401);
  }

  let token: string;
  try {
    token = await createAdminSession(admin.id);
  } catch (error) {
    console.error("admin login: session not created", error instanceof Error ? error.message : "Unknown error");
    return apiError("Sign-in is temporarily unavailable. Please try again later.", 503);
  }
  await audit(admin.id, "admin.login", {});

  const response = NextResponse.json({ data: { ok: true } });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
