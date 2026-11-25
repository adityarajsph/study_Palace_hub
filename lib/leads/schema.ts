/**
 * Server-side validation of lead submissions (pure). Each form has a strict schema matching the
 * fields it actually collects; unknown fields are rejected, so nothing is silently dropped or
 * invented. Text is trimmed, control characters are removed and lengths are bounded.
 */
import { z } from "zod";
import { LEAD_FORMS, type LeadFormKey } from "@/lib/leads/forms";

// This module also runs in the browser, where the CSP forbids eval: skip Zod's `Function("")` probe (and the CSP
// violation report it causes) and use its non-compiled parser. Same validation results; Zod's global setting.
z.config({ jitless: true });

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const clean = (max: number) => z.string().max(max * 2).transform((value) => value.replace(CONTROL, "").trim()).pipe(z.string().max(max));
const optional = (max: number) => clean(max).optional().default("");
const required = (max: number, message: string) => clean(max).pipe(z.string().min(1, message));
const name = (message: string) => required(80, message);
const email = clean(254).pipe(z.email("Enter a valid email address"));
const phone = clean(30).pipe(z.string().regex(/^\+?[0-9][0-9 ()-]{6,24}$/, "Enter a valid phone number"));
const message = optional(2000);

export const LEAD_FORM_SCHEMAS = {
  contact: z.object({
    firstName: name("Enter your first name"), lastName: optional(80), phone, email,
    city: optional(80), state: optional(80), branch: optional(80), message,
  }).strict(),
  counselling: z.object({
    firstName: name("Enter your first name"), lastName: optional(80), phone, email,
    city: optional(80), state: optional(80), branch: optional(80), message,
  }).strict(),
  "free-counselling": z.object({
    name: name("Enter your full name"), phone, email, course: optional(150), message,
  }).strict(),
  "event-registration": z.object({
    name: name("Enter your full name"), phone, email, city: optional(120), course: optional(150), message,
    consent: z.literal(true, { error: "Please accept the privacy consent" }),
    eventName: required(200, "Event is required"), eventId: z.uuid(), eventRegistrationId: z.uuid(),
  }).strict(),
  partner: z.object({
    firstName: name("Enter your first name"), lastName: optional(80), phone, email,
    organization: optional(150), country: optional(80), city: optional(80), state: optional(80), message,
  }).strict(),
  newsletter: z.object({
    email,
    consent: z.literal(true, { error: "Please agree to receive the newsletter" }),
  }).strict(),
} satisfies Record<LeadFormKey, z.ZodTypeAny>;

const formKeys = Object.keys(LEAD_FORMS) as [LeadFormKey, ...LeadFormKey[]];

/** A site path (no scheme, no protocol-relative URL, no backslashes), e.g. "/universities/kazan?x=1". */
const sitePath = clean(500).pipe(z.string().regex(/^\/(?!\/)[^\s\\]*$/, "Invalid page"));

export const leadSubmissionSchema = z.object({
  form: z.enum(formKeys),
  /** One per form fill (generated in the browser): repeated submissions return the same lead. */
  idempotencyKey: z.uuid(),
  /** Page the form was submitted on. */
  formPage: sitePath,
  /** The call-to-action that led the visitor to the form, when known (label + page). */
  ctaLabel: optional(120),
  ctaPage: sitePath.optional(),
  fields: z.record(z.string(), z.unknown()),
}).strict();

export type LeadSubmission = z.infer<typeof leadSubmissionSchema>;

/** Validates the fields of one form; returns field-level messages (never echoing the values). */
export function parseLeadFields(form: LeadFormKey, fields: unknown) {
  const result = LEAD_FORM_SCHEMAS[form].safeParse(fields);
  if (result.success) return { ok: true as const, fields: result.data as Record<string, string | boolean> };
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length ? String(issue.path[0]) : "form";
    fieldErrors[key] ??= issue.code === "unrecognized_keys" ? "Unexpected field" : issue.message;
  }
  return { ok: false as const, fieldErrors };
}
