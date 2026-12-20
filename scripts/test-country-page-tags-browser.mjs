// Real-browser interaction test of the MBBS Country Page SEO Tags input (components/cms/records/seo/TagChipsInput.tsx).
// Bundles the real component with esbuild and drives it in headless Chromium (Playwright). No server, no database.
//   node scripts/test-country-page-tags-browser.mjs
import assert from "node:assert/strict";
import path from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright";

const root = path.resolve(".");
const entry = `
import { createRoot } from "react-dom/client";
import { createElement, useState } from "react";
import TagChipsInput from "@/components/cms/records/seo/TagChipsInput";
function Harness() {
  const [tags, setTags] = useState(window.__initial ?? []);
  window.__tags = tags;
  return createElement("div", null, createElement(TagChipsInput, { tags, onChange: setTags }), createElement("div", { id: "state" }, JSON.stringify(tags)));
}
createRoot(document.getElementById("root")).render(createElement(Harness));
`;
const bundle = await build({
  stdin: { contents: entry, resolveDir: root, loader: "tsx" }, bundle: true, write: false, format: "iife", platform: "browser",
  tsconfig: path.join(root, "tsconfig.json"), jsx: "automatic", define: { "process.env.NODE_ENV": '"development"' }, logLevel: "silent",
});
const script = bundle.outputFiles[0].text;

const browser = await chromium.launch();
let passed = 0; const failures = [];
async function test(name, initial, run) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.setContent(`<div id="root"></div><script>window.__initial=${JSON.stringify(initial)}</script>`);
  await page.addScriptTag({ content: script });
  await page.getByLabel("Tags").waitFor();
  const state = async () => JSON.parse(await page.locator("#state").textContent());
  try { await run(page, state); assert.deepEqual(errors, [], "no console errors"); passed += 1; console.log(`PASS ${name}`); }
  catch (error) { failures.push(name); console.error(`FAIL ${name}\n  ${error.message}`); }
  finally { await page.close(); }
}
const input = (page) => page.getByLabel("Tags", { exact: true });

await test("Enter creates a tag; spaces inside it are kept; raw text survives each keystroke", [], async (page, state) => {
  await input(page).pressSequentially("MBBS  in Russia ");
  assert.equal(await input(page).inputValue(), "MBBS  in Russia ", "typed text is not rewritten while typing");
  assert.deepEqual(await state(), []);
  await input(page).press("Enter");
  assert.deepEqual(await state(), ["MBBS in Russia"]);
  assert.equal(await input(page).inputValue(), "");
});
await test("comma creates a tag and keeps the text after it", [], async (page, state) => {
  await input(page).pressSequentially("Kazan city,Fe");
  assert.deepEqual(await state(), ["Kazan city"]);
  assert.equal(await input(page).inputValue(), "Fe");
  await input(page).press("Enter");
  assert.deepEqual(await state(), ["Kazan city", "Fe"]);
});
await test("duplicates are ignored case-insensitively, with a notice", ["Study Abroad"], async (page, state) => {
  await input(page).pressSequentially("study abroad");
  await input(page).press("Enter");
  assert.deepEqual(await state(), ["Study Abroad"]);
  assert.match(await page.getByRole("status").textContent(), /already added/);
});
await test("pasting a list adds each tag once", [], async (page, state) => {
  await input(page).fill("a b, c,  A B ,");
  assert.deepEqual(await state(), ["a b", "c"]);
});
await test("individual removal with ×, and Backspace on empty input removes the last", ["One", "Two", "Three"], async (page, state) => {
  await page.getByRole("button", { name: "Remove tag Two" }).click();
  assert.deepEqual(await state(), ["One", "Three"]);
  await input(page).click(); await input(page).press("Backspace");
  assert.deepEqual(await state(), ["One"]);
});
await test("blur commits typed text; empty text adds nothing", [], async (page, state) => {
  await input(page).pressSequentially("Pending tag");
  await page.locator("#state").click();
  assert.deepEqual(await state(), ["Pending tag"]);
  await input(page).pressSequentially("   ");
  await input(page).press("Enter");
  assert.deepEqual(await state(), ["Pending tag"]);
});
await test("limit of 30 tags", Array.from({ length: 30 }, (_, i) => `t${i}`), async (page, state) => {
  await input(page).pressSequentially("extra");
  await input(page).press("Enter");
  assert.equal((await state()).length, 30);
  assert.match(await page.getByRole("status").textContent(), /Up to 30/);
});

await browser.close();
console.log(`\n${passed}/${passed + failures.length} passed`);
if (failures.length) process.exit(1);
