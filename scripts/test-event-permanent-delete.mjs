// Isolated Event permanent-deletion regression (DELETE /api/admin/events/{id} + the Events listing dialog).
// Requires the dedicated *_test DB and CMS_TEST_URL. Every Event, registration, media and redirect fixture is
// synthetic, created by this run and removed by it; the shared universities table is read and checked, never changed.
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { openTestDatabase, testServerUrl, assertServerUsesTestDatabase } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const results = [];
const blocked = [];
const created = { admins: [], events: [], media: [], redirects: [], roles: [], categories: [], albums: [], leadKeys: [] };
let browser;
let triggerCreated = false;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) {
    if (error?.blocked) { blocked.push(name); results.push({ name, result: "BLOCKED", error: error.message }); console.log("BLOCKED", name, "-", error.message); return; }
    results.push({ name, result: "FAIL", error: error instanceof Error ? error.message.split("\n")[0] : String(error) });
    console.error("FAIL", name, results.at(-1).error);
  }
};
const makeAdmin = async (permissionRole) => {
  const id = randomUUID();
  const password = randomBytes(24).toString("hex");
  const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${id}, ${`${id}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id, role_id) select ${id}, id from admin_roles where name = ${permissionRole}`;
  created.admins.push(id);
  return { id, email: `${id}@test.invalid`, password };
};
const signIn = async (context, account) => {
  const page = await context.newPage();
  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL(/\/admin\/dashboard/);
  return page;
};
const dbEvent = async (id) => (await db`select id, status, title, slug, updated_at from cms_events where id = ${id}`)[0] ?? null;
const registrationCount = async (id) => (await db`select count(*)::int n from cms_event_registrations where event_id = ${id}`)[0].n;
const auditRows = async (id) => db`select action, old_values from cms_audit_logs where entity_id = ${id} and action = 'event.permanently_deleted'`;
const eventBody = (title, slug, extra = {}) => ({
  title, slug, startAt: "2027-06-15T10:00", endAt: "2027-06-15T12:00", timezone: "Asia/Kolkata", city: "Test City",
  featuredImage: "", featuredImageAlt: "", components: [], ...extra,
});
const api = (context, method, path, data, headers = {}) => context.request.fetch(`${base}${path}`, { method, data, headers: { origin: base, ...headers } });
const createEvent = async (context, label, extra = {}) => {
  const slug = `pd-${run}-${label}`;
  const res = await api(context, "POST", "/api/admin/events", eventBody(`PD ${run} ${label}`, slug, extra));
  const body = await res.json();
  assert.equal(res.status(), 200, `create ${label}: ${JSON.stringify(body).slice(0, 200)}`);
  created.events.push(body.data.id);
  return { id: body.data.id, slug, draftVersion: body.data.draftVersion, title: `PD ${run} ${label}` };
};

try {
  await assertServerUsesTestDatabase(db, base);
  const admin = await makeAdmin("content_admin");
  const viewer = await makeAdmin("blog_writer");
  browser = await chromium.launch({ headless: true });
  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const adminPage = await signIn(adminContext, admin);
  const viewerContext = await browser.newContext();
  await signIn(viewerContext, viewer);
  const anonymous = await browser.newContext();

  // ── Fixtures ────────────────────────────────────────────────────────────────────────────────────
  const draft = await createEvent(adminContext, "draft");
  const archived = await createEvent(adminContext, "archived");
  await api(adminContext, "POST", `/api/admin/events/${archived.id}/archive`, undefined, { "Content-Type": "application/json" });
  const published = await createEvent(adminContext, "published");
  const pub = await api(adminContext, "POST", `/api/admin/events/${published.id}/publish`, { expectedVersion: published.draftVersion }, { "Content-Type": "application/json" });
  assert.equal(pub.status(), 200, "fixture publish");
  const withRegs = await createEvent(adminContext, "regs");
  await db`insert into cms_event_registrations (event_id, full_name, email, phone, idempotency_key) values (${withRegs.id}, 'Synthetic Student', ${`synthetic-${run}@test.invalid`}, '0000000000', ${randomUUID()})`;
  const [university] = await db`select id from universities limit 1`;
  const mediaUrl = `/uploads/pd-${run}-synthetic.webp`;
  const [media] = await db`insert into cms_media (file_name, file_url, mime_type, file_size) values (${`pd-${run}.webp`}, ${mediaUrl}, 'image/webp', 1024) returning id`;
  created.media.push(media.id);
  const withLinks = await createEvent(adminContext, "links", { featuredImage: mediaUrl, universityIds: university ? [university.id] : [], components: [] });
  const redirectPath = `/collections/events/${withLinks.slug}`;
  await db`insert into cms_page_redirects (old_path, new_path) values (${`/collections/events/pd-${run}-old-links`}, ${redirectPath})`;
  created.redirects.push(`/collections/events/pd-${run}-old-links`);

  // ── Authorization and request checks ───────────────────────────────────────────────────────────
  await check("17/16. nonexistent and malformed event IDs answer 404 with the standard message", async () => {
    const missing = await api(adminContext, "DELETE", `/api/admin/events/${randomUUID()}`);
    assert.equal(missing.status(), 404);
    assert.equal((await missing.json()).error.message, "This event no longer exists.");
    const malformed = await api(adminContext, "DELETE", "/api/admin/events/not-a-uuid");
    assert.equal(malformed.status(), 404);
  });
  await check("13. anonymous deletion is refused and nothing changes", async () => {
    const res = await api(anonymous, "DELETE", `/api/admin/events/${draft.id}`);
    assert.equal(res.status(), 401);
    assert.ok(await dbEvent(draft.id), "draft still exists");
  });
  await check("14. an admin without Event permissions is refused (403) and nothing changes", async () => {
    const res = await api(viewerContext, "DELETE", `/api/admin/events/${draft.id}`);
    assert.equal(res.status(), 403);
    assert.ok(await dbEvent(draft.id), "draft still exists");
  });
  await check("15. a request from a foreign origin is refused (403) and nothing changes", async () => {
    const res = await adminContext.request.fetch(`${base}/api/admin/events/${draft.id}`, { method: "DELETE", headers: { origin: "https://evil.example" } });
    assert.equal(res.status(), 403);
    assert.equal((await res.json()).error.message, "Invalid request origin");
    assert.ok(await dbEvent(draft.id), "draft still exists");
  });

  // ── Eligibility ────────────────────────────────────────────────────────────────────────────────
  await check("2. a published event is deleted directly (no unpublish or archive first); its 3 registrations go with it and another event keeps its 2", async () => {
    const target = await createEvent(adminContext, "direct-published");
    assert.equal((await api(adminContext, "POST", `/api/admin/events/${target.id}/publish`, { expectedVersion: target.draftVersion }, { "Content-Type": "application/json" })).status(), 200, "fixture publish");
    const neighbour = await createEvent(adminContext, "neighbour");
    assert.equal((await api(adminContext, "POST", `/api/admin/events/${neighbour.id}/publish`, { expectedVersion: neighbour.draftVersion }, { "Content-Type": "application/json" })).status(), 200, "neighbour publish");
    for (let i = 0; i < 3; i++) await db`insert into cms_event_registrations (event_id, full_name, email, phone, idempotency_key) values (${target.id}, ${"Synthetic " + i}, ${`t${i}-${run}@test.invalid`}, '0000000000', ${randomUUID()})`;
    for (let i = 0; i < 2; i++) await db`insert into cms_event_registrations (event_id, full_name, email, phone, idempotency_key) values (${neighbour.id}, ${"Neighbour " + i}, ${`n${i}-${run}@test.invalid`}, '0000000000', ${randomUUID()})`;
    const countsBefore = { target: await registrationCount(target.id), neighbour: await registrationCount(neighbour.id) };
    const neighbourRowsBefore = await db`select id, full_name, email, status from cms_event_registrations where event_id = ${neighbour.id} order by full_name`;
    const res = await api(adminContext, "DELETE", `/api/admin/events/${target.id}`);
    const body = await res.json();
    assert.equal(res.status(), 200, JSON.stringify(body));
    assert.deepEqual(body.data, { id: target.id, deleted: true, registrationsDeleted: 3, galleryLinksCleared: 0 });
    assert.equal(await dbEvent(target.id), null, "published event removed");
    assert.equal(await registrationCount(target.id), 0, "its registrations removed");
    assert.equal(countsBefore.target, 3, "3 registrations existed before");
    assert.equal(await registrationCount(neighbour.id), countsBefore.neighbour, "another event's registrations unchanged");
    assert.deepEqual(await db`select id, full_name, email, status from cms_event_registrations where event_id = ${neighbour.id} order by full_name`, neighbourRowsBefore);
    console.log(`   counts before: target=${countsBefore.target} neighbour=${countsBefore.neighbour}; after: target=0 neighbour=${countsBefore.neighbour}`);
    assert.equal((await adminContext.request.get(`${base}/collections/events/${target.slug}`)).status(), 404, "deleted public URL is 404");
  });
  await check("audit: event.permanently_deleted records the counts and no registrant personal data", async () => {
    const target = await createEvent(adminContext, "audit-check");
    await db`insert into cms_event_registrations (event_id, full_name, email, phone, idempotency_key) values (${target.id}, 'Audit Subject', ${`audit-${run}@test.invalid`}, '0000000000', ${randomUUID()})`;
    assert.equal((await api(adminContext, "DELETE", `/api/admin/events/${target.id}`)).status(), 200);
    const [row] = await db`select old_values, new_values from cms_audit_logs where entity_id = ${target.id} and action = 'event.permanently_deleted'`;
    assert.ok(row, "audit row written");
    assert.equal(row.old_values.title, target.title);
    assert.equal(row.new_values.registrationsDeleted, 1);
    assert.equal(typeof row.new_values.deletedAt, "string");
    assert.doesNotMatch(JSON.stringify(row), /audit-.*@test\.invalid|Audit Subject/, "no registrant personal data in the audit entry");
  });
  await check("8-10. a real public registration is deleted with its Event; the shared Lead it created is kept", async () => {
    const target = await createEvent(adminContext, "public-reg");
    assert.equal((await api(adminContext, "POST", `/api/admin/events/${target.id}/publish`, { expectedVersion: target.draftVersion }, { "Content-Type": "application/json" })).status(), 200, "publish");
    const key = randomUUID();
    created.leadKeys.push(key);
    const reg = await adminContext.request.fetch(`${base}/api/events/${target.slug}/register`, { method: "POST", headers: { origin: base, "Content-Type": "application/json" }, data: { fullName: "Synthetic Applicant", email: `applicant-${run}@test.invalid`, phone: "9999999999", city: "", courseInterest: "", message: "", consent: true, idempotencyKey: key } });
    assert.ok([200, 201].includes(reg.status()), `public registration status ${reg.status()}: ${(await reg.text()).slice(0, 160)}`);
    assert.equal(await registrationCount(target.id), 1, "public registration stored");
    const leadsBefore = await db`select id from leads where idempotency_key = ${key}`;
    assert.equal(leadsBefore.length, 1, "shared lead created by the public form");
    const res = await api(adminContext, "DELETE", `/api/admin/events/${target.id}`);
    assert.equal(res.status(), 200, "deleted");
    assert.equal((await res.json()).data.registrationsDeleted, 1);
    assert.equal(await registrationCount(target.id), 0, "registration deleted");
    assert.equal((await db`select count(*)::int n from leads where idempotency_key = ${key}`)[0].n, 1, "shared lead kept");
  });
  await check("1. a draft without registrations is permanently deleted", async () => {
    const res = await api(adminContext, "DELETE", `/api/admin/events/${draft.id}`);
    assert.equal(res.status(), 200);
    assert.equal(await dbEvent(draft.id), null);
  });
  await check("2. an archived event without registrations is permanently deleted", async () => {
    const res = await api(adminContext, "DELETE", `/api/admin/events/${archived.id}`);
    assert.equal(res.status(), 200);
    assert.equal(await dbEvent(archived.id), null);
  });
  await check("17. repeated deletion requests: the second is 404 and exactly one succeeds", async () => {
    const replay = await api(adminContext, "DELETE", `/api/admin/events/${archived.id}`);
    assert.equal(replay.status(), 404);
  });

  // ── Shared data, redirects and audit ───────────────────────────────────────────────────────────
  await check("9-10. shared media and university records are kept; the event is removed with its link data", async () => {
    const res = await api(adminContext, "DELETE", `/api/admin/events/${withLinks.id}`);
    assert.equal(res.status(), 200);
    assert.equal(await dbEvent(withLinks.id), null);
    assert.equal((await db`select count(*)::int n from cms_media where id = ${media.id}`)[0].n, 1, "media row kept");
    if (university) assert.equal((await db`select count(*)::int n from universities where id = ${university.id}`)[0].n, 1, "university kept");
  });
  await check("redirects that pointed at the deleted event are removed", async () => {
    assert.equal((await db`select count(*)::int n from cms_page_redirects where new_path = ${redirectPath} or old_path = ${redirectPath}`)[0].n, 0);
    created.redirects = created.redirects.filter((path) => path !== `/collections/events/pd-${run}-old-links`);
  });
  await check("19. the audit log keeps a permanent-deletion entry with the event details", async () => {
    const rows = await auditRows(withLinks.id);
    assert.equal(rows.length, 1, "one audit entry");
    assert.equal(rows[0].old_values.slug, withLinks.slug);
  });

  // ── Transactional rollback on a controlled failure ─────────────────────────────────────────────
  await check("18. a controlled failure during deletion rolls back: the event and its redirect remain", async () => {
    const victim = await createEvent(adminContext, "rollback");
    await db`insert into cms_page_redirects (old_path, new_path) values (${`/collections/events/pd-${run}-rb-old`}, ${`/collections/events/${victim.slug}`})`;
    created.redirects.push(`/collections/events/pd-${run}-rb-old`);
    // A controlled failure needs a trigger; the isolated test role may not create one (no CREATE on schema public).
    try {
      await db.unsafe(`create or replace function pd_fail_event_audit_${run}() returns trigger language plpgsql as $$ begin raise exception 'synthetic failure for ${run}'; end $$`);
      await db.unsafe(`create trigger pd_fail_event_audit_${run} before insert on cms_audit_logs for each row when (new.action = 'event.permanently_deleted') execute function pd_fail_event_audit_${run}()`);
      triggerCreated = true;
    } catch (error) {
      if (error?.code === "42501") {
        throw Object.assign(new Error("BLOCKED: the test role cannot create the failure trigger (42501); rollback not executed"), { blocked: true });
      }
      throw error;
    }
    try {
      const res = await api(adminContext, "DELETE", `/api/admin/events/${victim.id}`);
      assert.equal(res.status(), 500);
      assert.equal((await res.json()).error.message, "Unable to delete this event. No changes were made.");
      assert.ok(await dbEvent(victim.id), "event kept after the rolled-back deletion");
      assert.equal((await db`select count(*)::int n from cms_page_redirects where old_path = ${`/collections/events/pd-${run}-rb-old`}`)[0].n, 1, "redirect kept after rollback");
    } finally {
      await db.unsafe(`drop trigger if exists pd_fail_event_audit_${run} on cms_audit_logs`);
      await db.unsafe(`drop function if exists pd_fail_event_audit_${run}()`);
      triggerCreated = false;
    }
    assert.equal((await api(adminContext, "DELETE", `/api/admin/events/${victim.id}`)).status(), 200, "deletion succeeds once the failure is removed");
  });

  // ── Public website and CMS listing ─────────────────────────────────────────────────────────────
  await check("21-25. a published event deleted directly: its URL is 404, it leaves the listing and the sitemap; another published event stays", async () => {
    const live = await createEvent(adminContext, "public");
    assert.equal((await api(adminContext, "POST", `/api/admin/events/${live.id}/publish`, { expectedVersion: live.draftVersion }, { "Content-Type": "application/json" })).status(), 200, "publish");
    const keep = await createEvent(adminContext, "public-keep");
    assert.equal((await api(adminContext, "POST", `/api/admin/events/${keep.id}/publish`, { expectedVersion: keep.draftVersion }, { "Content-Type": "application/json" })).status(), 200, "publish keep");
    // Events are served at the root address since the root-slug migration (/collections/events/<slug> answers 308 → /<slug>).
    const pagePath = `/${live.slug}`;
    assert.equal((await adminContext.request.get(`${base}${pagePath}`)).status(), 200, "published page is live before deletion");
    assert.equal((await adminContext.request.get(`${base}/collections/events/sitemap.xml`).then((r) => r.text())).includes(`/${live.slug}</loc>`), true, "published event listed in the sitemap before deletion");
    assert.equal((await api(adminContext, "DELETE", `/api/admin/events/${live.id}`)).status(), 200, "published event deleted directly");
    assert.equal((await adminContext.request.get(`${base}${pagePath}`)).status(), 404, "deleted public URL answers 404");
    const listing = await adminContext.request.get(`${base}/collections/events`);
    assert.equal((await listing.text()).includes(`href="/${live.slug}"`), false, "removed from the public listing");
    const sitemap = await (await adminContext.request.get(`${base}/collections/events/sitemap.xml`)).text();
    assert.equal(sitemap.includes(`/${live.slug}</loc>`), false, "removed from the sitemap");
    assert.equal((await adminContext.request.get(`${base}/${keep.slug}`)).status(), 200, "other published event still live");
    assert.equal((await adminContext.request.get(`${base}/collections/events/sitemap.xml`).then((r) => r.text())).includes(`/${keep.slug}</loc>`), true, "other event still in the sitemap");
  });
  await check("20. the listing: Delete asks for confirmation, Cancel keeps the Event, Delete removes it from the list after reload", async () => {
    const row = await createEvent(adminContext, "listing");
    await adminPage.goto(`${base}/admin/dashboard/events`);
    await adminPage.getByLabel("Search events").fill(row.title);
    const rowLocator = adminPage.locator("tr", { hasText: row.title });
    await rowLocator.getByRole("button", { name: "Delete", exact: true }).waitFor({ timeout: 60000 });
    await rowLocator.getByRole("button", { name: "Delete", exact: true }).click();
    const dialog = adminPage.getByRole("alertdialog");
    await dialog.waitFor();
    assert.match((await dialog.innerText()).replace(/\s+/g, " "), new RegExp(`Are you sure you want to delete "${row.title}"\\? This action cannot be undone\\.`));
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await dialog.waitFor({ state: "detached" });
    assert.ok(await dbEvent(row.id), "Cancel keeps the event");
    await rowLocator.getByRole("button", { name: "Delete", exact: true }).click();
    await adminPage.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();
    await adminPage.getByText("Event deleted successfully.").first().waitFor({ timeout: 20000 });
    await adminPage.reload();
    await adminPage.getByLabel("Search events").fill(row.title);
    await adminPage.getByText("No events match these filters.").waitFor({ timeout: 20000 });
    assert.equal(await dbEvent(row.id), null, "event removed");
    created.events = created.events.filter((eventId) => eventId !== row.id);
  });

  await check("11-12. Delete with registrations: the dialog shows the real count; Cancel keeps the Event and its registration; Delete removes both", async () => {
    await adminPage.goto(`${base}/admin/dashboard/events`);
    await adminPage.getByLabel("Search events").fill(withRegs.title);
    const rowLocator = adminPage.locator("tr", { hasText: withRegs.title });
    const before = await registrationCount(withRegs.id);
    assert.equal(before, 1, "one registration before");
    await rowLocator.getByRole("button", { name: "Delete", exact: true }).click();
    const dialog = adminPage.getByRole("alertdialog");
    await dialog.waitFor();
    const text = (await dialog.innerText()).replace(/\s+/g, " ");
    assert.match(text, /Delete Event\? Are you sure you want to delete "/);
    assert.ok(text.includes(`"${withRegs.title}"`), "dialog names the Event");
    assert.match(text, /This Event has 1 registration\. The Event and all its associated registration details will be permanently deleted\. This action cannot be undone\./);
    assert.doesNotMatch(text, /Permanent deletion unavailable|registration-retention/, "no registration block remains");
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await dialog.waitFor({ state: "detached" });
    assert.ok(await dbEvent(withRegs.id), "Cancel keeps the event");
    assert.equal(await registrationCount(withRegs.id), before, "Cancel keeps the registration");
    await rowLocator.getByRole("button", { name: "Delete", exact: true }).click();
    await adminPage.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();
    await adminPage.getByText("Event and 1 associated registration deleted successfully.").first().waitFor({ timeout: 20000 });
    assert.equal(await dbEvent(withRegs.id), null, "event deleted");
    assert.equal(await registrationCount(withRegs.id), 0, "registration deleted with it");
  });

  // ── Permission policy (editor vs publisher) ────────────────────────────────────────────────────
  const roleName = `pd_editor_${run}`;
  const [writePermission] = await db`select id from admin_permissions where permission_key = 'cms.events.write'`;
  const [editorRole] = await db`insert into admin_roles (name, description) values (${roleName}, 'synthetic editor-only role for permanent deletion tests') returning id`;
  created.roles.push(editorRole.id);
  await db`insert into admin_role_permissions (role_id, permission_id) values (${editorRole.id}, ${writePermission.id})`;
  const editor = await makeAdmin(roleName);
  const editorContext = await browser.newContext();
  const editorPage = await signIn(editorContext, editor);

  await check("P1. an editor (cms.events.write only) permanently deletes a never-published draft without registrations", async () => {
    const row = await createEvent(adminContext, "editor-draft");
    const res = await api(editorContext, "DELETE", `/api/admin/events/${row.id}`);
    assert.equal(res.status(), 200, `status ${res.status()}`);
    assert.equal(await dbEvent(row.id), null);
  });
  await check("P2. an editor is refused for an archived event (403) and nothing changes", async () => {
    const row = await createEvent(adminContext, "editor-archived");
    await api(adminContext, "POST", `/api/admin/events/${row.id}/archive`, undefined, { "Content-Type": "application/json" });
    const res = await api(editorContext, "DELETE", `/api/admin/events/${row.id}`);
    assert.equal(res.status(), 403);
    assert.equal((await res.json()).error.message, "Deleting a published, archived or previously published event requires publish permission.");
    assert.equal((await dbEvent(row.id)).status, "archived");
    assert.equal((await api(adminContext, "DELETE", `/api/admin/events/${row.id}`)).status(), 200);
  });
  await check("P3. an editor is refused for a published event (403, permission is judged before state)", async () => {
    const row = await createEvent(adminContext, "editor-published");
    await api(adminContext, "POST", `/api/admin/events/${row.id}/publish`, { expectedVersion: row.draftVersion }, { "Content-Type": "application/json" });
    const res = await api(editorContext, "DELETE", `/api/admin/events/${row.id}`);
    assert.equal(res.status(), 403);
    assert.equal((await dbEvent(row.id)).status, "published");
    await api(adminContext, "POST", `/api/admin/events/${row.id}/unpublish`, undefined, { "Content-Type": "application/json" });
    await api(adminContext, "POST", `/api/admin/events/${row.id}/archive`, undefined, { "Content-Type": "application/json" });
    assert.equal((await api(adminContext, "DELETE", `/api/admin/events/${row.id}`)).status(), 200);
  });
  await check("P4. a draft that was published then unpublished counts as previously published: editor 403, publisher allowed", async () => {
    const row = await createEvent(adminContext, "editor-was-live");
    await api(adminContext, "POST", `/api/admin/events/${row.id}/publish`, { expectedVersion: row.draftVersion }, { "Content-Type": "application/json" });
    await api(adminContext, "POST", `/api/admin/events/${row.id}/unpublish`, undefined, { "Content-Type": "application/json" });
    assert.equal((await dbEvent(row.id)).status, "draft");
    const refused = await api(editorContext, "DELETE", `/api/admin/events/${row.id}`);
    assert.equal(refused.status(), 403, "editor refused");
    const allowed = await api(adminContext, "DELETE", `/api/admin/events/${row.id}`);
    assert.equal(allowed.status(), 200, "publisher allowed");
  });
  await check("P5. listing buttons follow the policy: editor sees never-published drafts only; publisher sees drafts and archived, never published rows", async () => {
    const draftRow = await createEvent(adminContext, "ui-draft");
    const archivedRow = await createEvent(adminContext, "ui-archived");
    await api(adminContext, "POST", `/api/admin/events/${archivedRow.id}/archive`, undefined, { "Content-Type": "application/json" });
    const publishedRow = await createEvent(adminContext, "ui-published");
    await api(adminContext, "POST", `/api/admin/events/${publishedRow.id}/publish`, { expectedVersion: publishedRow.draftVersion }, { "Content-Type": "application/json" });
    const expectButtons = async (page, label, expectations) => {
      await page.goto(`${base}/admin/dashboard/events`);
      await page.getByLabel("Search events").fill(`PD ${run} ui-`);
      await page.getByText(`PD ${run} ui-draft`).waitFor({ timeout: 60000 });
      for (const [title, visible] of expectations) {
        const count = await page.locator("tr", { hasText: `PD ${run} ${title}` }).getByRole("button", { name: "Delete", exact: true }).count();
        assert.equal(count, visible ? 1 : 0, `${label}: ${title} button visible=${visible}`);
      }
    };
    await expectButtons(editorPage, "editor", [["ui-draft", true], ["ui-archived", false], ["ui-published", false]]);
    await expectButtons(adminPage, "publisher", [["ui-draft", true], ["ui-archived", true], ["ui-published", true]]);
    for (const row of [draftRow, archivedRow, publishedRow]) {
      if (row.id === publishedRow.id) {
        await api(adminContext, "POST", `/api/admin/events/${row.id}/unpublish`, undefined, { "Content-Type": "application/json" });
        await api(adminContext, "POST", `/api/admin/events/${row.id}/archive`, undefined, { "Content-Type": "application/json" });
      }
      await api(adminContext, "DELETE", `/api/admin/events/${row.id}`);
    }
  });

  // ── Gallery album linked to a deleted event ────────────────────────────────────────────────────
  await check("G1. deleting an event clears only its optional Gallery link; the album, its content and status are kept", async () => {
    const [category] = await db`insert into cms_gallery_categories (name, slug, is_visible) values (${"Synthetic " + run}, ${`pd-cat-${run}`}, true) returning id`;
    created.categories.push(category.id);
    const linked = await createEvent(adminContext, "gallery-link");
    const seo = { metaTitle: "", metaDescription: "", canonical: "", robots: "index", ogImage: "" };
    const albumBody = { title: `PD ${run} album`, categoryId: category.id, eventId: linked.id, location: "Synthetic location", shortDescription: "Synthetic description", photos: [{ id: "pd-photo", mediaId: null, url: "/home/globe-image.png", thumbUrl: "/home/globe-image.png", alt: "Synthetic photo", caption: "" }], coverPhotoId: "pd-photo", components: [], seo };
    const createdAlbum = await api(adminContext, "POST", "/api/admin/gallery/albums", albumBody, { "Content-Type": "application/json" });
    const album = await createdAlbum.json();
    assert.equal(createdAlbum.status(), 200, `album create: ${JSON.stringify(album).slice(0, 200)}`);
    created.albums.push(album.data.id);
    const pubAlbum = await api(adminContext, "POST", `/api/admin/gallery/albums/${album.data.id}/publish`, { expectedVersion: album.data.draftVersion }, { "Content-Type": "application/json" });
    assert.equal(pubAlbum.status(), 200, `album publish: ${(await pubAlbum.text()).slice(0, 200)}`);
    const before = (await db`select title, location, photo_count, draft, published, status from cms_gallery_albums where id = ${album.data.id}`)[0];
    assert.equal(before.draft.eventId, linked.id, "link stored in the draft");
    assert.equal(before.published.eventId, linked.id, "link stored in the live copy");
    await api(adminContext, "POST", `/api/admin/events/${linked.id}/archive`, undefined, { "Content-Type": "application/json" });
    assert.equal((await api(adminContext, "DELETE", `/api/admin/events/${linked.id}`)).status(), 200, "event deleted");
    const after = (await db`select title, location, photo_count, draft, published, status from cms_gallery_albums where id = ${album.data.id}`)[0];
    assert.ok(after, "album kept");
    assert.equal(after.title, before.title);
    assert.equal(after.location, before.location);
    assert.equal(after.photo_count, before.photo_count);
    assert.equal(after.draft.eventId, null, "draft link cleared");
    assert.equal(after.published.eventId, null, "live link cleared");
    assert.equal(after.draft.title, before.draft.title, "draft content kept");
    assert.equal(after.status, before.status, "album status kept");
  });
  await check("G2. after the Event is gone, the album saves normally (no dangling-link error)", async () => {
    const albumId = created.albums.at(-1);
    const current = await (await api(adminContext, "GET", `/api/admin/gallery/albums/${albumId}`)).json();
    const draft = { ...current.data.draft, shortDescription: "Saved after the Event was deleted" };
    const res = await api(adminContext, "PUT", `/api/admin/gallery/albums/${albumId}`, { album: draft, expectedVersion: current.data.draftVersion }, { "Content-Type": "application/json" });
    const body = await res.text();
    assert.equal(res.status(), 200, `album save: ${body.slice(0, 200)}`);
  });

  // ── Builder: unsaved changes are named, and Cancel keeps them ───────────────────────────────────
  await check("U1. the Builder delete dialog says unsaved changes will be discarded, and Cancel keeps the unsaved edit", async () => {
    const row = await createEvent(adminContext, "builder-dirty");
    const builderContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await signIn(builderContext, admin);
    await page.goto(`${base}/admin/dashboard/events/${row.id}`);
    const titleField = page.getByLabel("Event title", { exact: true }).first();
    await titleField.waitFor({ timeout: 60000 });
    await titleField.fill(`PD ${run} unsaved edit`);
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
    const dialog = page.getByRole("alertdialog");
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /Unsaved changes in this editor will also be discarded\./);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await dialog.waitFor({ state: "detached" });
    assert.equal(await titleField.inputValue(), `PD ${run} unsaved edit`, "unsaved edit kept after Cancel");
    assert.equal((await dbEvent(row.id)).status, "draft", "event unchanged");
    assert.doesNotMatch((await db`select title from cms_events where id = ${row.id}`)[0].title, /unsaved edit/, "saved title unchanged");
    await page.goto(`${base}/admin/dashboard/events/${row.id}`);
    await page.getByLabel("Event title", { exact: true }).first().waitFor({ timeout: 60000 });
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
    const clean = page.getByRole("alertdialog");
    await clean.waitFor();
    assert.doesNotMatch(await clean.innerText(), /Unsaved changes/, "no note when nothing is unsaved");
    await clean.getByRole("button", { name: "Cancel", exact: true }).click();
    await builderContext.close();
    assert.equal((await api(adminContext, "DELETE", `/api/admin/events/${row.id}`)).status(), 200);
  });

  // ── Responsive dialog and button ───────────────────────────────────────────────────────────────
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await check(`13. Delete and its dialog at ${width}px: no page overflow, dialog within viewport`, async () => {
      const ctx = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await signIn(ctx, admin);
      const row = await createEvent(adminContext, `w${width}`);
      await page.goto(`${base}/admin/dashboard/events`);
      await page.getByLabel("Search events").fill(row.title);
      const button = page.locator("tr", { hasText: row.title }).getByRole("button", { name: "Delete", exact: true });
      await button.waitFor({ timeout: 60000 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.equal(overflow, 0, `page overflow ${overflow}px at ${width}px`);
      await button.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("alertdialog");
      await dialog.waitFor();
      const box = await dialog.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width + 1, `dialog fits ${width}px`);
      await page.keyboard.press("Escape");
      assert.ok(await dbEvent(row.id), "Escape leaves the event");
      await ctx.close();
      assert.equal((await api(adminContext, "DELETE", `/api/admin/events/${row.id}`)).status(), 200);
    });
  }

} finally {
  if (triggerCreated) {
    await db.unsafe(`drop trigger if exists pd_fail_event_audit_${run} on cms_audit_logs`);
    await db.unsafe(`drop function if exists pd_fail_event_audit_${run}()`);
  }
  if (browser) await browser.close();
  // Remove only this run's fixtures.
  for (const key of created.leadKeys) { await db`delete from lead_notifications where lead_id in (select id from leads where idempotency_key = ${key})`; await db`delete from leads where idempotency_key = ${key}`; }
  for (const eventId of created.events) await db`delete from cms_event_registrations where event_id = ${eventId}`;
  for (const eventId of created.events) await db`delete from cms_audit_logs where entity_id = ${eventId}`;
  for (const eventId of created.events) await db`delete from cms_events where id = ${eventId}`;
  await db`delete from cms_page_redirects where old_path like ${`/collections/events/pd-${run}-%`}`;
  for (const mediaId of created.media) await db`delete from cms_media where id = ${mediaId}`;
  for (const albumId of created.albums) await db`delete from cms_gallery_versions where album_id = ${albumId}`.catch(() => {});
  for (const albumId of created.albums) await db`delete from cms_gallery_albums where id = ${albumId}`.catch(() => {});
  for (const categoryId of created.categories) await db`delete from cms_gallery_categories where id = ${categoryId}`.catch(() => {});
  for (const roleId of created.roles) { await db`delete from admin_user_roles where role_id = ${roleId}`; await db`delete from admin_role_permissions where role_id = ${roleId}`; await db`delete from admin_roles where id = ${roleId}`; }
  for (const adminId of created.admins) {
    await db`delete from cms_audit_logs where admin_id = ${adminId}`;
    await db`delete from admin_user_roles where user_id = ${adminId}`;
    await db`delete from admin_sessions where admin_id = ${adminId}`.catch(() => {});
    await db`delete from admin_users where id = ${adminId}`;
  }
  const leftovers = (await db`select count(*)::int n from cms_events where slug like ${`pd-${run}-%`}`)[0].n;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  await writeFile("work/event-permanent-delete-test-results.json", JSON.stringify({ run, passed, failed: results.filter((item) => item.result === "FAIL").length, blocked: results.filter((item) => item.result === "BLOCKED").length, results, eventRowsLeft: leftovers }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.filter((item) => item.result === "FAIL").length, blocked: results.filter((item) => item.result === "BLOCKED").length, eventRowsLeft: leftovers }, null, 2));
  if (results.some((item) => item.result === "FAIL") || leftovers) process.exitCode = 1;
}
