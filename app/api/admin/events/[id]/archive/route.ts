import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { isUuid, workflowResponse } from "@/lib/cms/events/api";
import { archiveEvent } from "@/lib/cms/events/workflow";

export const runtime = "nodejs";

/** Archives the event: it leaves every public list and its page returns not found. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.events.publish" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Event not found", 404);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  return workflowResponse(await archiveEvent(id, admin.id));
}
