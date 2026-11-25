import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { readJsonBody } from "@/lib/cms/request";
import { getLead, leadUpdateSchema } from "@/lib/leads/admin";

/**
 * One lead: details (`leads.read`) and updates of status, admin notes and assignee
 * (`leads.update`, same-site requests only, optimistic concurrency, audited).
 */
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const idSchema = z.uuid();

export async function GET(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "leads.read" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return apiError("Lead not found", 404);
  try {
    const lead = await getLead(id);
    return lead ? NextResponse.json({ data: lead }, { headers: { "Cache-Control": "no-store" } }) : apiError("Lead not found", 404);
  } catch (error) {
    console.error("Lead read failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("The lead is unavailable right now", 503);
  }
}

export async function PATCH(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "leads.update" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return apiError("Lead not found", 404);
  const body = await readJsonBody(request, 20_000);
  if (body.ok === false) return apiError("Invalid update", body.status);
  const parsed = leadUpdateSchema.safeParse(body.value);
  if (!parsed.success) return apiError("Invalid update", 400);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const input = parsed.data;
  try {
    const result = await getDb().transaction(async (tx) => {
      const [current] = await tx.execute(sql<Record<string, unknown>>`select status, admin_notes, assigned_to, updated_at, details from public.leads where id = ${id} for update`);
      if (!current) return { error: 404 as const };
      if (new Date(String(current.updated_at)).toISOString() !== input.expectedUpdatedAt) return { error: 409 as const };
      if (input.assignedTo) {
        const [assignee] = await tx.execute(sql`
          select 1 from public.admin_users a join public.admin_user_roles ur on ur.user_id = a.id
          join public.admin_role_permissions rp on rp.role_id = ur.role_id
          join public.admin_permissions p on p.id = rp.permission_id and p.permission_key = 'leads.update'
          where a.id = ${input.assignedTo} and coalesce(a.is_active, true) limit 1
        `);
        if (!assignee) return { error: 400 as const };
      }
      const status = input.status ?? String(current.status);
      const notes = input.adminNotes ?? (current.admin_notes as string | null);
      const assignedTo = input.assignedTo === undefined ? (current.assigned_to as string | null) : input.assignedTo;
      const [updated] = await tx.execute(sql<{ updated_at: string }>`
        update public.leads set status = ${status}, admin_notes = ${notes}, assigned_to = ${assignedTo}, updated_at = now()
        where id = ${id} returning updated_at
      `);
      // Event and lead share only the directly equivalent new/contacted follow-up states.
      const eventRegistrationId = (current.details as Record<string, unknown> | null)?.eventRegistrationId;
      if ((status === "new" || status === "contacted") && typeof eventRegistrationId === "string" && idSchema.safeParse(eventRegistrationId).success) {
        const [registration] = await tx.execute(sql<{ id: string; status: string }>`
          update public.cms_event_registrations set status = ${status}, updated_at = now()
          where id = ${eventRegistrationId} and status in ('new', 'contacted') and status <> ${status}
          returning id, status
        `);
        if (registration) await tx.execute(sql`
          insert into public.cms_audit_logs (admin_id, action, entity_type, entity_id, old_values, new_values)
          values (${admin.id}, 'event.registration_status_sync', 'cms_event_registration', ${registration.id},
            ${JSON.stringify({ status: registration.status === "new" ? "contacted" : "new" })}::jsonb,
            ${JSON.stringify({ status })}::jsonb)
        `);
      }
      // Audit what changed (notes content is not copied into the log).
      await tx.execute(sql`
        insert into public.cms_audit_logs (admin_id, action, entity_type, entity_id, old_values, new_values)
        values (${admin.id}, 'lead.updated', 'lead', ${id},
          ${JSON.stringify({ status: current.status, assignedTo: current.assigned_to ?? null })}::jsonb,
          ${JSON.stringify({ status, assignedTo, notesChanged: input.adminNotes !== undefined && input.adminNotes !== (current.admin_notes ?? "") })}::jsonb)
      `);
      return { updatedAt: new Date(String(updated.updated_at)).toISOString() };
    });
    if ("error" in result) {
      if (result.error === 404) return apiError("Lead not found", 404);
      if (result.error === 409) return apiError("This lead was changed by someone else. Reload it before saving.", 409);
      return apiError("Choose an administrator who can manage leads", 400);
    }
    const lead = await getLead(id);
    return NextResponse.json({ data: lead }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Lead update failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("The lead could not be updated", 500);
  }
}
