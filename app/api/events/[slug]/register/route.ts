import { NextResponse, after } from "next/server";
import { and, count, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsEventRegistrations, cmsEvents } from "@/drizzle/schema";
import { apiError, clientIp, originIsValid, privacyHash } from "@/lib/cms/auth";
import { readJsonBody } from "@/lib/cms/request";
import { eventLifecycle } from "@/lib/cms/events/dates";
import { normalizeEvent } from "@/lib/cms/events/public";
import { formatLeadReference } from "@/lib/leads/forms";
import { getLeadEmailConfig } from "@/lib/leads/email";
import { processLeadNotifications } from "@/lib/leads/notifications";

export const runtime = "nodejs";

/** Registrations per IP address per hour (hashed IP only; the raw address is never stored). */
const REGISTRATIONS_PER_HOUR_PER_IP = 10;

const registrationSchema = z.object({
  fullName: z.string().trim().min(2).max(200),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(40).regex(/^[0-9+()\-\s]+$/, "Enter a valid phone number"),
  city: z.string().trim().max(120).default(""),
  courseInterest: z.string().trim().max(150).default(""),
  message: z.string().trim().max(1000).default(""),
  consent: z.literal(true, { message: "Please accept the privacy consent" }),
  /** Website-only honeypot: real visitors leave it empty. */
  website: z.string().max(0).optional(),
  idempotencyKey: z.uuid(),
});

/**
 * Public registration for a published, open event. The canonical registration, central dashboard
 * lead, and email outbox are committed together; retries with the same key create no duplicates.
 */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!originIsValid(request)) return apiError("Invalid request origin", 403);
  const { slug } = await params;
  const body = await readJsonBody(request, 10_000);
  if (body.ok === false) return apiError("Invalid submission", body.status);
  const parsed = registrationSchema.safeParse(body.value);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0] ?? "form")] ??= issue.message;
    return apiError("Please check the highlighted fields.", 400, { fieldErrors });
  }
  if (parsed.data.website) return NextResponse.json({ data: { reference: null } }); // silently accepted (bot)

  const [row] = await getDb().select({ id: cmsEvents.id, published: cmsEvents.published }).from(cmsEvents)
    .where(and(eq(cmsEvents.slug, slug), eq(cmsEvents.status, "published"))).limit(1);
  if (!row?.published) return apiError("This event is not open for registration.", 404);
  const event = normalizeEvent(row.published);
  const lifecycle = eventLifecycle(event);
  if (!event.registrationOpen || lifecycle === "cancelled" || lifecycle === "completed") return apiError("Registration is closed for this event.", 409);
  if (event.registration.requireCourseInterest && !parsed.data.courseInterest) return apiError("Please check the highlighted fields.", 400, { fieldErrors: { courseInterest: "Please choose a course of interest" } });
  if (event.registration.requireMessage && !parsed.data.message) return apiError("Please check the highlighted fields.", 400, { fieldErrors: { message: "Please add a message" } });

  const db = getDb();
  const prior = await db.select({ id: cmsEventRegistrations.id, eventId: cmsEventRegistrations.eventId }).from(cmsEventRegistrations)
    .where(eq(cmsEventRegistrations.idempotencyKey, parsed.data.idempotencyKey)).limit(1);
  if (prior[0] && prior[0].eventId !== row.id) return apiError("This registration key was already used.", 409);
  const ipHash = privacyHash("event-registration-ip", clientIp(request));
  const [{ recent }] = await db.select({ recent: count() }).from(cmsEventRegistrations)
    .where(and(eq(cmsEventRegistrations.ipHash, ipHash), gt(cmsEventRegistrations.createdAt, sql`now() - interval '1 hour'`)));
  if (!prior.length && recent >= REGISTRATIONS_PER_HOUR_PER_IP) {
    const response = apiError("Too many registrations from this connection. Please try again later or call us.", 429);
    response.headers.set("Retry-After", "3600");
    return response;
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [registration] = await tx.insert(cmsEventRegistrations).values({
        eventId: row.id, fullName: parsed.data.fullName, email: parsed.data.email, phone: parsed.data.phone, city: parsed.data.city,
        courseInterest: parsed.data.courseInterest, message: parsed.data.message, consent: true, status: "new",
        idempotencyKey: parsed.data.idempotencyKey, ipHash,
      }).onConflictDoNothing({ target: cmsEventRegistrations.idempotencyKey }).returning({ id: cmsEventRegistrations.id });
      const [existingRegistration] = registration ? [] : await tx.select({ id: cmsEventRegistrations.id, eventId: cmsEventRegistrations.eventId })
        .from(cmsEventRegistrations).where(eq(cmsEventRegistrations.idempotencyKey, parsed.data.idempotencyKey)).limit(1);
      if (existingRegistration && existingRegistration.eventId !== row.id) throw new Error("Registration key belongs to another event");
      const registrationId = registration?.id ?? existingRegistration?.id;
      if (!registrationId) throw new Error("Registration could not be saved");
      const details = { city: parsed.data.city, consent: true, eventName: event.title, eventId: row.id, eventRegistrationId: registrationId };
      const notificationStatus = getLeadEmailConfig() ? "pending" : "not_configured";
      const insertedLead = await tx.execute(sql<{ id: string; lead_number: number }>`
        insert into public.leads (lead_type, form_key, source_label, source_page, full_name, email, phone, course, message, details, idempotency_key, ip_hash)
        values ('application', 'event-registration', 'Event registration', ${`/${slug}`}, ${parsed.data.fullName},
          ${parsed.data.email}, ${parsed.data.phone}, ${parsed.data.courseInterest || null}, ${parsed.data.message || null},
          ${JSON.stringify(details)}::jsonb, ${parsed.data.idempotencyKey}, ${ipHash})
        on conflict (idempotency_key) do nothing returning id, lead_number
      `);
      const lead = insertedLead[0] ?? (await tx.execute(sql<{ id: string; lead_number: number; form_key: string }>`
        select id, lead_number, form_key from public.leads where idempotency_key = ${parsed.data.idempotencyKey}
      `))[0];
      if (!lead) throw new Error("Lead could not be saved");
      if ("form_key" in lead && lead.form_key !== "event-registration") throw new Error("Registration key was already used for another enquiry");
      const created = insertedLead.length > 0;
      if (created) await tx.execute(sql`
        insert into public.lead_notifications (lead_id, channel, status)
        values (${lead.id}, 'email', ${notificationStatus}) on conflict (lead_id, channel) do nothing
      `);
      return { id: String(lead.id), leadNumber: Number(lead.lead_number), created };
    });
    if (result.created) after(async () => {
      try { await processLeadNotifications({ leadId: result.id }); }
      catch (error) { console.error("Event lead notification processing failed", error instanceof Error ? error.message : "Unknown error"); }
    });
    return NextResponse.json({ data: { reference: formatLeadReference(result.leadNumber), message: event.registration.successMessage || "Thank you. Our team will contact you with the details." } }, { status: result.created ? 201 : 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Event registration could not be saved", error instanceof Error ? error.message : "Unknown error");
    return apiError("We could not save your registration right now. Please try again.", 503);
  }
}
