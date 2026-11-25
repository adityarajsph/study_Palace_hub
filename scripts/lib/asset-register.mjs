// Registers the image-asset hooks for the focused server-side tests: ES imports (asset-hooks.mjs) and CommonJS
// require() calls (tsx compiles the Blog modules to CommonJS), so image imports load as their public path.
import Module from "node:module";
import { register } from "node:module";

register("./asset-hooks.mjs", import.meta.url);

for (const extension of [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"]) {
  Module._extensions[extension] = (module, filename) => {
    const relative = filename.split(/[\\/]public[\\/]/)[1];
    module.exports = relative ? `/${relative.split(/[\\/]/).join("/")}` : filename;
  };
}
