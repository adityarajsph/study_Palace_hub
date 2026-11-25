// Captures (or compares against) the public Navbar's rendered structure, so the Global Navbar CMS can
// prove the original Navbar is unchanged until an admin publishes. Read-only: it only GETs pages.
//   node scripts/navbar-baseline.mjs capture   -> work/navbar-baseline/*.json
//   node scripts/navbar-baseline.mjs compare   -> exits 1 when the rendered Navbar differs
import fs from "node:fs";
import { chromium } from "playwright";

const mode = process.argv[2] ?? "compare";
const base = (process.env.CMS_TEST_URL || "http://localhost:3200").replace(/\/$/, "");
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw new Error("local servers only");
const dir = "work/navbar-baseline";
const PAGES = ["/", "/contact-us"];

/** Structure + classes + visible text + links + images of the Navbar, independent of timing. */
async function signature(page) {
  return page.locator("header").first().evaluate((header) => {
    const walk = (element, depth) => {
      if (depth > 40) return null;
      const tag = element.tagName.toLowerCase();
      if (tag === "script" || tag === "style" || tag === "noscript") return null;
      const node = { tag };
      const cls = element.getAttribute("class");
      if (cls) node.class = cls.split(/\s+/).filter(Boolean).sort().join(" ");
      for (const name of ["href", "alt", "aria-label", "aria-expanded", "aria-haspopup", "role", "type", "placeholder", "id"]) { const value = element.getAttribute(name); if (value !== null) node[name] = value; }
      if (tag === "img") {
        const src = element.getAttribute("src") ?? "";
        const url = src.startsWith("/_next/image") ? new URL(src, location.origin).searchParams.get("url") : src;
        node.src = url ?? "";
      }
      const style = element.getAttribute("style");
      if (style) node.style = style;
      const text = [...element.childNodes].filter((child) => child.nodeType === 3).map((child) => child.textContent.replace(/\s+/g, " ").trim()).filter(Boolean).join(" ");
      if (text) node.text = text;
      const children = [...element.children].map((child) => walk(child, depth + 1)).filter(Boolean);
      if (children.length) node.children = children;
      return node;
    };
    return walk(header, 0);
  });
}

const browser = await chromium.launch({ headless: true });
let failed = false;
try {
  fs.mkdirSync(dir, { recursive: true });
  const results = {};
  for (const path of PAGES) {
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.emulateMedia({ reducedMotion: "reduce" });
    await desktop.goto(`${base}${path}`, { waitUntil: "load", timeout: 180000 });
    await desktop.addStyleTag({ content: "nextjs-portal { display: none !important; }" }).catch(() => {});
    await desktop.waitForTimeout(2500); // countries list loads from the public API
    const header = desktop.locator("header").first();
    results[`${path} desktop closed`] = await signature(desktop);
    for (const label of ["About Us", "Collections", "Countries", "Gallery"]) {
      await header.getByRole("button", { name: label, exact: true }).first().click();
      await desktop.waitForTimeout(600);
      results[`${path} desktop ${label} open`] = await signature(desktop);
      await header.getByRole("button", { name: label, exact: true }).first().click();
      await desktop.waitForTimeout(400);
    }
    await desktop.close();
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mobile.emulateMedia({ reducedMotion: "reduce" });
    await mobile.goto(`${base}${path}`, { waitUntil: "load", timeout: 180000 });
    await mobile.addStyleTag({ content: "nextjs-portal { display: none !important; }" }).catch(() => {});
    await mobile.waitForTimeout(2500);
    results[`${path} mobile closed`] = await signature(mobile);
    await mobile.getByRole("button", { name: "Open menu" }).click();
    await mobile.waitForTimeout(600);
    results[`${path} mobile menu`] = await signature(mobile);
    const menu = mobile.getByRole("navigation", { name: "Mobile navigation" });
    for (const label of ["About Us", "Collections", "Countries", "Gallery"]) {
      const toggle = menu.getByRole("button", { name: new RegExp(`^${label}`) }).first();
      if (await toggle.count()) { await toggle.click(); await mobile.waitForTimeout(500); results[`${path} mobile ${label} open`] = await signature(mobile); await toggle.click(); await mobile.waitForTimeout(300); }
    }
    await mobile.close();
  }
  for (const [name, sig] of Object.entries(results)) {
    const file = `${dir}/${name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}.json`;
    if (mode === "capture") { fs.writeFileSync(file, JSON.stringify(sig, null, 1)); console.log("captured", name); continue; }
    const expected = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
    const actual = JSON.stringify(sig, null, 1);
    if (expected === actual) console.log("identical", name);
    else {
      failed = true;
      let i = 0; while (expected && i < expected.length && expected[i] === actual[i]) i++;
      console.log("DIFFERS", name, expected ? `…${expected.slice(Math.max(0, i - 200), i + 200)}…\nVS …${actual.slice(Math.max(0, i - 200), i + 200)}…` : "(no baseline)");
    }
  }
} finally {
  await browser.close();
}
if (failed) process.exitCode = 1;
