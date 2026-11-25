// Media delete safety (DELETE /api/admin/media/[id] + lib/cms/media-references.ts#findMediaReferences), end to end
// on the isolated test server and test database (guarded by scripts/lib/test-safety.mjs):
//  - a file whose THUMBNAIL url is used (e.g. a blog author photo / gallery cover) is protected (409, files kept);
//  - a url nested deep in JSONB of any content table is protected, also tables the old fixed list missed;
//  - tables the old list covered (cms_content) are still protected;
//  - blog/event/gallery VERSION HISTORY references are found (checked inside a rolled-back transaction);
//  - once unreferenced, delete still works (row, file and thumbnail removed); anonymous delete is refused.
// Creates only its own rows (temp admin, uploaded media, qa-* fixtures) and removes them, also on failure.
//   npm run test:server   (other terminal)   then
//   node --env-file=.env.test --import tsx scripts/test-media-delete-references.mts
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { drizzle } from "drizzle-orm/postgres-js";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiLogin, checker, createTempAdmin, removeTempAdmins } from "./lib/test-admins.mjs";
import { findMediaReferences } from "@/lib/cms/media-references";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const results: Array<{ name: string; result: string; error?: string }> = [];
const check = checker(results);
const admins: string[] = [];
const mediaIds: string[] = [];
const slug = `qa-media-del-${run}`;
const uploadsDir = path.resolve("public", "uploads", "cms");
type Media = { id: string; fileUrl: string; storageKey: string; thumbUrl: string; thumbKey: string };

async function uploadImage(api: Awaited<ReturnType<typeof apiLogin>>): Promise<Media> {
  const bytes = await sharp({ create: { width: 96, height: 64, channels: 3, background: { r: 30, g: 120, b: Math.floor(Math.random() * 255) } } }).png().toBuffer();
  const response = await api.post("/api/admin/media", { multipart: { file: { name: `qa-${run}.png`, mimeType: "image/png", buffer: bytes }, folder: "/", altText: `qa ${run}` } });
  assert.equal(response.status(), 201, await response.text());
  const { data } = await response.json();
  mediaIds.push(data.id);
  const [row] = await db`select file_url, storage_key, optimization->>'thumbUrl' as thumb_url, optimization->>'thumbKey' as thumb_key from cms_media where id = ${data.id}`;
  assert.ok(row.thumb_url && row.thumb_key, "upload produced a thumbnail");
  return { id: data.id, fileUrl: row.file_url, storageKey: row.storage_key, thumbUrl: row.thumb_url, thumbKey: row.thumb_key };
}
const fileExists = (key: string) => fs.existsSync(path.join(uploadsDir, key));

try {
  await assertServerUsesTestDatabase(db, base);
  const admin = await createTempAdmin(db, { role: "content_admin" });
  admins.push(admin.id);
  const api = await apiLogin(base, admin);
  const media = await uploadImage(api);
  const del = () => api.delete(`/api/admin/media/${media.id}`);

  await check("anonymous delete is refused (401) and nothing is removed", async () => {
    const response = await fetch(`${base}/api/admin/media/${media.id}`, { method: "DELETE", headers: { Origin: base } });
    assert.equal(response.status, 401);
    assert.ok(fileExists(media.storageKey) && fileExists(media.thumbKey));
  });
  await check("thumbnail url used only by cms_blog_authors.photo → 409, row and both files kept", async () => {
    await db`insert into cms_blog_authors (slug, name, photo) values (${slug}, ${`QA ${run}`}, ${media.thumbUrl})`;
    const response = await del();
    assert.equal(response.status(), 409, await response.text());
    const [{ n }] = await db`select count(*)::int as n from cms_media where id = ${media.id}`;
    assert.equal(n, 1); assert.ok(fileExists(media.storageKey) && fileExists(media.thumbKey));
  });
  await check("main url nested deep in JSONB of a table outside the old list (cms_blog_authors.social) → 409", async () => {
    await db`update cms_blog_authors set photo = '', social = ${db.json({ a: { b: [{ c: { d: [media.fileUrl] } }] } })} where slug = ${slug}`;
    const response = await del();
    assert.equal(response.status(), 409, await response.text());
  });
  await check("main url in a table the old list covered (cms_content.data) → still 409", async () => {
    await db`update cms_blog_authors set social = '{}'::jsonb where slug = ${slug}`;
    await db`insert into cms_content (type, slug, title, data) values ('universities', ${slug}, ${`QA ${run}`}, ${db.json({ hero: { image: media.fileUrl } })})`;
    const response = await del();
    assert.equal(response.status(), 409, await response.text());
    await db`delete from cms_content where type = 'universities' and slug = ${slug}`;
  });
  await check("version history (blog/event/gallery) and gallery covers are searched — rolled back, nothing kept", async () => {
    const synthetic = `/uploads/cms/${randomUUID()}.webp`;
    const thumb = `/uploads/cms/${randomUUID()}-thumb.webp`;
    const orm = drizzle(db);
    const ROLLBACK = new Error("rollback");
    let found: Map<string, string[]> | null = null;
    const counts = await db`select (select count(*) from cms_blog_versions)::int as b, (select count(*) from cms_event_versions)::int as e, (select count(*) from cms_gallery_versions)::int as g, (select count(*) from cms_gallery_albums)::int as a`;
    await orm.transaction(async (tx) => {
      const nest = JSON.stringify({ qa: { deep: [{ src: synthetic }] } });
      if (counts[0].b) await tx.execute(`update cms_blog_versions set snapshot = snapshot || '${nest}'::jsonb where id = (select id from cms_blog_versions order by id limit 1)`);
      if (counts[0].e) await tx.execute(`update cms_event_versions set snapshot = snapshot || '${nest}'::jsonb where id = (select id from cms_event_versions order by id limit 1)`);
      if (counts[0].g) await tx.execute(`update cms_gallery_versions set content = content || '${nest}'::jsonb where id = (select id from cms_gallery_versions order by id limit 1)`);
      if (counts[0].a) await tx.execute(`update cms_gallery_albums set cover_url = '${thumb}' where id = (select id from cms_gallery_albums order by id limit 1)`);
      found = await findMediaReferences(tx as never, [synthetic, thumb, ""]);
      throw ROLLBACK;
    }).catch((error: unknown) => { if (error !== ROLLBACK) throw error; });
    const cols = (found as Map<string, string[]> | null)?.get(synthetic) ?? [];
    const expected = [counts[0].b && "cms_blog_versions.snapshot", counts[0].e && "cms_event_versions.snapshot", counts[0].g && "cms_gallery_versions.content"].filter(Boolean);
    assert.ok(expected.length > 0, "test database has version rows to check");
    assert.deepEqual([...cols].sort(), [...expected].sort());
    if (counts[0].a) assert.deepEqual((found as Map<string, string[]> | null)?.get(thumb), ["cms_gallery_albums.cover_url"]);
    const [{ n }] = await db`select count(*)::int as n from cms_blog_versions where snapshot::text like ${`%${synthetic}%`}`;
    assert.equal(n, 0, "fixture rolled back");
  });
  await check("once unreferenced, delete works: 200, row gone, file and thumbnail removed", async () => {
    await db`delete from cms_blog_authors where slug = ${slug}`;
    const response = await del();
    assert.equal(response.status(), 200, await response.text());
    const [{ n }] = await db`select count(*)::int as n from cms_media where id = ${media.id}`;
    assert.equal(n, 0); assert.ok(!fileExists(media.storageKey) && !fileExists(media.thumbKey));
    mediaIds.splice(mediaIds.indexOf(media.id), 1);
  });
  await api.dispose();
} catch (error) {
  results.push({ name: "suite setup", result: "FAIL", error: String((error as Error)?.message ?? error).split("\n")[0] });
  console.log("FAIL suite setup -", (error as Error)?.message);
} finally {
  // Only this run's rows and files.
  await db`delete from cms_blog_authors where slug = ${slug}`;
  await db`delete from cms_content where type = 'universities' and slug = ${slug}`;
  for (const id of mediaIds) {
    const [row] = await db`delete from cms_media where id = ${id} returning storage_key, optimization->>'thumbKey' as thumb_key, optimization->>'originalKey' as original_key`;
    for (const key of [row?.storage_key, row?.thumb_key]) if (key) fs.rmSync(path.join(uploadsDir, key), { force: true });
    if (row?.original_key) fs.rmSync(path.resolve("storage", "cms-private", String(row.original_key).replace(/^private\//, "")), { force: true });
  }
  await removeTempAdmins(db, admins);
  await release();
}
const summary = { suite: "media-delete-references", generatedAt: new Date().toISOString(), passed: results.filter((r) => r.result === "PASS").length, failed: results.filter((r) => r.result !== "PASS").length, results };
fs.mkdirSync(path.resolve("work/production-readiness"), { recursive: true });
fs.writeFileSync(path.resolve("work/production-readiness/media-delete-references-results.json"), JSON.stringify(summary, null, 2));
console.log(`\n${summary.passed}/${results.length} passed`);
process.exit(summary.failed ? 1 : 0);
