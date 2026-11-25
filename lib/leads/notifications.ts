/**
 * Lead email outbox processor (server only). Rows in `lead_notifications` are created in the same
 * transaction as their lead. Processing claims due rows with row locks (FOR UPDATE SKIP LOCKED), so
 * concurrent processors never send the same row; a row is marked `sent` only after the mail server
 * accepted it. Failures are retried with backoff and given up ("dead") after MAX_ATTEMPTS. A row
 * stuck in `sending` (process died mid-send) is reclaimed after LOCK_TIMEOUT; that rare re-send
 * carries the same Message-ID.
 *
 * Triggered after each new lead (next/server `after`), by the admin "Retry email" action and by the
 * cron endpoint POST /api/internal/lead-notifications.
 */
import { sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { LEAD_FORMS, type LeadFormKey, type LeadType } from "@/lib/leads/forms";
import { getLeadEmailConfig, sendLeadEmail, type LeadEmailConfig, type LeadForEmail } from "@/lib/leads/email";

export const MAX_ATTEMPTS = 5;
const BACKOFF_MINUTES = [1, 5, 30, 120, 720];
const LOCK_TIMEOUT_MINUTES = 10;

/** A safe, short error description (never message content or addresses). */
function describeError(error: unknown): string {
  const code = typeof error === "object" && error && "code" in error ? String((error as { code: unknown }).code) : "";
  const response = typeof error === "object" && error && "responseCode" in error ? `SMTP ${String((error as { responseCode: unknown }).responseCode)}` : "";
  const message = error instanceof Error ? error.message.replace(/[^\s<>]+@[^\s<>]+/g, "<address>") : "Unknown error";
  return [code, response, message].filter(Boolean).join(" · ").slice(0, 300);
}

type Options = { leadId?: string; limit?: number; config?: LeadEmailConfig | null; send?: typeof sendLeadEmail };

export async function processLeadNotifications({ leadId, limit = 10, config = getLeadEmailConfig(), send = sendLeadEmail }: Options = {}) {
  const result = { claimed: 0, sent: 0, failed: 0, configured: Boolean(config) };
  if (!config) return result;
  const db = getDb();
  const claimed = await db.execute(sql<{ id: string; lead_id: string; attempts: number }>`
    update public.lead_notifications n
    set status = 'sending', locked_at = now(), attempts = n.attempts + 1, updated_at = now()
    where n.id in (
      select id from public.lead_notifications
      where channel = 'email'
        and (${leadId ?? null}::uuid is null or lead_id = ${leadId ?? null}::uuid)
        and (
          (status in ('pending', 'failed', 'not_configured') and next_attempt_at <= now())
          or (status = 'sending' and locked_at < now() - make_interval(mins => ${LOCK_TIMEOUT_MINUTES}))
        )
      order by next_attempt_at
      limit ${limit}
      for update skip locked
    )
    returning n.id, n.lead_id, n.attempts
  `);
  result.claimed = claimed.length;
  for (const row of claimed) {
    const [lead] = await db.execute(sql<Record<string, unknown>>`
      select id, lead_number, lead_type, form_key, full_name, email, phone, interested_country, interested_university,
             course, message, details, source_label, source_page, created_at
      from public.leads where id = ${row.lead_id}
    `);
    try {
      if (!lead) throw new Error("Lead not found");
      const formKey = String(lead.form_key) as LeadFormKey;
      const payload: LeadForEmail = {
        id: String(lead.id), leadNumber: Number(lead.lead_number), leadType: String(lead.lead_type) as LeadType,
        formKey,
        formLabel: LEAD_FORMS[formKey]?.label ?? String(lead.form_key),
        fullName: lead.full_name as string | null, email: lead.email as string | null, phone: lead.phone as string | null,
        interestedCountry: lead.interested_country as string | null, interestedUniversity: lead.interested_university as string | null,
        course: lead.course as string | null, message: lead.message as string | null,
        details: (lead.details ?? {}) as Record<string, string | boolean>,
        sourceLabel: lead.source_label as string | null, sourcePage: lead.source_page as string | null,
        createdAt: new Date(String(lead.created_at)),
      };
      const { messageId } = await send(config, payload);
      await db.execute(sql`
        update public.lead_notifications set status = 'sent', sent_at = now(), locked_at = null, last_error = null,
          message_id = ${messageId || null}, updated_at = now()
        where id = ${row.id}
      `);
      result.sent += 1;
    } catch (error) {
      const attempts = Number(row.attempts);
      const dead = attempts >= MAX_ATTEMPTS;
      const delay = BACKOFF_MINUTES[Math.min(attempts - 1, BACKOFF_MINUTES.length - 1)];
      await db.execute(sql`
        update public.lead_notifications set status = ${dead ? "dead" : "failed"}, locked_at = null,
          last_error = ${describeError(error)}, next_attempt_at = now() + make_interval(mins => ${delay}), updated_at = now()
        where id = ${row.id}
      `);
      result.failed += 1;
      console.error("Lead notification failed", { notification: row.id, attempt: attempts, error: describeError(error) });
    }
  }
  return result;
}

/** Makes a lead's notification due now (admin "Retry email"); retries exhausted ones too. */
export async function requeueLeadNotification(leadId: string) {
  const configured = Boolean(getLeadEmailConfig());
  const rows = await getDb().execute(sql`
    update public.lead_notifications
    set status = ${configured ? "pending" : "not_configured"}, next_attempt_at = now(), locked_at = null,
        attempts = case when status = 'dead' then 0 else attempts end, updated_at = now()
    where lead_id = ${leadId} and channel = 'email' and status <> 'sent' and status <> 'sending'
    returning id
  `);
  return rows.length > 0;
}
