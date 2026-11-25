import { NextResponse } from "next/server";
import { adminPermissionKeys, verifyAdmin } from "@/lib/cms/auth";

/**
 * The signed-in admin (id, email) and their permission keys. The permissions only decide which
 * navigation is shown; every admin API and page checks permissions itself.
 */
export async function GET() {
  const admin = await verifyAdmin();
  if (!admin) return NextResponse.json({ error: { message: "Unauthorized" } }, { status: 401 });
  const response = NextResponse.json({ data: { ...admin, permissions: await adminPermissionKeys(admin.id) } });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
