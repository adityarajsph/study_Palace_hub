// Lead email outbox, PostgreSQL integration test (isolated TEST database + local mock SMTP server;
// no real email is ever sent):
//  - email configuration parsing and "not configured" handling (lead still stored)
//  - delivery: sent only after the mail server accepted it; content, escaping, Message-ID
//  - failure: failed with backoff, not retried before due, then retried successfully
//  - retries exhausted -> dead; admin requeue resets it
//  - concurrency: two processors never send the same notification twice
//  - idempotent lead creation: one lead and one notification per idempotency key
//   npm run test:lead-notifications
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { openTestDatabase, testDatabaseUrl } from "./lib/test-safety.mjs";
import { startMockSmtp } from "./lib/mock-smtp.mjs";

// The library under test reads DATABASE_URL; point it at the validated TEST database only.
process.env.DATABASE_URL = testDatabaseUrl({ ...process.env, DATABASE_URL: undefined });
for (const key of ["LEADS_NOTIFICATION_EMAIL", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM", "SMTP_SECURE"]) delete process.env[key];

const { db, release } = await openTestDatabase();
const { createLead } = await import("@/lib/leads/store");
const { processLeadNotifications, requeueLeadNotification, MAX_ATTEMPTS } = await import("@/lib/leads/notifications");
const { getLeadEmailConfig, buildLeadEmail } = await import("@/lib/leads/email");
const smtp = await startMockSmtp();
const keys: string[] = [];
const results: Array<{ name: string; result: string; error?: string }> = [];
const check = async (name: string, fn: () => Promise<void>) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { const message = error instanceof Error ? error.message.split("\n")[0] : String(error); results.push({ name, result: "FAIL", error: message }); console.log("FAIL", name, "-", message); }
};
const config = { recipients: ["leads@test.invalid"], host: "127.0.0.1", port: smtp.port, secure: false, from: "Study Palace Hub Tests <no-reply@test.invalid>" };
const newLead = async (name = "Test Visitor") => {
  const key = randomUUID(); keys.push(key);
  return createLead({ form: "contact", idempotencyKey: key, ipHash: null, formPage: "/contact-us", ctaLabel: "Register Now", ctaPage: "/",
    fields: { firstName: name, lastName: "Lead", phone: "+91 98765 43210", email: `visitor-${key.slice(0, 8)}@test.invalid`, city: "Delhi", state: "", branch: "", message: "Line one\nLine <two>" } });
};
const notification = async (leadId: string) => (await db`select status, attempts, last_error, sent_at, next_attempt_at, message_id from lead_notifications where lead_id = ${leadId}`)[0];

try {
  await check("configuration: complete settings are required; partial or invalid settings mean not configured", async () => {
    assert.deepEqual(getLeadEmailConfig({ SMTP_HOST: "smtp.test.invalid", SMTP_PORT: "587", SMTP_FROM: "from@test.invalid" })?.recipients, ["admission@studypalacehub.com"]);
    assert.equal(getLeadEmailConfig({}), null);
    assert.equal(getLeadEmailConfig({ LEADS_NOTIFICATION_EMAIL: "leads@test.invalid", SMTP_HOST: "smtp.test.invalid", SMTP_PORT: "587" }), null, "sender required");
    assert.equal(getLeadEmailConfig({ LEADS_NOTIFICATION_EMAIL: "not-an-email", SMTP_HOST: "h", SMTP_PORT: "587", SMTP_FROM: "a@b.co" }), null);
    assert.equal(getLeadEmailConfig({ LEADS_NOTIFICATION_EMAIL: "leads@test.invalid", SMTP_HOST: "h", SMTP_PORT: "99999", SMTP_FROM: "a@b.co" }), null);
    const full = getLeadEmailConfig({ LEADS_NOTIFICATION_EMAIL: "a@test.invalid, b@test.invalid", SMTP_HOST: "smtp.test.invalid", SMTP_PORT: "465", SMTP_FROM: "x@test.invalid", SMTP_USER: "u", SMTP_PASSWORD: "p" });
    assert.deepEqual(full?.recipients, ["a@test.invalid", "b@test.invalid"]);
    assert.equal(full?.secure, true, "port 465 = implicit TLS");
  });

  await check("not configured: the lead is stored and its notification waits as not_configured", async () => {
    const lead = await newLead();
    assert.equal(lead.created, true);
    const row = await notification(lead.id);
    assert.equal(row.status, "not_configured");
    const result = await processLeadNotifications({ leadId: lead.id, config: null });
    assert.equal(result.configured, false);
    assert.equal((await notification(lead.id)).status, "not_configured");
    // Once configured, the waiting notification is delivered.
    smtp.clear();
    const sent = await processLeadNotifications({ leadId: lead.id, config });
    assert.equal(sent.sent, 1);
    assert.equal((await notification(lead.id)).status, "sent");
    assert.equal(smtp.messages.length, 1);
  });

  await check("delivery: marked sent only after the mail server accepted it; content and escaping", async () => {
    smtp.clear(); smtp.setMode("accept");
    const lead = await newLead("<script>alert(1)</script>");
    await db`update lead_notifications set status = 'pending' where lead_id = ${lead.id}`;
    const result = await processLeadNotifications({ leadId: lead.id, config });
    assert.equal(result.sent, 1);
    const row = await notification(lead.id);
    assert.equal(row.status, "sent"); assert.ok(row.sent_at); assert.equal(row.last_error, null);
    assert.equal(smtp.messages.length, 1);
    const message = smtp.messages[0];
    assert.match(message.to.join(","), /leads@test\.invalid/);
    const reference = `SPH-${String(lead.leadNumber).padStart(6, "0")}`;
    assert.ok(message.data.includes(reference), "lead reference in the email");
    const headers = message.data.replace(/\r\n[ \t]+/g, " "); // unfold long header lines
    assert.match(headers, new RegExp(`Message-ID: *<lead-${lead.id}@studypalacehub\\.leads>`, "i"));
    const built = buildLeadEmail({ id: lead.id, leadNumber: lead.leadNumber, leadType: "contact", formLabel: "Contact Us form", fullName: "<script>alert(1)</script> Lead", email: "v@test.invalid", phone: "+91 1", interestedCountry: null, interestedUniversity: null, course: null, message: "a <b>", details: {}, sourceLabel: "Register Now", sourcePage: "/", createdAt: new Date() });
    assert.ok(!built.html.includes("<script>") && built.html.includes("&lt;script&gt;"), "HTML is escaped");
    for (const part of ["Contact enquiry", reference, "Email", "Phone", "Message", "Submitted", "Source"]) assert.ok(built.text.includes(part), `text has ${part}`);
    const eventEmail = buildLeadEmail({ id: lead.id, leadNumber: lead.leadNumber, leadType: "application", formKey: "event-registration", formLabel: "Event registration form", fullName: "Event Visitor", email: "v@test.invalid", phone: "+91 1", interestedCountry: null, interestedUniversity: null, course: "MBBS", message: "", details: { eventName: "QA Seminar", eventId: lead.id, eventRegistrationId: lead.id }, sourceLabel: null, sourcePage: "/collections/events/qa-seminar", createdAt: new Date() });
    assert.equal(eventEmail.subject, `[StudyPalaceHub] New Event Registration ${reference}`);
    for (const part of ["QA Seminar", "Event ID", "Event registration ID", reference]) assert.ok(eventEmail.text.includes(part), `event email has ${part}`);
  });

  await check("failure: recorded with backoff, not retried before due, then retried successfully (one email)", async () => {
    smtp.clear(); smtp.setMode("reject");
    const lead = await newLead();
    await db`update lead_notifications set status = 'pending' where lead_id = ${lead.id}`;
    const first = await processLeadNotifications({ leadId: lead.id, config });
    assert.equal(first.failed, 1);
    let row = await notification(lead.id);
    assert.equal(row.status, "failed"); assert.equal(row.attempts, 1); assert.ok(row.last_error); assert.ok(new Date(row.next_attempt_at) > new Date(), "next attempt scheduled later");
    assert.ok(!String(row.last_error).includes("@"), "no addresses in stored errors");
    smtp.setMode("accept");
    const early = await processLeadNotifications({ leadId: lead.id, config });
    assert.equal(early.claimed, 0, "not retried before it is due");
    await db`update lead_notifications set next_attempt_at = now() where lead_id = ${lead.id}`;
    const retry = await processLeadNotifications({ leadId: lead.id, config });
    assert.equal(retry.sent, 1);
    row = await notification(lead.id);
    assert.equal(row.status, "sent"); assert.equal(row.attempts, 2);
    assert.equal(smtp.messages.length, 1, "exactly one email delivered");
  });

  await check(`retries exhausted after ${MAX_ATTEMPTS} attempts -> dead; admin requeue makes it due again`, async () => {
    smtp.clear(); smtp.setMode("reject");
    const lead = await newLead();
    await db`update lead_notifications set status = 'failed', attempts = ${MAX_ATTEMPTS - 1}, next_attempt_at = now() where lead_id = ${lead.id}`;
    await processLeadNotifications({ leadId: lead.id, config });
    assert.equal((await notification(lead.id)).status, "dead");
    const later = await processLeadNotifications({ leadId: lead.id, config });
    assert.equal(later.claimed, 0, "dead notifications are not retried automatically");
    process.env.LEADS_NOTIFICATION_EMAIL = "leads@test.invalid"; process.env.SMTP_HOST = "127.0.0.1"; process.env.SMTP_PORT = String(smtp.port); process.env.SMTP_FROM = "x@test.invalid";
    try { assert.equal(await requeueLeadNotification(lead.id), true); } finally { for (const key of ["LEADS_NOTIFICATION_EMAIL", "SMTP_HOST", "SMTP_PORT", "SMTP_FROM"]) delete process.env[key]; }
    const row = await notification(lead.id);
    assert.equal(row.status, "pending"); assert.equal(row.attempts, 0);
    smtp.setMode("accept");
    assert.equal((await processLeadNotifications({ leadId: lead.id, config })).sent, 1);
  });

  await check("concurrency: two processors at once deliver the notification exactly once", async () => {
    smtp.clear(); smtp.setMode("accept");
    const lead = await newLead();
    await db`update lead_notifications set status = 'pending' where lead_id = ${lead.id}`;
    const [a, b] = await Promise.all([processLeadNotifications({ leadId: lead.id, config }), processLeadNotifications({ leadId: lead.id, config })]);
    assert.equal(a.sent + b.sent, 1);
    assert.equal(smtp.messages.length, 1);
    assert.equal((await processLeadNotifications({ leadId: lead.id, config })).claimed, 0, "a sent notification is never claimed again");
  });

  await check("idempotent lead creation: the same key returns the same lead with one notification", async () => {
    const key = randomUUID(); keys.push(key);
    const input = { form: "free-counselling" as const, idempotencyKey: key, ipHash: null, formPage: "/universities/kazan-federal-university", fields: { name: "Same Key", phone: "+91 98765 43210", email: "same-key@test.invalid", course: "MBBS in Russia", message: "" } };
    const [x, y] = await Promise.all([createLead(input), createLead(input)]);
    assert.equal(x.id, y.id);
    assert.equal([x.created, y.created].filter(Boolean).length, 1);
    assert.equal((await db`select count(*)::int n from leads where idempotency_key = ${key}`)[0].n, 1);
    assert.equal((await db`select count(*)::int n from lead_notifications n join leads l on l.id = n.lead_id where l.idempotency_key = ${key}`)[0].n, 1);
    const [row] = await db`select interested_university, interested_country, lead_type from leads where idempotency_key = ${key}`;
    assert.equal(row.lead_type, "application");
    assert.ok(row.interested_university, "university recorded from the page");
  });
} finally {
  await db`delete from leads where idempotency_key in ${db(keys)}`;
  const left = keys.length ? (await db`select count(*)::int n from leads where idempotency_key in ${db(keys)}`)[0].n : 0;
  await smtp.close();
  await release();
  const { getDb } = await import("@/drizzle");
  await (getDb() as unknown as { $client: { end: () => Promise<void> } }).$client.end().catch(() => {});
  const passed = results.filter((item) => item.result === "PASS").length;
  await mkdir("work", { recursive: true });
  await writeFile("work/lead-notifications-test-results.json", JSON.stringify({ passed, failed: results.length - passed, results, leadsLeft: left }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, leadsLeft: left }, null, 2));
  if (results.some((item) => item.result === "FAIL") || left) process.exitCode = 1;
}
