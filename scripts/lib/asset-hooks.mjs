// Node module hook for the focused server-side tests: image imports (Next.js static imports such as
// `import center from "@/public/blog/center.jpg"`) load as their public path, so the Blog modules can run under tsx.
const IMAGE = /\.(png|jpe?g|webp|avif|gif|svg)$/i;

export async function load(url, context, nextLoad) {
  const { pathname } = new URL(url);
  if (IMAGE.test(pathname)) {
    const publicPath = pathname.includes("/public/") ? pathname.slice(pathname.indexOf("/public/") + "/public".length) : pathname;
    return { format: "module", source: `export default ${JSON.stringify(decodeURIComponent(publicPath))};`, shortCircuit: true };
  }
  return nextLoad(url, context);
}
