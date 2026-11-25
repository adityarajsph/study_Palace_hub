import { NextResponse } from "next/server";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { workflowResponse } from "@/lib/cms/events/api";
import type { EventLifecycle } from "@/lib/cms/events/dates";
import { listAdminEvents, type AdminEventStatus } from "@/lib/cms/events/store";
import { createEvent } from "@/lib/cms/events/workflow";

export const runtime = "nodejs";

const STATUSES = new Set<AdminEventStatus>(["all", "draft", "published", "archived", "scheduled"]);
const LIFECYCLES = new Set(["all", "upcoming", "ongoing", "completed", "cancelled", "postponed"]);

/** Admin event list: q (title, slug, city), status, lifecycle, page, pageSize; returns statistics too. */
export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.events.write" });
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const status = (params.get("status") ?? "all") as AdminEventStatus;
  const lifecycle = params.get("lifecycle") ?? "all";
  if (!STATUSES.has(status)) return apiError("Unknown status filter", 400);
  if (!LIFECYCLES.has(lifecycle)) return apiError("Unknown lifecycle filter", 400);
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.get("pageSize") ?? "20", 10) || 20));
  const q = (params.get("q") ?? "").trim().slice(0, 120);
  const sortParam = params.get("sort") ?? "updated";
  if (!["updated", "start", "title"].includes(sortParam)) return apiError("Unknown sort", 400);
  const dateParam = (name: string) => { const value = params.get(name) ?? ""; if (!value) return undefined; return Number.isNaN(new Date(value).getTime()) ? "invalid" : value; };
  const from = dateParam("from"), to = dateParam("to");
  if (from === "invalid" || to === "invalid") return apiError("Invalid date filter", 400);
  const result = await listAdminEvents({ q, status, lifecycle: lifecycle as "all" | EventLifecycle, page, pageSize, category: (params.get("category") ?? "").trim().slice(0, 120) || undefined, city: (params.get("city") ?? "").trim().slice(0, 120) || undefined, from, to, sort: sortParam as "updated" | "start" | "title" });
  return NextResponse.json({ data: result.items, meta: { total: result.total, page, pageSize, stats: result.stats } });
}

/** Creates a new draft event. The new event starts from the saved Event component designs (client loads them). */
export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.events.write" });
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return apiError("Invalid request body", 400);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  return workflowResponse(await createEvent(body, admin.id));
}
