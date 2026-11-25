/**
 * Lead notification email over SMTP (server only). Configured exclusively through server-side
 * environment variables — never NEXT_PUBLIC_* and never hardcoded:
 *
 *   LEADS_NOTIFICATION_EMAIL   recipient (one address, or several separated by commas)
 *   SMTP_HOST, SMTP_PORT       mail server (port 465 = implicit TLS, otherwise STARTTLS when offered)
 *   SMTP_USER, SMTP_PASSWORD   credentials (optional for servers that do not require auth)
 *   SMTP_FROM                  sender address, e.g. "Study Palace Hub <no-reply@your-domain>"
 *   SMTP_SECURE                optional "true"/"false" override of implicit TLS
 *
 * When the recipient, host, port or sender is missing, email is "not configured": leads are still
 * stored and their notification waits until the configuration exists.
 */
import nodemailer from "nodemailer";
import { LEAD_TYPE_LABELS, formatLeadReference, type LeadType } from "@/lib/leads/forms";

export type LeadEmailConfig = { recipients: string[]; host: string; port: number; secure: boolean; user?: string; password?: string; from: string };

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const DEFAULT_NOTIFICATION_EMAIL = "admission@studypalacehub.com";

export function getLeadEmailConfig(env: Record<string, string | undefined> = process.env): LeadEmailConfig | null {
  const recipients = (env.LEADS_NOTIFICATION_EMAIL?.trim() || DEFAULT_NOTIFICATION_EMAIL).split(",").map((item) => item.trim()).filter(Boolean);
  const host = (env.SMTP_HOST ?? "").trim();
  const port = Number(env.SMTP_PORT ?? "");
  const from = (env.SMTP_FROM ?? "").trim();
  if (!recipients.length || recipients.some((item) => !EMAIL.test(item)) || !host || !Number.isInteger(port) || port < 1 || port > 65535 || !from) return null;
  const secure = env.SMTP_SECURE ? env.SMTP_SECURE === "true" : port === 465;
  const user = env.SMTP_USER?.trim() || undefined;
  const password = env.SMTP_PASSWORD || undefined;
  return { recipients, host, port, secure, user, password, from };
}

export type LeadForEmail = {
  id: string; leadNumber: number; leadType: LeadType; formLabel: string;
  formKey?: string;
  fullName: string | null; email: string | null; phone: string | null;
  interestedCountry: string | null; interestedUniversity: string | null; course: string | null;
  message: string | null; details: Record<string, string | boolean>;
  sourceLabel: string | null; sourcePage: string | null; createdAt: Date;
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));
const DETAIL_LABELS: Record<string, string> = { city: "City", state: "State", branch: "Branch", organization: "Organisation", country: "Organisation country", formPage: "Form page", consent: "Consent", eventName: "Event", eventId: "Event ID", eventRegistrationId: "Event registration ID" };

export function buildLeadEmail(lead: LeadForEmail) {
  const reference = formatLeadReference(lead.leadNumber);
  const type = LEAD_TYPE_LABELS[lead.leadType];
  const rows: Array<[string, string]> = [
    ["Enquiry type", type],
    ["Lead ID", reference],
    ["Name", lead.fullName ?? ""],
    ["Email", lead.email ?? ""],
    ["Phone", lead.phone ?? ""],
    ["Interested country", lead.interestedCountry ?? ""],
    ["Interested university", lead.interestedUniversity ?? ""],
    ["Course", lead.course ?? ""],
    ...Object.entries(lead.details).filter(([, value]) => value !== "" && value !== false).map(([key, value]) => [DETAIL_LABELS[key] ?? key, String(value)] as [string, string]),
    ["Message", lead.message ?? ""],
    ["Submitted", lead.createdAt.toISOString().replace("T", " ").slice(0, 16) + " UTC"],
    ["Source", [lead.formLabel, lead.sourceLabel ? `via “${lead.sourceLabel}”` : "", lead.sourcePage ? `on ${lead.sourcePage}` : ""].filter(Boolean).join(" ")],
  ].filter(([, value]) => value !== "") as Array<[string, string]>;
  const subject = lead.formKey === "event-registration"
    ? `[StudyPalaceHub] New Event Registration ${reference}`
    : `[StudyPalaceHub] New ${type} ${reference}`;
  const text = [`${type} — ${reference}`, "", ...rows.map(([label, value]) => `${label}: ${value}`), "", "Open Lead Management in the Study Palace Hub admin to follow up."].join("\n");
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#0f172a">
<h2 style="margin:0 0 12px;color:#047857">${escapeHtml(type)} — ${escapeHtml(reference)}</h2>
<table cellpadding="6" style="border-collapse:collapse;font-size:14px">${rows.map(([label, value]) => `<tr><td style="color:#64748b;vertical-align:top;white-space:nowrap">${escapeHtml(label)}</td><td style="white-space:pre-wrap">${escapeHtml(value)}</td></tr>`).join("")}</table>
<p style="font-size:13px;color:#64748b">Open Lead Management in the Study Palace Hub admin to follow up.</p>
</body></html>`;
  return { subject, text, html, reference };
}

/** Sends one lead notification. Resolves only when the SMTP server accepted every recipient. */
export async function sendLeadEmail(config: LeadEmailConfig, lead: LeadForEmail): Promise<{ messageId: string }> {
  const transport = nodemailer.createTransport({
    host: config.host, port: config.port, secure: config.secure,
    auth: config.user ? { user: config.user, pass: config.password ?? "" } : undefined,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
  });
  try {
    const { subject, text, html } = buildLeadEmail(lead);
    const info = await transport.sendMail({
      from: config.from, to: config.recipients, subject, text, html,
      // Stable id per lead: a re-send after an interrupted attempt carries the same Message-ID.
      messageId: `<lead-${lead.id}@studypalacehub.leads>`,
      replyTo: lead.email && !/[\r\n]/.test(lead.email) ? lead.email : undefined,
    });
    const rejected = Array.isArray(info.rejected) ? info.rejected.length : 0;
    const accepted = Array.isArray(info.accepted) ? info.accepted.length : 0;
    if (rejected > 0 || accepted === 0) throw new Error(`Mail server rejected ${rejected || "all"} recipient(s)`);
    return { messageId: String(info.messageId ?? "").slice(0, 300) };
  } finally {
    transport.close();
  }
}
