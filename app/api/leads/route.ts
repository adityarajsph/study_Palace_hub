import { NextResponse, after } from "next/server";
import { apiError, clientIp, originIsValid, privacyHash } from "@/lib/cms/auth";
import { readJsonBody } from "@/lib/cms/request";
import { formatLeadReference } from "@/lib/leads/forms";
import { leadSubmissionSchema, parseLeadFields } from "@/lib/leads/schema";
import { createLead, leadRateLimited } from "@/lib/leads/store";
import { processLeadNotifications } from "@/lib/leads/notifications";

/**
 * Public lead submission (Contact Us, counselling, Free Counselling applications, Partner and
 * newsletter forms). Same-site requests only; strict server-side validation per form; one lead per
 * idempotency key; per-IP rate limit (hashed IP). The response contains only the lead reference —
 * never personal data. The email notification is queued in the same transaction and sent after the
 * response, so storing the lead never depends on email delivery.
 */
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!originIsValid(request)) return apiError("Invalid request origin", 403);
  const body = await readJsonBody(request, 20_000);
  if (body.ok === false) return apiError(body.status === 413 ? "Your message is too long" : "Invalid submission", body.status);
  const envelope = leadSubmissionSchema.safeParse(body.value);
  if (!envelope.success) return apiError("Invalid submission", 400);
  const fields = parseLeadFields(envelope.data.form, envelope.data.fields);
  if (!fields.ok) return apiError("Please check the highlighted fields.", 400, { fieldErrors: fields.fieldErrors });

  const ipHash = privacyHash("lead-ip", clientIp(request));
  try {
    if (await leadRateLimited(ipHash)) {
      const response = apiError("Too many submissions. Please try again later or call us.", 429);
      response.headers.set("Retry-After", "3600");
      return response;
    }
    const lead = await createLead({
      form: envelope.data.form, idempotencyKey: envelope.data.idempotencyKey, fields: fields.fields,
      formPage: envelope.data.formPage, ctaLabel: envelope.data.ctaLabel || undefined, ctaPage: envelope.data.ctaPage, ipHash,
    });
    if (lead.created) {
      after(async () => {
        try { await processLeadNotifications({ leadId: lead.id }); await processLeadNotifications({ limit: 5 }); }
        catch (error) { console.error("Lead notification processing failed", error instanceof Error ? error.message : "Unknown error"); }
      });
    }
    const response = NextResponse.json({ data: { reference: formatLeadReference(lead.leadNumber) } }, { status: lead.created ? 201 : 200 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("Lead submission failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("We could not send your enquiry right now. Please try again in a moment.", 503);
  }
}
