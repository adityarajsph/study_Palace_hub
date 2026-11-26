// Test-only module hooks: static image imports (components/*.jpg, *.png, …) resolve to a stub
// `{ src, width, height }` object so pure rendering logic can be imported under `tsx` without Next's bundler.
const IMAGE = /\.(png|jpe?g|webp|gif|svg|avif)$/i;

export async function resolve(specifier, context, nextResolve) {
  if (IMAGE.test(specifier)) {
    const stub = `export default ${JSON.stringify({ src: "/stub.png", width: 1, height: 1 })};`;
    return { url: `data:text/javascript,${encodeURIComponent(stub)}`, shortCircuit: true, format: "module" };
  }
  return nextResolve(specifier, context);
}
