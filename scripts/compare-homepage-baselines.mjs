// Full structural comparison of two homepage-baseline snapshot folders (output of scripts/homepage-baseline.mjs):
// every node, attribute, text, image src and link, per viewport. Prints each difference with its path.
//   node scripts/compare-homepage-baselines.mjs <oldDir> <newDir> [outJson]
import fs from "node:fs";
import path from "node:path";

const [oldDir, newDir, outJson] = process.argv.slice(2);
if (!oldDir || !newDir) throw new Error("usage: compare-homepage-baselines.mjs <oldDir> <newDir> [outJson]");
const label = (n) => `${n.tag}${n.id ? `#${n.id}` : ""}${n.alt ? `[alt=${n.alt}]` : ""}${n["aria-label"] ? `[aria=${n["aria-label"]}]` : ""}`;
function diff(a, b, at, out) {
  if (!a || !b) { out.push({ path: at, kind: !a ? "added" : "removed", node: label(a ?? b) }); return; }
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (key === "children") continue;
    if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) out.push({ path: at, kind: "changed", field: key, before: a[key], after: b[key] });
  }
  const ac = a.children ?? [], bc = b.children ?? [];
  if (ac.length !== bc.length) out.push({ path: at, kind: "child-count", before: ac.length, after: bc.length });
  for (let i = 0; i < Math.max(ac.length, bc.length); i += 1) diff(ac[i], bc[i], `${at}/${label((ac[i] ?? bc[i]))}[${i}]`, out);
}
const count = (n, f) => (f(n) ? 1 : 0) + (n.children ?? []).reduce((s, c) => s + count(c, f), 0);
const report = {};
for (const viewport of ["desktop", "tablet", "mobile"]) {
  const a = JSON.parse(fs.readFileSync(path.join(oldDir, `${viewport}.json`), "utf8"));
  const b = JSON.parse(fs.readFileSync(path.join(newDir, `${viewport}.json`), "utf8"));
  const out = [];
  diff(a, b, "main", out);
  const stats = (n) => ({ nodes: count(n, () => true), img: count(n, (x) => x.tag === "img"), iframe: count(n, (x) => x.tag === "iframe"), links: count(n, (x) => x.href !== undefined), textNodes: count(n, (x) => !!x.text), sections: count(n, (x) => x.tag === "section") });
  report[viewport] = { before: stats(a), after: stats(b), differences: out };
  console.log(`== ${viewport}: ${out.length} difference(s); before ${JSON.stringify(stats(a))}; after ${JSON.stringify(stats(b))}`);
  for (const d of out) console.log("  ", d.kind, d.path.replace(/^main\//, "").split("/").slice(-3).join("/"), d.field ?? "", ("before" in d) ? `${String(JSON.stringify(d.before)).slice(0, 110)} -> ${String(JSON.stringify(d.after)).slice(0, 110)}` : "");
}
if (outJson) fs.writeFileSync(outJson, JSON.stringify(report, null, 1));
