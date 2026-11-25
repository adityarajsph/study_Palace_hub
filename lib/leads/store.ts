/**
 * Lead storage (server only): creating leads from validated submissions and reading them for the
 * admin. Personal data never leaves through public APIs or logs.
 */
import { sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { countrySlugAlias } from "@/lib/cms/records";
import { LEAD_FORMS, type LeadFormKey, type LeadType } from "@/lib/leads/forms";
import { getLeadEmailConfig } from "@/lib/leads/email";

export const LEADS_PER_HOUR_PER_IP = 20;

type Context = { country: string | null; university: string | null };

/**
 * Interested country/university from where the visitor came from (the CTA page, else the form
 * page) and what they chose: /universities/<slug>, /mbbs-abroad/<country>/<university>,
 * /countries/<slug>, "Apply for MBBS in <Country>" and course "MBBS in <Country>". Only names of
 * existing records are used; nothing is invented.
 */
async function enrich(pages: Array<string | undefined>, hints: string[]): Promise<Context> {
  const db = getDb();
  const context: Context = { country: null, university: null };
  for (const page of pages) {
    if (!page || context.university || context.country) continue;
    const path = page.split(/[?#]/)[0];
    const university = /^\/universities\/([a-z0-9-]+)$/.exec(path)?.[1] ?? /^\/mbbs-abroad\/[a-z0-9-]+\/([a-z0-9-]+)$/.exec(path)?.[1];
    if (university) {
      const [row] = await db.execute(sql<{ name: string; country: string | null }>`
        select u.name, c.name as country from public.universities u left join public.countries c on c.id = u.country_id
        where u.slug = ${university} limit 1
      `);
      if (row) { context.university = String(row.name); context.country = row.country ? String(row.country) : null; continue; }
    }
    const country = /^\/countries\/([a-z0-9-]+)$/.exec(path)?.[1] ?? /^\/mbbs-abroad\/([a-z0-9-]+)$/.exec(path)?.[1];
    if (country) {
      const [row] = await db.execute(sql<{ name: string }>`
        select name from public.countries where slug = ${countrySlugAlias(country)} or slug = ${country} limit 1
      `);
      if (row) context.country = String(row.name);
    }
  }
  if (!context.country) {
    for (const hint of hints) {
      const named = /\bMBBS in ([A-Za-z][A-Za-z .'-]{1,60})$/i.exec(hint.trim())?.[1];
      if (!named) continue;
      const [row] = await db.execute(sql<{ name: string }>`select name from public.countries where lower(name) = lower(${named.trim()}) limit 1`);
      if (row) { context.country = String(row.name); break; }
    }
  }
  return context;
}

export type NewLead = {
  form: LeadFormKey; idempotencyKey: string; fields: Record<string, string | boolean>;
  formPage: string; ctaLabel?: string; ctaPage?: string; ipHash: string | null;
};

/** Too many leads from one (hashed) IP in the last hour. */
export async function leadRateLimited(ipHash: string | null): Promise<boolean> {
  if (!ipHash) return false;
  const [row] = await getDb().execute(sql<{ count: number }>`
    select count(*)::int as count from public.leads where ip_hash = ${ipHash} and created_at > now() - interval '1 hour'
  `);
  return Number(row.count) >= LEADS_PER_HOUR_PER_IP;
}

/**
 * Stores a lead and queues its email notification in one transaction. Idempotent: the same
 * idempotency key returns the existing lead (`created: false`) and queues nothing new.
 */
export async function createLead(input: NewLead): Promise<{ id: string; leadNumber: number; created: boolean }> {
  const db = getDb();
  const [existing] = await db.execute(sql<{ id: string; lead_number: number }>`select id, lead_number from public.leads where idempotency_key = ${input.idempotencyKey} limit 1`);
  if (existing) return { id: String(existing.id), leadNumber: Number(existing.lead_number), created: false };

  const f = input.fields;
  const text = (key: string) => typeof f[key] === "string" ? (f[key] as string) : "";
  const fullName = (text("name") || [text("firstName"), text("lastName")].filter(Boolean).join(" ")) || null;
  const course = text("course") || null;
  const context = await enrich([input.ctaPage, input.formPage], [input.ctaLabel ?? "", course ?? ""]);
  const details: Record<string, string | boolean> = {};
  for (const key of ["city", "state", "branch", "organization", "country", "consent"]) {
    if (key in f && f[key] !== "") details[key] = f[key];
  }
  if (input.ctaPage && input.ctaPage !== input.formPage) details.formPage = input.formPage;
  const leadType: LeadType = LEAD_FORMS[input.form].type;
  const notificationStatus = getLeadEmailConfig() ? "pending" : "not_configured";

  return db.transaction(async (tx) => {
    const [row] = await tx.execute(sql<{ id: string; lead_number: number }>`
      insert into public.leads (lead_type, form_key, source_label, source_page, full_name, email, phone,
        interested_country, interested_university, course, message, details, idempotency_key, ip_hash)
      values (${leadType}, ${input.form}, ${input.ctaLabel || null}, ${input.ctaPage || input.formPage}, ${fullName},
        ${text("email") || null}, ${text("phone") || null}, ${context.country}, ${context.university}, ${course},
        ${text("message") || null}, ${JSON.stringify(details)}::jsonb, ${input.idempotencyKey}, ${input.ipHash})
      on conflict (idempotency_key) do nothing
      returning id, lead_number
    `);
    if (!row) {
      // A concurrent request with the same key won the insert.
      const [other] = await tx.execute(sql<{ id: string; lead_number: number }>`select id, lead_number from public.leads where idempotency_key = ${input.idempotencyKey}`);
      return { id: String(other.id), leadNumber: Number(other.lead_number), created: false };
    }
    await tx.execute(sql`
      insert into public.lead_notifications (lead_id, channel, status) values (${row.id}, 'email', ${notificationStatus})
      on conflict (lead_id, channel) do nothing
    `);
    return { id: String(row.id), leadNumber: Number(row.lead_number), created: true };
  });
}
