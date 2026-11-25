import fs from "node:fs";
const { optimizeCmsImage } = await import("../lib/cms/image-optimizer.ts");
let before = 0, after = 0;
for (const f of ["public/home/flight.svg", ...fs.readdirSync("public/home/partner").filter((x) => x.endsWith(".svg")).map((x) => "public/home/partner/" + x)]) {
  const bytes = fs.readFileSync(f); const r = await optimizeCmsImage(bytes, "image/svg+xml", f.includes("partner") ? "logo" : "general");
  before += bytes.length; after += r.bytes.length;
  console.log(f.replace("public/home/", "").padEnd(36), String(Math.round(bytes.length / 1024)).padStart(5) + "KB ->", String(Math.round(r.bytes.length / 1024)).padStart(5) + "KB", String(r.report.savedPercent).padStart(5) + "%", r.report.action.padEnd(9), "psnr", r.report.psnr, r.report.durationMs + "ms");
}
console.log("TOTAL", Math.round(before / 1024), "KB ->", Math.round(after / 1024), "KB");
