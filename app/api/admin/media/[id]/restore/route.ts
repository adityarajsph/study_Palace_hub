import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, verifyAdmin, authorizeAdminSession } from "@/lib/cms/auth";
import { restoreMedia } from "@/lib/cms/media-service";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

/** Returns a file from the Trash to the library. */
export async function POST(request: Request, context: Context) {
  const denied = await authorizeAdminSession(request, { mutating: true, permission: "cms.media.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return apiError("Media item not found", 404);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const outcome = await restoreMedia(id, admin.id);
    if (outcome === "missing") return apiError("Media item not found", 404);
    if (outcome === "not_trashed") return apiError("Only a file in the Trash can be restored", 409);
    return NextResponse.json({ success: true, status: "active" });
  } catch {
    return apiError("Unable to restore media", 500);
  }
}
