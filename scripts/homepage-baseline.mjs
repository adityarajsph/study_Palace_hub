// Captures (or compares against) the public homepage's rendered structure, so the Homepage CMS can
// prove the original design is unchanged until an admin publishes. Read-only: it only GETs "/".
//   node scripts/homepage-baseline.mjs capture   -> work/homepage-baseline/*.json|png
//   node scripts/homepage-baseline.mjs compare   -> exits 1 when the rendered homepage differs
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const mode = process.argv[2] ?? "compare";
const base = (process.env.CMS_TEST_URL || "http://localhost:3200").replace(/\/$/, "");
assertLocal(base);
const dir = "work/homepage-baseline";
const VIEWPORTS = [["desktop", 1440, 900], ["tablet", 768, 1024], ["mobile", 390, 844]];
function assertLocal(url) { if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("local servers only"); }

/** Structure + visible text + images + links of <main>, independent of animation timing. */
async function signature(page) {
  return page.locator("main").first().evaluate((main) => {
    const walk = (element, depth) => {
      if (depth > 40) return null;
      const tag = element.tagName.toLowerCase();
      if (tag === "script" || tag === "style" || tag === "noscript") return null;
      const node = { tag };
      const cls = element.getAttribute("class");
      if (cls) node.class = cls.split(/\s+/).filter(Boolean).sort().join(" ");
      for (const name of ["href", "alt", "aria-label", "role", "type", "placeholder", "id"]) { const value = element.getAttribute(name); if (value !== null) node[name] = value; }
      if (tag === "img") {
        const src = element.getAttribute("src") ?? "";
        // next/image URLs carry width/quality params; keep the underlying file
        const url = src.startsWith("/_next/image") ? new URL(src, location.origin).searchParams.get("url") : src;
        node.src = (url ?? "").replace(/\/_next\/static\/media\/([^.]+)\.[^.]+\./, "/_next/static/media/$1.");
        node.sizes = element.getAttribute("sizes") ?? undefined;
      }
      const text = [...element.childNodes].filter((child) => child.nodeType === 3).map((child) => child.textContent.replace(/\s+/g, " ").trim()).filter(Boolean).join(" ");
      if (text) node.text = text;
      const children = [...element.children].map((child) => walk(child, depth + 1)).filter(Boolean);
      if (children.length) node.children = children;
      return node;
    };
    return walk(main, 0);
  });
}

const browser = await chromium.launch({ headless: true });
let failed = false;
try {
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, width, height] of VIEWPORTS) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const response = await page.goto(`${base}/`, { waitUntil: "load", timeout: 180000 });
    if (response.status() !== 200) throw new Error(`homepage status ${response.status()}`);
    await page.waitForTimeout(2500);
    // Several sections replace their built-in items with catalog data fetched after load (partner logos,
    // country cards, flags). Wait for the network to settle (best effort: embeds may keep it busy).
    await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
    let current = await signature(page);
    const file = path.join(dir, `${name}.json`);
    if (mode !== "capture") {
      // A late fetch on a busy test server is not a difference: re-read up to twice; a real change persists.
      const expectedText = fs.readFileSync(file, "utf8");
      for (let attempt = 0; attempt < 2 && JSON.stringify(current, null, 1) !== expectedText; attempt += 1) {
        await page.waitForTimeout(3000);
        current = await signature(page);
      }
    }
    if (mode === "capture") {
      fs.writeFileSync(file, JSON.stringify(current, null, 1));
      await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true });
      console.log("captured", name);
    } else {
      const expected = JSON.parse(fs.readFileSync(file, "utf8"));
      const a = JSON.stringify(expected, null, 1).split("\n");
      const b = JSON.stringify(current, null, 1).split("\n");
      const at = a.findIndex((line, index) => line !== b[index]);
      if (at === -1 && a.length === b.length) console.log("identical", name);
      else {
        failed = true;
        console.log("DIFFERENT", name, "at line", at, "\n  expected:", a.slice(Math.max(0, at - 3), at + 4).join("\n            "), "\n  actual:  ", b.slice(Math.max(0, at - 3), at + 4).join("\n            "));
      }
      await page.screenshot({ path: path.join(dir, `${name}-current.png`), fullPage: true });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
if (failed) process.exitCode = 1;
