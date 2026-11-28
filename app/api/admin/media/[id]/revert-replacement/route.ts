import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, verifyAdmin, authorizeAdminSession } from "@/lib/cms/auth";
import { revertReplacement } from "@/lib/cms/media-service";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

/** Undoes a replacement while the replaced file is still in the Trash: references point back to it. */
export async function POST(request: Request, context: Context) {
  const denied = await authorizeAdminSession(request, { mutating: true, permission: "cms.media.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return apiError("Media item not found", 404);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const outcome = await revertReplacement(id, admin.id);
    if (outcome === "missing") return apiError("Media item not found", 404);
    if (outcome === "not_active") return apiError("Only the current file of a replacement can be reverted", 409);
    if (outcome === "no_replacement") return apiError("The replaced file is no longer in the Trash, so the replacement cannot be reverted", 409);
    return NextResponse.json({ success: true });
  } catch {
    return apiError("Unable to revert the replacement", 500);
  }
}
