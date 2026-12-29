// Country management in a real browser, without a server or database: the actual All Countries screen and Navbar are
// bundled with esbuild and every request is answered by this script (nothing is written anywhere).
//   node scripts/test-country-management-browser.mjs [screenshot directory]
import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { chromium } from "playwright";

const root = resolve(import.meta.dirname, "..");
const shots = process.argv[2];
const stubs = {
  "next/link": `import { createElement } from "react"; export default ({ href, prefetch, replace, scroll, ...props }) => createElement("a", { href: String(href), ...props });`,
  "next/image": `import { createElement } from "react"; export default ({ src, fill, priority, sizes, unoptimized, loader, quality, placeholder, blurDataURL, ...props }) => createElement("img", { src: typeof src === "string" ? src : src?.src, ...props });`,
  "next/navigation": `export const usePathname = () => "/"; const router = { push: (path) => { window.pushed = path; }, replace() {}, refresh() {} }, params = new URLSearchParams(); export const useRouter = () => router; export const useSearchParams = () => params; export const useParams = () => ({ countryId: "c" });`,
};
const bundle = await build({
  stdin: { resolveDir: root, loader: "tsx", contents: `
    import { createRoot } from "react-dom/client";
    import Navbar from "@/components/ui/Navbar";
    import Provider from "@/components/ui/HiddenCatalogueProvider";
    import { hiddenCatalogue } from "@/lib/cms/hidden-catalogue";
    import { AdminFeedbackProvider } from "@/components/cms/AdminFeedbackProvider";
    import Countries from "@/components/cms/records/UniversityCountriesClient";
    import Editor from "@/components/cms/records/CountryPageEditorClient";
    const mode = location.pathname.slice(1);
    const hidden = hiddenCatalogue(mode === "navbar-hidden" ? [{ name: "Russia", slug: "mbbs-in-russia" }] : [], []);
    createRoot(document.getElementById("root")!).render(mode.startsWith("navbar") ? <Provider hidden={hidden}><Navbar /></Provider>
      : <AdminFeedbackProvider>{mode === "editor" ? <Editor /> : <Countries canEditCountryPages={mode !== "read-only"} />}</AdminFeedbackProvider>);` },
  bundle: true, write: false, format: "iife", jsx: "automatic", logLevel: "error", tsconfig: join(root, "tsconfig.json"),
  define: { "process.env.NODE_ENV": '"development"', "process.env": "{}" },
  loader: Object.fromEntries([".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif"].map((extension) => [extension, "dataurl"])),
  plugins: [{ name: "next-stubs", setup(api) {
    api.onResolve({ filter: /^next\/(link|image|navigation)$/ }, ({ path }) => ({ path, namespace: "stub" }));
    api.onLoad({ filter: /.*/, namespace: "stub" }, ({ path }) => ({ contents: stubs[path], loader: "js", resolveDir: root }));
  } }],
});
const styles = join(root, "app/globals.css");
const css = (await postcss([tailwind()]).process(await readFile(styles, "utf8"), { from: styles })).css;
const script = bundle.outputFiles[0].text;

const country = (id, name, isActive, universityCount) => ({ id, name, slug: `mbbs-in-${name.toLowerCase()}`, flag: null, isActive, universityCount, publishedPageCount: 0, draftPageCount: 0 });
const calls = [];
let failNext = null;
const browser = await chromium.launch({ headless: true });
let passed = 0; const failures = [];
async function step(name, path, work, viewport = { width: 1280, height: 800 }) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  calls.length = 0; failNext = null;
  await page.route("**/*", async (route) => {
    const request = route.request(), url = new URL(request.url());
    if (request.resourceType() === "document") return route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><style>${css}</style></head><body><div id="root"></div><script>${script.replaceAll("</script", "<\\/script")}</script></body></html>` });
    if (url.pathname === "/api/admin/university-workspace/countries") return route.fulfill({ json: { data: [country("a", "Russia", true, 3), country("b", "Nepal", false, 1)] } });
    if (url.pathname === "/api/admin/countries/c/page" && request.method() === "GET") return route.fulfill({ json: { data: { country: { id: "c", name: "Africa", slug: "mbbs-in-africa", isActive: true, shortDescription: null, description: null }, page: null, version: 0, saved: null, hasUnpublishedChanges: false, overrides: {}, countryNames: ["Africa", "Russia"], publicPath: "/mbbs-in-africa" } } });
    if (url.pathname === "/api/content/countries" && path === "navbar-live") return route.fulfill({ json: { data: ["Nepal", "Russia", "Georgia"].map((name) => ({ id: name, slug: `mbbs-in-${name.toLowerCase()}`, title: `MBBS in ${name}`, countryCode: null, flag: null })) } });
    if (url.pathname.startsWith("/api/admin/countries")) {
      calls.push({ method: request.method(), path: url.pathname, body: request.postDataJSON() });
      if (failNext) return route.fulfill({ status: 409, json: { error: { message: failNext } } });
      if (request.postDataJSON()?.move) return route.fulfill({ json: { data: { order: ["b", "a"] } } });
      return route.fulfill({ status: request.method() === "POST" ? 201 : 200, json: { data: { id: "new-id" } } });
    }
    return route.abort(); // the public catalogue is unavailable: the Navbar shows its built-in list
  });
  page.setDefaultTimeout(8000);
  try { await page.goto(`http://country.test/${path}`); await work(page); assert.deepEqual(errors, []); passed++; console.log(`PASS ${name}`); }
  catch (error) { failures.push(name); console.log(`FAIL ${name}: ${error.message.slice(0, 700)}`); }
  finally { if (shots) await page.screenshot({ path: join(shots, `${path}-${viewport.width}-${passed + failures.length}.png`) }); await page.close(); }
}
const row = (page, name) => page.locator("article").filter({ hasText: name });

await step("badges and actions; Deactivate confirms with the university count and updates the row", "admin", async (page) => {
  await row(page, "Russia").getByText("Active", { exact: true }).waitFor();
  await row(page, "Nepal").getByText("Inactive", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Deactivate Russia" }).click();
  const dialog = page.getByRole("alertdialog");
  assert.match(await dialog.innerText(), /3 universities/);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  assert.equal(calls.length, 0, "cancel changes nothing");
  await page.getByRole("button", { name: "Deactivate Russia" }).click();
  await dialog.getByRole("button", { name: "Deactivate" }).click();
  await row(page, "Russia").getByText("Inactive", { exact: true }).waitFor();
  assert.deepEqual(calls, [{ method: "PATCH", path: "/api/admin/countries/a", body: { isActive: false } }]);
});
await step("Activate confirms and updates; a refused change keeps the row and shows the error", "admin", async (page) => {
  await page.getByRole("button", { name: "Activate Nepal" }).click();
  assert.match(await page.getByRole("alertdialog").innerText(), /1 university\b/);
  failNext = "Not allowed right now";
  await page.getByRole("alertdialog").getByRole("button", { name: "Activate" }).click();
  await page.getByText("Not allowed right now").waitFor();
  await row(page, "Nepal").getByText("Inactive", { exact: true }).waitFor();
  failNext = null;
  await page.getByRole("button", { name: "Activate Nepal" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Activate" }).click();
  await row(page, "Nepal").getByText("Active", { exact: true }).waitFor();
});
for (const width of [1280, 375]) await step(`Move arrows: ends and search are disabled, a refused move keeps the order, a saved move reorders the rows (${width}px)`, "admin", async (page) => {
  const names = () => page.locator("article .font-semibold").allInnerTexts();
  const arrow = (name, direction) => page.getByRole("button", { name: `Move ${name} ${direction}` });
  await row(page, "Russia").waitFor();
  assert.deepEqual(await names(), ["Russia", "Nepal"]);
  assert.deepEqual(await Promise.all([["Russia", "up"], ["Russia", "down"], ["Nepal", "up"], ["Nepal", "down"]].map((args) => arrow(...args).isDisabled())), [true, false, false, true]);
  const open = await row(page, "Russia").getByRole("link", { name: "Open" }).boundingBox(), down = await arrow("Russia", "down").boundingBox();
  assert.ok(Math.abs(open.y - down.y) < 2 && Math.abs(open.height - down.height) < 2, "the arrows sit beside Open, at its height");
  failNext = "Not allowed right now";
  await arrow("Nepal", "up").click();
  await page.getByText("Not allowed right now").waitFor();
  assert.deepEqual(await names(), ["Russia", "Nepal"]);
  failNext = null; calls.length = 0;
  await arrow("Nepal", "up").click();
  await page.getByText("Nepal moved up.").waitFor();
  assert.deepEqual(await names(), ["Nepal", "Russia"]);
  assert.deepEqual(calls, [{ method: "PATCH", path: "/api/admin/countries/b", body: { move: "up" } }]);
  assert.equal(await arrow("Nepal", "up").isDisabled(), true); assert.equal(await arrow("Russia", "up").isDisabled(), false);
  await page.getByPlaceholder("Search countries").fill("a");
  await row(page, "Russia").waitFor();
  assert.equal(await page.getByRole("button", { name: /^Move .*(up|down)$/, disabled: false }).count(), 0, "no moves inside a filtered list");
}, { width, height: 800 });
for (const width of [1280, 375]) await step(`Create Country with the Russia Template opens the page editor (${width}px)`, "admin", async (page) => {
  await page.getByRole("button", { name: "Create Country" }).click();
  const dialog = page.getByRole("dialog", { name: "Create Country" });
  assert.equal(await dialog.getByLabel(/Blank Country/).isChecked(), true);
  await dialog.getByLabel(/Country Name/).fill("South Korea");
  assert.equal(await dialog.getByLabel(/Page address/).inputValue(), "mbbs-in-south-korea");
  await dialog.getByLabel(/Russia Template/).check();
  failNext = "That country slug already exists";
  await dialog.getByRole("button", { name: "Create and edit page" }).click();
  await dialog.getByRole("alert").getByText("That country slug already exists").waitFor();
  failNext = null;
  await dialog.getByRole("button", { name: "Create and edit page" }).click();
  await page.waitForFunction(() => window.pushed);
  assert.equal(await page.evaluate(() => window.pushed), "/admin/dashboard/countries/new-id/edit-page");
  assert.deepEqual(calls.at(-1), { method: "POST", path: "/api/admin/countries", body: { name: "South Korea", slug: "mbbs-in-south-korea", isActive: false, sortOrder: 0, template: "russia" } });
}, { width, height: 800 });
await step("without cms.countries.write there are no create, activate or move actions", "read-only", async (page) => {
  await row(page, "Russia").waitFor();
  assert.equal(await page.getByRole("button", { name: /Create Country|Activate|Deactivate|Move/ }).count(), 0);
});
await step("page editor: Fill with Russia Template fills every component, saves nothing, and publishes only once samples, SEO and review are done", "editor", async (page) => {
  const empty = page.locator("ol[aria-label='Page components']").getByText("Empty", { exact: true });
  await page.getByRole("heading", { name: "Africa country page" }).waitFor();
  await empty.first().waitFor();
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Fill with Russia Template" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Fill page" }).click();
  await page.getByText("Documents Required For MBBS in Africa").first().waitFor();
  assert.equal(await empty.count(), 0); assert.equal(calls.length, 0, "nothing saved yet");
  const publish = page.getByRole("button", { name: "Publish Page" }), refused = page.getByTestId("save-errors");
  await publish.click();
  for (const item of ["Population", "page title", "page description"]) await refused.getByText(item).first().waitFor();
  for (const component of await page.locator("ol[aria-label='Page components'] li").all()) {
    await component.getByRole("button").first().click();
    const open = page.locator("[data-testid='sample-mark'][data-checked='false']").getByRole("button");
    while (await open.count()) await open.first().click();
  }
  await page.getByTestId("sample-review").waitFor({ state: "detached" });
  await publish.click();
  await refused.getByText("Population").waitFor({ state: "detached" });
  await refused.getByText("page title").waitFor();
  assert.equal(calls.length, 0, "nothing is sent while samples or SEO are open");
  await page.getByRole("button", { name: "Search preview (SEO)" }).click();
  await page.getByLabel("Page title").fill("MBBS in Africa"); await page.getByLabel("Page description").fill("Study medicine in Africa.");
  await publish.click();
  const review = page.getByRole("dialog", { name: "Review before publishing" });
  await review.getByRole("checkbox").check();
  await review.getByRole("button", { name: "Confirm and publish" }).click();
  await page.waitForTimeout(300);
  assert.deepEqual(calls.map(({ method, body }) => [method, body.action, body.reviewConfirmed, body.content.faq.items.length, body.seo.title]), [["PUT", "publish", true, 3, "MBBS in Africa"]]);
  assert.ok(calls[0].body.checkedSamples.length > 10, "the confirmed samples are saved with the page");
});
for (const [path, expected] of [["navbar", 1], ["navbar-hidden", 0]]) {
  await step(`Navbar built-in list, mobile menu: Russia ${expected ? "listed when active" : "hidden when inactive"}`, path, async (page) => {
    await page.getByRole("button", { name: /menu/i }).first().click();
    await page.getByRole("button", { name: /countries/i }).first().click();
    await page.getByRole("link", { name: "MBBS in Georgia" }).first().waitFor();
    assert.equal(await page.getByRole("link", { name: "MBBS in Russia" }).count(), expected);
  }, { width: 390, height: 800 });
  await step(`Navbar built-in list, desktop menu: Russia ${expected ? "listed when active" : "hidden when inactive"}`, path, async (page) => {
    await page.getByText("Countries", { exact: true }).first().hover();
    await page.getByText("MBBS in Georgia").first().waitFor();
    assert.equal(await page.getByText("MBBS in Russia").count() > 0, Boolean(expected));
  });
}
await step("Navbar dropdown lists the countries in the order the catalogue API returns them", "navbar-live", async (page) => {
  await page.getByText("Countries", { exact: true }).first().hover();
  const items = page.getByRole("dialog", { name: "Countries mega-menu" }).getByRole("link", { name: /^MBBS in/ });
  await items.first().waitFor();
  assert.deepEqual((await items.allInnerTexts()).map((text) => text.split("\n").at(-1).trim()), ["MBBS in Nepal", "MBBS in Russia", "MBBS in Georgia"]);
});
await browser.close();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exitCode = 1;
