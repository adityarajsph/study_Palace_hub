import { NextResponse } from "next/server";
import { apiError, authorizeAdmin, hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import { leadAssignees, leadListQuerySchema, listLeads } from "@/lib/leads/admin";
import { getLeadEmailConfig } from "@/lib/leads/email";

/**
 * Lead Management list (permission `leads.read`): statistics, search, filters and pagination.
 * Responses are never cached. Assignment choices are included only for `leads.update`.
 */
export const runtime = "nodejs";

export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "leads.read" });
  if (denied) return denied;
  const params = Object.fromEntries(new URL(request.url).searchParams);
  for (const key of ["status", "type", "notification"]) if (params[key] === "" || params[key] === "all") delete params[key];
  const query = leadListQuerySchema.safeParse(params);
  if (!query.success) return apiError("Invalid filters", 400);
  try {
    const admin = await verifyAdmin();
    const canUpdate = admin ? await hasAdminPermission(admin.id, "leads.update") : false;
    const result = await listLeads(query.data);
    return NextResponse.json({
      data: result.leads, pagination: result.pagination, stats: result.stats,
      emailConfigured: Boolean(getLeadEmailConfig()), canUpdate,
      assignees: canUpdate ? await leadAssignees() : [],
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Lead list failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Leads are unavailable right now", 503);
  }
}
