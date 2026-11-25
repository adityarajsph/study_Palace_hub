// Lead Management end-to-end on the isolated test server/database (no email is ever sent: the
// test server has no SMTP configuration, so notifications stay "not configured"):
//  - every public form stores a lead in PostgreSQL with the right type, form, page and source:
//    Contact Us (reached from a homepage CTA), homepage Book Free Counselling, country-page Submit
//    Application, university-page application (API), Partner With Us, newsletter (API)
//  - CTA source tracking, server-side validation (no lead stored), duplicate protection
//    (idempotency key + double click), per-IP rate limit, no personal data in browser console
//  - Admin › Lead Management: sidebar item, statistics, search (name/email/reference), filters,
//    pagination, details, status/notes/assignee update (audited without note text), optimistic
//    concurrency (409), email status + "not configured" banner, retry never claims delivery
// Every lead uses an @test.invalid address and is deleted afterwards; temporary admins too.
//   npm run test:leads
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiClient, apiLogin, browserLogin, checker, createTempAdmin, hideDevOverlay, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = [];
const check = checker(results);
const tag = randomUUID().slice(0, 8);
const emailFor = (name) => `${name}-${tag}@test.invalid`;
const adminIds = [];
const consoleLines = [];
let browser;
let eventFixtureId;
let eventRegistrationKey;
let eventRegistrationId;
let eventLeadId;
const leadByEmail = async (email, timeout = 30_000) => {
  const started = Date.now();
  for (;;) {
    const rows = await db`select l.*, n.status as notification_status from leads l left join lead_notifications n on n.lead_id = l.id where l.email = ${email}`;
    if (rows.length || Date.now() - started > timeout) return rows;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
};
const payload = (form, fields, extra = {}) => ({ form, idempotencyKey: randomUUID(), formPage: "/contact-us", fields, ...extra });
// The Contact Us form marks first/last name, phone, email, city and state as required (original markup).
const fillContact = async (form, { first, last = "Visitor", phone = "+91 98765 43210", email, message = "" }) => {
  await form.locator("input[name=firstName]").fill(first);
  await form.locator("input[name=lastName]").fill(last);
  await form.locator("input[name=phone]").fill(phone);
  await form.locator("input[name=email]").fill(email);
  await form.locator("input[name=city]").fill("Delhi");
  await form.locator("input[name=state]").fill("Delhi");
  if (message) await form.locator("textarea[name=message]").fill(message);
};
const contactFields = (email) => ({ firstName: "Api", lastName: "Visitor", phone: "+91 98765 43210", email, city: "", state: "", branch: "", message: "" });

try {
  await assertServerUsesTestDatabase(db, base);
  await check("Event registration atomically creates one canonical registration, dashboard lead and email outbox row", async () => {
    const slug = `lead-test-${tag}`;
    const title = `Lead Integration Test ${tag}`;
    const [event] = await db`
      insert into cms_events (title, slug, status, published, published_version, registration_open)
      values (${title}, ${slug}, 'published', ${JSON.stringify({ title, slug, registrationOpen: true, registration: { heading: "Register", buttonLabel: "Register" } })}::jsonb, 1, true)
      returning id
    `;
    eventFixtureId = event.id;
    eventRegistrationKey = randomUUID();
    const email = emailFor("event");
    const registration = { fullName: "Event Visitor", email, phone: "+91 98765 43210", city: "Delhi", courseInterest: "MBBS", message: "Interested", consent: true, idempotencyKey: eventRegistrationKey };
    const api = await apiClient(base);
    const first = await api.post(`/api/events/${slug}/register`, { data: registration });
    assert.equal(first.status(), 201, await first.text());
    const repeated = await api.post(`/api/events/${slug}/register`, { data: registration });
    assert.equal(repeated.status(), 200, await repeated.text());
    await api.dispose();
    const [canonical] = await db`select id, event_id, full_name, email, status, consent from cms_event_registrations where idempotency_key = ${eventRegistrationKey}`;
    const [lead] = await db`select id, lead_type, form_key, source_page, details from leads where idempotency_key = ${eventRegistrationKey}`;
    assert.ok(canonical, "canonical event registration persisted");
    eventRegistrationId = canonical.id; eventLeadId = lead?.id;
    assert.equal(canonical.event_id, eventFixtureId); assert.equal(canonical.status, "new"); assert.equal(canonical.consent, true);
    assert.ok(lead, "central lead persisted"); assert.equal(lead.lead_type, "application"); assert.equal(lead.form_key, "event-registration");
    // Events are served at their root URL /{slug} since commit 3d1f87c (legacy /collections/events/{slug} redirects there).
    assert.equal(lead.source_page, `/${slug}`);
    assert.equal(lead.details.eventRegistrationId, canonical.id); assert.equal(lead.details.eventId, eventFixtureId); assert.equal(lead.details.eventName, title);
    assert.equal((await db`select count(*)::int n from cms_event_registrations where idempotency_key = ${eventRegistrationKey}`)[0].n, 1);
    assert.equal((await db`select count(*)::int n from leads where idempotency_key = ${eventRegistrationKey}`)[0].n, 1);
    assert.equal((await db`select count(*)::int n from lead_notifications where lead_id = ${lead.id} and channel = 'email'`)[0].n, 1);
    assert.equal((await db`select status from lead_notifications where lead_id = ${lead.id}`)[0].status, "not_configured");
  });
  const [university] = await db`select u.slug, u.name, c.name as country from universities u left join countries c on c.id = u.country_id where u.slug is not null order by u.name limit 1`;
  const [country] = await db`select c.slug, c.name from countries c join cms_pages p on p.country_id = c.id where p.status = 'published' and p.university_id is null order by c.name limit 1`;

  browser = await chromium.launch({ headless: true });
  const visitorContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const visitor = await visitorContext.newPage();
  visitor.on("console", (message) => consoleLines.push(message.text()));
  const open = async (path) => { await visitor.goto(`${base}${path}`, { waitUntil: "load", timeout: 180_000 }); await hideDevOverlay(visitor); await visitor.waitForTimeout(800); };

  await check("Contact Us form reached from a homepage CTA: lead stored with the CTA as its source", async () => {
    await open("/");
    const cta = visitor.locator('main a[href="/contact-us"]').first();
    const label = ((await cta.getAttribute("aria-label")) || (await cta.innerText())).replace(/\s+/g, " ").trim();
    await cta.click();
    await visitor.waitForURL("**/contact-us", { timeout: 120_000 });
    await hideDevOverlay(visitor);
    const form = visitor.locator("form:has(textarea[name=message])").first();
    await fillContact(form, { first: "Contact", email: emailFor("contact"), message: "Please call me about MBBS abroad." });
    await form.locator('button[type="submit"]').click();
    const [lead] = await leadByEmail(emailFor("contact"));
    assert.ok(lead, "lead stored");
    assert.equal(lead.lead_type, "contact"); assert.equal(lead.form_key, "contact");
    assert.equal(lead.full_name, "Contact Visitor");
    assert.equal(lead.source_label, label, "CTA label recorded");
    assert.equal(lead.source_page, "/", "CTA page recorded");
    assert.equal(lead.details.formPage, "/contact-us");
    assert.equal(lead.notification_status, "not_configured", "email waits for configuration, never reported as sent");
    assert.equal(lead.status, "new");
  });

  await check("homepage Book Free Counselling form stores a counselling request and shows its reference", async () => {
    await open("/");
    const form = visitor.locator('form:has(input[placeholder="City*"])').first();
    await form.scrollIntoViewIfNeeded();
    await form.locator("input[name=firstName]").fill("Counselling");
    await form.locator("input[name=lastName]").fill("Visitor");
    await form.locator("input[name=phone]").fill("+91 91234 56789");
    await form.locator("input[name=email]").fill(emailFor("counselling"));
    await form.locator("input[name=city]").fill("Delhi");
    await form.locator("input[name=state]").fill("Delhi");
    await form.locator('button[type="submit"]').click();
    const [lead] = await leadByEmail(emailFor("counselling"));
    assert.ok(lead, "lead stored");
    assert.equal(lead.lead_type, "counselling");
    assert.equal(lead.source_page, "/");
    assert.equal(lead.details.city, "Delhi");
    const reference = `SPH-${String(lead.lead_number).padStart(6, "0")}`;
    await visitor.getByText(reference).waitFor({ timeout: 15_000 });
  });

  await check("country page Submit Application (Free Counselling) stores an application with the country", async () => {
    assert.ok(country, "a published country page exists in the test database");
    await open(`/countries/${country.slug}`);
    const form = visitor.locator('form:has(input[placeholder="e.g. Rahul Sharma"])').first();
    await form.scrollIntoViewIfNeeded();
    await form.locator('input[placeholder="e.g. Rahul Sharma"]').fill("Application Visitor");
    await form.locator('input[placeholder="+91 98765 43210"]').fill("+91 99887 76655");
    await form.locator('input[placeholder="rahul@example.com"]').fill(emailFor("application"));
    await form.locator('button[type="submit"]').click();
    const [lead] = await leadByEmail(emailFor("application"));
    assert.ok(lead, "lead stored");
    assert.equal(lead.lead_type, "application"); assert.equal(lead.form_key, "free-counselling");
    assert.equal(lead.source_page, `/countries/${country.slug}`);
    assert.equal(lead.interested_country, country.name);
  });

  await check("university page application (API, as the page submits it) records the university and its country", async () => {
    assert.ok(university, "a university exists in the test database");
    const api = await apiClient(base);
    const response = await api.post("/api/leads", { data: payload("free-counselling", { name: "University Visitor", phone: "+91 98765 43210", email: emailFor("university"), course: "", message: "" }, { formPage: `/universities/${university.slug}`, ctaLabel: "Apply Now", ctaPage: `/universities/${university.slug}` }) });
    assert.equal(response.status(), 201, await response.text());
    const body = await response.json();
    assert.match(body.data.reference, /^SPH-\d{6}$/);
    assert.deepEqual(Object.keys(body.data), ["reference"], "response carries no personal data");
    const [lead] = await leadByEmail(emailFor("university"));
    assert.equal(lead.interested_university, university.name);
    if (university.country) assert.equal(lead.interested_country, university.country);
    assert.equal(lead.source_label, "Apply Now");
    await api.dispose();
  });

  await check("Partner With Us form stores a partnership enquiry with the organisation", async () => {
    await open("/about-us/partner-with-us");
    // The section renders a desktop and a mobile layout; use the visible one.
    const form = visitor.locator("form:has(input[type=tel])").filter({ visible: true }).first();
    await form.scrollIntoViewIfNeeded();
    await form.getByPlaceholder("First Name*").fill("Partner");
    await form.getByPlaceholder("Last Name*").fill("Visitor");
    await form.locator('input[type="tel"]').fill("+91 90000 11111");
    await form.locator('input[type="email"]').fill(emailFor("partner"));
    await form.getByPlaceholder("Organization Name").fill("Test Organisation");
    await form.getByPlaceholder("City*").fill("Pune");
    await form.getByPlaceholder("State*").fill("Maharashtra");
    await form.locator('button[type="submit"]').click();
    const [lead] = await leadByEmail(emailFor("partner"));
    assert.ok(lead, "lead stored");
    assert.equal(lead.lead_type, "partnership");
    assert.equal(lead.details.organization, "Test Organisation");
  });

  await check("newsletter sign-up (API): requires consent, stores a newsletter lead", async () => {
    const api = await apiClient(base);
    const refused = await api.post("/api/leads", { data: payload("newsletter", { email: emailFor("newsletter"), consent: false }, { formPage: "/collections/blog" }) });
    assert.equal(refused.status(), 400);
    assert.ok((await refused.json()).error.fieldErrors.consent, "consent field error");
    const ok = await api.post("/api/leads", { data: payload("newsletter", { email: emailFor("newsletter"), consent: true }, { formPage: "/collections/blog" }) });
    assert.equal(ok.status(), 201);
    const [lead] = await leadByEmail(emailFor("newsletter"));
    assert.equal(lead.lead_type, "newsletter");
    await api.dispose();
  });

  await check("validation: invalid input is refused with field messages, nothing is stored, values are not echoed", async () => {
    const api = await apiClient(base);
    const bad = await api.post("/api/leads", { data: payload("contact", { ...contactFields("not-an-email"), phone: "abc", firstName: "" }) });
    assert.equal(bad.status(), 400);
    const body = await bad.json();
    assert.ok(body.error.fieldErrors.email && body.error.fieldErrors.phone && body.error.fieldErrors.firstName);
    assert.ok(!JSON.stringify(body).includes("not-an-email"), "submitted values are not echoed");
    assert.equal((await api.post("/api/leads", { data: payload("contact", { ...contactFields(emailFor("x")), extra: "field" }) })).status(), 400, "unknown fields refused");
    assert.equal((await api.post("/api/leads", { data: payload("contact", contactFields(emailFor("x")), { formPage: "https://evil.example/" }) })).status(), 400, "page must be a site path");
    assert.equal((await api.post("/api/leads", { data: { ...payload("contact", contactFields(emailFor("x"))), idempotencyKey: "nope" } })).status(), 400);
    assert.equal((await leadByEmail(emailFor("x"), 0)).length, 0);
    // Browser: the HTML5 + server checks keep an invalid phone out.
    await open("/contact-us");
    const form = visitor.locator("form:has(textarea[name=message])").first();
    await fillContact(form, { first: "Invalid", phone: "12", email: emailFor("invalid") });
    await form.locator('button[type="submit"]').click();
    await form.getByRole("alert").waitFor({ timeout: 15_000 });
    assert.equal((await leadByEmail(emailFor("invalid"), 1_500)).length, 0, "nothing stored");
    await api.dispose();
  });

  await check("duplicates: the same submission (idempotency key) is stored once; a double click stores one lead", async () => {
    const api = await apiClient(base);
    const data = payload("contact", contactFields(emailFor("duplicate")));
    const [first, second] = await Promise.all([api.post("/api/leads", { data }), api.post("/api/leads", { data })]);
    assert.deepEqual([first.status(), second.status()].sort(), [200, 201]);
    assert.equal((await first.json()).data.reference, (await second.json()).data.reference);
    assert.equal((await leadByEmail(emailFor("duplicate"))).length, 1);
    await open("/contact-us");
    const form = visitor.locator("form:has(textarea[name=message])").first();
    await fillContact(form, { first: "Double", email: emailFor("double") });
    await form.locator('button[type="submit"]').dblclick();
    await leadByEmail(emailFor("double"));
    await visitor.waitForTimeout(1_500);
    assert.equal((await leadByEmail(emailFor("double"))).length, 1);
    const notifications = await db`select count(*)::int n from lead_notifications n join leads l on l.id = n.lead_id where l.email = ${emailFor("double")}`;
    assert.equal(notifications[0].n, 1, "one notification queued");
    await api.dispose();
  });

  await check("rate limit: more than 20 leads per hour from one IP are refused (429 + Retry-After); other IPs are unaffected", async () => {
    const address = `203.0.113.${Math.floor(Math.random() * 250) + 1}`;
    const api = await apiClient(base, { "x-forwarded-for": address });
    const statuses = [];
    for (let index = 0; index < 21; index += 1) {
      const response = await api.post("/api/leads", { data: payload("newsletter", { email: emailFor(`rate${index}`), consent: true }) });
      statuses.push(response.status());
      if (response.status() === 429) assert.ok(Number(response.headers()["retry-after"]) > 0);
    }
    assert.equal(statuses.filter((status) => status === 201).length, 20);
    assert.equal(statuses[20], 429);
    const other = await apiClient(base, { "x-forwarded-for": `203.0.113.${(Number(address.split(".")[3]) % 250) + 2}` });
    assert.equal((await other.post("/api/leads", { data: payload("newsletter", { email: emailFor("other-ip"), consent: true }) })).status(), 201);
    await api.dispose(); await other.dispose();
  });

  await check("no personal lead data in the browser console", async () => {
    const leaked = consoleLines.filter((line) => line.includes(tag) || /98765 43210|91234 56789/.test(line));
    assert.deepEqual(leaked, []);
  });

  // ---------------------------------------------------------------- admin dashboard
  const admin = await createTempAdmin(db, { role: "content_admin" }); adminIds.push(admin.id);
  const assignee = await createTempAdmin(db, { role: "lead_manager" }); adminIds.push(assignee.id);
  await check("Event and lead follow-up synchronize only equivalent new/contacted statuses", async () => {
    assert.ok(eventRegistrationId && eventLeadId, "Event integration fixture exists");
    const api = await apiLogin(base, admin);
    assert.equal((await api.patch(`/api/admin/events/registrations/${eventRegistrationId}`, { data: { status: "contacted" } })).status(), 200);
    assert.equal((await db`select status from leads where id = ${eventLeadId}`)[0].status, "contacted");
    let detail = await (await api.get(`/api/admin/leads/${eventLeadId}`)).json();
    assert.equal((await api.patch(`/api/admin/leads/${eventLeadId}`, { data: { status: "new", expectedUpdatedAt: detail.data.updatedAt } })).status(), 200);
    assert.equal((await db`select status from cms_event_registrations where id = ${eventRegistrationId}`)[0].status, "new");
    assert.equal((await api.patch(`/api/admin/events/registrations/${eventRegistrationId}`, { data: { status: "confirmed" } })).status(), 200);
    detail = await (await api.get(`/api/admin/leads/${eventLeadId}`)).json();
    assert.equal((await api.patch(`/api/admin/leads/${eventLeadId}`, { data: { status: "contacted", expectedUpdatedAt: detail.data.updatedAt } })).status(), 200);
    assert.equal((await db`select status from cms_event_registrations where id = ${eventRegistrationId}`)[0].status, "confirmed", "Event-specific confirmed state is preserved");
    await api.dispose();
  });
  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await adminContext.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  await browserLogin(page, base, admin);
  const gotoAdmin = async (path) => { await page.goto(`${base}${path}`, { waitUntil: "load", timeout: 180_000 }); await hideDevOverlay(page); };
  const stat = async (key) => Number((await page.locator(`[data-lead-stat="${key}"] p`).nth(1).innerText()).replace(/\D/g, ""));
  const listItems = page.locator("[data-lead-id]");
  const details = page.getByRole("complementary", { name: "Lead details" }).or(page.locator('[aria-label="Lead details"]'));

  await check("dashboard: Lead management › Leads in the sidebar; statistics match the database; email-not-configured banner", async () => {
    await gotoAdmin("/admin/dashboard");
    const link = page.locator("#admin-sidebar").getByRole("link", { name: "Lead Management", exact: true });
    await link.waitFor({ timeout: 60_000 });
    await link.click();
    await page.waitForURL("**/admin/dashboard/leads");
    await page.locator("[data-lead-stat=total]").waitFor({ timeout: 60_000 });
    await listItems.first().waitFor({ timeout: 60_000 });
    const [counts] = await db`select count(*)::int total, count(*) filter (where status = 'new')::int new, count(*) filter (where lead_type = 'contact')::int contact, count(*) filter (where lead_type = 'application')::int application, count(*) filter (where lead_type = 'counselling')::int counselling from leads`;
    for (const key of ["total", "new", "contact", "application", "counselling"]) assert.equal(await stat(key), counts[key], `${key} statistic`);
    await page.getByTestId("email-not-configured").waitFor();
  });

  await check("dashboard: search by email, name and reference; filters by type and status; pagination", async () => {
    const search = page.getByPlaceholder("Name, email, phone, university, reference…");
    await search.fill(emailFor("partner"));
    await page.waitForFunction(() => document.querySelectorAll("[data-lead-id]").length === 1, null, { timeout: 15_000 });
    const [partner] = await leadByEmail(emailFor("partner"));
    assert.equal(await listItems.first().getAttribute("data-lead-id"), partner.id);
    await search.fill(`SPH-${String(partner.lead_number).padStart(6, "0")}`);
    await page.waitForFunction((id) => { const items = document.querySelectorAll("[data-lead-id]"); return items.length === 1 && items[0].getAttribute("data-lead-id") === id; }, partner.id, { timeout: 15_000 });
    await search.fill("Application Visitor");
    // The search is debounced: wait until the list shows only matching leads.
    await page.waitForFunction(() => { const items = [...document.querySelectorAll("[data-lead-id]")]; return items.length >= 1 && items.every((item) => item.textContent.includes("Application Visitor")); }, null, { timeout: 15_000 });
    await search.fill("");
    // Enough newsletter leads for a second page.
    const api = await apiClient(base);
    for (let index = 0; index < 10; index += 1) assert.equal((await api.post("/api/leads", { data: payload("newsletter", { email: emailFor(`page${index}`), consent: true }) })).status(), 201);
    await api.dispose();
    const filters = page.locator('[aria-label="Lead filters"]');
    await filters.locator("label", { hasText: /^Type/ }).locator("select").selectOption("newsletter");
    await page.waitForTimeout(1_200);
    const newsletterCount = (await db`select count(*)::int n from leads where lead_type = 'newsletter'`)[0].n;
    assert.ok(newsletterCount > 25, "enough newsletter leads to paginate");
    assert.equal(await listItems.count(), 25, "25 per page");
    await page.getByRole("button", { name: "Next page" }).click();
    await page.waitForFunction((expected) => document.querySelectorAll("[data-lead-id]").length === expected, Math.min(25, newsletterCount - 25), { timeout: 15_000 });
    await page.getByRole("button", { name: "Previous page" }).click();
    await page.waitForFunction(() => document.querySelectorAll("[data-lead-id]").length === 25, null, { timeout: 15_000 });
    await filters.locator("label", { hasText: /^Type/ }).locator("select").selectOption("");
    await filters.locator("label", { hasText: /^Status/ }).locator("select").selectOption("converted");
    await page.waitForTimeout(1_200);
    const converted = (await db`select count(*)::int n from leads where status = 'converted'`)[0].n;
    assert.equal(await listItems.count(), Math.min(25, converted));
    await filters.locator("label", { hasText: /^Status/ }).locator("select").selectOption("");
  });

  await check("dashboard: lead details; status, notes and assignee saved, audited without the note text", async () => {
    const [lead] = await leadByEmail(emailFor("contact"));
    await gotoAdmin(`/admin/dashboard/leads?lead=${lead.id}`);
    await details.getByText(emailFor("contact")).first().waitFor({ timeout: 60_000 });
    assert.match(await details.innerText(), /Contact Visitor/);
    assert.match(await details.innerText(), /SPH-\d{6}/);
    assert.match(await page.getByTestId("lead-notification-status").innerText(), /not configured/i);
    await details.locator("label", { hasText: "Status" }).locator("select").selectOption("in_progress");
    await details.locator("label", { hasText: "Admin notes" }).locator("textarea").fill(`Private note ${tag}`);
    await details.locator("label", { hasText: "Assigned to" }).locator("select").selectOption(assignee.id);
    await details.getByRole("button", { name: "Save changes" }).click();
    await page.waitForFunction(async () => true);
    const started = Date.now();
    let row;
    do { [row] = await db`select status, admin_notes, assigned_to from leads where id = ${lead.id}`; if (row.status === "in_progress") break; await new Promise((resolve) => setTimeout(resolve, 300)); } while (Date.now() - started < 15_000);
    assert.equal(row.status, "in_progress"); assert.equal(row.admin_notes, `Private note ${tag}`); assert.equal(row.assigned_to, assignee.id);
    const audits = await db`select new_values::text as v from cms_audit_logs where action = 'lead.updated' and entity_id = ${lead.id}`;
    assert.ok(audits.length >= 1, "update audited");
    assert.ok(audits.every((audit) => !audit.v.includes(tag)), "note text is not copied into the audit log");
  });

  await check("dashboard: stale edits are refused (409) instead of overwriting newer changes", async () => {
    const [lead] = await leadByEmail(emailFor("counselling"));
    const api = await apiLogin(base, admin);
    const detail = await (await api.get(`/api/admin/leads/${lead.id}`)).json();
    const first = await api.patch(`/api/admin/leads/${lead.id}`, { data: { status: "contacted", expectedUpdatedAt: detail.data.updatedAt } });
    assert.equal(first.status(), 200);
    const stale = await api.patch(`/api/admin/leads/${lead.id}`, { data: { status: "closed", expectedUpdatedAt: detail.data.updatedAt } });
    assert.equal(stale.status(), 409);
    assert.equal((await db`select status from leads where id = ${lead.id}`)[0].status, "contacted");
    await api.dispose();
  });

  await check("retry email without configuration never reports delivery; a lead is never deleted from the dashboard", async () => {
    const [lead] = await leadByEmail(emailFor("partner"));
    const api = await apiLogin(base, admin);
    const response = await api.post(`/api/admin/leads/${lead.id}/notify`);
    assert.ok([200, 409, 503].includes(response.status()), `retry status ${response.status()}`);
    const [notification] = await db`select status, sent_at from lead_notifications where lead_id = ${lead.id}`;
    assert.notEqual(notification.status, "sent"); assert.equal(notification.sent_at, null);
    assert.equal((await api.delete(`/api/admin/leads/${lead.id}`)).status() >= 400, true, "no delete endpoint");
    assert.equal((await db`select count(*)::int n from leads where id = ${lead.id}`)[0].n, 1);
    await api.dispose();
  });
} finally {
  if (browser) await browser.close();
  await db`delete from leads where email like ${`%-${tag}@test.invalid`}`;
  if (eventRegistrationKey) await db`delete from cms_event_registrations where idempotency_key = ${eventRegistrationKey}`;
  if (eventFixtureId) await db`delete from cms_events where id = ${eventFixtureId}`;
  await removeTempAdmins(db, adminIds);
  const [{ n: left }] = await db`select count(*)::int n from leads where email like ${`%-${tag}@test.invalid`}`;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  await mkdir("work", { recursive: true });
  await writeFile("work/leads-test-results.json", JSON.stringify({ passed, failed: results.length - passed, results, leadsLeft: left }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, leadsLeft: left }, null, 2));
  if (results.some((item) => item.result === "FAIL") || left) process.exitCode = 1;
}
