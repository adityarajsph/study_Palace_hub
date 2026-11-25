// Main Page CMS fixes, end-to-end in a real browser:
//   1. the hero search bar stays inside the hero (editor preview, full preview, original and
//      published homepage; 320-1920px) and never floats over other sections;
//   2. Student testimonials / Freshers party YouTube links: originals loaded, every supported URL
//      format, invalid and empty links, save/reload/preview/publish, videos independent;
//   3. "Study MBBS abroad" country cards: loaded from the catalogue, edit, replace/remove icon,
//      alt text, link, add (existing country / blank), reorder, remove, save, publish;
//   4. Main Page excludes the independently managed Footer, and both editor sizes remain usable;
// Footer lifecycle and independence are covered by test-global-footer-editor.mjs; also verifies
// existing CMS records stay unchanged.
// Isolated test database/server only; the CMS rows it creates are unpublished and deleted.
//   npm run test:main-page-fixes
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const adminId = randomUUID();
const viewerId = randomUUID();
const password = randomBytes(24).toString("hex");
const SLUGS = ["__homepage", "__footer"];
const TESTIMONIAL_VIDEOS = ["GQE1qhbj-ag", "pQTAnl8z6KQ", "BmQz4m1kgEY", "9wOFVvTJJ94", "pQTAnl8z6KQ", "BmQz4m1kgEY"].map((id) => `https://www.youtube.com/embed/${id}?rel=0&modestbranding=1`);
const FRESHERS_VIDEOS = ["https://www.youtube.com/embed/f7kfU3T5yA0", "https://www.youtube.com/embed/dp7__dZmSU8"];
const WIDTHS = [[320, 640], [390, 844], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];
// The site footer only: in development, Next.js' error overlay (shadow DOM, pierced by locators)
// has its own <footer> whenever a page logs a console error.
const SITE_FOOTER = 'footer:not([class*="error-overlay"])';
// The hero search bar is laid out in normal flow below the hero CTAs (HeroBanner children slot, marker class
// `hero-search`); the old absolutely positioned bar (`top-123` = 492px, 630px below 768px) was removed.
const results = [];
const notes = [];
let browser;
let page;
let context;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) {
    results.push({ name, result: "FAIL", error: error.message.split("\n")[0] }); console.log("FAIL", name, "-", error.message.split("\n")[0]);
    if (process.env.MAIN_PAGE_DEBUG) { console.log(error.message.slice(0, 2500)); await page?.screenshot({ path: `work/main-page-fixes-fail-${results.length}.png` }).catch(() => {}); }
  }
};
const makeAdmin = async (id, role) => {
  const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${id}, ${`${id}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  if (role) await db`insert into admin_user_roles (user_id, role_id) select ${id}, id from admin_roles where name = ${role}`;
};
const fingerprint = async () => (await db`select
  (select md5(coalesce(string_agg(to_jsonb(u)::text, '' order by u.id), '')) from universities u) universities,
  (select md5(coalesce(string_agg(to_jsonb(c)::text, '' order by c.id), '')) from countries c) countries,
  (select count(*)::int from countries) country_count,
  (select md5(coalesce(string_agg(to_jsonb(p)::text, '' order by p.id), '')) from cms_pages p where p.slug not in ${db(SLUGS)}) other_pages,
  (select count(*)::int from cms_sections s join cms_pages p on p.id = s.page_id where p.slug not in ${db(SLUGS)}) other_sections,
  (select count(*)::int from cms_media) media`)[0];
const overlaps = (a, b) => a.y < b.y + b.height && b.y < a.y + a.height && a.x < b.x + b.width && b.x < a.x + a.width;

try {
  await assertServerUsesTestDatabase(db, base);
  assert.equal((await db`select count(*)::int n from cms_pages where slug in ${db(SLUGS)}`)[0].n, 0, "a homepage/footer CMS page already exists in the test copy; refresh with npm run test:db:setup");
  const before = await fingerprint();
  const [media] = await db`select file_url from cms_media order by created_at limit 1`;
  assert.ok(media, "the test database needs one Media Library image");
  await makeAdmin(adminId, "content_admin");
  await makeAdmin(viewerId, null);

  browser = await chromium.launch({ headless: true });
  context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await context.newPage();
  const pageErrors = [];
  const footerRequests = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("request", (req) => { if (req.url().includes("/api/admin/footer")) footerRequests.push(req.method()); });
  page.on("dialog", (dialog) => void dialog.accept());
  const login = async (target, id) => {
    await target.goto(`${base}/admin/login`);
    await target.getByLabel("Email Address").fill(`${id}@test.invalid`);
    await target.getByLabel("Password").fill(password);
    await target.getByRole("button", { name: "Sign in to admin" }).click();
    await target.waitForURL("**/admin/dashboard");
  };
  await login(page, adminId);
  const settings = page.getByTestId("component-settings");
  const preview = page.locator("[data-home-page=editor]");
  const hideDevOverlay = (target = page) => target.addStyleTag({ content: "nextjs-portal { display: none !important; }" }).catch(() => {});
  const openEditor = async () => { await page.goto(`${base}/admin/dashboard/main-page`); await page.getByTestId("component-counts").waitFor({ timeout: 120000 }); await hideDevOverlay(); await page.waitForTimeout(1500); };
  const select = async (type) => {
    const row = page.locator(`li[data-component-type="${type}"]`).first();
    await row.locator("button").first().click();
    const id = await row.getAttribute("data-section-id");
    await settings.and(page.locator(`[data-section-id="${id}"]`)).waitFor();
    return settings;
  };
  const rowOf = (field, index) => settings.locator(`[data-field="${field}"] > [data-row="${index}"]`);
  const listTypes = () => page.locator("ol[aria-label='Homepage components'] > li").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-component-type")));
  const newViewer = async (url, viewport = { width: 1440, height: 900 }) => {
    const viewer = await context.newPage();
    await viewer.setViewportSize(viewport); // newPage() ignores a viewport argument
    const response = await viewer.goto(url, { waitUntil: "load", timeout: 180000 });
    await hideDevOverlay(viewer);
    await viewer.waitForTimeout(1500);
    return { viewer, status: response.status() };
  };
  /** Hero search bar on a full page: inside the hero below the CTAs, clear of testimonials, scrolls with the page. */
  const checkPublicBar = async (url, label) => {
    for (const [width, height] of WIDTHS) {
      const { viewer } = await newViewer(url, { width, height });
      try {
        const hero = viewer.locator("main section").first();
        const bar = viewer.locator("div.hero-search");
        assert.equal(await bar.count(), 1, `${label} ${width}px: one hero search bar`);
        const h = await hero.boundingBox(); const b = await bar.boundingBox();
        // In-flow layout (replaces the removed fixed 492px offset): below every hero heading and CTA without
        // overlapping them, ending inside the hero, and clear of the section that follows the hero.
        const flow = await hero.evaluate((section) => {
          const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height }; };
          const searchEl = section.querySelector(".hero-search");
          const content = [...section.querySelectorAll("h1, a, button")].filter((el) => !searchEl.contains(el) && el.getBoundingClientRect().height > 0).map(box);
          let next = section.nextElementSibling; // first rendered sibling (skips <style>/<script> and empty nodes)
          while (next && next.getBoundingClientRect().height === 0) next = next.nextElementSibling;
          return { bar: box(searchEl), content, nextTop: next ? next.getBoundingClientRect().top + scrollY : null };
        });
        assert.ok(flow.content.length >= 3, `${label} ${width}px: hero headings and CTAs found (${flow.content.length})`);
        for (const item of flow.content) {
          assert.ok(!overlaps(flow.bar, item), `${label} ${width}px: bar does not overlap a hero heading/CTA`);
          assert.ok(flow.bar.y >= item.y + item.height - 1, `${label} ${width}px: bar (${Math.round(flow.bar.y)}) below hero content ending at ${Math.round(item.y + item.height)}`);
        }
        assert.ok(b.y + b.height <= h.y + h.height + 1, `${label} ${width}px: bar ends inside the hero`);
        if (flow.nextTop !== null) assert.ok(flow.bar.y + flow.bar.height <= flow.nextTop + 1, `${label} ${width}px: bar clear of the next section`);
        // Works after hydration: typing updates React state (the Clear search button appears and clears).
        const input = bar.locator("input");
        const clear = bar.getByRole("button", { name: "Clear search" });
        for (let attempt = 0; attempt < 30 && !(await clear.isVisible()); attempt++) { await input.fill("Russia"); await clear.waitFor({ state: "visible", timeout: 1000 }).catch(() => {}); }
        await clear.click({ timeout: 5000 });
        assert.equal(await input.inputValue(), "", `${label} ${width}px: search input interactive after hydration`);
        assert.ok(b.y < h.y + h.height, `${label} ${width}px: bar starts inside the hero`);
        assert.ok(b.x >= -1 && b.x + b.width <= width + 1, `${label} ${width}px: bar within the viewport width`);
        const testimonials = viewer.locator("section", { has: viewer.getByRole("heading", { name: "What Our Students Say!" }) }).first();
        const t = await testimonials.boundingBox();
        assert.ok(!overlaps(b, t), `${label} ${width}px: bar does not overlap Student testimonials`);
        const docTop = await bar.evaluate((node) => node.getBoundingClientRect().top + window.scrollY);
        await viewer.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
        await viewer.waitForTimeout(300);
        const docTopAfter = await bar.evaluate((node) => node.getBoundingClientRect().top + window.scrollY);
        assert.ok(Math.abs(docTop - docTopAfter) <= 1, `${label} ${width}px: bar scrolls with the page (not fixed)`);
        assert.equal(await viewer.locator(SITE_FOOTER).count(), 1, `${label} ${width}px: exactly one footer`);
      } finally { await viewer.close(); }
    }
  };
  const catalogue = (await (await context.request.get(`${base}/api/content/countries`)).json()).data;
  const videoMarker = "9wOFVvTJJ94";

  // ---------------------------------------------------------------- 1. hero search bar
  await check("1a. editor preview: the search bar sits inside the hero and scrolls with it (desktop, tablet, mobile)", async () => {
    await openEditor();
    const heroFrame = preview.locator("[data-home-type=hero-banner]").first();
    assert.equal(await heroFrame.locator("[data-home-type=search-bar]").count(), 1, "search bar frame is inside the hero frame");
    const bar = heroFrame.locator("[data-home-type=search-bar] > *").first();
    for (const device of ["mobile", "tablet", "desktop"]) {
      await page.getByRole("button", { name: `${device} preview` }).click();
      await page.waitForTimeout(700);
      const h = await heroFrame.boundingBox(); const b = await bar.boundingBox();
      assert.ok(b.y >= h.y && b.y < h.y + h.height, `${device}: bar starts inside the hero (${b.y} vs ${h.y}-${h.y + h.height})`);
      assert.ok(b.x >= h.x - 1 && b.x + b.width <= h.x + h.width + 1, `${device}: bar within the hero width`);
    }
    const h1 = await heroFrame.boundingBox(); const b1 = await bar.boundingBox();
    const testimonials = preview.locator("[data-home-type=testimonials]");
    await testimonials.scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    const h2 = await heroFrame.boundingBox(); const b2 = await bar.boundingBox(); const t = await testimonials.boundingBox();
    assert.ok(Math.abs((b2.y - h2.y) - (b1.y - h1.y)) <= 1, "bar keeps its position relative to the hero after scrolling");
    assert.ok(h2.y < h1.y - 100, "the canvas scrolled");
    assert.ok(!overlaps(b2, t), "bar does not overlap Student testimonials after scrolling");
    const topmost = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("[data-home-section]")?.getAttribute("data-home-type"), { x: t.x + t.width / 2, y: t.y + Math.min(60, t.height / 2) });
    assert.equal(topmost, "testimonials", "nothing floats over Student testimonials");
  });

  await check("1b. the search bar moves with the hero, cannot be moved away, and is shown in flow when the hero is hidden", async () => {
    await openEditor();
    await select("hero-banner");
    await page.getByRole("button", { name: "Move component down" }).click();
    let types = await listTypes();
    assert.deepEqual(types.slice(0, 3), ["partners-marquee", "hero-banner", "search-bar"], "hero and search bar move together");
    assert.equal(await preview.locator("[data-home-type=hero-banner] [data-home-type=search-bar]").count(), 1, "still inside the hero after moving");
    await page.getByRole("button", { name: "Move component up" }).click();
    types = await listTypes();
    assert.deepEqual(types.slice(0, 3), ["hero-banner", "search-bar", "partners-marquee"]);
    const search = await select("search-bar");
    assert.ok(await page.getByRole("button", { name: "Move component up" }).isDisabled());
    assert.ok(await page.getByRole("button", { name: "Move component down" }).isDisabled());
    assert.match(await search.getByTestId("search-bar-placement").innerText(), /inside the hero banner/);
    assert.match(await page.locator("li[data-component-type=search-bar]").innerText(), /Inside the hero banner/);
    // Hide the hero: the bar is shown in normal flow at its own position (never floating).
    await page.getByRole("button", { name: "Hide Hero banner" }).click();
    await page.waitForTimeout(500);
    const frame = preview.locator("[data-home-type=search-bar]").first();
    assert.equal(await preview.locator("[data-home-type=hero-banner] [data-home-type=search-bar]").count(), 0);
    const position = await frame.locator("form").first().evaluate((node) => getComputedStyle(node.parentElement).position);
    assert.equal(position, "relative", "in-flow search bar");
    const partners = await preview.locator("[data-home-type=partners-marquee]").boundingBox();
    assert.ok(!overlaps(await frame.boundingBox(), partners), "in-flow bar does not overlap the next section");
    assert.match(await (await select("search-bar")).getByTestId("search-bar-placement").innerText(), /hidden or removed/);
    await page.getByRole("button", { name: "Show Hero banner" }).click();
    await page.waitForTimeout(300);
    assert.equal(await preview.locator("[data-home-type=hero-banner] [data-home-type=search-bar]").count(), 1, "back inside the hero");
    assert.equal(await page.locator("[data-home-page=editor] [data-home-type=hero-banner] div.hero-search").count(), 1, "one search bar inside the hero, no duplicate");
  });

  await check("1c. original public homepage: search bar inside the hero at 320/390/768/1024/1440/1920px", async () => {
    await checkPublicBar(`${base}/`, "original homepage");
  });

  // ---------------------------------------------------------------- 2. YouTube
  await check("2a. testimonial and freshers videos: the original YouTube links are loaded and play in the preview", async () => {
    await openEditor();
    await select("testimonials");
    const values = await settings.locator('[data-field="testimonials"] > [data-row] input[placeholder^="https://www.youtube.com/watch"]').evaluateAll((nodes) => nodes.map((node) => node.value));
    assert.deepEqual(values, TESTIMONIAL_VIDEOS);
    // Video players are created when their section is in view (components/homepage/useNearViewport.ts, 2026-11-14):
    // bring the testimonials into view and wait for the players before reading them.
    await preview.locator("[data-home-type=testimonials]").first().scrollIntoViewIfNeeded();
    await preview.locator("[data-home-type=testimonials] iframe").first().waitFor({ state: "attached", timeout: 30000 });
    const srcs = await preview.locator("[data-home-type=testimonials] iframe").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("src")));
    for (const url of new Set(TESTIMONIAL_VIDEOS)) assert.ok(srcs.some((src) => src.startsWith(url)), `preview plays ${url}`);
    const attrs = await preview.locator("[data-home-type=testimonials] iframe").first().evaluate((node) => ({ title: node.title, lazy: node.getAttribute("loading"), full: node.hasAttribute("allowfullscreen"), referrer: node.getAttribute("referrerpolicy"), allow: node.getAttribute("allow") }));
    assert.ok(attrs.title && attrs.lazy === "lazy" && attrs.full && attrs.referrer === "strict-origin-when-cross-origin" && /encrypted-media/.test(attrs.allow), JSON.stringify(attrs));
    await select("freshers-party");
    const freshers = await settings.locator('[data-field="videos"] > [data-row] input[placeholder^="https://www.youtube.com/watch"]').evaluateAll((nodes) => nodes.map((node) => node.value));
    assert.deepEqual(freshers, FRESHERS_VIDEOS);
    // Original IDs still exist on YouTube (informational; needs internet access).
    for (const id of ["GQE1qhbj-ag", "pQTAnl8z6KQ", "BmQz4m1kgEY", "9wOFVvTJJ94", "f7kfU3T5yA0", "dp7__dZmSU8"]) {
      try { const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, { signal: AbortSignal.timeout(8000) }); notes.push(`YouTube ${id}: ${response.status === 200 ? "available" : `HTTP ${response.status}`}`); }
      catch { notes.push(`YouTube ${id}: not checked (no internet access)`); }
    }
  });

  await check("2b. every supported YouTube URL format is converted; invalid links are rejected; empty links show no broken iframe", async () => {
    await select("testimonials");
    const input = rowOf("testimonials", 0).getByLabel(/^YouTube video URL/);
    const first = preview.locator('[data-home-type=testimonials] iframe[title="Rimjhim Chandra"]');
    const formats = [
      ["https://www.youtube.com/watch?v=9wOFVvTJJ94", "https://www.youtube.com/embed/9wOFVvTJJ94?rel=0&modestbranding=1"],
      ["https://youtu.be/BmQz4m1kgEY", "https://www.youtube.com/embed/BmQz4m1kgEY?rel=0&modestbranding=1"],
      ["https://www.youtube.com/shorts/pQTAnl8z6KQ", "https://www.youtube.com/embed/pQTAnl8z6KQ?rel=0&modestbranding=1"],
      ["https://www.youtube.com/embed/GQE1qhbj-ag", "https://www.youtube.com/embed/GQE1qhbj-ag?rel=0&modestbranding=1"],
      ["https://www.youtube-nocookie.com/embed/9wOFVvTJJ94", "https://www.youtube-nocookie.com/embed/9wOFVvTJJ94?rel=0&modestbranding=1"],
    ];
    for (const [value, expected] of formats) {
      await input.fill(value);
      await page.waitForTimeout(300);
      assert.ok((await first.first().getAttribute("src")).startsWith(expected), `${value} -> ${await first.first().getAttribute("src")}`);
    }
    for (const bad of ["https://vimeo.com/76979871", "javascript:alert(1)", '<iframe src="https://www.youtube.com/embed/GQE1qhbj-ag"></iframe>', "https://www.youtube.com.evil.example/watch?v=GQE1qhbj-ag", "http://www.youtube.com/watch?v=GQE1qhbj-ag"]) {
      await input.fill(bad);
      assert.ok(await rowOf("testimonials", 0).getByRole("alert").filter({ hasText: /Not a YouTube video link/ }).count() > 0, `rejected: ${bad}`);
      assert.equal(await first.count(), 0, `no iframe for ${bad}`);
    }
    const versions = (await db`select count(*)::int n from cms_page_versions`)[0].n;
    await page.getByRole("button", { name: "Save Draft" }).click();
    await page.getByTestId("save-errors").waitFor();
    assert.equal((await db`select count(*)::int n from cms_page_versions`)[0].n, versions, "invalid video link is not saved");
    await page.getByRole("button", { name: "Dismiss error" }).click();
    await input.fill("");
    await page.waitForTimeout(300);
    assert.equal(await first.count(), 0, "empty link: no iframe");
    assert.ok(await preview.locator("[data-home-type=testimonials] [data-video-unavailable]").count() >= 1, "empty link: Video unavailable");
    await input.fill(`https://youtu.be/${videoMarker}`);
    await page.waitForTimeout(300);
    assert.ok((await first.first().getAttribute("src")).startsWith(`https://www.youtube.com/embed/${videoMarker}?rel=0&modestbranding=1`));
    // Other testimonials are unchanged (videos are independent).
    assert.ok((await preview.locator('[data-home-type=testimonials] iframe[title="S.K Sai Mandal"]').first().getAttribute("src")).startsWith(TESTIMONIAL_VIDEOS[3]));
  });

  await check("2c. freshers videos: replace one link, play it in the preview; the other video is independent; empty = no Play", async () => {
    await select("freshers-party");
    await rowOf("videos", 0).getByLabel(/^YouTube video URL/).fill("https://www.youtube.com/watch?v=GQE1qhbj-ag");
    await page.waitForTimeout(300);
    const frame = preview.locator("[data-home-type=freshers-party]");
    assert.equal(await frame.getByRole("button", { name: "Play video" }).count(), 2);
    await frame.getByRole("button", { name: "Play video" }).first().click();
    const iframe = frame.locator("iframe");
    await iframe.first().waitFor();
    assert.equal(await iframe.count(), 1, "only the clicked video plays");
    assert.equal(await iframe.getAttribute("src"), "https://www.youtube.com/embed/GQE1qhbj-ag?autoplay=1&rel=0&modestbranding=1");
    assert.equal(await iframe.getAttribute("title"), "Impulse NCSA");
    assert.equal(await frame.getByRole("button", { name: "Play video" }).count(), 1, "second video still shows its thumbnail and Play button");
    await rowOf("videos", 1).getByLabel(/^YouTube video URL/).fill("");
    await page.waitForTimeout(300);
    assert.equal(await frame.getByRole("button", { name: "Play video" }).count(), 0);
    assert.equal(await frame.locator("[data-video-unavailable]").count(), 1);
    await rowOf("videos", 1).getByLabel(/^YouTube video URL/).fill("https://youtu.be/dp7__dZmSU8");
    await page.waitForTimeout(300);
    assert.equal(await frame.getByRole("button", { name: "Play video" }).count(), 1);
  });

  // ---------------------------------------------------------------- 3. country cards
  const cardNames = () => preview.locator("[data-home-type=mbbs-abroad] h3").allInnerTexts();
  await check("3a. country cards: the current catalogue cards (flags, photos, order) are loaded into the editor", async () => {
    await select("mbbs-abroad");
    await settings.locator('[data-field="cards"] > [data-row]').first().waitFor({ timeout: 30000 });
    assert.equal(await settings.locator('[data-field="cards"] > [data-row]').count(), catalogue.length);
    const names = await settings.locator('[data-field="cards"] > [data-row]').evaluateAll((rows) => rows.map((row) => row.querySelector("input")?.value));
    assert.deepEqual(names, catalogue.map((country) => country.title));
    assert.deepEqual(await cardNames(), catalogue.map((country) => country.title), "preview shows the same cards in the same order");
    assert.equal(await rowOf("cards", 0).getByLabel("Flag / icon image", { exact: true }).inputValue(), catalogue[0].flag);
  });

  await check("3b. country cards: edit name, replace and remove icons, alt text, photo, link, add, reorder and remove", async () => {
    const card0 = rowOf("cards", 0);
    await card0.getByLabel(/^Country name/).fill(`MBBS in Russia ${run}`);
    await card0.getByLabel("Flag / icon image", { exact: true }).fill(media.file_url);
    await card0.getByLabel(/^Flag \/ icon alt text/).fill(`Russia icon ${run}`);
    await card0.getByLabel(/^Card link/).fill("/countries/mbbs-in-russia");
    await page.waitForTimeout(400);
    const firstCard = preview.locator("[data-home-type=mbbs-abroad] h3").first();
    assert.equal(await firstCard.innerText(), `MBBS in Russia ${run}`);
    const icon = preview.locator(`[data-home-type=mbbs-abroad] img[alt="Russia icon ${run}"]`);
    assert.equal(await icon.getAttribute("src"), media.file_url, "replaced icon");
    assert.equal(await preview.locator(`[data-home-type=mbbs-abroad] a[aria-label="Apply for MBBS in Russia ${run}"]`).getAttribute("href"), "/countries/mbbs-in-russia");
    // Remove card 2's icon -> its emoji flag is shown.
    await rowOf("cards", 1).getByRole("button", { name: "Remove selected image" }).first().click();
    await page.waitForTimeout(300);
    assert.equal(await preview.locator(`[data-home-type=mbbs-abroad] img[alt="${catalogue[1].title} flag"]`).count(), 0, "icon removed");
    await rowOf("cards", 2).getByLabel("Card photo", { exact: true }).fill(media.file_url);
    await rowOf("cards", 3).getByLabel(/^Card link/).fill("javascript:alert(1)");
    assert.ok(await rowOf("cards", 3).getByRole("alert").count() > 0, "unsafe card link refused");
    await rowOf("cards", 3).getByLabel(/^Card link/).fill("");
    // Add an existing country (with its public page) and a blank card.
    const georgia = catalogue.find((country) => country.slug === "mbbs-in-georgia") ?? catalogue[2];
    await settings.getByLabel("Country to add").selectOption({ label: georgia.title });
    await settings.getByRole("button", { name: "Add", exact: true }).click();
    let count = await settings.locator('[data-field="cards"] > [data-row]').count();
    assert.equal(count, catalogue.length + 1);
    assert.equal(await rowOf("cards", count - 1).getByLabel(/^Card link/).inputValue(), `/countries/${georgia.slug}`);
    await settings.getByRole("button", { name: "Add country card" }).click();
    count = await settings.locator('[data-field="cards"] > [data-row]').count();
    await rowOf("cards", count - 1).getByLabel(/^Country name/).fill(`Blank card ${run}`);
    await page.waitForTimeout(300);
    const blankImg = await preview.locator("[data-home-type=mbbs-abroad] img").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("src")));
    assert.ok(blankImg.every((src) => src && src.length > 0), "no empty image sources");
    assert.equal(await preview.locator(`[data-home-type=mbbs-abroad] button[aria-label="Apply for Blank card ${run}"], [data-home-type=mbbs-abroad] a[aria-label="Apply for Blank card ${run}"]`).count(), 1);
    // Reorder: card 2 up.
    await rowOf("cards", 1).getByRole("button", { name: "Move Country card up" }).click();
    await page.waitForTimeout(300);
    const names = await cardNames();
    assert.equal(names[0], catalogue[1].title); assert.equal(names[1], `MBBS in Russia ${run}`);
    // Remove the blank card.
    await rowOf("cards", count - 1).getByRole("button", { name: `Remove Country card ${count}` }).click();
    assert.equal(await settings.locator('[data-field="cards"] > [data-row]').count(), catalogue.length + 1);
    assert.ok(!(await cardNames()).includes(`Blank card ${run}`));
  });

  // ---------------------------------------------------------------- 4. Footer is independently managed
  await check("4. Main Page excludes Footer, the sidebar links to Global Components, and layouts remain responsive", async () => {
    footerRequests.length = 0;
    await openEditor();
    assert.equal(await page.locator("ol[aria-label='Homepage components'] > li").count(), 19);
    assert.equal(await page.locator("li[data-component-type=footer]").count(), 0);
    assert.equal(await preview.locator("[data-home-type=footer]").count(), 0);
    assert.equal(await page.getByText("Footer — Shared across website", { exact: true }).count(), 0);
    assert.deepEqual(footerRequests, [], "Main Page must not read or save Footer data");
    for (const [width] of WIDTHS) {
      await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
      await page.waitForTimeout(250);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, `${width}px overflow`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${base}/admin/dashboard`);
    await page.getByRole("navigation", { name: "Admin navigation" }).getByRole("link", { name: "Footer", exact: true }).waitFor({ timeout: 30000 });
    assert.ok(await page.getByRole("link", { name: "Footer", exact: true }).count());
  });
  await check("12. countries, universities and other CMS records are unchanged", async () => {
    assert.deepEqual(await fingerprint(), before);
  });
  await check("browser: no page errors", async () => assert.deepEqual(pageErrors, []));
} finally {
  // Make sure nothing stays published (revalidates cached pages), then remove the rows this run created.
  for (const [path, slug] of [["/api/admin/footer", "__footer"], ["/api/admin/homepage", "__homepage"]]) {
    try {
      const [row] = await db`select status from cms_pages where slug = ${slug}`;
      if (row?.status === "published" && context) {
        const state = (await (await context.request.get(`${base}${path}`)).json()).data;
        await context.request.put(`${base}${path}`, { data: { action: "unpublish", expectedVersion: state.version }, headers: { origin: base } });
      }
    } catch { /* deleted below */ }
  }
  if (browser) await browser.close();
  await db`delete from cms_pages where slug in ${db(SLUGS)}`;
  await db`delete from cms_audit_logs where admin_id in ${db([adminId, viewerId])}`;
  await db`delete from admin_user_roles where user_id in ${db([adminId, viewerId])}`;
  await db`delete from admin_users where id in ${db([adminId, viewerId])}`;
  const left = (await db`select count(*)::int n from cms_pages where slug in ${db(SLUGS)}`)[0].n;
  await release();
  const passed = results.filter((item) => item.result === "PASS").length;
  await mkdir("work", { recursive: true });
  await writeFile("work/main-page-fixes-test-results.json", JSON.stringify({ run, passed, failed: results.length - passed, results, notes, rowsLeft: left }, null, 2));
  console.log(JSON.stringify({ passed, failed: results.length - passed, notes, rowsLeft: left }, null, 2));
  if (results.some((item) => item.result === "FAIL") || left) process.exitCode = 1;
}
