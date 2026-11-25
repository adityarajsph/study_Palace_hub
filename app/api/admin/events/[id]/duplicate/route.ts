import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { isUuid, workflowResponse } from "@/lib/cms/events/api";
import { duplicateEvent } from "@/lib/cms/events/workflow";

export const runtime = "nodejs";

/** Creates an unpublished copy with the same components (new IDs) and no registrations. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.events.write" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Event not found", 404);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  return workflowResponse(await duplicateEvent(id, admin.id));
}
