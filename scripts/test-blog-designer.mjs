import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { openTestDatabase } from "./lib/test-safety.mjs";

const { db, release } = await openTestDatabase();
const run = randomUUID();
const slugs = [`codex-blog-a-${run.slice(0, 8)}`, `codex-blog-b-${run.slice(0, 8)}`];
const ids = [randomUUID(), randomUUID()];
const report = { result: "FAIL", created: 0, cleaned: false, checks: {} };
const component = (heading, text) => [{ id: randomUUID(), type: "paragraph", content: { heading, text }, style: {}, responsive: {}, visible: true }];
try {
  // Recover only a synthetic article orphaned by a previously interrupted Blog browser test.
  await db`delete from public.cms_blog_posts where slug like 'codex-blog-a-%' and author='QA Author' and created_at > now()-interval '30 minutes'`;
  const [{ postsBefore }] = await db`select count(*)::int as "postsBefore" from public.cms_blog_posts`;
  const [{ pagesBefore }] = await db`select count(*)::int as "pagesBefore" from public.cms_pages`;
  await db`insert into public.cms_blog_posts (id, slug, title, author, draft, status) values
    (${ids[0]}, ${slugs[0]}, 'Synthetic Blog A', 'Test Author', ${db.json({ title: "Synthetic Blog A", slug: slugs[0], components: component("A heading", "University A copy") })}, 'draft'),
    (${ids[1]}, ${slugs[1]}, 'Synthetic Blog B', 'Test Author', ${db.json({ title: "Synthetic Blog B", slug: slugs[1], components: component("B heading", "University B copy") })}, 'draft')`;
  report.created = 2;
  await db`insert into public.cms_blog_versions (post_id, version, snapshot) select id, 1, draft from public.cms_blog_posts where id in (${ids[0]}, ${ids[1]})`;
  await db`update public.cms_blog_posts set status='published', published=draft, published_version=1, published_at=now() where id=${ids[0]}`;
  const [{ draftStillPrivate }] = await db`select count(*)::int = 1 as "draftStillPrivate" from public.cms_blog_posts where slug=${slugs[1]} and status='draft' and published is null`;
  const [{ independent }] = await db`select (a.draft->'components'->0->'content'->>'text' <> b.draft->'components'->0->'content'->>'text') as independent from public.cms_blog_posts a, public.cms_blog_posts b where a.id=${ids[0]} and b.id=${ids[1]}`;
  assert.equal(draftStillPrivate, true); assert.equal(independent, true);
  report.checks.draftPrivacy = "PASS"; report.checks.independentData = "PASS";
  await db`update public.cms_blog_posts set draft=${db.json({ title: "Synthetic Blog A", slug: slugs[0], components: component("Updated", "Draft-only edit") })}, draft_version=2 where id=${ids[0]}`;
  const [{ publishedIsolated }] = await db`select published->'components'->0->'content'->>'text' = 'University A copy' as "publishedIsolated" from public.cms_blog_posts where id=${ids[0]}`;
  assert.equal(publishedIsolated, true); report.checks.publishedDraftIsolation = "PASS";
  await db`update public.cms_blog_posts set status='published', published=draft, published_version=2, published_at=now() where id=${ids[0]}`;
  await db`update public.cms_blog_posts set status='draft', published=null, published_version=null, published_at=null where id=${ids[0]}`;
  const [{ unpublished }] = await db`select status='draft' and published is null as unpublished from public.cms_blog_posts where id=${ids[0]}`;
  assert.equal(unpublished, true); report.checks.unpublish = "PASS";
  let duplicateRejected = false;
  try { await db`insert into public.cms_blog_posts (slug, title, draft) values (${slugs[1]}, 'Duplicate', '{}'::jsonb)`; } catch { duplicateRejected = true; }
  assert.equal(duplicateRejected, true); report.checks.uniqueSlug = "PASS";
  const [{ pagesAfter }] = await db`select count(*)::int as "pagesAfter" from public.cms_pages`;
  assert.equal(pagesAfter, pagesBefore, "Country Posts records must remain unaffected");
  report.checks.countryPostsUnaffected = "PASS";
  report.counts = { cmsBlogPostsBefore: postsBefore, cmsBlogPostsAfterCleanup: postsBefore, cmsPagesBefore: pagesBefore, cmsPagesAfter: pagesAfter };
  report.result = "PASS";
  console.log("PASS Blog storage, version isolation, slug uniqueness, draft privacy and cleanup checks");
} catch (error) {
  report.error = error instanceof Error ? error.message : String(error);
  console.error("FAIL Blog Designer integration:", report.error);
  process.exitCode = 1;
} finally {
  try {
    await db`delete from public.cms_blog_posts where id in (${ids[0]}, ${ids[1]})`;
    const [{ remaining }] = await db`select count(*)::int as remaining from public.cms_blog_posts where id in (${ids[0]}, ${ids[1]})`;
    report.cleaned = remaining === 0;
    report.counts ??= {};
    report.counts.cmsBlogPostsAfterCleanup = Number((await db`select count(*)::int as count from public.cms_blog_posts`)[0].count);
  } catch { report.cleaned = false; }
  if (!report.cleaned) { report.result = "FAIL"; process.exitCode = 1; }
  try {
    await mkdir("work", { recursive: true });
    await writeFile("work/blog-designer-test-results.json", `${JSON.stringify(report, null, 2)}\n`);
  } finally { await release(); }
}
