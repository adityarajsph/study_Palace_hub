import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { adminPermissions, adminRolePermissions, adminRoles, adminUserRoles, adminUsers } from "@/drizzle/schema";
import { authorizeAdmin } from "@/lib/cms/auth";

export const runtime = "nodejs";

/** Active admins who can write Blog content (for writer / editor / reviewer assignment). Publishers only. */
export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.blog.publish" }); if (denied) return denied;
  const rows = await getDb().selectDistinct({ id: adminUsers.id, email: adminUsers.email, role: adminRoles.name })
    .from(adminUsers)
    .innerJoin(adminUserRoles, eq(adminUserRoles.userId, adminUsers.id))
    .innerJoin(adminRoles, eq(adminRoles.id, adminUserRoles.roleId))
    .innerJoin(adminRolePermissions, eq(adminRolePermissions.roleId, adminRoles.id))
    .innerJoin(adminPermissions, eq(adminPermissions.id, adminRolePermissions.permissionId))
    .where(and(eq(adminUsers.isActive, true), eq(adminPermissions.permissionKey, "cms.blog.write")))
    .orderBy(asc(adminUsers.email));
  const byId = new Map<string, { id: string; email: string; roles: string[] }>();
  for (const row of rows) { const entry = byId.get(row.id) ?? { id: row.id, email: row.email, roles: [] }; entry.roles.push(row.role); byId.set(row.id, entry); }
  return NextResponse.json({ data: [...byId.values()] }, { headers: { "Cache-Control": "no-store" } });
}
