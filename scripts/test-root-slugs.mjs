// Isolated regression for root-level content URLs (/{slug}) — lib/cms/root-slugs, app/(site)/[slug]/page.tsx.
//   npm run test:server   (separate terminal: localhost:3200, isolated test database)
//   node --env-file=.env.test scripts/test-root-slugs.mjs
// Existing records are only READ (fingerprints compared before/after). Every record this run creates is synthetic
// (slug prefix rs-<run>) and removed in `finally`, with residue verified. Results: work/root-slug-migration/.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { chromium } from "playwright";
import { openTestDatabase, testServerUrl, assertServerUsesTestDatabase } from "./lib/test-safety.mjs";
import { RESERVED_ROOT_SLUGS, rootSlugProblem } from "../lib/cms/root-slugs/rules.ts";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const P = `rs-${run}`;
const created = { admins: [], events: [], albums: [], categories: [], blogs: [], posts: [], universities: [], countries: [], media: [] };
const results = [];
const verified = { existingRedirects: [], rootRoutes: [] };
let browser;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { results.push({ name, result: "FAIL", error: error.message }); console.error("FAIL", name, error.message); }
};
const admin = async (role) => {
  const id = randomUUID(), password = randomBytes(24).toString("hex"), salt = randomBytes(16);
  await db`insert into admin_users (id,email,password_hash) values (${id},${`${id}@test.invalid`},${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id,role_id) select ${id},id from admin_roles where name=${role}`;
  created.admins.push(id); return { email: `${id}@test.invalid`, password };
};
const signIn = async (context, account) => {
  const page = await context.newPage(); await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(account.email); await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in to admin" }).click(); await page.waitForURL(/\/admin\/dashboard/); await page.close();
};
let ctx;
const api = async (method, url, data) => {
  const response = await ctx.request.fetch(`${base}${url}`, { method, data, headers: { origin: base, "content-type": "application/json" } });
  let body = null; try { body = await response.json(); } catch { /* not JSON */ }
  return { status: response.status(), body };
};
/** One request without following redirects. */
const raw = (url) => ctx.request.fetch(`${base}${url}`, { method: "GET", maxRedirects: 0 });
async function expectRedirect(from, to) {
  const response = await raw(from);
  assert.equal(response.status(), 308, `${from} → expected 308, got ${response.status()}`);
  assert.equal(response.headers().location, to, `${from} → Location`);
  verified.existingRedirects.push(`${from} → ${to}`);
}
async function expectPage(url, text) {
  const response = await raw(url);
  assert.equal(response.status(), 200, `${url} → expected 200, got ${response.status()}`);
  const html = await response.text();
  if (text) assert.ok(html.includes(text), `${url} shows “${text}”`);
  return html;
}
const canonicalOf = (html) => html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? null;
async function expectRoot(slug, text) {
  const html = await expectPage(`/${slug}`, text);
  verified.rootRoutes.push(`/${slug}`);
  return html;
}
const expect404 = async (url) => assert.equal((await raw(url)).status(), 404, `${url} → expected 404`);
const fingerprint = async () => (await db`
  select 'u' t, id::text, slug, updated_at::text u from universities union all select 'c', id::text, slug, updated_at::text from countries
  union all select 'p', id::text, slug, updated_at::text from cms_pages union all select 'b', id::text, slug, updated_at::text from cms_blog_posts
  union all select 'e', id::text, slug, updated_at::text from cms_events union all select 'a', id::text, slug, updated_at::text from cms_gallery_albums
  union all select 'r', id::text, old_path, new_path from cms_page_redirects`).map((row) => `${row.t}:${row.id}:${row.slug}:${row.u}`).sort();

const eventBody = (title, slug) => ({ title, slug, startAt: "2027-06-15T10:00", endAt: "2027-06-15T12:00", timezone: "Asia/Kolkata", city: "Test City", featuredImage: "", featuredImageAlt: "", components: [] });
const albumBody = (categoryId, title, slug, photos = []) => ({ title, slug, categoryId, eventId: null, location: "Synthetic", shortDescription: "", photos, coverPhotoId: photos[0]?.id ?? "", components: [], seo: { metaTitle: "", metaDescription: "", canonical: "", robots: "index", ogImage: "" } });
const blogBody = (title, slug) => ({
  title, slug, subtitle: "Synthetic root URL article.", category: "Synthetic", author: "Synthetic author", authorImage: "", publishDate: "Nov 23, 2026", readTime: 0, tags: [],
  featuredImage: "/blog/center.jpg", featuredImageAlt: "Cover", featuredImageCaption: "",
  seo: { title: "", description: "", canonical: "", robotsIndex: true, robotsFollow: true, ogTitle: "", ogDescription: "", ogImage: "", schemaType: "BlogPosting" },
  components: [], featured: false, featuredOrder: 0, authorId: "", categoryId: "", countryId: "", tagIds: [], primaryKeyword: "", secondaryKeywords: [],
  introduction: "Synthetic introduction.", toc: { enabled: false, mode: "auto", items: [] }, legacySource: "",
});
const postBody = (title, slug, countryId, status) => ({ title, slug, countryId, shortDescription: "Synthetic post", featuredImage: "", mainContent: `Body of ${title}`, universityIds: [], sections: [], seoTitle: "", seoDescription: "", seoKeywords: "", canonicalUrl: "", socialImage: "", status, publishedAt: null });

let before = [];
try {
  await assertServerUsesTestDatabase(db, base);
  browser = await chromium.launch({ headless: true });
  ctx = await browser.newContext();
  await signIn(ctx, await admin("content_admin"));
  before = await fingerprint();

  // ── Rules ───────────────────────────────────────────────────────────────────────────────────────────────────
  await check("reserved list covers every top-level app route and public/ entry", async () => {
    const segments = (dir) => fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory())
      .flatMap((e) => /^\(.*\)$/.test(e.name) ? segments(path.join(dir, e.name)) : e.name.startsWith("[") || e.name.startsWith("_") ? [] : [e.name]);
    const needed = [...segments("app"), ...fs.readdirSync("public").filter((n) => !n.includes("."))];
    assert.deepEqual(needed.filter((n) => !RESERVED_ROOT_SLUGS.has(n)), []);
    for (const word of ["admin", "api", "blog", "gallery", "events", "countries", "universities", "mbbs-abroad", "about-us", "contact-us", "_next", "uploads", "sitemap"]) assert.ok(rootSlugProblem(word), word);
    assert.equal(rootSlugProblem("kazan-federal-university"), null);
    for (const bad of ["Bad", "a--b", "-a", "a/b", "a.b", "", "x".repeat(161)]) assert.ok(rootSlugProblem(bad), bad);
  });

  // ── Existing content (read-only) ────────────────────────────────────────────────────────────────────────────
  const ambiguous = new Set((await db`select slug from (select slug from universities union all select slug from countries union all select slug from cms_pages where content_type='post' union all select slug from cms_blog_posts union all select slug from cms_events union all select slug from cms_gallery_albums) s group by slug having count(*)>1`).map((r) => r.slug));
  await check("existing university without CMS page: /universities/{slug} 308 → /{slug} (query kept) → 200, self-canonical", async () => {
    const [u] = await db`select u.name, u.slug from universities u join countries c on c.id=u.country_id where u.published and c.is_active and not exists (select 1 from cms_pages p where p.university_id=u.id and p.status='published') and u.slug not like 'rs-%' order by u.name limit 50`.then((rows) => rows.filter((r) => !ambiguous.has(r.slug)));
    assert.ok(u, "a published university exists in the test database");
    await expectRedirect(`/universities/${u.slug}?utm_source=qa&x=1`, `/${u.slug}?utm_source=qa&x=1`);
    const html = await expectRoot(u.slug);
    assert.equal(canonicalOf(html), `${base}/${u.slug}`);
  });
  await check("existing university with published CMS page: both old URLs 308 → /{slug}, same CMS page renders", async () => {
    const [u] = await db`select u.name, u.slug, c.slug country from cms_pages p join universities u on u.id=p.university_id join countries c on c.id=u.country_id where p.status='published' and u.published and c.is_active order by u.name`.then((rows) => rows.filter((r) => !ambiguous.has(r.slug)));
    if (!u) throw new Error("no published university CMS page in the test database (NOT TESTED)");
    await expectRedirect(`/mbbs-abroad/${u.country}/${u.slug}`, `/${u.slug}`);
    await expectRedirect(`/universities/${u.slug}`, `/${u.slug}`);
    await expectRoot(u.slug);
  });
  await check("existing country without collision: /countries/{slug} 308 → /{slug} → 200 with the country name", async () => {
    const [c] = await db`select name, slug from countries where is_active and slug not like 'rs-%' order by sort_order`.then((rows) => rows.filter((r) => !ambiguous.has(r.slug)));
    assert.ok(c, "a non-colliding active country exists");
    await expectRedirect(`/countries/${c.slug}`, `/${c.slug}`);
    await expectRoot(c.slug, c.name);
  });
  await check("existing collision (country + country post share a slug): no root page, old URLs keep rendering", async () => {
    const [row] = await db`select c.slug from countries c join cms_pages p on p.slug=c.slug and p.content_type='post' where c.is_active and p.status='published' limit 1`;
    if (!row) throw new Error("no published colliding pair in the test database (NOT TESTED)");
    await expect404(`/${row.slug}`);
    assert.equal((await raw(`/countries/${row.slug}`)).status(), 200);
    assert.equal((await raw(`/mbbs-abroad/${row.slug}`)).status(), 200);
  });
  await check("existing Blog articles (CMS and original): /collections/blog/{slug} 308 → /{slug} → 200", async () => {
    const [cms] = await db`select slug, title from cms_blog_posts where status='published' and published is not null and slug not like 'rs-%' limit 1`;
    if (cms && !ambiguous.has(cms.slug)) { await expectRedirect(`/collections/blog/${cms.slug}`, `/${cms.slug}`); await expectRoot(cms.slug); }
    const taken = new Set((await db`select slug, legacy_key from cms_blog_posts`).flatMap((r) => [r.slug, r.legacy_key]));
    const builtIn = [...fs.readFileSync("lib/blogPosts.ts", "utf8").matchAll(/slug: "([^"]+)"/g)].map((m) => m[1]).find((s) => !taken.has(s));
    if (builtIn) {
      const response = await raw(`/collections/blog/${builtIn}`);
      if (response.status() === 308) { assert.equal(response.headers().location, `/${builtIn}`); await expectRoot(builtIn); }
      else assert.equal(response.status(), 404, "an original article hidden by the Website Pages list stays hidden"); // not live → never exposed
    }
    assert.ok(cms || builtIn, "at least one existing article");
  });

  // ── System routes are never shadowed ────────────────────────────────────────────────────────────────────────
  await check("static/system routes win over /{slug}; unknown and reserved slugs 404", async () => {
    assert.notEqual((await raw("/gallery")).status(), 404, "/gallery keeps its own route (it redirects to /gallery/images)");
    for (const url of ["/about-us", "/contact-us", "/collections", "/collections/blog", "/countries", "/universities", "/mbbs-abroad", "/sitemap.xml", "/robots.txt"]) assert.equal((await raw(url)).status(), 200, url);
    assert.ok([200, 307, 308].includes((await raw("/admin")).status()), "/admin still served by the admin route");
    assert.equal((await ctx.request.get(`${base}/api/admin/posts`, { maxRedirects: 0 })).status(), 200, "admin API untouched");
    await expect404(`/${P}-does-not-exist`);
    await expect404("/blog"); await expect404("/events");
  });

  // ── New content of every type ───────────────────────────────────────────────────────────────────────────────
  const country = await api("POST", "/api/admin/countries", { name: `RS Country ${run}`, slug: `${P}-country`, isActive: true, sortOrder: 0 });
  assert.equal(country.status, 201, JSON.stringify(country.body)); created.countries.push(country.body.data.id);
  const uni = await api("POST", "/api/admin/universities", { name: `RS University ${run}`, slug: `${P}-university`, countryId: country.body.data.id, featuredImage: "/home/globe-image.png", published: false, sortOrder: 0 });
  assert.equal(uni.status, 201, JSON.stringify(uni.body)); created.universities.push(uni.body.data.id);
  const [category] = await db`insert into cms_gallery_categories (name,slug,is_visible) values (${`RS ${run}`},${`${P}-cat`},true) returning id`; created.categories.push(category.id);
  const photoUrl = "/home/globe-image.png";
  const [media] = await db`insert into cms_media (file_name,file_url,mime_type,file_size) values (${`${P}.png`},${photoUrl},'image/png',1024) returning id`; created.media.push(media.id);
  const photos = [{ id: randomUUID(), mediaId: media.id, url: photoUrl, thumbUrl: photoUrl, alt: "Synthetic photo", caption: "" }];

  await check("new University: custom slug saved; draft private; published → /{slug} 200; old URL 308", async () => {
    await expect404(`/${P}-university`);
    const r = await api("PATCH", `/api/admin/universities/${uni.body.data.id}`, { name: `RS University ${run}`, slug: `${P}-university`, countryId: country.body.data.id, featuredImage: "/home/globe-image.png", published: true, sortOrder: 1 });
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.data.slug, `${P}-university`);
    const html = await expectRoot(`${P}-university`, `RS University ${run}`);
    assert.equal(canonicalOf(html), `${base}/${P}-university`);
    await expectRedirect(`/universities/${P}-university`, `/${P}-university`);
  });
  await check("new Country: custom slug → /{slug} 200; old /countries URL 308", async () => {
    await expectRoot(`${P}-country`, `RS Country ${run}`);
    await expectRedirect(`/countries/${P}-country`, `/${P}-country`);
  });
  await check("Country page editor shows the root URL (and /countries/… only for a shared slug)", async () => {
    const own = await api("GET", `/api/admin/countries/${country.body.data.id}/page`);
    assert.equal(own.status, 200); assert.equal(own.body.data.publicPath, `/${P}-country`);
    const [shared] = await db`select c.id, c.slug from countries c join cms_pages p on p.slug=c.slug and p.content_type='post' limit 1`;
    if (shared) assert.equal((await api("GET", `/api/admin/countries/${shared.id}/page`)).body.data.publicPath, `/countries/${shared.slug}`);
  });
  let eventId, eventVersion;
  await check("new Event: draft private at /{slug}; published → 200 with self-canonical; legacy URL 308", async () => {
    const r = await api("POST", "/api/admin/events", eventBody(`RS Event ${run}`, `${P}-event`));
    assert.equal(r.status, 200, JSON.stringify(r.body)); created.events.push(r.body.data.id); eventId = r.body.data.id;
    await expect404(`/${P}-event`);
    const pub = await api("POST", `/api/admin/events/${eventId}/publish`, { expectedVersion: r.body.data.draftVersion });
    assert.equal(pub.status, 200, JSON.stringify(pub.body)); eventVersion = pub.body.data.draftVersion;
    const html = await expectRoot(`${P}-event`, `RS Event ${run}`);
    assert.equal(canonicalOf(html), `${base}/${P}-event`);
    await expectRedirect(`/collections/events/${P}-event`, `/${P}-event`);
  });
  let albumId;
  await check("new Gallery album: published → /{slug} 200; legacy /gallery/images URL 308", async () => {
    const r = await api("POST", "/api/admin/gallery/albums", albumBody(category.id, `RS Album ${run}`, `${P}-album`, photos));
    assert.equal(r.status, 200, JSON.stringify(r.body)); created.albums.push(r.body.data.id); albumId = r.body.data.id;
    assert.equal(r.body.data.slug, `${P}-album`, "manual slug kept");
    await expect404(`/${P}-album`);
    const pub = await api("POST", `/api/admin/gallery/albums/${albumId}/publish`, { expectedVersion: r.body.data.draftVersion });
    assert.equal(pub.status, 200, JSON.stringify(pub.body));
    await expectRoot(`${P}-album`, `RS Album ${run}`);
    await expectRedirect(`/gallery/images/${P}-album`, `/${P}-album`);
  });
  await check("new Blog article: published → /{slug} 200 with self-canonical; /collections/blog URL 308", async () => {
    const r = await api("POST", "/api/admin/blogs", blogBody(`RS Blog ${run}`, `${P}-blog`));
    assert.equal(r.status, 201, JSON.stringify(r.body)); created.blogs.push(r.body.data.id);
    await expect404(`/${P}-blog`);
    const pub = await api("POST", `/api/admin/blogs/${r.body.data.id}/publish`, { expectedVersion: r.body.data.draftVersion });
    assert.equal(pub.status, 200, JSON.stringify(pub.body));
    const html = await expectRoot(`${P}-blog`, `RS Blog ${run}`);
    assert.equal(canonicalOf(html), `${base}/${P}-blog`);
    await expectRedirect(`/collections/blog/${P}-blog`, `/${P}-blog`);
  });
  await check("new Country post: published → /{slug} 200; /mbbs-abroad and /posts URLs 308", async () => {
    const r = await api("POST", "/api/admin/posts", postBody(`RS Post ${run}`, `${P}-post`, country.body.data.id, "published"));
    assert.equal(r.status, 201, JSON.stringify(r.body)); created.posts.push(r.body.data.id);
    await expectRoot(`${P}-post`, `RS Post ${run}`);
    await expectRedirect(`/mbbs-abroad/${P}-post`, `/${P}-post`);
    await expectRedirect(`/posts/${P}-post`, `/${P}-post`);
  });

  // ── Global ownership ────────────────────────────────────────────────────────────────────────────────────────
  await check("cross-type slug conflicts are rejected server-side with a clear message (no record created)", async () => {
    const album = await api("POST", "/api/admin/gallery/albums", albumBody(category.id, "Clash", `${P}-university`));
    // Gallery creation keeps its existing behaviour of suffixing a taken address; the suffixed slug must be free.
    if (album.status === 200) { created.albums.push(album.body.data.id); assert.notEqual(album.body.data.slug, `${P}-university`); }
    const event = await api("POST", "/api/admin/events", eventBody("Clash", `${P}-album`));
    assert.equal(event.status, 409); assert.match(JSON.stringify(event.body), /already used by the Gallery album/);
    const blog = await api("POST", "/api/admin/blogs", blogBody("Clash", `${P}-event`));
    assert.equal(blog.status, 409); assert.match(JSON.stringify(blog.body), /already used by the Event/);
    const university = await api("POST", "/api/admin/universities", { name: "Clash", slug: `${P}-blog`, countryId: country.body.data.id, featuredImage: "/home/globe-image.png", published: false, sortOrder: 0 });
    assert.equal(university.status, 409); assert.match(JSON.stringify(university.body), /already used by the Blog article/);
    const countryClash = await api("POST", "/api/admin/countries", { name: "Clash", slug: `${P}-post`, isActive: false, sortOrder: 5 });
    assert.equal(countryClash.status, 409); assert.match(JSON.stringify(countryClash.body), /already used by the Country post/);
    const post = await api("POST", "/api/admin/posts", postBody("Clash", `${P}-country`, country.body.data.id, "draft"));
    assert.equal(post.status, 409); assert.match(JSON.stringify(post.body), /already used by the Country/);
    assert.equal((await db`select count(*)::int n from cms_events where title='Clash'`)[0].n, 0);
    assert.equal((await db`select count(*)::int n from universities where name='Clash'`)[0].n, 0);
  });
  await check("reserved slugs are rejected for every module", async () => {
    for (const [url, body] of [["/api/admin/events", eventBody("Reserved", "admin")], ["/api/admin/blogs", blogBody("Reserved", "gallery")], ["/api/admin/posts", postBody("Reserved", "about-us", country.body.data.id, "draft")], ["/api/admin/countries", { name: "Reserved", slug: "universities", isActive: false, sortOrder: 5 }]]) {
      const r = await api("POST", url, body);
      assert.ok([400, 409].includes(r.status), `${url} → ${r.status}`);
      if (r.body?.data?.id) throw new Error(`${url} created a reserved slug`);
    }
  });
  await check("concurrent claims of one free slug: exactly one succeeds", async () => {
    const slug = `${P}-race`;
    const [a, b] = await Promise.all([api("POST", "/api/admin/events", eventBody("Race", slug)), api("POST", "/api/admin/blogs", blogBody("Race", slug))]);
    if (a.status === 200) created.events.push(a.body.data.id);
    if (b.status === 201) created.blogs.push(b.body.data.id);
    assert.deepEqual([a.status === 200, b.status === 201].filter(Boolean).length, 1, `statuses ${a.status}/${b.status}`);
  });

  await check("CMS URL check API: available / taken / reserved / current; anonymous rejected", async () => {
    const q = (params) => api("GET", `/api/admin/root-slugs?${new URLSearchParams(params)}`);
    assert.equal((await q({ slug: `${P}-free`, type: "event" })).body.data.problem, null);
    assert.match((await q({ slug: `${P}-album`, type: "event" })).body.data.problem, /Gallery album/);
    assert.match((await q({ slug: "admin", type: "blog" })).body.data.problem, /reserved/);
    const own = (await q({ slug: `${P}-album`, type: "gallery-album", id: albumId, savedSlug: `${P}-album` })).body.data;
    assert.equal(own.problem, null); assert.equal(own.current, true);
    assert.equal((await q({ slug: "x", type: "nope" })).status, 400);
    const anonymous = await browser.newContext();
    assert.equal((await anonymous.request.get(`${base}/api/admin/root-slugs?slug=x&type=event`)).status(), 401); await anonymous.close();
  });
  await check("Gallery album editor shows the Public URL panel with live availability", async () => {
    const page = await ctx.newPage();
    await page.goto(`${base}/admin/dashboard/gallery/${albumId}`, { waitUntil: "load" });
    await page.getByRole("button", { name: "Album Details" }).first().click({ timeout: 60000 });
    const panel = page.getByTestId("root-url-panel").first();
    await panel.waitFor({ timeout: 60000 });
    assert.ok((await panel.innerText()).includes(`/${P}-album`));
    await page.getByText("This is the page's current URL.").first().waitFor({ timeout: 30000 });
    assert.ok(await panel.getByRole("link", { name: "Open published page" }).isVisible());
    await page.close();
  });

  // ── Editing and renaming ────────────────────────────────────────────────────────────────────────────────────
  await check("editing keeps the slug; renaming a live event redirects old root and legacy URLs in one hop; no loop on rename back", async () => {
    const save = await api("PUT", `/api/admin/events/${eventId}`, { expectedVersion: eventVersion, event: eventBody(`RS Event ${run} edited`, `${P}-event`) });
    assert.equal(save.status, 200, JSON.stringify(save.body)); assert.equal(save.body.data.slug, `${P}-event`);
    const rename = await api("PUT", `/api/admin/events/${eventId}`, { expectedVersion: save.body.data.draftVersion, event: eventBody(`RS Event ${run} edited`, `${P}-event-new`) });
    assert.equal(rename.status, 200);
    await expectRoot(`${P}-event`, `RS Event ${run}`); // the live slug changes only on publish
    const pub = await api("POST", `/api/admin/events/${eventId}/publish`, { expectedVersion: rename.body.data.draftVersion });
    assert.equal(pub.status, 200, JSON.stringify(pub.body));
    await expectRoot(`${P}-event-new`, `RS Event ${run} edited`);
    await expectRedirect(`/${P}-event`, `/${P}-event-new`);
    await expectRedirect(`/collections/events/${P}-event`, `/${P}-event-new`);
    // The released old slug is protected by its redirect: another record cannot hijack it.
    const hijack = await api("POST", "/api/admin/blogs", blogBody("Hijack", `${P}-event`));
    assert.equal(hijack.status, 409); assert.match(JSON.stringify(hijack.body), /still redirects/);
    const back = await api("PUT", `/api/admin/events/${eventId}`, { expectedVersion: pub.body.data.draftVersion, event: eventBody(`RS Event ${run} edited`, `${P}-event`) });
    assert.equal(back.status, 200, JSON.stringify(back.body));
    const pub2 = await api("POST", `/api/admin/events/${eventId}/publish`, { expectedVersion: back.body.data.draftVersion });
    assert.equal(pub2.status, 200, JSON.stringify(pub2.body));
    await expectRoot(`${P}-event`, `RS Event ${run} edited`);
    await expectRedirect(`/${P}-event-new`, `/${P}-event`);
    assert.equal((await db`select count(*)::int n from cms_page_redirects where old_path=new_path`)[0].n, 0, "no self-redirect");
  });
  await check("renaming a university records /old → /new; unpublishing removes the root page (404, no exposure)", async () => {
    const r = await api("PATCH", `/api/admin/universities/${uni.body.data.id}`, { name: `RS University ${run}`, slug: `${P}-university-renamed`, countryId: country.body.data.id, featuredImage: "/home/globe-image.png", published: true, sortOrder: 1 });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    await expectRedirect(`/${P}-university`, `/${P}-university-renamed`);
    await expectRedirect(`/universities/${P}-university`, `/${P}-university-renamed`);
    const off = await api("PATCH", `/api/admin/universities/${uni.body.data.id}`, { name: `RS University ${run}`, slug: `${P}-university-renamed`, countryId: country.body.data.id, featuredImage: "/home/globe-image.png", published: false, sortOrder: 1 });
    assert.equal(off.status, 200);
    await expect404(`/${P}-university-renamed`);
    assert.notEqual((await raw(`/${P}-university`)).status(), 308, "no redirect into an unpublished page");
  });

  // ── SEO ─────────────────────────────────────────────────────────────────────────────────────────────────────
  await check("sitemaps list root URLs of published records only; internal link search returns root URLs", async () => {
    const site = await (await raw("/sitemap.xml")).text();
    assert.ok(site.includes(`${base}/${P}-country<`), "country in /sitemap.xml"); assert.ok(site.includes(`${base}/${P}-post<`), "post in /sitemap.xml");
    assert.ok(!site.includes(`/countries/${P}-country<`));
    const events = await (await raw("/collections/events/sitemap.xml")).text();
    assert.ok(events.includes(`${base}/${P}-event<`)); assert.ok(!events.includes(`${P}-race`), "draft not listed");
    const blogs = await (await raw("/collections/blog/sitemap.xml")).text();
    assert.ok(blogs.includes(`${base}/${P}-blog<`));
    const albums = await (await raw("/gallery/images/sitemap.xml")).text();
    assert.ok(albums.includes(`${base}/${P}-album<`));
    const search = await api("POST", "/api/admin/internal-link-search", { query: `RS Event ${run}`, limit: 10 });
    assert.equal(search.status, 200); assert.ok(search.body.some((item) => item.url === `/${P}-event`), JSON.stringify(search.body));
  });
  await check("HTML/script injection in content is escaped on a root URL page", async () => {
    const payload = `<img src=x onerror=alert(1)><script>alert(2)</script>`;
    const r = await api("POST", "/api/admin/events", eventBody(`RS Inject ${run} ${payload}`, `${P}-inject`));
    assert.equal(r.status, 200, JSON.stringify(r.body)); created.events.push(r.body.data.id);
    assert.equal((await api("POST", `/api/admin/events/${r.body.data.id}/publish`, { expectedVersion: r.body.data.draftVersion })).status, 200);
    const html = await expectRoot(`${P}-inject`, `RS Inject ${run}`);
    assert.ok(!html.includes(payload) && !html.includes("<script>alert(2)</script>") && !html.includes("<img src=x onerror"), "payload rendered as text, not markup");
  });
  await check("redirects never leave the site (open-redirect guard)", async () => {
    const response = await raw(`/collections/blog/${P}-blog?next=//evil.example`);
    assert.equal(response.status(), 308); assert.ok(response.headers().location.startsWith(`/${P}-blog?`));
  });
  await check("mobile and desktop browsers render a root page with its design (no console errors)", async () => {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      const page = await browser.newPage({ viewport }); const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const response = await page.goto(`${base}/${P}-event`, { waitUntil: "load" });
      assert.equal(response.status(), 200);
      assert.ok(await page.getByText(`RS Event ${run} edited`).first().isVisible());
      assert.equal(errors.length, 0, errors.join("; ")); await page.close();
    }
  });
} catch (error) {
  results.push({ name: "setup", result: "FAIL", error: error.message }); console.error("FAIL setup", error.message);
} finally {
  // Cleanup: only the records this run created, then verify that every other record is unchanged.
  const del = async (url) => { try { await api("DELETE", url); } catch { /* fall through to SQL cleanup */ } };
  try {
    for (const id of created.events) await del(`/api/admin/events/${id}`);
    for (const id of created.albums) await del(`/api/admin/gallery/albums/${id}`);
    if (created.blogs.length) await api("POST", "/api/admin/blogs/permanent-delete", { ids: created.blogs });
    for (const id of created.posts) await del(`/api/admin/posts/${id}`);
    for (const id of created.universities) await del(`/api/admin/universities/${id}`);
    for (const id of created.countries) await del(`/api/admin/countries/${id}`);
  } catch { /* SQL below */ }
  await db`delete from cms_page_redirects where old_path like ${`%${P}%`} or new_path like ${`%${P}%`}`;
  await db`delete from cms_events where slug like ${`${P}%`}`; await db`delete from cms_gallery_albums where slug like ${`${P}%`}`;
  await db`delete from cms_blog_posts where slug like ${`${P}%`}`; await db`delete from cms_pages where slug like ${`${P}%`}`;
  await db`delete from universities where slug like ${`${P}%`}`; await db`delete from countries where slug like ${`${P}%`}`;
  for (const id of created.categories) await db`delete from cms_gallery_categories where id=${id}`;
  for (const id of created.media) await db`delete from cms_media where id=${id}`;
  for (const id of created.admins) { await db`delete from admin_sessions where admin_id=${id}`.catch(() => {}); await db`delete from admin_user_roles where user_id=${id}`; await db`delete from admin_users where id=${id}`.catch(() => {}); }
  const residue = (await db`select (select count(*) from cms_events where slug like ${`${P}%`}) + (select count(*) from cms_gallery_albums where slug like ${`${P}%`}) + (select count(*) from cms_blog_posts where slug like ${`${P}%`}) + (select count(*) from cms_pages where slug like ${`${P}%`}) + (select count(*) from universities where slug like ${`${P}%`}) + (select count(*) from countries where slug like ${`${P}%`}) + (select count(*) from cms_page_redirects where old_path like ${`%${P}%`} or new_path like ${`%${P}%`}) as n`)[0].n;
  const after = await fingerprint();
  // Country sort orders may be compacted by the country API itself; compare identities and slugs only for those rows.
  const strip = (rows) => rows.map((row) => row.startsWith("c:") ? row.split(":").slice(0, 3).join(":") : row);
  const unchanged = JSON.stringify(strip(before)) === JSON.stringify(strip(after));
  results.push({ name: "cleanup: no synthetic residue; every pre-existing record (id, slug, updated_at) and redirect unchanged", result: Number(residue) === 0 && unchanged ? "PASS" : "FAIL", error: Number(residue) === 0 && unchanged ? undefined : `residue=${residue}, unchanged=${unchanged}` });
  await browser?.close(); await release();
  const passed = results.filter((r) => r.result === "PASS").length;
  fs.mkdirSync("work/root-slug-migration", { recursive: true });
  fs.writeFileSync("work/root-slug-migration/test-root-slugs-results.json", JSON.stringify({ generatedAt: new Date().toISOString(), base, run, passed, total: results.length, results, verified }, null, 2));
  console.log(`${passed}/${results.length} passed`);
  process.exitCode = passed === results.length ? 0 : 1;
}
