import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { getLead } from "@/lib/leads/admin";
import { processLeadNotifications, requeueLeadNotification } from "@/lib/leads/notifications";

/**
 * Retry a lead's email notification now (`leads.update`, same-site, audited). A notification that
 * was already accepted by the mail server is never re-sent. Returns the lead with its new
 * notification status (`not_configured` while email settings are missing).
 */
export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "leads.update" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return apiError("Lead not found", 404);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const before = await getLead(id);
    if (!before) return apiError("Lead not found", 404);
    if (before.notification.status === "sent") return apiError("This notification was already sent", 409);
    await requeueLeadNotification(id);
    await processLeadNotifications({ leadId: id, limit: 1 });
    await getDb().execute(sql`
      insert into public.cms_audit_logs (admin_id, action, entity_type, entity_id, new_values)
      values (${admin.id}, 'lead.notification_retried', 'lead', ${id}, ${JSON.stringify({ previousStatus: before.notification.status })}::jsonb)
    `);
    return NextResponse.json({ data: await getLead(id) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Lead notification retry failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("The notification could not be retried", 500);
  }
}
