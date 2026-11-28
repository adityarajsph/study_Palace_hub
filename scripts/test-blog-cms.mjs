// Blog CMS end-to-end (API + public pages) on the isolated test server and test database (guarded):
// taxonomy & authors, templates, two independent articles (A: Educational Guide, B: News + scheduling), review
// workflow and permissions, publishing, featured placement, SEO metadata / structured data / sitemap / robots,
// slug redirects, scheduled publication (exact revision, idempotent, concurrent-safe), revisions, archive/restore,
// security (anonymous, CSRF, unsafe content, duplicates, stale saves, invalid media) and the legacy import.
// Removes every record it created (also on failure).   BLOG_SCHEDULER_SECRET=<same as server> npm run test:blog-cms
import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";
import { apiClient, apiLogin, checker, createTempAdmin, removeTempAdmins } from "./lib/test-admins.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const results = []; const check = checker(results);
// Scheduled publishing is deferred for this release (SCHEDULED_PUBLISHING_ENABLED is not "true"): scheduler-only checks
// are recorded as DEFERRED, never as PASS or FAIL, and run unchanged once the flag is enabled.
const SCHEDULING_ENABLED = process.env.SCHEDULED_PUBLISHING_ENABLED === "true";
const deferredCheck = (name, fn) => SCHEDULING_ENABLED ? check(name, fn) : results.push({ name, result: "DEFERRED", reason: "scheduled publishing deferred for this release" });
const run = randomUUID().slice(0, 8);
const adminIds = []; const postIds = new Set(); const taxonomy = { author: [], category: [], tag: [] };
let taxonomyBefore = null; // tag/category ids that existed before the legacy import
let publisher; let writer; let anonymous;
const secret = process.env.BLOG_SCHEDULER_SECRET ?? "";
const json = async (response) => ({ status: response.status(), body: await response.json().catch(() => null), headers: response.headers() });
const html = async (path) => { const r = await anonymous.get(path, { maxRedirects: 0 }); return { status: r.status(), text: await r.text(), location: r.headers().location ?? "" }; };

try {
  await assertServerUsesTestDatabase(db, base);
  const pub = await createTempAdmin(db); adminIds.push(pub.id);
  const wri = await createTempAdmin(db, { role: "blog_writer" }); adminIds.push(wri.id);
  publisher = await apiLogin(base, pub); writer = await apiLogin(base, wri); anonymous = await apiClient(base);
  let author1, author2, category1, category2, tag1, tag2, countryId, A, B;

  await check("migration 0012: Blog tables, columns, permissions and writer role exist", async () => {
    const [cols] = await db`select count(*)::int n from information_schema.columns where table_name='cms_blog_posts' and column_name in ('author_id','category_id','country_id','featured','featured_order','workflow_status','writer_id','editor_id','reviewer_id','review_notes','scheduled_for','scheduled_version','scheduled_by','schedule_error','legacy_key')`;
    assert.equal(cols.n, 15);
    const [tables] = await db`select count(*)::int n from information_schema.tables where table_name in ('cms_blog_authors','cms_blog_categories','cms_blog_tags','cms_blog_post_tags','cms_blog_review_events')`;
    assert.equal(tables.n, 5);
    const perms = await db`select r.name, p.permission_key from admin_role_permissions rp join admin_roles r on r.id=rp.role_id join admin_permissions p on p.id=rp.permission_id where p.permission_key like 'cms.blog.%' order by 1,2`;
    assert.ok(perms.some((x) => x.name === "content_admin" && x.permission_key === "cms.blog.publish"));
    assert.ok(perms.some((x) => x.name === "blog_writer" && x.permission_key === "cms.blog.write"));
    assert.ok(!perms.some((x) => x.name === "blog_writer" && x.permission_key === "cms.blog.publish"), "writers cannot publish");
  });

  await check("authors, categories (topic + country) and tags: create, unique slug, search, safe delete/archive", async () => {
    countryId = (await db`select id from countries order by sort_order limit 1`)[0].id;
    const mk = async (path, body) => { const r = await json(await publisher.post(path, { data: body })); assert.equal(r.status, 201, `${path} ${JSON.stringify(r.body)}`); return r.body.data; };
    author1 = await mk("/api/admin/blog-authors", { name: `Test Author A ${run}`, slug: `test-author-a-${run}`, designation: "Counsellor (test)", bio: "Synthetic test profile.", social: { linkedin: "https://www.linkedin.com/in/example" } }); taxonomy.author.push(author1.id);
    author2 = await mk("/api/admin/blog-authors", { name: `Test Author B ${run}`, slug: `test-author-b-${run}` }); taxonomy.author.push(author2.id);
    category1 = await mk("/api/admin/blog-categories", { name: `Guides ${run}`, slug: `guides-${run}` }); taxonomy.category.push(category1.id);
    category2 = await mk("/api/admin/blog-categories", { name: `Country news ${run}`, slug: `country-news-${run}`, kind: "country", countryId }); taxonomy.category.push(category2.id);
    tag1 = await mk("/api/admin/blog-tags", { name: `MBBS ${run}`, slug: `mbbs-${run}` }); taxonomy.tag.push(tag1.id);
    tag2 = await mk("/api/admin/blog-tags", { name: `Visa ${run}`, slug: `visa-${run}` }); taxonomy.tag.push(tag2.id);
    assert.equal((await publisher.post("/api/admin/blog-tags", { data: { name: "dup", slug: `mbbs-${run}` } })).status(), 409, "duplicate slug refused");
    assert.equal((await publisher.post("/api/admin/blog-categories", { data: { name: "x", slug: `x-${run}`, kind: "country" } })).status(), 400, "country category needs a country");
    assert.equal((await publisher.post("/api/admin/blog-authors", { data: { name: "x", slug: `x-${run}`, social: { linkedin: "javascript:alert(1)" } } })).status(), 400, "unsafe social URL refused");
    assert.equal((await writer.post("/api/admin/blog-tags", { data: { name: "w", slug: `w-${run}` } })).status(), 403, "writers cannot manage taxonomy");
    const found = (await json(await publisher.get(`/api/admin/blog-authors?q=${encodeURIComponent(`author a ${run}`)}`))).body.data;
    assert.equal(found.length, 1);
  });

  await check("templates: approved default design and nine built-in starter templates are read-only", async () => {
    const list = (await json(await publisher.get("/api/admin/blog-templates"))).body.data;
    const builtIn = list.filter((t) => t.builtIn);
    assert.deepEqual(builtIn.map((t) => t.name), ["Default Blog Template", "Blank Article", "Educational Guide", "University Guide", "Country Guide", "News Article", "Event Article", "Comparison Article", "Student Story", "FAQ Article"]);
    assert.ok(builtIn[0].components.length >= 5, "the saved professional default design is available without manual template selection");
    assert.ok(builtIn.find((t) => t.name === "Educational Guide").components.length >= 8);
    assert.equal((await publisher.delete("/api/admin/blog-templates/builtin:faq-article")).status(), 409);
  });

  const guide = (await json(await publisher.get("/api/admin/blog-templates"))).body.data.find((t) => t.name === "Educational Guide");
  const news = (await json(await publisher.get("/api/admin/blog-templates"))).body.data.find((t) => t.name === "News Article");
  const article = (overrides) => ({
    title: `Blog A ${run} MBBS guide`, slug: `blog-a-${run}`, subtitle: "Synthetic test article A.", category: "", author: "", authorImage: "", publishDate: "Nov 14, 2026", readTime: 0, tags: [],
    featuredImage: "/blog/center.jpg", featuredImageAlt: "Test cover", featuredImageCaption: "",
    seo: { title: `MBBS guide test ${run}`, description: "A synthetic meta description long enough to be a useful summary for search result snippets in this test.", canonical: "", robotsIndex: true, robotsFollow: true, ogTitle: "", ogDescription: "", ogImage: "", schemaType: "BlogPosting" },
    components: guide.components.map((c) => ({ ...structuredClone(c), id: randomUUID() })), featured: false, featuredOrder: 0,
    authorId: author1.id, categoryId: category1.id, countryId: "", tagIds: [tag1.id, tag2.id], primaryKeyword: "mbbs guide", secondaryKeywords: [], introduction: `Unique intro for A ${run} about the MBBS guide.`,
    toc: { enabled: true, mode: "auto", items: [] }, legacySource: "", ...overrides,
  });

  await check("Blog A (Educational Guide): created by a writer with author, category, tags; display names come from records", async () => {
    const comps = article().components;
    comps[2].content.heading = "Overview"; comps[2].content.text = `Body of A ${run} with an [internal link](/contact-us) and [source](https://www.nmc.org.in/).`;
    comps[4].content.heading = "Overview"; comps[4].content.text = "Second Overview section text."; // duplicate heading on purpose (unique anchors)
    const r = await json(await writer.post("/api/admin/blogs", { data: article({ components: comps, author: "Spoofed name", category: "Spoofed" }) }));
    assert.equal(r.status, 201, JSON.stringify(r.body));
    A = r.body.data; postIds.add(A.id);
    assert.equal(A.draft.author, author1.name, "author name taken from the profile");
    assert.equal(A.draft.category, category1.name);
    assert.deepEqual(A.draft.tags, [`MBBS ${run}`, `Visa ${run}`]);
    assert.equal(A.writerId, wri.id);
    const links = await db`select count(*)::int n from cms_blog_post_tags where post_id=${A.id}`; assert.equal(links[0].n, 2);
  });

  await check("workflow: writer submits; cannot approve/publish/schedule; publisher requests changes (note required), approves; invalid transitions refused", async () => {
    const wf = async (client, body) => json(await client.post(`/api/admin/blogs/${A.id}/workflow`, { data: body }));
    const v = async () => (await db`select draft_version from cms_blog_posts where id=${A.id}`)[0].draft_version;
    assert.equal((await wf(writer, { action: "approve", note: "", expectedVersion: await v() })).status, 403);
    assert.equal((await json(await writer.post(`/api/admin/blogs/${A.id}/publish`, { data: { expectedVersion: await v() } }))).status, 403);
    assert.equal((await wf(writer, { action: "schedule", scheduledFor: new Date(Date.now() + 3600e3).toISOString(), expectedVersion: await v() })).status, 403);
    assert.equal((await wf(publisher, { action: "approve", note: "", expectedVersion: await v() })).status, 409, "draft cannot be approved directly");
    assert.equal((await wf(writer, { action: "submit_review", note: "", expectedVersion: await v() })).status, 200);
    assert.equal((await wf(publisher, { action: "request_changes", note: "", expectedVersion: await v() })).status, 400, "note required");
    assert.equal((await wf(publisher, { action: "request_changes", note: "Add sources", expectedVersion: await v() })).status, 200);
    assert.equal((await wf(writer, { action: "submit_review", note: "", expectedVersion: await v() })).status, 200);
    assert.equal((await wf(publisher, { action: "approve", note: "Looks good", expectedVersion: await v() })).status, 200);
    assert.equal((await wf(publisher, { action: "assign", reviewerId: pub.id, editorId: pub.id })).status, 200);
    const [row] = await db`select workflow_status, reviewer_id from cms_blog_posts where id=${A.id}`; assert.equal(row.workflow_status, "approved"); assert.equal(row.reviewer_id, pub.id);
    const events = await db`select action from cms_blog_review_events where post_id=${A.id} order by created_at`;
    assert.deepEqual(events.map((e) => e.action), ["created", "submit_review", "request_changes", "submit_review", "approve", "assigned"]);
  });

  await check("security: anonymous 401, cross-site 403, unsafe link/canonical/media refused, duplicate & reserved slugs 409, stale save 409", async () => {
    assert.equal((await anonymous.get("/api/admin/blogs")).status(), 401);
    assert.equal((await publisher.post("/api/admin/blogs", { data: article({ slug: `x-${run}` }), headers: { Origin: "https://attacker.example" } })).status(), 403);
    const bad = article({ slug: `bad-${run}` }); bad.components[2].content.text = "[x](javascript:alert(1))";
    assert.equal((await publisher.post("/api/admin/blogs", { data: bad })).status(), 400);
    assert.equal((await publisher.post("/api/admin/blogs", { data: article({ slug: `bad2-${run}`, seo: { ...article().seo, canonical: "javascript:alert(1)" } }) })).status(), 400);
    assert.equal((await publisher.post("/api/admin/blogs", { data: article({ slug: `bad3-${run}`, featuredImage: `/uploads/cms/${randomUUID()}.webp` }) })).status(), 400, "unknown media");
    assert.equal((await publisher.post("/api/admin/blogs", { data: article({ slug: A.slug }) })).status(), 409);
    assert.equal((await publisher.post("/api/admin/blogs", { data: article({ slug: "author" }) })).status(), 409, "reserved");
    assert.equal((await publisher.post("/api/admin/blogs", { data: article({ slug: "how-studying-abroad-can-catapult-your-career" }) })).status(), 409, "built-in slug");
    assert.equal((await publisher.put(`/api/admin/blogs/${A.id}`, { data: { article: article(), expectedVersion: 999 } })).status(), 409, "stale version");
  });

  await check("publish A (featured): public article, metadata, canonical, robots, Open Graph, JSON-LD, TOC anchors, author link", async () => {
    const current = (await json(await publisher.get(`/api/admin/blogs/${A.id}`))).body.data;
    const saved = await json(await publisher.put(`/api/admin/blogs/${A.id}`, { data: { article: { ...current.draft, featured: true, featuredOrder: 0 }, expectedVersion: current.draftVersion } }));
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const pubRes = await json(await publisher.post(`/api/admin/blogs/${A.id}/publish`, { data: { expectedVersion: saved.body.data.draftVersion } }));
    assert.equal(pubRes.status, 200, JSON.stringify(pubRes.body));
    const page = await html(`/collections/blog/${A.slug}`);
    assert.equal(page.status, 200);
    assert.ok(page.text.includes(`Unique intro for A ${run}`), "own introduction");
    assert.match(page.text, new RegExp(`<title>MBBS guide test ${run}</title>`));
    assert.match(page.text, new RegExp(`<link rel="canonical" href="[^"]*/collections/blog/${A.slug}"`));
    assert.match(page.text, /<meta name="robots" content="index, follow"/);
    assert.match(page.text, new RegExp(`<meta property="og:title" content="MBBS guide test ${run}"`));
    assert.match(page.text, /"@type":"BlogPosting"/); assert.match(page.text, /"@type":"BreadcrumbList"/);
    assert.ok(page.text.includes(`/collections/blog/author/test-author-a-${run}`), "author profile link");
    const ids = [...page.text.matchAll(/id="(section-\d+-overview)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, "duplicate headings get unique anchors");
    assert.ok(ids.length >= 2, `both repeated Overview headings have anchors; found ${JSON.stringify([...page.text.matchAll(/id="([^"]+)"/g)].map((match) => match[1]).filter((id) => id.startsWith("section-")))}`);
    for (const id of ids) assert.ok(page.text.includes(`href="#${id}"`), `TOC links to ${id}`);
    assert.ok(!/javascript:/i.test(page.text.match(/<main[\s\S]*<\/main>/)?.[0] ?? ""));
    const listing = await html("/collections/blog");
    assert.ok(listing.text.includes(`/collections/blog/${A.slug}`), "listing card links to A");
    const author = await html(`/collections/blog/author/test-author-a-${run}`);
    assert.equal(author.status, 200); assert.ok(author.text.includes(A.title) || author.text.includes(`Blog A ${run}`));
  });

  await check("draft isolation: saving a new draft of a published article does not change the public page", async () => {
    const current = (await json(await publisher.get(`/api/admin/blogs/${A.id}`))).body.data;
    const r = await json(await publisher.put(`/api/admin/blogs/${A.id}`, { data: { article: { ...current.draft, introduction: `UNPUBLISHED EDIT ${run}` }, expectedVersion: current.draftVersion } }));
    assert.equal(r.status, 200);
    assert.ok(!(await html(`/collections/blog/${A.slug}`)).text.includes(`UNPUBLISHED EDIT ${run}`));
  });

  await deferredCheck("Blog B (News template, other author/category): schedule → not public, not in sitemap; exact scheduled revision published by the scheduler (idempotent, concurrent-safe)", async () => {
    const created = await json(await publisher.post("/api/admin/blogs", { data: article({ title: `Blog B ${run} news`, slug: `blog-b-${run}`, components: news.components.map((c) => ({ ...structuredClone(c), id: randomUUID() })), authorId: author2.id, categoryId: category2.id, tagIds: [tag2.id], introduction: `Scheduled intro B ${run}.`, seo: { ...article().seo, title: `News B ${run}` } }) }));
    assert.equal(created.status, 201, JSON.stringify(created.body)); B = created.body.data; postIds.add(B.id);
    assert.equal(B.countryId, countryId, "country inherited from the country category");
    const when = new Date(Date.now() + 3600e3).toISOString();
    const sched = await json(await publisher.post(`/api/admin/blogs/${B.id}/workflow`, { data: { action: "schedule", scheduledFor: when, expectedVersion: B.draftVersion, timezone: "Asia/Kolkata" } }));
    assert.equal(sched.status, 200, JSON.stringify(sched.body));
    const scheduledVersion = sched.body.data.scheduledVersion;
    // A later, unrelated edit must stay a draft after the scheduled publication.
    const later = await json(await publisher.put(`/api/admin/blogs/${B.id}`, { data: { article: { ...created.body.data.draft, introduction: `LATER EDIT ${run}` }, expectedVersion: sched.body.data.draftVersion } }));
    assert.equal(later.status, 200);
    assert.equal((await html(`/collections/blog/${B.slug}`)).status, 404, "not public before its time");
    assert.ok(!(await html("/collections/blog/sitemap.xml")).text.includes(B.slug), "scheduled article not in sitemap");
    assert.equal((await json(await publisher.post(`/api/admin/blogs/${B.id}/workflow`, { data: { action: "schedule", scheduledFor: new Date(Date.now() - 60e3).toISOString(), expectedVersion: later.body.data.draftVersion } }))).status, 400, "past time refused");
    // Controlled test time: move the schedule into the past, then run two scheduler calls at once.
    await db`update cms_blog_posts set scheduled_for = now() - interval '1 second' where id=${B.id}`;
    assert.ok(secret.length >= 32, "BLOG_SCHEDULER_SECRET must match the test server");
    assert.equal((await anonymous.post("/api/internal/blog-scheduler", { headers: { Authorization: "Bearer wrong" } })).status(), 401);
    const [one, two] = await Promise.all([1, 2].map(() => anonymous.post("/api/internal/blog-scheduler", { headers: { Authorization: `Bearer ${secret}` } }).then(json)));
    assert.equal(one.status, 200); assert.equal(two.status, 200);
    const published = [...one.body.data.outcomes, ...two.body.data.outcomes].filter((o) => o.id === B.id && o.result === "published");
    assert.equal(published.length, 1, "published exactly once");
    const [row] = await db`select status, published_version, draft_version, scheduled_for, published->>'introduction' intro, draft->>'introduction' draft_intro from cms_blog_posts where id=${B.id}`;
    assert.equal(row.status, "published"); assert.equal(row.published_version, scheduledVersion); assert.equal(row.scheduled_for, null);
    assert.equal(row.intro, `Scheduled intro B ${run}.`, "the exact scheduled revision is live"); assert.equal(row.draft_intro, `LATER EDIT ${run}`, "later edit stays a draft");
    const again = await json(await anonymous.post("/api/internal/blog-scheduler", { headers: { Authorization: `Bearer ${secret}` } }));
    assert.ok(!again.body.data.outcomes.some((o) => o.id === B.id), "re-run is a no-op");
    const page = await html(`/collections/blog/${B.slug}`);
    assert.equal(page.status, 200); assert.ok(page.text.includes(`Scheduled intro B ${run}`)); assert.ok(!page.text.includes(`Unique intro for A ${run}`), "independent content");
  });

  await deferredCheck("schedule cancellation; featured placement deterministic (A featured, B not)", async () => {
    const created = await json(await publisher.post("/api/admin/blogs", { data: article({ title: `Blog C ${run}`, slug: `blog-c-${run}`, featured: true }) }));
    postIds.add(created.body.data.id);
    const s = await json(await publisher.post(`/api/admin/blogs/${created.body.data.id}/workflow`, { data: { action: "schedule", scheduledFor: new Date(Date.now() + 7200e3).toISOString(), expectedVersion: created.body.data.draftVersion } }));
    assert.equal(s.status, 200);
    assert.equal((await json(await publisher.post(`/api/admin/blogs/${created.body.data.id}/workflow`, { data: { action: "cancel_schedule" } }))).status, 200);
    assert.equal((await db`select scheduled_for from cms_blog_posts where id=${created.body.data.id}`)[0].scheduled_for, null);
    assert.equal((await db`select featured from cms_blog_posts where id=${created.body.data.id}`)[0].featured, false, "draft featured flag does not touch the live listing");
    const listing = (await html("/collections/blog")).text;
    const first = listing.indexOf(`/collections/blog/${A.slug}`);
    assert.ok(first >= 0 && first < listing.indexOf(`/collections/blog/${B.slug}`), "featured A precedes B");
  });

  await check("SEO: sitemap includes published indexable articles + author page; excludes noindex, drafts; robots.txt", async () => {
    let sm = (await html("/collections/blog/sitemap.xml")).text;
    assert.ok(sm.includes(`/collections/blog/${A.slug}`) && sm.includes(`/collections/blog/${B.slug}`));
    assert.ok(sm.includes(`/collections/blog/author/test-author-a-${run}`)); assert.ok(!sm.includes(`blog-c-${run}`), "draft excluded");
    const current = (await json(await publisher.get(`/api/admin/blogs/${B.id}`))).body.data;
    const saved = await json(await publisher.put(`/api/admin/blogs/${B.id}`, { data: { article: { ...current.draft, seo: { ...current.draft.seo, robotsIndex: false } }, expectedVersion: current.draftVersion } }));
    await publisher.post(`/api/admin/blogs/${B.id}/publish`, { data: { expectedVersion: saved.body.data.draftVersion } });
    sm = (await html("/collections/blog/sitemap.xml")).text;
    assert.ok(!sm.includes(`/collections/blog/${B.slug}`), "noindex excluded");
    assert.match((await html(`/collections/blog/${B.slug}`)).text, /<meta name="robots" content="noindex, follow"/);
    const robots = (await html("/robots.txt")).text;
    assert.match(robots, /Disallow: \/admin/); assert.match(robots, /Sitemap: .*\/collections\/blog\/sitemap\.xml/);
  });

  await check("slug change of a published article → 301 to the new URL; redirect validation (loop, chain, conflict, open redirect)", async () => {
    const current = (await json(await publisher.get(`/api/admin/blogs/${A.id}`))).body.data;
    const saved = await json(await publisher.put(`/api/admin/blogs/${A.id}`, { data: { article: { ...current.draft, slug: `blog-a-renamed-${run}` }, expectedVersion: current.draftVersion } }));
    assert.equal(saved.status, 200);
    assert.equal((await html(`/collections/blog/${A.slug}`)).status, 200, "old URL live until publication");
    await publisher.post(`/api/admin/blogs/${A.id}/publish`, { data: { expectedVersion: saved.body.data.draftVersion } });
    const old = await html(`/collections/blog/${A.slug}`);
    assert.ok([301, 308].includes(old.status), `permanent redirect (${old.status})`); assert.ok(old.location.endsWith(`/collections/blog/blog-a-renamed-${run}`));
    assert.equal((await html(`/collections/blog/blog-a-renamed-${run}`)).status, 200);
    const post = async (body) => json(await publisher.post("/api/admin/blog-redirects", { data: body }));
    assert.equal((await post({ oldPath: `/collections/blog/z-${run}`, newPath: `/collections/blog/z-${run}` })).status, 400, "loop");
    assert.equal((await post({ oldPath: `/collections/blog/z-${run}`, newPath: `/collections/blog/${A.slug}` })).status, 409, "chain");
    assert.equal((await post({ oldPath: `/collections/blog/blog-a-renamed-${run}`, newPath: "/" })).status, 409, "active article");
    assert.equal((await post({ oldPath: `/collections/blog/z-${run}`, newPath: "https://attacker.example/" })).status, 400, "no open redirect");
    assert.equal((await post({ oldPath: `/collections/blog/z-${run}`, newPath: `/collections/blog/blog-a-renamed-${run}` })).status, 201);
  });

  await check("revisions: restore an earlier revision as a new draft; archive removes the article; restore makes it a draft", async () => {
    const current = (await json(await publisher.get(`/api/admin/blogs/${A.id}`))).body.data;
    const restored = await json(await publisher.post(`/api/admin/blogs/${A.id}/workflow`, { data: { action: "restore_revision", version: 1, expectedVersion: current.draftVersion } }));
    assert.equal(restored.status, 200); assert.equal(restored.body.data.draftVersion, current.draftVersion + 1);
    assert.equal(restored.body.data.publishedVersion, current.publishedVersion, "published revision untouched");
    assert.equal((await json(await publisher.post(`/api/admin/blogs/${A.id}/archive`, { data: {} }))).status, 200);
    assert.equal((await html(`/collections/blog/blog-a-renamed-${run}`)).status, 404);
    assert.equal((await json(await publisher.post(`/api/admin/blogs/${A.id}/workflow`, { data: { action: "restore" } }))).status, 200);
    assert.equal((await db`select status from cms_blog_posts where id=${A.id}`)[0].status, "draft");
    assert.equal((await publisher.delete(`/api/admin/blog-tags/${tag1.id}`)).status(), 409, "tag in use cannot be deleted");
  });

  await check("dashboard API: counts from real rows, filters (author, category, tag, status, search), pagination", async () => {
    const list = await json(await publisher.get(`/api/admin/blogs?q=${run}&pageSize=2&page=1`));
    assert.equal(list.status, 200); assert.equal(list.body.data.length, 2); assert.ok(list.body.pagination.total >= 3);
    const [real] = await db`select count(*)::int total, count(*) filter (where status='published')::int published, count(*) filter (where status='archived')::int archived from cms_blog_posts`;
    assert.equal(list.body.counts.total, real.total); assert.equal(list.body.counts.published, real.published); assert.equal(list.body.counts.archived, real.archived);
    assert.deepEqual((await json(await publisher.get(`/api/admin/blogs?authorId=${author2.id}`))).body.data.map((r) => r.id), [B.id]);
    assert.ok((await json(await publisher.get(`/api/admin/blogs?tagId=${tag2.id}`))).body.data.some((r) => r.id === B.id));
    assert.ok((await json(await publisher.get(`/api/admin/blogs?categoryId=${category2.id}&status=published`))).body.data.every((r) => r.status === "published"));
    assert.equal((await publisher.get("/api/admin/blogs?status=bogus")).status(), 400);
  });

  await check("enquiry from an article reaches Leads with the article as source page", async () => {
    const email = `blog-${run}@test.invalid`;
    const r = await anonymous.post("/api/leads", { data: { form: "free-counselling", idempotencyKey: randomUUID(), formPage: `/collections/blog/${B.slug}`, fields: { name: `Blog Test ${run}`, phone: "+91 98765 43210", email, message: "Synthetic enquiry" } } });
    assert.equal(r.status(), 201, await r.text());
    const [lead] = await db`select source_page from leads where email=${email}`; assert.equal(lead.source_page, `/collections/blog/${B.slug}`);
    await db`delete from lead_notifications where lead_id in (select id from leads where email=${email})`; await db`delete from leads where email=${email}`;
  });

  await check("legacy import (12 original articles): dry run, import, same public URLs/cards/featured, legacy body kept, idempotent, unpublished import never falls back", async () => {
    taxonomyBefore = { tags: (await db`select id from cms_blog_tags`).map((r) => r.id), categories: (await db`select id from cms_blog_categories`).map((r) => r.id) };
    const before = await html("/collections/blog");
    const plan = (await json(await publisher.get("/api/admin/blogs/import-legacy"))).body.data;
    assert.equal(plan.length, 12); assert.ok(plan.every((p) => p.action === "import"));
    const imported = (await json(await publisher.post("/api/admin/blogs/import-legacy", { data: {} }))).body.data;
    assert.equal(imported.filter((p) => p.action === "import").length, 12);
    for (const row of await db`select id from cms_blog_posts where legacy_key is not null`) postIds.add(row.id);
    const after = await html("/collections/blog");
    for (const p of plan) {
      const count = (after.text.match(new RegExp(`href="/collections/blog/${p.slug}"`, "g")) ?? []).length;
      const was = (before.text.match(new RegExp(`href="/collections/blog/${p.slug}"`, "g")) ?? []).length;
      assert.equal(count, was, `${p.slug}: same number of card links as before (${was})`);
    }
    const featured = plan.find((p) => p.featured);
    const legacyPage = await html(`/collections/blog/${featured.slug}`);
    assert.equal(legacyPage.status, 200);
    assert.ok(legacyPage.text.includes("Embark on a transformative journey with our comprehensive guide to studying abroad"), "original shared body still rendered");
    const rerun = (await json(await publisher.post("/api/admin/blogs/import-legacy", { data: {} }))).body.data;
    assert.ok(rerun.every((p) => p.action === "skip"), "re-run imports nothing");
    const [first] = await db`select id from cms_blog_posts where legacy_key=${featured.slug}`;
    await publisher.post(`/api/admin/blogs/${first.id}/unpublish`, { data: {} });
    assert.equal((await html(`/collections/blog/${featured.slug}`)).status, 404, "no static fallback after unpublish");
    assert.ok(!(await html("/collections/blog")).text.includes(`href="/collections/blog/${featured.slug}"`), "not in listing");
  });
} finally {
  // Cleanup: only records created here.
  try {
    if (postIds.size) {
      const ids = [...postIds];
      await db`delete from cms_page_redirects where created_by in ${db(adminIds)}`;
      await db`delete from cms_blog_posts where id in ${db(ids)}`;
    }
    await db`delete from cms_blog_posts where created_by in ${db(adminIds)}`;
    await db`delete from cms_blog_tags where id in ${db(taxonomy.tag.length ? taxonomy.tag : [randomUUID()])}`;
    await db`delete from cms_blog_categories where id in ${db(taxonomy.category.length ? taxonomy.category : [randomUUID()])}`;
    await db`delete from cms_blog_authors where id in ${db(taxonomy.author.length ? taxonomy.author : [randomUUID()])}`;
    // Categories/tags created by the legacy import (named after the original articles) — only unused ones.
    if (taxonomyBefore) {
      await db`delete from cms_blog_tags t where t.id not in ${db(taxonomyBefore.tags.length ? taxonomyBefore.tags : [randomUUID()])} and not exists (select 1 from cms_blog_post_tags pt where pt.tag_id=t.id)`;
      await db`delete from cms_blog_categories c where c.id not in ${db(taxonomyBefore.categories.length ? taxonomyBefore.categories : [randomUUID()])} and not exists (select 1 from cms_blog_posts p where p.category_id=c.id)`;
    }
  } catch (error) { console.log("cleanup error", error.message); }
  await Promise.all([publisher?.dispose(), writer?.dispose(), anonymous?.dispose()].map((p) => p?.catch?.(() => {})));
  await removeTempAdmins(db, adminIds);
  const [left] = await db`select (select count(*)::int from cms_blog_posts) posts, (select count(*)::int from cms_blog_authors) authors, (select count(*)::int from cms_blog_tags) tags, (select count(*)::int from cms_blog_categories) categories`;
  await release();
  const passed = results.filter((r) => r.result === "PASS").length;
  const failed = results.filter((r) => r.result === "FAIL").length;
  const deferred = results.filter((r) => r.result === "DEFERRED").length;
  fs.writeFileSync("work/blog-cms-test-results.json", JSON.stringify({ run, passed, failed, deferred, results, left }, null, 2));
  console.log(JSON.stringify({ passed, failed, deferred, left }, null, 2));
  if (results.some((r) => r.result === "FAIL")) process.exitCode = 1;
}
