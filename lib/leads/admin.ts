/**
 * Lead Management queries for the admin (server only). Callers must have checked `leads.read` /
 * `leads.update` (app/api/admin/leads/*); nothing here is reachable from public routes.
 */
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { LEAD_FORMS, LEAD_STATUSES, LEAD_TYPES, NOTIFICATION_STATUSES, formatLeadReference, type LeadFormKey } from "@/lib/leads/forms";

export const PAGE_SIZE = 25;

export const leadListQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  status: z.enum(LEAD_STATUSES).optional(),
  type: z.enum(LEAD_TYPES).optional(),
  notification: z.enum(NOTIFICATION_STATUSES).optional(),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
});

export const leadUpdateSchema = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  adminNotes: z.string().max(5_000).optional(),
  assignedTo: z.uuid().nullable().optional(),
  /** Optimistic concurrency: the lead's updatedAt the editor loaded. */
  expectedUpdatedAt: z.string().max(40),
}).strict().refine((value) => value.status !== undefined || value.adminNotes !== undefined || value.assignedTo !== undefined, "Nothing to update");

const summaryColumns = sql`l.id, l.lead_number, l.lead_type, l.form_key, l.full_name, l.email, l.phone, l.interested_country,
  l.interested_university, l.course, l.status, l.source_label, l.source_page, l.created_at, l.updated_at, l.assigned_to,
  coalesce(n.status, 'pending') as notification_status`;

function toSummary(row: Record<string, unknown>) {
  const formKey = String(row.form_key) as LeadFormKey;
  return {
    id: String(row.id), reference: formatLeadReference(Number(row.lead_number)), type: String(row.lead_type),
    form: formKey, formLabel: LEAD_FORMS[formKey]?.label ?? formKey,
    fullName: row.full_name as string | null, email: row.email as string | null, phone: row.phone as string | null,
    interestedCountry: row.interested_country as string | null, interestedUniversity: row.interested_university as string | null,
    course: row.course as string | null, status: String(row.status), sourceLabel: row.source_label as string | null,
    sourcePage: row.source_page as string | null, createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(), assignedTo: row.assigned_to ? String(row.assigned_to) : null,
    notificationStatus: String(row.notification_status),
  };
}

export async function listLeads(query: z.infer<typeof leadListQuerySchema>) {
  const db = getDb();
  const conditions: SQL[] = [sql`true`];
  if (query.status) conditions.push(sql`l.status = ${query.status}`);
  if (query.type) conditions.push(sql`l.lead_type = ${query.type}`);
  if (query.notification) conditions.push(sql`coalesce(n.status, 'pending') = ${query.notification}`);
  if (query.q) {
    const like = `%${query.q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    const number = /^(?:sph-)?0*(\d{1,12})$/i.exec(query.q)?.[1];
    conditions.push(sql`(l.full_name ilike ${like} or l.email ilike ${like} or l.phone ilike ${like} or l.interested_country ilike ${like}
      or l.interested_university ilike ${like} or l.course ilike ${like} or l.source_label ilike ${like} or l.source_page ilike ${like}
      ${number ? sql`or l.lead_number = ${Number(number)}` : sql``})`);
  }
  const where = sql.join(conditions, sql` and `);
  const offset = (query.page - 1) * PAGE_SIZE;
  const [rows, [count], [stats]] = await Promise.all([
    db.execute(sql<Record<string, unknown>>`
      select ${summaryColumns} from public.leads l left join public.lead_notifications n on n.lead_id = l.id and n.channel = 'email'
      where ${where} order by l.created_at desc, l.lead_number desc limit ${PAGE_SIZE} offset ${offset}
    `),
    db.execute(sql<{ total: number }>`
      select count(*)::int as total from public.leads l left join public.lead_notifications n on n.lead_id = l.id and n.channel = 'email' where ${where}
    `),
    db.execute(sql<Record<string, number>>`
      select count(*)::int as total,
        count(*) filter (where status = 'new')::int as new,
        count(*) filter (where lead_type = 'contact')::int as contact,
        count(*) filter (where lead_type = 'application')::int as application,
        count(*) filter (where lead_type = 'counselling')::int as counselling,
        count(*) filter (where lead_type = 'partnership')::int as partnership,
        count(*) filter (where lead_type = 'newsletter')::int as newsletter
      from public.leads
    `),
  ]);
  return {
    leads: rows.map((row) => toSummary(row as Record<string, unknown>)),
    pagination: { page: query.page, pageSize: PAGE_SIZE, total: Number(count.total) },
    stats: Object.fromEntries(Object.entries(stats).map(([key, value]) => [key, Number(value)])),
  };
}

export async function getLead(id: string) {
  const db = getDb();
  const [row] = await db.execute(sql<Record<string, unknown>>`
    select ${summaryColumns}, l.message, l.details, l.admin_notes, n.attempts as notification_attempts,
      n.last_error as notification_error, n.sent_at as notification_sent_at, n.next_attempt_at as notification_next_attempt_at,
      a.email as assigned_email
    from public.leads l
    left join public.lead_notifications n on n.lead_id = l.id and n.channel = 'email'
    left join public.admin_users a on a.id = l.assigned_to
    where l.id = ${id}
  `);
  if (!row) return null;
  return {
    ...toSummary(row as Record<string, unknown>),
    message: row.message as string | null,
    details: (row.details ?? {}) as Record<string, string | boolean>,
    adminNotes: (row.admin_notes as string | null) ?? "",
    assignedEmail: row.assigned_email as string | null,
    notification: {
      status: String(row.notification_status), attempts: Number(row.notification_attempts ?? 0),
      lastError: row.notification_error as string | null,
      sentAt: row.notification_sent_at ? new Date(String(row.notification_sent_at)).toISOString() : null,
      nextAttemptAt: row.notification_next_attempt_at ? new Date(String(row.notification_next_attempt_at)).toISOString() : null,
    },
  };
}

/** Active admins who may work on leads (assignment choices). */
export async function leadAssignees() {
  const rows = await getDb().execute(sql<{ id: string; email: string; full_name: string | null }>`
    select distinct a.id, a.email, a.full_name from public.admin_users a
    join public.admin_user_roles ur on ur.user_id = a.id
    join public.admin_role_permissions rp on rp.role_id = ur.role_id
    join public.admin_permissions p on p.id = rp.permission_id and p.permission_key = 'leads.update'
    where coalesce(a.is_active, true) order by a.email
  `);
  return rows.map((row) => ({ id: String(row.id), email: String(row.email), name: row.full_name ? String(row.full_name) : null }));
}
