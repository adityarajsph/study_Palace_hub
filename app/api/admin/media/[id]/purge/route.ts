import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, verifyAdmin, authorizeAdminSession } from "@/lib/cms/auth";
import { purgeMedia } from "@/lib/cms/media-service";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

/**
 * Permanently deletes a trashed file and its stored variants. Allowed only from the Trash. A storage failure keeps
 * the record in the Trash (purge_error set); calling this again retries.
 */
export async function POST(request: Request, context: Context) {
  const denied = await authorizeAdminSession(request, { mutating: true, permission: "cms.media.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return apiError("Media item not found", 404);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const outcome = await purgeMedia(id, admin.id);
    if (outcome === "missing") return apiError("Media item not found", 404);
    if (outcome === "not_trashed") return apiError("Move this file to the Trash before deleting it permanently", 409);
    if (outcome === "referenced") return apiError("This file is in use and cannot be deleted", 409);
    if (outcome === "storage_failed") return apiError("Stored file could not be deleted; the file stays in the Trash and deletion can be retried", 502);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("CMS media purge failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Unable to delete media", 500);
  }
}
