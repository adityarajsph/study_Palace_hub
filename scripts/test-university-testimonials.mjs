// Student Testimonials layout regression on public University pages (shared component
// components/universities/studentTestimonials.tsx). Requires the *_test DB and CMS_TEST_URL. Every university,
// page and section here is synthetic and removed at the end.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { openTestDatabase, testServerUrl, assertServerUsesTestDatabase } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const results = [];
const created = [];
let browser;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) { results.push({ name, result: "FAIL", error: error instanceof Error ? error.message.split("\n")[0] : String(error) }); console.log("FAIL", name, "-", results.at(-1).error); }
};
const LONG = "This synthetic testimonial is intentionally long so that the card must grow to show every word. ".repeat(4).trim();
const PEOPLE = [
  { name: "Portrait Student", role: "MBBS 2025", quote: "Short quote.", image: "/home/team-sam.jpg" },
  { name: "Landscape Student", role: "MBBS 2024", quote: LONG, image: "/home/globe-image.png" },
  { name: "Square Student", role: "MBBS 2023", quote: "A medium length synthetic quote for the third card.", image: "/home/service-student.png" },
  { name: "No Photo Student", role: "MBBS 2022", quote: "No photograph was added for this student.", image: "" },
  { name: "Fifth Student", role: "MBBS 2021", quote: "Fifth card so that the carousel needs a second page.", image: "/home/team-sam.jpg" },
];

async function createPage(country, count) {
  const slug = `zz-tst-${run}-${count}`;
  const [university] = await db`insert into universities (name, slug, country, country_id, published) values (${`Testimonials ${run} ${count}`}, ${slug}, ${country.slug}, ${country.id}, true) returning id`;
  created.push(university.id);
  const [page] = await db`insert into cms_pages (title, slug, status, content_type, university_id, country_id, published_at) values (${`Testimonials ${run} ${count}`}, ${`${slug}-page`}, 'published', 'page', ${university.id}, ${country.id}, now()) returning id`;
  await db`insert into cms_sections (page_id, section_type, section_name, content, sort_order, is_visible) values (${page.id}, 'testimonials', 'Testimonials', ${db.json({ heading: "What Our Students Say", testimonials: PEOPLE.slice(0, count) })}, 0, true)`;
  return `/mbbs-abroad/${country.slug}/${slug}`;
}

/** Card, photo and footer geometry of the testimonials section as rendered. */
const measure = (page) => page.evaluate(() => {
  const track = document.querySelector(".student-testimonials-track");
  const t = track.getBoundingClientRect();
  const cards = [...track.querySelectorAll("article")].map((card) => {
    const c = card.getBoundingClientRect();
    const photo = card.querySelector("div.relative");
    const p = photo.getBoundingClientRect();
    const img = photo.querySelector("img");
    const footer = card.lastElementChild.getBoundingClientRect();
    const quote = card.querySelector("p");
    return {
      left: c.left, right: c.right, top: c.top, bottom: c.bottom,
      photoRatio: p.width / p.height, objectFit: img ? getComputedStyle(img).objectFit : "placeholder",
      footerTop: footer.top, footerBottom: footer.bottom,
      quoteClipped: quote.scrollHeight > quote.clientHeight + 1, quoteBottom: quote.getBoundingClientRect().bottom,
    };
  });
  return { trackLeft: t.left, trackRight: t.right, trackCenter: t.left + t.width / 2, scrollable: track.scrollWidth > track.clientWidth + 1, cards };
});

try {
  await assertServerUsesTestDatabase(db, base);
  const [country] = await db`select id, slug from countries where slug = 'mbbs-in-russia' and is_active limit 1`;
  const paths = { 1: await createPage(country, 1), 2: await createPage(country, 2), 5: await createPage(country, 5) };
  browser = await chromium.launch({ headless: true });

  for (const width of [1440, 768, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 768, hasTouch: width < 768 });
    const page = await context.newPage();
    for (const count of [1, 2]) {
      await check(`${width}px, ${count} card(s): centred, aligned footers, 4:3 photos with object-fit cover, no clipped quote`, async () => {
        assert.equal((await page.goto(`${base}${paths[count]}`, { waitUntil: "load" }))?.status(), 200);
        await page.locator(".student-testimonials-track").scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        const m = await measure(page);
        assert.equal(m.cards.length, count);
        const visible = m.cards.filter((c) => c.left >= m.trackLeft - 1 && c.right <= m.trackRight + 1);
        if (!m.scrollable) {
          const center = (Math.min(...m.cards.map((c) => c.left)) + Math.max(...m.cards.map((c) => c.right))) / 2;
          assert.ok(Math.abs(center - m.trackCenter) < 4, `cards centred: offset ${Math.round(center - m.trackCenter)}px`);
        }
        for (const c of m.cards) {
          if (c.objectFit !== "placeholder") assert.equal(c.objectFit, "cover", "photo is never stretched");
          assert.ok(Math.abs(c.photoRatio - 4 / 3) < 0.03, `photo frame 4:3, got ${c.photoRatio.toFixed(3)}`);
          assert.equal(c.quoteClipped, false, "quote text is not clipped");
          assert.ok(c.quoteBottom <= c.footerTop, "quote ends above the photo and footer");
        }
        if (visible.length > 1) {
          const tops = visible.map((c) => Math.round(c.footerTop));
          assert.ok(Math.max(...tops) - Math.min(...tops) <= 1, `footers aligned across cards: ${tops.join(", ")}`);
        }
      });
    }
    await check(`${width}px, 5 cards: every page reachable; Next disables only on the last page`, async () => {
      await page.goto(`${base}${paths[5]}`, { waitUntil: "load" });
      await page.locator(".student-testimonials-track").scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
      const dots = await page.getByRole("button", { name: /Go to testimonial page/ }).count();
      const next = page.getByRole("button", { name: "Next student testimonials" });
      for (let pageIndex = 0; pageIndex < dots - 1; pageIndex++) {
        assert.equal(await next.isDisabled(), false, `Next enabled on page ${pageIndex + 1} of ${dots}`);
        await next.click();
        await page.waitForTimeout(700);
      }
      assert.equal(await next.isDisabled(), true, "Next disabled on the last page");
      const m = await measure(page);
      const last = m.cards.at(-1);
      assert.ok(last.right <= m.trackRight + 2 && last.left >= m.trackLeft - 2, "the last card is reachable and fully visible");
    });
    await page.screenshot({ path: `work/testimonials-${width}.png`, fullPage: false }).catch(() => {});
    await context.close();
  }
} catch (error) {
  results.push({ name: "setup", result: "FAIL", error: String(error.message).split("\n")[0] });
  console.log("FAIL setup", String(error.message).split("\n")[0]);
} finally {
  if (browser) await browser.close();
  for (const id of created) {
    await db`delete from cms_sections where page_id in (select id from cms_pages where university_id = ${id})`;
    await db`delete from cms_pages where university_id = ${id}`;
    await db`delete from universities where id = ${id}`;
  }
  const left = (await db`select count(*)::int n from universities where slug like ${`zz-tst-${run}%`}`)[0].n;
  await release();
  const summary = { run, passed: results.filter((r) => r.result === "PASS").length, failed: results.filter((r) => r.result === "FAIL").length, universityRowsLeft: left };
  await writeFile("work/university-testimonials-test-results.json", JSON.stringify({ ...summary, results }, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  if (summary.failed || left) process.exitCode = 1;
}
