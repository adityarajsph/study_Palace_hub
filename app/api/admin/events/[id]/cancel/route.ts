import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { isUuid, workflowResponse } from "@/lib/cms/events/api";
import { cancelEvent } from "@/lib/cms/events/workflow";

export const runtime = "nodejs";

/** Cancels the event (draft and live page) and closes its registrations. Body: { expectedVersion }. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.events.publish" });
  if (denied) return denied;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!isUuid(id)) return apiError("Event not found", 404);
  if (!Number.isInteger(body?.expectedVersion)) return apiError("Expected version is required", 400);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  return workflowResponse(await cancelEvent(id, body.expectedVersion, admin.id));
}
