import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { adminPermissions, adminRolePermissions, adminUserRoles } from "@/drizzle/schema";

export const SESSION_COOKIE = "sp_admin_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

/** Signed cookie payload: admin id, server-side session id (admin_sessions.id) and expiry. */
type SessionPayload = { sub: string; sid: string; exp: number };
export type VerifiedAdmin = { id: string; email: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSecret(): string | null {
  const secret = process.env.CMS_SESSION_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

function sign(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(payload).digest();
}

/** Signed token: `<base64url payload>.<base64url HMAC-SHA256>`. */
function signToken(payload: SessionPayload, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded, secret).toString("base64url")}`;
}

/**
 * Starts a server-side session (admin_sessions row) and returns its signed cookie token. The
 * session is valid only while the row exists, is not revoked and has not expired, so logout,
 * disabling or deleting an admin take effect immediately.
 */
export async function createAdminSession(adminId: string): Promise<string> {
  const secret = getSecret();
  if (!secret) throw new Error("CMS_SESSION_SECRET must contain at least 32 characters");
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);
  const [row] = await getDb().execute(sql`
    insert into public.admin_sessions (admin_id, expires_at) values (${adminId}, ${expiresAt.toISOString()}::timestamptz) returning id
  `);
  return signToken({ sub: adminId, sid: String(row.id), exp: expiresAt.getTime() }, secret);
}

/** Revokes the session behind a cookie token (logout). Returns false for an invalid token. */
export async function revokeAdminSession(token: string | undefined): Promise<boolean> {
  const session = readSession(token);
  if (!session) return false;
  await getDb().execute(sql`
    update public.admin_sessions set revoked_at = now()
    where id = ${session.sid} and admin_id = ${session.sub} and revoked_at is null
  `);
  return true;
}

/** Keyed hash (HMAC-SHA256, hex) for values that must not be stored in clear text (IP, email). */
export function privacyHash(kind: string, value: string): string | null {
  const secret = getSecret();
  if (!secret || !value) return null;
  return createHmac("sha256", secret).update(`${kind}:${value}`).digest("hex");
}

/**
 * Best-effort client IP for rate limiting (first X-Forwarded-For entry behind a proxy). It can be
 * spoofed when the app is reached without a trusted proxy, so limits keyed on it are a second line
 * of defence next to per-account limits.
 */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (forwarded || request.headers.get("x-real-ip") || "").slice(0, 64);
}

function readSession(token: string | undefined): SessionPayload | null {
  const secret = getSecret();
  if (!token || !secret) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = sign(payload, secret);
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString()) as SessionPayload;
    const ok =
      typeof session.sub === "string" && UUID.test(session.sub) &&
      typeof session.sid === "string" && UUID.test(session.sid) &&
      typeof session.exp === "number" && session.exp > Date.now();
    return ok ? session : null;
  } catch {
    return null;
  }
}

/**
 * The signed-in admin, or null. Verifies the cookie signature, that its server-side session is
 * neither revoked nor expired, and that the admin still exists and is active — so logout,
 * disabling or deleting an admin revoke access immediately.
 */
export async function verifyAdmin(): Promise<VerifiedAdmin | null> {
  const jar = await cookies();
  const session = readSession(jar.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  try {
    // `is_active` exists on the live account table but not in older installs.
    // Reading it through row JSON keeps the query compatible with both schemas;
    // a disabled account is denied whenever the column is present.
    const [adminRow] = await getDb().execute(sql`
      select a.id, a.email
      from public.admin_sessions s
      join public.admin_users a on a.id = s.admin_id
      where s.id = ${session.sid}
        and s.admin_id = ${session.sub}
        and s.revoked_at is null
        and s.expires_at > now()
        and coalesce((to_jsonb(a)->>'is_active')::boolean, true)
      limit 1
    `);
    return adminRow
      ? { id: String(adminRow.id), email: String(adminRow.email) }
      : null;
  } catch (error) {
    console.error("verifyAdmin: database error", error instanceof Error ? error.message : error);
    return null;
  }
}

export async function requireAdmin(): Promise<VerifiedAdmin | null> {
  return verifyAdmin();
}

export type CmsPermission =
  | "cms.dashboard.view"
  | "cms.posts.read"
  | "cms.posts.write"
  | "cms.media.read"
  | "cms.media.write"
  | "cms.countries.write"
  | "cms.universities.write"
  | "cms.pages.write"
  | "cms.blog.write"
  | "cms.blog.publish"
  | "cms.events.write"
  | "cms.events.publish"
  | "cms.events.registrations.read"
  | "cms.events.registrations.update"
  | "cms.gallery.write"
  | "cms.gallery.publish"
  | "cms.gallery.categories.manage"
  | "leads.read"
  | "leads.update";

export async function hasAdminPermission(adminId: string, permission: CmsPermission): Promise<boolean> {
  try {
    const rows = await getDb().select({ id: adminPermissions.id })
      .from(adminUserRoles)
      .innerJoin(adminRolePermissions, eq(adminRolePermissions.roleId, adminUserRoles.roleId))
      .innerJoin(adminPermissions, eq(adminPermissions.id, adminRolePermissions.permissionId))
      .where(and(eq(adminUserRoles.userId, adminId), eq(adminPermissions.permissionKey, permission)))
      .limit(1);
    return rows.length > 0;
  } catch (error) {
    console.error("CMS permission lookup failed", error instanceof Error ? error.message : "Unknown error");
    return false;
  }
}

/** The permission keys the admin holds (for showing or hiding navigation; APIs check permissions themselves). */
export async function adminPermissionKeys(adminId: string): Promise<string[]> {
  try {
    const rows = await getDb().selectDistinct({ key: adminPermissions.permissionKey })
      .from(adminUserRoles)
      .innerJoin(adminRolePermissions, eq(adminRolePermissions.roleId, adminUserRoles.roleId))
      .innerJoin(adminPermissions, eq(adminPermissions.id, adminRolePermissions.permissionId))
      .where(eq(adminUserRoles.userId, adminId));
    return rows.map((row) => row.key).sort();
  } catch (error) {
    console.error("CMS permission list failed", error instanceof Error ? error.message : "Unknown error");
    return [];
  }
}

export async function verifyAdminPermission(permission: CmsPermission): Promise<VerifiedAdmin | null> {
  const admin = await verifyAdmin();
  return admin && await hasAdminPermission(admin.id, permission) ? admin : null;
}

/**
 * Gate for the media routes: the request must come from a signed-in, ACTIVE admin (verifyAdmin checks the session and
 * the account), that admin must hold `permission` (RBAC, cms.media.read / cms.media.write), and mutations must pass the
 * Origin check. Unauthenticated requests get 401 before the Origin check; authenticated cross-site mutations get 403.
 */
export async function authorizeAdminSession(
  request: Request,
  { mutating, permission }: { mutating: boolean; permission: CmsPermission },
): Promise<NextResponse | null> {
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  if (mutating && !originIsValid(request)) return apiError("Invalid request origin", 403);
  if (!(await hasAdminPermission(admin.id, permission))) return apiError("Forbidden", 403);
  return null;
}

/**
 * CSRF guard for state-changing requests: the browser-sent Origin must be this
 * site (same host as the request, or NEXT_PUBLIC_SITE_URL when set).
 */
export function originIsValid(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const allowed = new Set<string>();
  const host = request.headers.get("host");
  const forwarded = request.headers.get("x-forwarded-host");
  if (host) allowed.add(host);
  if (forwarded) allowed.add(forwarded);
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (site) {
    try { allowed.add(new URL(site).host); } catch { /* ignore a malformed env value */ }
  }
  return allowed.has(originHost);
}

export function apiError(message: string, status: number, extra?: Record<string, unknown>) {
  const response = NextResponse.json({ error: { message, ...extra } }, { status });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/**
 * Shared gate for admin API routes. Returns an error response to send back, or
 * null when the caller may proceed. Pass `mutating: true` for POST/PUT/PATCH/DELETE.
 */
export async function authorizeAdmin(
  request: Request,
  { mutating, permission = "cms.dashboard.view" }: { mutating: boolean; permission?: CmsPermission },
): Promise<NextResponse | null> {
  if (mutating && !originIsValid(request)) return apiError("Invalid request origin", 403);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  if (!(await hasAdminPermission(admin.id, permission))) return apiError("Forbidden", 403);
  return null;
}
