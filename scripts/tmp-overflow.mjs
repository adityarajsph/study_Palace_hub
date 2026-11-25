// Read-only: report the elements wider than the viewport on one page.
import { chromium } from "playwright";
const [url, width = "768"] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(width), height: 1000 } });
await page.goto(url, { waitUntil: "load", timeout: 90000 });
await page.waitForTimeout(1500);
const result = await page.evaluate(() => {
  const vw = document.documentElement.clientWidth;
  const out = [];
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect();
    if (r.right > vw + 1 && r.width > 0) {
      const parentOver = el.parentElement && el.parentElement.getBoundingClientRect().right > vw + 1;
      if (!parentOver) out.push({ tag: el.tagName, cls: String(el.className).slice(0, 140), right: Math.round(r.right), w: Math.round(r.width), text: (el.textContent || "").trim().slice(0, 80), section: el.closest("section")?.id || el.closest("[id]")?.id || "" });
    }
  }
  return { vw, scroll: document.documentElement.scrollWidth, out: out.slice(0, 15) };
});
console.log(JSON.stringify(result, null, 1));
await browser.close();
