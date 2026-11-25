import { NextResponse } from "next/server";
import { apiError, authorizeAdmin } from "@/lib/cms/auth";
import { isUuid } from "@/lib/cms/events/api";
import { listRegistrations } from "@/lib/cms/events/store";

export const runtime = "nodejs";

/** Event registrations (personal data). Filters: eventId, status; paginated. */
export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.events.registrations.read" });
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const eventId = params.get("eventId") ?? undefined;
  const status = params.get("status") ?? undefined;
  if (eventId && !isUuid(eventId)) return apiError("Invalid eventId", 400);
  if (status && !["new", "contacted", "confirmed", "attended", "cancelled"].includes(status)) return apiError("Unknown status filter", 400);
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.get("pageSize") ?? "20", 10) || 20));
  const q = (params.get("q") ?? "").trim().slice(0, 120) || undefined;
  const result = await listRegistrations({ eventId, status, q, page, pageSize });
  return NextResponse.json({ data: result.items, meta: { total: result.total, page, pageSize } });
}
