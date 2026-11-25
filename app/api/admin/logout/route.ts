import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { SESSION_COOKIE, originIsValid, revokeAdminSession, verifyAdmin } from "@/lib/cms/auth";

/**
 * Signs the admin out: the server-side session is revoked (so a copied cookie stops working
 * immediately) and the cookie is cleared. Revocation requires a same-site request; the cookie is
 * cleared either way.
 */
export async function POST(request: Request) {
  if (originIsValid(request)) {
    try {
      const admin = await verifyAdmin();
      const token = (await cookies()).get(SESSION_COOKIE)?.value;
      if (await revokeAdminSession(token) && admin) {
        await getDb().execute(sql`
          insert into public.cms_audit_logs (admin_id, action, entity_type, entity_id, new_values)
          values (${admin.id}, 'admin.logout', 'admin_user', ${admin.id}, '{}'::jsonb)
        `);
      }
    } catch (error) {
      console.error("admin logout: session not revoked", error instanceof Error ? error.message : "Unknown error");
    }
  }
  const response = NextResponse.json({ data: { ok: true } });
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
