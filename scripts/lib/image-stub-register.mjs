// Load with: node --import tsx --import ./scripts/lib/image-stub-register.mjs <test file>
// Static image imports are stubbed for both ESM `import` (module hooks) and CommonJS `require` (extension handlers).
import { register, createRequire } from "node:module";

register("./image-stub-hooks.mjs", import.meta.url);

const require = createRequire(import.meta.url);
const Module = require("node:module");
const stub = { src: "/stub.png", width: 1, height: 1 };
for (const extension of [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"]) {
  Module._extensions[extension] = (module) => { module.exports = stub; };
}
