import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsEventRegistrations } from "@/drizzle/schema";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { isUuid } from "@/lib/cms/events/api";

export const runtime = "nodejs";

const STATUSES = ["new", "contacted", "confirmed", "attended", "cancelled"];

/** Updates one registration's status (body: { status }). Audit logged. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.events.registrations.update" });
  if (denied) return denied;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!isUuid(id)) return apiError("Registration not found", 404);
  if (!STATUSES.includes(body?.status)) return apiError("Choose a valid registration status", 400);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const updated = await getDb().transaction(async (tx) => {
    const [row] = await tx.select().from(cmsEventRegistrations).where(eq(cmsEventRegistrations.id, id)).for("update");
    if (!row) return null;
    const [saved] = await tx.update(cmsEventRegistrations).set({ status: body.status, updatedAt: new Date() }).where(eq(cmsEventRegistrations.id, id)).returning();
    await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "event.registration_status", entityType: "cms_event_registration", entityId: id, oldValues: { status: row.status }, newValues: { status: body.status } });
    if (["new", "contacted"].includes(body.status)) {
      const [lead] = await tx.execute(sql<{ id: string; status: string }>`
        update public.leads set status = ${body.status}, updated_at = now()
        where details ->> 'eventRegistrationId' = ${id} and status in ('new', 'contacted') and status <> ${body.status}
        returning id, status
      `);
      if (lead) await tx.execute(sql`
        insert into public.cms_audit_logs (admin_id, action, entity_type, entity_id, old_values, new_values)
        values (${admin.id}, 'lead.event_status_sync', 'lead', ${lead.id},
          ${JSON.stringify({ status: lead.status === "new" ? "contacted" : "new" })}::jsonb,
          ${JSON.stringify({ status: body.status })}::jsonb)
      `);
    }
    return saved;
  });
  if (!updated) return apiError("Registration not found", 404);
  return NextResponse.json({ data: updated });
}
