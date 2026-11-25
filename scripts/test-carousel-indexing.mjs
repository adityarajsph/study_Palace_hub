// ThreeDCarousel index regression (no server, no database). Server-renders the carousel with React's development
// build and checks that, with the looping clones, every real slide reports its own index: slide labels, the index
// passed to renderItem (the same value click-to-focus navigates to), the active slide, and unique React keys.
// Run: NODE_ENV=development node --import tsx scripts/test-carousel-indexing.mjs
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const { ThreeDCarousel } = await import("../components/ui/threeDCarousel.tsx");
const errors = [];
const originalError = console.error;
console.error = (...args) => { errors.push(args.map(String).join(" ")); };

function render(items, props = {}) {
  errors.length = 0;
  const html = renderToStaticMarkup(createElement(ThreeDCarousel, {
    items,
    renderItem: (item, { index, isActive }) => createElement("span", { "data-name": item.name, "data-index": index, "data-is-active": String(isActive) }),
    getSlideLabel: (item, index, total) => `${item.name}, slide ${index + 1} of ${total}`,
    ...props,
  }));
  const slides = [...html.matchAll(/aria-roledescription="slide" aria-label="([^"]+)"[^>]*data-active="(true|false)"[\s\S]*?data-name="([^"]+)" data-index="(\d+)"/g)]
    .map(([, label, active, name, index]) => ({ label, active: active === "true", name, index: Number(index) }));
  return { slides, keyErrors: errors.filter((e) => /same key/i.test(e)) };
}

const items = ["A", "B", "C", "D"].map((name) => ({ name }));
const results = [];
const check = (name, fn) => { try { fn(); results.push(name); console.log("PASS", name); } catch (error) { console.log("FAIL", name, error.message.split("\n")[0]); process.exitCode = 1; } };

for (const [variant, props] of [["index keys", { getItemKey: (_item, index) => index }], ["default keys", {}]]) {
  const { slides, keyErrors } = render(items, props);
  check(`loop (${variant}): clones at both ends, real slides in order`, () => assert.deepEqual(slides.map((s) => s.name), ["D", "A", "B", "C", "D", "A"]));
  check(`loop (${variant}): every slide reports its own index (labels + renderItem index)`, () => {
    for (const s of slides) {
      const own = items.findIndex((item) => item.name === s.name);
      assert.equal(s.index, own, `${s.name} rendered with index ${s.index}`);
      assert.equal(s.label, `${s.name}, slide ${own + 1} of ${items.length}`);
    }
  });
  check(`loop (${variant}): only the first real slide is active`, () => assert.deepEqual(slides.filter((s) => s.active).map((s) => `${s.name}@${slides.indexOf(s)}`), ["A@1"]));
  check(`loop (${variant}): no duplicate React keys`, () => assert.deepEqual(keyErrors, []));
}
check("defaultIndex selects that real slide", () => {
  const { slides } = render(items, { defaultIndex: 2, getItemKey: (_item, index) => index });
  assert.deepEqual(slides.filter((s) => s.active).map((s) => s.label), ["C, slide 3 of 4"]);
});
check("loop=false: no clones, indices unchanged", () => {
  const { slides, keyErrors } = render(items, { loop: false, getItemKey: (_item, index) => index });
  assert.deepEqual(slides.map((s) => `${s.name}${s.index}`), ["A0", "B1", "C2", "D3"]);
  assert.deepEqual(keyErrors, []);
});
check("single item: no clones, index 0", () => {
  const { slides } = render([{ name: "A" }]);
  assert.deepEqual(slides.map((s) => [s.label, s.index, s.active]), [["A, slide 1 of 1", 0, true]]);
});
console.error = originalError;
console.log(`${results.length} passed${process.exitCode ? ", see failures above" : ""}`);
