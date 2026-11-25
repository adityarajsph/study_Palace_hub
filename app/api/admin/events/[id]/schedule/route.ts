import { NextResponse } from "next/server";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { isUuid, workflowResponse } from "@/lib/cms/events/api";
import { cancelSchedule, scheduleEvent } from "@/lib/cms/events/workflow";

export const runtime = "nodejs";

/** Schedules publication of the current draft. Body: { scheduledFor (ISO), expectedVersion }. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.events.publish" });
  if (denied) return denied;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!isUuid(id)) return apiError("Event not found", 404);
  if (typeof body?.scheduledFor !== "string") return apiError("Choose a publication date and time", 400);
  if (!Number.isInteger(body?.expectedVersion)) return apiError("Expected version is required", 400);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  return workflowResponse(await scheduleEvent(id, body.scheduledFor, body.expectedVersion, admin.id));
}

/** Removes a pending schedule. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.events.publish" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Event not found", 404);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const result = await cancelSchedule(id, admin.id);
  if (result.ok === false) return apiError(result.message, result.status);
  return NextResponse.json({ data: result.row });
}
