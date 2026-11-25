#!/usr/bin/env node
/**
 * tools/graph.mjs - repository dependency graph and AGENT_CONTEXT.md generator.
 *
 *   npm run graph                     rebuild graph/repo-graph.{json,md}, refresh the generated block
 *                                     of every AGENT_CONTEXT.md and the public/ asset index
 *   npm run graph -- --file <path>    print one file: imports, importers (direct + transitive),
 *                                     assets, fetched APIs, hazards (writes nothing)
 *   npm run graph -- --no-docs        rebuild graph/ only
 *   npm run graph:check               regenerate in memory and exit 1 if graph/ or any
 *                                     AGENT_CONTEXT.md on disk differs (writes nothing)
 *
 * Only node: builtins plus the `typescript` package already in node_modules (used as a
 * parser). Output is deterministic: everything is sorted and no timestamps are written.
 *
 * AGENT_CONTEXT.md ownership: the generator owns only the text between GEN_START and
 * GEN_END. Everything outside the markers is hand-written and preserved byte-for-byte.
 * A source file is documented by the nearest AGENT_CONTEXT.md in its folder or an
 * ancestor folder (up to its scan root); a scan root with no AGENT_CONTEXT.md gets a new
 * one with TODO: descriptions.
 */
import fs from "node:fs";
import path from "node:path";
import { builtinModules } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ts = await loadTypeScript();

const SCAN_ROOTS = ["app", "components", "lib", "types", "store", "drizzle", "scripts", "tools"];
/** Folders where module-level mutable state is a cross-request hazard (architecture.md §6). */
const HAZARD_ROOTS = new Set(["app", "components", "lib", "drizzle", "store"]);
const IGNORED_DIRS = new Set(["node_modules", ".next", ".next-test", ".git", "graph", "work", "public"]);
const ROOT_FILE_SKIP = new Set(["next-env.d.ts"]);
/** Runtime CMS uploads (lib/cms/storage.ts local storage): not source assets; they change while the app runs. */
const PUBLIC_SKIP = new Set(["public/uploads"]);
const SOURCE_RE = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const STYLE_RE = /\.(?:css|scss|sass)$/;
const RESOLVE_EXTS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".json", ".css", ".scss"];
const JS_TO_TS = { ".js": [".ts", ".tsx"], ".jsx": [".tsx"], ".mjs": [".mts"], ".cjs": [".cts"] };
const DOC_NAME = "AGENT_CONTEXT.md";
const GEN_START = "<!-- graph:generated:start -->";
const GEN_END = "<!-- graph:generated:end -->";
const GRAPH_DIR = "graph";
const APP_SPECIAL = new Set([
  "page", "layout", "template", "loading", "error", "global-error", "not-found", "forbidden",
  "unauthorized", "default", "route", "opengraph-image", "twitter-image", "icon", "apple-icon",
  "sitemap", "robots", "manifest",
]);
const ROOT_ENTRIES = new Set(["middleware", "proxy", "instrumentation", "instrumentation-client"]);
const HTTP_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);
const MUTABLE_CTORS = new Set(["Map", "Set", "WeakMap", "WeakSet", "Array", "EventEmitter"]);
const MUTATORS = new Set(["set", "add", "delete", "clear", "push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "on", "once"]);
const NODE_BUILTINS = new Set(builtinModules.filter((m) => !m.startsWith("_")));
/** Imports that must never reach a "use client" bundle. */
const SERVER_ONLY_SPECS = new Set(["server-only", "pg", "postgres", "nodemailer", "next/headers"]);
const SERVER_ONLY_PREFIXES = ["node:", "@aws-sdk/"];
const ASSET_EXT = "png|jpe?g|webp|gif|svg|avif|ico|bmp|mp4|webm|mov|mp3|pdf|woff2?|ttf|otf";
const ASSET_RE = new RegExp(
  String.raw`(?:^|[\s"'\x60(=,:\[{])((?:@\/public|(?:\.\.?\/)+public)?\/[A-Za-z0-9_\-.%@/]+?\.(?:${ASSET_EXT}))(?=["'\x60)\s?#,;\]}]|$)`,
  "gim",
);
const HOLE = "\u0000";
const CONSUMER_CAP = 20;
const ASSET_REF_CAP = 8;

// ---------------------------------------------------------------------------------------
// entry point

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(2, 11).map((l) => l.replace(/^ \* ?/, "")).join("\n"));
  process.exit(0);
}

const model = buildModel();

if (args.file) {
  process.exit(printFile(model, args.file));
}

const outputs = renderOutputs(model, { docs: args.check || !args.noDocs });

if (args.check) {
  const stale = [];
  for (const [rel, content] of outputs) {
    const abs = path.join(ROOT, rel);
    const current = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : null;
    if (current !== content) stale.push(current === null ? `${rel} (missing)` : rel);
  }
  if (stale.length) {
    console.error(`graph:check FAILED - ${stale.length} stale file(s):`);
    for (const s of stale) console.error(`  ${s}`);
    console.error("Run `npm run graph` to regenerate.");
    process.exit(1);
  }
  console.log(`graph:check OK - ${outputs.size} generated file(s) up to date (${model.files.size} source files).`);
  process.exit(0);
}

let written = 0;
for (const [rel, content] of outputs) {
  const abs = path.join(ROOT, rel);
  const current = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : null;
  if (current === content) continue;
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
  written += 1;
  console.log(`${current === null ? "created" : "updated"} ${rel}`);
}
const s = model.summary;
console.log(
  `graph: ${s.sourceFiles} source files, ${s.internalEdges} internal edges, ${s.routes.pages} pages, ` +
    `${s.routes.handlers} route handlers, ${s.cycles} cycles, ${s.hazards} hazards, ` +
    `${s.unresolvedFetches} unresolved fetches. ${written} file(s) written, ${outputs.size - written} unchanged.`,
);

// ---------------------------------------------------------------------------------------
// CLI

function parseArgs(argv) {
  const out = { check: false, noDocs: false, file: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--check") out.check = true;
    else if (a === "--no-docs") out.noDocs = true;
    else if (a === "--help" || a === "-h") out.help = true;
    else if (a === "--file") {
      out.file = argv[i + 1];
      i += 1;
      if (!out.file) fail("--file needs a path");
    } else if (a.startsWith("--file=")) out.file = a.slice("--file=".length);
    else fail(`unknown argument: ${a} (use --help)`);
  }
  return out;
}

function fail(message) {
  console.error(`graph: ${message}`);
  process.exit(2);
}

async function loadTypeScript() {
  try {
    const mod = await import("typescript");
    return mod.default ?? mod;
  } catch {
    console.error("graph: the `typescript` package is required (it is a devDependency; run npm install).");
    process.exit(2);
  }
}

// ---------------------------------------------------------------------------------------
// helpers

function cmp(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function uniqSorted(list) {
  return [...new Set(list)].sort(cmp);
}

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function rel(abs) {
  return toPosix(path.relative(ROOT, abs));
}

function isFile(abs) {
  try {
    return fs.statSync(abs).isFile();
  } catch {
    return false;
  }
}

function readDirSorted(abs) {
  try {
    return fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => cmp(a.name, b.name));
  } catch {
    return [];
  }
}

function code(s) {
  return `\`${s}\``;
}

function capList(items, cap, more) {
  if (items.length <= cap) return items.join(", ");
  return `${items.slice(0, cap).join(", ")}, ... (+${items.length - cap} more${more ? `; ${more}` : ""})`;
}

function packageName(spec) {
  if (spec.startsWith("node:")) return spec;
  const parts = spec.split("/");
  return spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

function isServerOnlySpec(spec) {
  if (SERVER_ONLY_SPECS.has(spec)) return true;
  if (SERVER_ONLY_PREFIXES.some((p) => spec.startsWith(p))) return true;
  return NODE_BUILTINS.has(packageName(spec));
}

// ---------------------------------------------------------------------------------------
// discovery

function discover() {
  const sources = [];
  const styles = [];
  const docDirs = new Set();
  const walk = (dirRel) => {
    for (const ent of readDirSorted(path.join(ROOT, dirRel))) {
      const childRel = `${dirRel}/${ent.name}`;
      if (ent.isDirectory()) {
        if (!IGNORED_DIRS.has(ent.name)) walk(childRel);
      } else if (ent.isFile()) {
        if (ent.name === DOC_NAME) docDirs.add(dirRel);
        else if (SOURCE_RE.test(ent.name)) sources.push(childRel);
        else if (STYLE_RE.test(ent.name)) styles.push(childRel);
      }
    }
  };
  for (const r of SCAN_ROOTS) if (fs.existsSync(path.join(ROOT, r))) walk(r);
  for (const ent of readDirSorted(ROOT)) {
    if (ent.isFile() && SOURCE_RE.test(ent.name) && !ROOT_FILE_SKIP.has(ent.name)) sources.push(ent.name);
  }
  const publicFiles = [];
  const walkPublic = (dirRel) => {
    for (const ent of readDirSorted(path.join(ROOT, dirRel))) {
      const childRel = `${dirRel}/${ent.name}`;
      if (ent.isDirectory()) {
        if (!PUBLIC_SKIP.has(childRel)) walkPublic(childRel);
      }
      else if (ent.isFile() && ent.name !== DOC_NAME) publicFiles.push(childRel);
    }
  };
  if (fs.existsSync(path.join(ROOT, "public"))) walkPublic("public");
  if (fs.existsSync(path.join(ROOT, "public", DOC_NAME))) docDirs.add("public");
  return { sources: sources.sort(cmp), styles: styles.sort(cmp), docDirs, publicFiles: publicFiles.sort(cmp) };
}

// ---------------------------------------------------------------------------------------
// parsing

function scriptKind(file) {
  if (file.endsWith(".tsx")) return ts.ScriptKind.TSX;
  if (file.endsWith(".jsx")) return ts.ScriptKind.JSX;
  if (/\.(?:js|mjs|cjs)$/.test(file)) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function unwrap(node) {
  let n = node;
  while (
    n &&
    (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n) ||
      ts.isTypeAssertionExpression(n) || (ts.isSatisfiesExpression && ts.isSatisfiesExpression(n)))
  ) {
    n = n.expression;
  }
  return n;
}

function bindingNames(name) {
  if (ts.isIdentifier(name)) return [name.text];
  const out = [];
  for (const el of name.elements) if (!ts.isOmittedExpression(el)) out.push(...bindingNames(el.name));
  return out;
}

function hasModifier(node, kind) {
  return Boolean(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === kind));
}

function parseSource(file, text) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(file));
  const lineOf = (node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  const directives = [];
  for (const st of sf.statements) {
    if (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression)) directives.push(st.expression.text);
    else break;
  }

  const imports = [];
  const exportsList = [];
  let exportStar = false;
  const state = [];
  const consts = new Map();
  const globalAliases = new Set(["globalThis", "global"]);
  const globalWrites = [];
  const fetchCalls = [];
  const containers = [];
  const mutated = new Set();

  for (const st of sf.statements) {
    if (ts.isVariableStatement(st)) {
      const exported = hasModifier(st, ts.SyntaxKind.ExportKeyword);
      const declared = hasModifier(st, ts.SyntaxKind.DeclareKeyword);
      const flags = st.declarationList.flags;
      const keyword = flags & (ts.NodeFlags.Using ?? 0) ? "using" : flags & ts.NodeFlags.Const ? "const" : flags & ts.NodeFlags.Let ? "let" : "var";
      for (const d of st.declarationList.declarations) {
        const names = bindingNames(d.name);
        if (exported) exportsList.push(...names);
        if (declared) continue;
        if (keyword === "let" || keyword === "var") {
          state.push({ kind: "module-state", line: lineOf(d), detail: `top-level \`${keyword} ${names.join(", ")}\`` });
        } else if (keyword === "const" && d.initializer && ts.isIdentifier(d.name)) {
          const init = unwrap(d.initializer);
          if (ts.isNewExpression(init) && ts.isIdentifier(init.expression) && MUTABLE_CTORS.has(init.expression.text)) {
            const empty = !init.arguments || init.arguments.length === 0;
            containers.push({ name: d.name.text, line: lineOf(d), what: `new ${init.expression.text}(${empty ? "" : "..."})`, empty });
          } else if (ts.isArrayLiteralExpression(init) || ts.isObjectLiteralExpression(init)) {
            const empty = (ts.isArrayLiteralExpression(init) ? init.elements : init.properties).length === 0;
            const what = ts.isArrayLiteralExpression(init) ? (empty ? "[]" : "[...]") : empty ? "{}" : "{...}";
            containers.push({ name: d.name.text, line: lineOf(d), what, empty });
          }
        }
      }
    } else if ((ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) && st.name && hasModifier(st, ts.SyntaxKind.ExportKeyword)) {
      exportsList.push(st.name.text);
    } else if (ts.isExportDeclaration(st)) {
      if (!st.exportClause) exportStar = true;
      else if (ts.isNamedExports(st.exportClause)) exportsList.push(...st.exportClause.elements.map((e) => e.name.text));
    }
  }

  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause;
      const named = clause?.namedBindings && ts.isNamedImports(clause.namedBindings) ? clause.namedBindings.elements : null;
      const typeOnly = Boolean(clause && (clause.isTypeOnly || (!clause.name && named && named.length > 0 && named.every((e) => e.isTypeOnly))));
      imports.push({ spec: node.moduleSpecifier.text, kind: clause ? "static" : "side-effect", typeOnly, line: lineOf(node) });
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const named = node.exportClause && ts.isNamedExports(node.exportClause) ? node.exportClause.elements : null;
      const typeOnly = Boolean(node.isTypeOnly || (named && named.length > 0 && named.every((e) => e.isTypeOnly)));
      imports.push({ spec: node.moduleSpecifier.text, kind: "reexport", typeOnly, line: lineOf(node) });
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      const e = node.moduleReference.expression;
      if (ts.isStringLiteral(e)) imports.push({ spec: e.text, kind: "require", typeOnly: node.isTypeOnly, line: lineOf(node) });
    } else if (ts.isImportTypeNode(node)) {
      const a = node.argument;
      if (ts.isLiteralTypeNode(a) && ts.isStringLiteral(a.literal)) imports.push({ spec: a.literal.text, kind: "type-import", typeOnly: true, line: lineOf(node) });
    } else if (ts.isDeleteExpression(node)) {
      const target = unwrap(node.expression);
      if (ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target)) {
        const base = unwrap(target.expression);
        if (ts.isIdentifier(base)) mutated.add(base.text);
      }
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const arg0 = node.arguments[0];
      if (ts.isPropertyAccessExpression(callee) && MUTATORS.has(callee.name.text)) {
        const base = unwrap(callee.expression);
        if (ts.isIdentifier(base)) mutated.add(base.text);
      }
      if (callee.kind === ts.SyntaxKind.ImportKeyword && arg0 && ts.isStringLiteralLike(arg0)) {
        imports.push({ spec: arg0.text, kind: "dynamic", typeOnly: false, line: lineOf(node) });
      } else if (ts.isIdentifier(callee) && callee.text === "require" && node.arguments.length === 1 && ts.isStringLiteralLike(arg0)) {
        imports.push({ spec: arg0.text, kind: "require", typeOnly: false, line: lineOf(node) });
      } else if (
        (ts.isIdentifier(callee) && callee.text === "fetch") ||
        (ts.isPropertyAccessExpression(callee) && callee.name.text === "fetch" && ts.isIdentifier(callee.expression) &&
          ["window", "globalThis", "self"].includes(callee.expression.text))
      ) {
        if (arg0) fetchCalls.push({ arg: arg0, opts: node.arguments[1], line: lineOf(node) });
      }
    } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer &&
      node.parent && ts.isVariableDeclarationList(node.parent) && node.parent.flags & ts.NodeFlags.Const) {
      const name = node.name.text;
      consts.set(name, consts.has(name) ? null : node.initializer);
      const init = unwrap(node.initializer);
      if (ts.isIdentifier(init) && (init.text === "globalThis" || init.text === "global")) globalAliases.add(name);
    } else if (ts.isBinaryExpression(node) && [
      ts.SyntaxKind.EqualsToken, ts.SyntaxKind.QuestionQuestionEqualsToken, ts.SyntaxKind.BarBarEqualsToken, ts.SyntaxKind.AmpersandAmpersandEqualsToken,
    ].includes(node.operatorToken.kind)) {
      const left = unwrap(node.left);
      if (ts.isPropertyAccessExpression(left) || ts.isElementAccessExpression(left)) {
        const base = unwrap(left.expression);
        if (ts.isIdentifier(base)) {
          const prop = ts.isPropertyAccessExpression(left) ? left.name.text : left.argumentExpression.getText(sf);
          globalWrites.push({ base: base.text, prop, line: lineOf(node) });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  for (const w of globalWrites) mutated.add(w.base);
  for (const c of containers) {
    if (!mutated.has(c.name) && !c.empty) continue;
    const why = mutated.has(c.name) ? "mutated in this file" : "empty at load, presumably filled later";
    state.push({ kind: "mutable-singleton", line: c.line, detail: `top-level \`const ${c.name} = ${c.what}\` (${why})` });
  }
  const seenGlobal = new Set();
  for (const w of globalWrites) {
    if (!globalAliases.has(w.base) || seenGlobal.has(w.prop)) continue;
    seenGlobal.add(w.prop);
    state.push({ kind: "global-singleton", line: w.line, detail: `process-wide \`globalThis.${w.prop}\` assignment` });
  }

  const fetches = [];
  let dynamicFetches = 0;
  for (const call of fetchCalls) {
    const url = evalString(call.arg, consts, 0);
    if (url === null) {
      dynamicFetches += 1;
      continue;
    }
    const at = url.indexOf("/api/");
    if (at === -1 || (at > 0 && url[at - 1] !== HOLE && !/^[a-z]+:\/\/[^/]*$/i.test(url.slice(0, at)))) continue;
    fetches.push({ variants: apiSegmentVariants(url.slice(at)), methods: fetchMethods(call.opts, consts), line: call.line });
  }

  return { directives, imports, exports: uniqSorted(exportsList), exportStar, state, fetches, dynamicFetches };
}

function evalString(node, consts, depth) {
  if (!node || depth > 6) return null;
  const n = unwrap(node);
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
  if (ts.isTemplateExpression(n)) {
    let out = n.head.text;
    for (const span of n.templateSpans) out += (evalString(span.expression, consts, depth + 1) ?? HOLE) + span.literal.text;
    return out;
  }
  if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const l = evalString(n.left, consts, depth + 1);
    const r = evalString(n.right, consts, depth + 1);
    if (l === null && r === null) return null;
    return (l ?? HOLE) + (r ?? HOLE);
  }
  if (ts.isIdentifier(n)) {
    const init = consts.get(n.text);
    return init ? evalString(init, consts, depth + 1) : null;
  }
  return null;
}

function fetchMethods(opts, consts) {
  if (!opts) return ["GET"];
  const o = unwrap(opts);
  if (!ts.isObjectLiteralExpression(o)) return null;
  for (const p of o.properties) {
    const name = p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : null;
    if (name !== "method") continue;
    const value = ts.isShorthandPropertyAssignment(p) ? p.name : ts.isPropertyAssignment(p) ? p.initializer : null;
    if (!value) return null;
    const v = unwrap(value);
    const branches = ts.isConditionalExpression(v) ? [v.whenTrue, v.whenFalse] : [v];
    const out = branches.map((b) => evalString(b, consts, 0));
    if (out.some((m) => m === null || m.includes(HOLE))) return null;
    return uniqSorted(out.map((m) => m.toUpperCase()));
  }
  return o.properties.some((p) => ts.isSpreadAssignment(p)) ? null : ["GET"];
}

/**
 * "/api/admin/posts/<HOLE>/status?x" -> [["api","admin","posts",HOLE,"status"]].
 * A segment such as "content<HOLE>" is ambiguous (`content${query}` vs `probe-${id}`), so it
 * yields two variants: the literal prefix ending the path, and a wildcard segment.
 */
function apiSegmentVariants(url) {
  const segs = url.split(/[?#]/)[0].split("/").slice(1).filter((s) => s !== "");
  const variants = [];
  const build = (i, acc) => {
    if (i === segs.length) {
      variants.push(acc);
      return;
    }
    const seg = segs[i];
    const h = seg.indexOf(HOLE);
    if (h === -1) build(i + 1, [...acc, seg]);
    else if (h === 0) build(i + 1, [...acc, HOLE]);
    else {
      variants.push([...acc, seg.slice(0, h)]);
      build(i + 1, [...acc, HOLE]);
    }
  };
  build(0, []);
  return variants;
}

function showSegments(segs) {
  return `/${segs.map((s) => (s === HOLE ? ":param" : s)).join("/")}`;
}

function scanAssets(file, text, publicSet) {
  const found = [];
  const missing = [];
  ASSET_RE.lastIndex = 0;
  for (let m = ASSET_RE.exec(text); m; m = ASSET_RE.exec(text)) {
    let token = m[1];
    if (token.startsWith("//")) continue;
    let url;
    if (token.startsWith("@/public/")) url = token.slice("@/public".length);
    else if (token.includes("public/") && token.startsWith(".")) {
      const abs = path.resolve(ROOT, path.dirname(file), token);
      const r = rel(abs);
      if (!r.startsWith("public/")) continue;
      url = r.slice("public".length);
    } else url = token;
    try {
      url = decodeURI(url);
    } catch {
      /* keep raw */
    }
    token = url;
    if (publicSet.has(token)) found.push(token);
    else if (!/^\/(?:api|_next|uploads|admin)\//.test(token) && !missing.some((x) => x.url === token)) {
      missing.push({ url: token, line: text.slice(0, m.index + m[0].length).split("\n").length });
    }
  }
  return { found: uniqSorted(found), missing: missing.sort((a, b) => a.line - b.line || cmp(a.url, b.url)) };
}

// ---------------------------------------------------------------------------------------
// resolution

function resolveSpec(fromFile, spec) {
  let base;
  if (spec.startsWith("@/")) base = path.join(ROOT, spec.slice(2));
  else if (spec.startsWith("./") || spec.startsWith("../") || spec === "." || spec === "..") base = path.resolve(ROOT, path.dirname(fromFile), spec);
  else if (spec.startsWith("/")) return { type: "unresolved" };
  else return { type: "package", name: spec };
  const candidates = [base];
  const ext = path.extname(base);
  if (JS_TO_TS[ext]) for (const e of JS_TO_TS[ext]) candidates.push(base.slice(0, -ext.length) + e);
  for (const e of RESOLVE_EXTS) candidates.push(base + e);
  for (const e of RESOLVE_EXTS) candidates.push(path.join(base, `index${e}`));
  const hit = candidates.find(isFile);
  if (!hit) return { type: "unresolved" };
  let actual = hit;
  try {
    actual = fs.realpathSync.native(hit);
  } catch {
    /* keep */
  }
  const requested = rel(hit);
  const target = rel(actual);
  return { type: "file", target, caseMismatch: requested !== target ? requested : null };
}

// ---------------------------------------------------------------------------------------
// routes

function routeInfo(file) {
  if (!file.startsWith("app/")) return null;
  const base = path.posix.basename(file).replace(SOURCE_RE, "");
  if (base !== "page" && base !== "route") return null;
  const dirParts = path.posix.dirname(file).split("/").slice(1);
  if (dirParts.some((p) => p.startsWith("_"))) return null;
  const parts = dirParts.filter((p) => !(p.startsWith("(") && p.endsWith(")")) && !p.startsWith("@"));
  const segments = parts.map((p) => {
    const optional = p.startsWith("[[...");
    const catchAll = optional || p.startsWith("[...");
    return { name: p, dynamic: p.startsWith("["), catchAll, optional };
  });
  return { kind: base, url: `/${parts.join("/")}`, segments };
}

function matchRoute(f, r, i = 0, j = 0) {
  if (j === r.length) return i === f.length;
  const rs = r[j];
  if (rs.catchAll) {
    for (let k = i + (rs.optional ? 0 : 1); k <= f.length; k += 1) if (matchRoute(f, r, k, j + 1)) return true;
    return false;
  }
  if (i === f.length) return false;
  if (f[i] === HOLE || rs.dynamic || f[i] === rs.name) return matchRoute(f, r, i + 1, j + 1);
  return false;
}

function literalScore(f, r) {
  let score = 0;
  for (let i = 0; i < Math.min(f.length, r.length); i += 1) if (!r[i].dynamic && f[i] === r[i].name) score += 1;
  return score;
}

// ---------------------------------------------------------------------------------------
// model

function buildModel() {
  const found = discover();
  const publicSet = new Set(found.publicFiles.map((p) => p.slice("public".length)));
  const files = new Map();

  for (const file of found.sources) {
    const text = fs.readFileSync(path.join(ROOT, file), "utf8");
    const parsed = parseSource(file, text);
    const assets = scanAssets(file, text, publicSet);
    const root = file.includes("/") ? file.split("/")[0] : "";
    files.set(file, { file, root, text: null, parsed, assets });
  }
  const styleAssets = new Map();
  for (const file of found.styles) {
    const text = fs.readFileSync(path.join(ROOT, file), "utf8");
    styleAssets.set(file, scanAssets(file, text, publicSet).found);
  }

  // resolve imports
  for (const node of files.values()) {
    const edges = new Map();
    const packages = [];
    const otherFiles = [];
    const unresolved = [];
    const caseMismatch = [];
    const assetImports = [];
    for (const imp of node.parsed.imports) {
      const r = resolveSpec(node.file, imp.spec);
      if (r.type === "package") packages.push(imp.spec);
      else if (r.type === "unresolved") unresolved.push({ spec: imp.spec, line: imp.line });
      else {
        if (r.caseMismatch) caseMismatch.push({ spec: imp.spec, line: imp.line, actual: r.target });
        if (r.target.startsWith("public/")) assetImports.push(r.target.slice("public".length));
        else if (files.has(r.target)) {
          const prev = edges.get(r.target);
          const dynamic = imp.kind === "dynamic";
          edges.set(r.target, {
            to: r.target,
            typeOnly: prev ? prev.typeOnly && imp.typeOnly : imp.typeOnly,
            dynamic: prev ? prev.dynamic && dynamic : dynamic,
          });
        } else otherFiles.push(r.target);
      }
    }
    node.edges = [...edges.values()].sort((a, b) => cmp(a.to, b.to));
    node.packages = uniqSorted(packages);
    node.otherFiles = uniqSorted(otherFiles);
    node.unresolved = unresolved.sort((a, b) => a.line - b.line || cmp(a.spec, b.spec));
    node.caseMismatch = caseMismatch;
    node.assetList = uniqSorted([...node.assets.found, ...assetImports]);
    node.importedBy = [];
  }
  for (const node of files.values()) for (const e of node.edges) files.get(e.to).importedBy.push({ from: node.file, typeOnly: e.typeOnly });
  for (const node of files.values()) node.importedBy.sort((a, b) => cmp(a.from, b.from));

  // classify
  for (const node of files.values()) {
    const { file, root, parsed } = node;
    const base = path.posix.basename(file).replace(SOURCE_RE, "");
    const isDts = /\.d\.[cm]?ts$/.test(file);
    let kind = "module";
    let entry = false;
    if (root === "app" && APP_SPECIAL.has(base)) {
      kind = base;
      entry = true;
    } else if (root === "") {
      kind = "config";
      entry = true;
      if (ROOT_ENTRIES.has(base)) kind = base;
    } else if (root === "scripts" && file.split("/").length === 2) {
      kind = "script";
      entry = true;
    } else if (root === "tools") {
      kind = "tool";
      entry = true;
    }
    if (isDts) {
      kind = "types";
      entry = true;
    }
    node.kind = kind;
    node.entry = entry;
    node.serverMarked = node.packages.some(isServerOnlySpec);
    const d = parsed.directives;
    if (d.includes("use client")) node.runtime = "client";
    else if (d.includes("use server")) node.runtime = "server-action";
    else if (root === "" || root === "scripts" || root === "tools") node.runtime = "node";
    else if (root === "app") node.runtime = "server";
    else if (node.packages.includes("server-only")) node.runtime = "server-only";
    else if (node.serverMarked) node.runtime = "server";
    else node.runtime = "shared";
    node.route = routeInfo(file);
  }

  // routes
  const pages = [];
  const handlers = [];
  for (const node of files.values()) {
    if (!node.route) continue;
    if (node.route.kind === "page") pages.push({ url: node.route.url, file: node.file, runtime: node.runtime });
    else {
      const methods = node.parsed.exports.filter((e) => HTTP_METHODS.has(e));
      handlers.push({ url: node.route.url, file: node.file, methods, methodsKnown: !node.parsed.exportStar, segments: node.route.segments });
    }
  }
  pages.sort((a, b) => cmp(a.url, b.url) || cmp(a.file, b.file));
  handlers.sort((a, b) => cmp(a.url, b.url) || cmp(a.file, b.file));

  // fetches -> handlers
  const unresolvedFetches = [];
  for (const node of files.values()) {
    node.fetchList = [];
    for (const f of node.parsed.fetches) {
      const segments = f.variants.find((v) => handlers.some((h) => matchRoute(v, h.segments))) ?? f.variants[0];
      const matches = handlers.filter((h) => matchRoute(segments, h.segments));
      let handler = null;
      let problem = null;
      if (!matches.length) problem = "no route handler";
      else {
        const ranked = [...matches].sort((a, b) => literalScore(segments, b.segments) - literalScore(segments, a.segments) || cmp(a.file, b.file));
        const withMethod = f.methods ? ranked.filter((h) => !h.methodsKnown || f.methods.every((m) => h.methods.includes(m) || (m === "HEAD" && h.methods.includes("GET")))) : ranked;
        if (withMethod.length) handler = withMethod[0].file;
        else {
          handler = ranked[0].file;
          problem = `handler does not export ${f.methods.join("/")}`;
        }
      }
      const entry = { method: f.methods ? f.methods.join("|") : "?", url: showSegments(segments), line: f.line, handler, problem };
      node.fetchList.push(entry);
      if (problem) unresolvedFetches.push({ file: node.file, ...entry });
    }
    node.fetchList.sort((a, b) => a.line - b.line || cmp(a.url, b.url));
  }
  unresolvedFetches.sort((a, b) => cmp(a.file, b.file) || a.line - b.line);

  // cycles (runtime edges only; type-only edges are erased at compile time)
  const cycles = findCycles(files);
  const inCycle = new Map();
  cycles.forEach((c, i) => c.members.forEach((m) => inCycle.set(m, i + 1)));

  // client -> server-only reachability
  for (const node of files.values()) {
    node.clientServerChain = null;
    if (node.runtime !== "client" || !HAZARD_ROOTS.has(node.root)) continue;
    const prev = new Map([[node.file, null]]);
    const queue = [node.file];
    let hit = null;
    while (queue.length && !hit) {
      const cur = queue.shift();
      for (const e of files.get(cur).edges) {
        if (e.typeOnly || prev.has(e.to)) continue;
        const t = files.get(e.to);
        if (t.runtime === "server-action") continue;
        prev.set(e.to, cur);
        if (t.serverMarked) {
          hit = e.to;
          break;
        }
        queue.push(e.to);
      }
    }
    if (node.serverMarked) hit = node.file;
    if (hit) {
      const chain = [];
      for (let c = hit; c; c = prev.get(c)) chain.unshift(c);
      const bad = files.get(hit).packages.filter(isServerOnlySpec);
      node.clientServerChain = { chain, packages: bad };
    }
  }

  // hazards per file
  const hazards = [];
  for (const node of files.values()) {
    const list = [];
    if (HAZARD_ROOTS.has(node.root)) for (const s of node.parsed.state) list.push({ kind: s.kind, line: s.line, detail: s.detail });
    for (const u of node.unresolved) list.push({ kind: "unresolved-import", line: u.line, detail: `cannot resolve \`${u.spec}\`` });
    for (const c of node.caseMismatch) list.push({ kind: "import-case-mismatch", line: c.line, detail: `\`${c.spec}\` differs in case from \`${c.actual}\` (breaks on case-sensitive file systems)` });
    if (node.clientServerChain) {
      list.push({ kind: "client-imports-server", line: null, detail: `"use client" bundle reaches ${node.clientServerChain.packages.map(code).join(", ")} via ${node.clientServerChain.chain.map(code).join(" -> ")}` });
    }
    for (const f of node.fetchList) if (f.problem) list.push({ kind: "unresolved-fetch", line: f.line, detail: `${f.method} ${f.url}: ${f.problem}` });
    if (HAZARD_ROOTS.has(node.root)) for (const a of node.assets.missing) list.push({ kind: "missing-asset", line: a.line, detail: `\`${a.url}\` is not in public/` });
    if (inCycle.has(node.file)) list.push({ kind: "import-cycle", line: null, detail: `member of cycle #${inCycle.get(node.file)}` });
    list.sort((a, b) => cmp(a.kind, b.kind) || (a.line ?? 0) - (b.line ?? 0) || cmp(a.detail, b.detail));
    node.hazards = list;
    for (const h of list) hazards.push({ file: node.file, ...h });
  }

  // public assets
  const assetRefs = new Map(found.publicFiles.map((p) => [p.slice("public".length), []]));
  for (const node of files.values()) for (const a of node.assetList) assetRefs.get(a)?.push(node.file);
  for (const [style, list] of styleAssets) for (const a of list) assetRefs.get(a)?.push(style);
  const publicAssets = found.publicFiles.map((p) => {
    const url = p.slice("public".length);
    const ext = path.posix.extname(p).slice(1).toLowerCase() || "(none)";
    return { url, type: ext, bytes: fs.statSync(path.join(ROOT, p)).size, referencedBy: uniqSorted(assetRefs.get(url)) };
  });

  const transitive = (file) => {
    const seen = new Set();
    const stack = [file];
    while (stack.length) {
      for (const i of files.get(stack.pop()).importedBy) {
        if (!seen.has(i.from) && i.from !== file) {
          seen.add(i.from);
          stack.push(i.from);
        }
      }
    }
    return [...seen].sort(cmp);
  };

  const internalEdges = [...files.values()].reduce((n, f) => n + f.edges.length, 0);
  const typeOnlyEdges = [...files.values()].reduce((n, f) => n + f.edges.filter((e) => e.typeOnly).length, 0);
  const orphans = [...files.values()].filter((f) => !f.entry && f.importedBy.length === 0).map((f) => f.file);
  const byRoot = {};
  for (const f of files.values()) byRoot[f.root || "(root)"] = (byRoot[f.root || "(root)"] ?? 0) + 1;

  const summary = {
    sourceFiles: files.size,
    byRoot: Object.fromEntries(Object.entries(byRoot).sort((a, b) => cmp(a[0], b[0]))),
    internalEdges,
    typeOnlyEdges,
    packages: uniqSorted([...files.values()].flatMap((f) => f.packages.map(packageName))).length,
    routes: { pages: pages.length, handlers: handlers.length },
    cycles: cycles.length,
    hazards: hazards.filter((h) => ["module-state", "mutable-singleton", "global-singleton"].includes(h.kind)).length,
    clientImportsServer: hazards.filter((h) => h.kind === "client-imports-server").length,
    unresolvedFetches: unresolvedFetches.length,
    dynamicFetches: [...files.values()].reduce((n, f) => n + f.parsed.dynamicFetches, 0),
    unresolvedImports: hazards.filter((h) => h.kind === "unresolved-import").length,
    importCaseMismatches: hazards.filter((h) => h.kind === "import-case-mismatch").length,
    missingAssets: hazards.filter((h) => h.kind === "missing-asset").length,
    orphans: orphans.length,
    publicAssets: publicAssets.length,
    unreferencedPublicAssets: publicAssets.filter((a) => a.referencedBy.length === 0).length,
  };

  return { files, pages, handlers, cycles, hazards, unresolvedFetches, publicAssets, orphans, summary, transitive, docDirs: found.docDirs };
}

function findCycles(files) {
  const index = new Map();
  const low = new Map();
  const onStack = new Set();
  const stack = [];
  const sccs = [];
  let counter = 0;
  const runtimeEdges = (f) => files.get(f).edges.filter((e) => !e.typeOnly).map((e) => e.to);
  const strong = (v) => {
    index.set(v, counter);
    low.set(v, counter);
    counter += 1;
    stack.push(v);
    onStack.add(v);
    for (const w of runtimeEdges(v)) {
      if (!index.has(w)) {
        strong(w);
        low.set(v, Math.min(low.get(v), low.get(w)));
      } else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
    }
    if (low.get(v) === index.get(v)) {
      const comp = [];
      let w;
      do {
        w = stack.pop();
        onStack.delete(w);
        comp.push(w);
      } while (w !== v);
      if (comp.length > 1 || runtimeEdges(v).includes(v)) sccs.push(comp.sort(cmp));
    }
  };
  for (const f of [...files.keys()].sort(cmp)) if (!index.has(f)) strong(f);
  sccs.sort((a, b) => cmp(a[0], b[0]));
  return sccs.map((members) => {
    // one concrete cycle path through the first member (BFS inside the component)
    const set = new Set(members);
    const start = members[0];
    const prev = new Map();
    const queue = [start];
    let end = null;
    while (queue.length && end === null) {
      const cur = queue.shift();
      for (const w of runtimeEdges(cur).sort(cmp)) {
        if (!set.has(w)) continue;
        if (w === start) {
          end = cur;
          break;
        }
        if (!prev.has(w)) {
          prev.set(w, cur);
          queue.push(w);
        }
      }
    }
    const pathList = [start];
    if (end !== null) {
      const back = [];
      for (let c = end; c !== start; c = prev.get(c)) back.unshift(c);
      pathList.push(...back, start);
    }
    return { members, example: pathList };
  });
}

// ---------------------------------------------------------------------------------------
// rendering

function renderOutputs(m, { docs }) {
  const out = new Map();
  out.set(`${GRAPH_DIR}/repo-graph.json`, renderJson(m));
  out.set(`${GRAPH_DIR}/repo-graph.md`, renderMarkdown(m));
  if (docs) for (const [p, c] of renderDocs(m)) out.set(p, c);
  return new Map([...out.entries()].sort((a, b) => cmp(a[0], b[0])));
}

function fileJson(n) {
  return {
    root: n.root || "(root)",
    kind: n.kind,
    runtime: n.runtime,
    entry: n.entry,
    ...(n.route ? { route: n.route.url } : {}),
    imports: n.edges.map((e) => ({ path: e.to, ...(e.typeOnly ? { typeOnly: true } : {}), ...(e.dynamic ? { dynamic: true } : {}) })),
    importedBy: n.importedBy.map((i) => i.from),
    packages: n.packages,
    ...(n.otherFiles.length ? { otherFiles: n.otherFiles } : {}),
    ...(n.assetList.length ? { assets: n.assetList } : {}),
    ...(n.fetchList.length ? { fetches: n.fetchList.map((f) => ({ method: f.method, url: f.url, line: f.line, handler: f.handler, ...(f.problem ? { problem: f.problem } : {}) })) } : {}),
    ...(n.hazards.length ? { hazards: n.hazards } : {}),
  };
}

function renderJson(m) {
  const files = {};
  for (const f of [...m.files.keys()].sort(cmp)) files[f] = fileJson(m.files.get(f));
  const data = {
    generator: "tools/graph.mjs",
    note: "Generated by `npm run graph`; do not edit. Paths are repo-relative; edges are internal imports (typeOnly = `import type`).",
    scanRoots: SCAN_ROOTS,
    hazardRoots: [...HAZARD_ROOTS].sort(cmp),
    summary: m.summary,
    routes: { pages: m.pages, handlers: m.handlers.map(({ url, file, methods }) => ({ url, file, methods })) },
    cycles: m.cycles,
    orphans: m.orphans,
    hazards: m.hazards,
    unresolvedFetches: m.unresolvedFetches,
    publicAssets: m.publicAssets,
    files,
  };
  return `${JSON.stringify(data, null, 1)}\n`;
}

function groupOf(file) {
  const parts = file.split("/");
  if (parts.length === 1) return "(root config)";
  if (parts.length === 2) return parts[0];
  return `${parts[0]}/${parts[1]}`;
}

function renderMarkdown(m) {
  const s = m.summary;
  const L = [];
  L.push("# Repository dependency graph", "");
  L.push("> Generated by `npm run graph` (`tools/graph.mjs`). Do not edit by hand: `npm run graph:check` fails when this file is stale.");
  L.push("> Machine-readable data: `graph/repo-graph.json`. One file: `npm run graph -- --file <path>`.", "");
  L.push("## Summary", "");
  L.push("| Metric | Value |", "|---|---|");
  L.push(`| Source files | ${s.sourceFiles} (${Object.entries(s.byRoot).map(([k, v]) => `${k} ${v}`).join(", ")}) |`);
  L.push(`| Internal import edges | ${s.internalEdges} (${s.typeOnlyEdges} type-only) |`);
  L.push(`| External packages | ${s.packages} |`);
  L.push(`| Routes | ${s.routes.pages} pages, ${s.routes.handlers} route handlers |`);
  L.push(`| Import cycles (runtime edges) | ${s.cycles} |`);
  L.push(`| Shared-state / race hazards | ${s.hazards} |`);
  L.push(`| Client components reaching server-only imports | ${s.clientImportsServer} |`);
  L.push(`| \`fetch("/api/...")\` calls without a matching handler | ${s.unresolvedFetches} |`);
  L.push(`| \`fetch\` calls with a non-static URL (not checked) | ${s.dynamicFetches} |`);
  L.push(`| Unresolved internal imports | ${s.unresolvedImports} |`);
  L.push(`| Import path case mismatches | ${s.importCaseMismatches} |`);
  L.push(`| Missing local asset references | ${s.missingAssets} |`);
  L.push(`| Orphans (no importers, not an entry point) | ${s.orphans} |`);
  L.push(`| Public assets | ${s.publicAssets} (${s.unreferencedPublicAssets} unreferenced) |`, "");

  L.push("## Routes", "", "Route groups `(name)` and parallel slots `@name` add no URL segment; `_private` folders are not routes.", "");
  L.push("### Pages", "", "| URL | File | Runtime |", "|---|---|---|");
  for (const p of m.pages) L.push(`| \`${p.url}\` | \`${p.file}\` | ${p.runtime} |`);
  L.push("", "### Route handlers", "", "| URL | Methods | File |", "|---|---|---|");
  for (const h of m.handlers) L.push(`| \`${h.url}\` | ${h.methods.join(", ") || "-"} | \`${h.file}\` |`);
  L.push("");

  L.push("## Folder graph", "", "Edges are internal imports between folders (label = number of file-to-file edges, type-only included).", "");
  const groups = uniqSorted([...m.files.keys()].map(groupOf));
  const ids = new Map(groups.map((g, i) => [g, `g${i}`]));
  const weights = new Map();
  for (const n of m.files.values()) {
    for (const e of n.edges) {
      const a = groupOf(n.file);
      const b = groupOf(e.to);
      if (a === b) continue;
      const k = `${a}\u0001${b}`;
      weights.set(k, (weights.get(k) ?? 0) + 1);
    }
  }
  L.push("```mermaid", "flowchart LR");
  for (const g of groups) L.push(`  ${ids.get(g)}["${g}"]`);
  for (const k of [...weights.keys()].sort(cmp)) {
    const [a, b] = k.split("\u0001");
    L.push(`  ${ids.get(a)} -->|${weights.get(k)}| ${ids.get(b)}`);
  }
  L.push("```", "");

  L.push("## Highest fan-in", "", "Changing these files has the largest blast radius (`npm run graph -- --file <path>` lists every importer).", "");
  L.push("| File | Direct importers | Transitive importers |", "|---|---|---|");
  const fanIn = [...m.files.values()]
    .filter((n) => n.importedBy.length > 0)
    .map((n) => ({ file: n.file, direct: n.importedBy.length, all: m.transitive(n.file).length }))
    .sort((a, b) => b.direct - a.direct || b.all - a.all || cmp(a.file, b.file))
    .slice(0, 25);
  for (const f of fanIn) L.push(`| \`${f.file}\` | ${f.direct} | ${f.all} |`);
  L.push("");

  L.push("## Orphans", "", "Not imported by any scanned file and not an entry point (app route files, top-level scripts, tools, root config, `.d.ts`). Check before deleting: a file can be referenced from config or by path string.", "");
  if (m.orphans.length) for (const o of m.orphans) L.push(`- \`${o}\``);
  else L.push("None.");
  L.push("");

  L.push("## Import cycles", "", "Strongly connected components over runtime edges (`import type` edges are ignored).", "");
  if (m.cycles.length) {
    m.cycles.forEach((c, i) => {
      L.push(`${i + 1}. ${c.members.length} files: ${c.example.map(code).join(" -> ")}`);
      if (c.members.length > c.example.length - 1) L.push(`   - all members: ${c.members.map(code).join(", ")}`);
    });
  } else L.push("None.");
  L.push("");

  const section = (title, intro, kinds) => {
    L.push(`## ${title}`, "", intro, "");
    const rows = m.hazards.filter((h) => kinds.includes(h.kind));
    if (!rows.length) L.push("None.");
    else {
      L.push("| File | Line | Kind | Detail |", "|---|---|---|---|");
      for (const h of rows) L.push(`| \`${h.file}\` | ${h.line ?? "-"} | ${h.kind} | ${h.detail.replace(/\|/g, "\\|")} |`);
    }
    L.push("");
  };
  section(
    "Shared-state / race hazards",
    `Module scope is shared by every request in one server process and survives hot reloads (architecture.md §6). Scanned folders: ${[...HAZARD_ROOTS].sort(cmp).map((r) => `\`${r}/\``).join(", ")}. \`module-state\` = top-level \`let\`/\`var\`; \`mutable-singleton\` = a top-level \`const\` Map/Set/array/object that is mutated in the same file or starts empty (read-only lookup tables are not listed); \`global-singleton\` = a \`globalThis.x\` assignment (often an intentional per-process cache such as a DB pool - review, do not copy). In \`"use client"\` files the state is per-browser-tab instead.`,
    ["module-state", "mutable-singleton", "global-singleton"],
  );
  section(
    "Client components reaching server-only imports",
    "`\"use client\"` files whose runtime import closure reaches `server-only`, a Node builtin, `pg`, `postgres`, `nodemailer`, `@aws-sdk/*` or `next/headers` (traversal stops at `\"use server\"` modules).",
    ["client-imports-server"],
  );
  section(
    "Unresolved fetch calls",
    "`fetch(\"/api/...\")` calls (string literals, templates and same-file `const` strings) with no matching `app/**/route.ts`, or whose handler does not export the requested method. `:param` = a template expression.",
    ["unresolved-fetch"],
  );
  section("Unresolved imports and case mismatches", "Relative and `@/` imports that do not resolve to a file, or resolve only case-insensitively.", ["unresolved-import", "import-case-mismatch"]);
  section("Missing local assets", "Path strings that look like local assets (`/x.png`, `@/public/...`) but do not exist under `public/`. Dynamic paths (template strings) are not checked.", ["missing-asset"]);

  L.push("## External packages", "", "| Package | Importing files |", "|---|---|");
  const pk = new Map();
  for (const n of m.files.values()) for (const p of uniqSorted(n.packages.map(packageName))) pk.set(p, (pk.get(p) ?? 0) + 1);
  for (const p of [...pk.keys()].sort(cmp)) L.push(`| \`${p}\` | ${pk.get(p)} |`);
  L.push("");
  return `${L.join("\n")}`;
}

// ---------------------------------------------------------------------------------------
// AGENT_CONTEXT.md

function ownerDir(file, root, docDirs) {
  let d = path.posix.dirname(file);
  for (;;) {
    if (docDirs.has(d)) return d;
    if (d === root || !d.includes("/")) return null;
    d = path.posix.dirname(d);
  }
}

function describeFile(n, m, dir, hand) {
  const relToDir = n.file.slice(dir.length + 1);
  const described = hand.includes(relToDir) || hand.includes(n.file);
  const L = [];
  L.push(`### \`${relToDir}\`${described ? "" : " _(not described above)_"}`);
  let kind = n.kind;
  if (n.route) kind += ` \`${n.route.url}\``;
  L.push(`- Runtime: ${n.runtime} · Kind: ${kind}${n.entry ? " (entry point)" : ""}`);
  if (n.edges.length) L.push(`- Dependencies: ${n.edges.map((e) => `${code(e.to)}${e.typeOnly ? " (type)" : e.dynamic ? " (dynamic)" : ""}`).join(", ")}`);
  if (n.packages.length || n.otherFiles.length) L.push(`- Packages: ${[...n.packages, ...n.otherFiles].map(code).join(", ")}`);
  if (n.importedBy.length) {
    L.push(`- Consumers (${n.importedBy.length}): ${capList(n.importedBy.map((i) => `${code(i.from)}${i.typeOnly ? " (type)" : ""}`), CONSUMER_CAP, `\`npm run graph -- --file ${n.file}\``)}`);
  } else L.push(`- Consumers: none${n.entry ? "" : " (orphan)"}`);
  if (n.assetList.length) L.push(`- Assets: ${n.assetList.map(code).join(", ")}`);
  if (n.fetchList.length) L.push(`- Fetches: ${n.fetchList.map((f) => `${code(`${f.method} ${f.url}`)} -> ${f.handler ? code(f.handler) : "**no handler**"}${f.problem && f.handler ? ` (**${f.problem}**)` : ""}`).join("; ")}`);
  if (n.hazards.length) L.push(`- Hazards: ${n.hazards.map((h) => `${h.kind}${h.line ? ` (line ${h.line})` : ""}: ${h.detail}`).join("; ")}`);
  return L;
}

/** Offsets of marker lines (a marker counts only when it is alone on its line, so prose may quote it). */
function markerOffsets(content, marker) {
  const out = [];
  const re = new RegExp(`^[ \\t]*${marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[ \\t]*\\r?$`, "gm");
  for (let m = re.exec(content); m; m = re.exec(content)) out.push({ index: m.index, end: m.index + m[0].replace(/\r$/, "").length });
  return out;
}

/** {start, end} of the generated block (end = offset just after the end marker), null if absent; exits on corrupt markers. */
function findBlock(content, docPath) {
  const starts = markerOffsets(content, GEN_START);
  const ends = markerOffsets(content, GEN_END);
  if (!starts.length && !ends.length) return null;
  if (starts.length !== 1 || ends.length !== 1 || ends[0].index < starts[0].index) {
    console.error(`graph: ${docPath} must contain exactly one ${GEN_START} line followed by one ${GEN_END} line; fix the markers by hand.`);
    process.exit(2);
  }
  return { start: starts[0].index, end: ends[0].end };
}

function spliceBlock(content, block, docPath) {
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const body = block.join(eol);
  const found = findBlock(content, docPath);
  if (!found) {
    let base = content;
    if (base.length && !base.endsWith("\n")) base += eol;
    return `${base}${base.length ? eol : ""}${body}${eol}`;
  }
  return content.slice(0, found.start) + body + content.slice(found.end);
}

function renderDocs(m) {
  const out = new Map();
  const docDirs = new Set(m.docDirs);
  const owned = new Map();
  const created = new Set();
  for (const n of [...m.files.values()].sort((a, b) => cmp(a.file, b.file))) {
    if (!n.root) continue;
    let dir = ownerDir(n.file, n.root, docDirs);
    if (!dir) {
      dir = n.root;
      docDirs.add(dir);
      created.add(dir);
    }
    if (!owned.has(dir)) owned.set(dir, []);
    owned.get(dir).push(n);
  }

  for (const dir of [...owned.keys()].sort(cmp)) {
    const docPath = `${dir}/${DOC_NAME}`;
    const abs = path.join(ROOT, docPath);
    const list = owned.get(dir);
    let current;
    if (created.has(dir) && !fs.existsSync(abs)) {
      const H = [`# Directory: ${dir}`, "", "Primary Purpose: TODO: describe what this folder is for.", "", "## Files", ""];
      for (const n of list) H.push(`- \`${n.file.slice(dir.length + 1)}\`: TODO: describe.`);
      H.push("");
      current = `${H.join("\n")}`;
    } else current = fs.readFileSync(abs, "utf8");
    const block = findBlock(current, docPath);
    const hand = block ? current.slice(0, block.start) + current.slice(block.end) : current;
    const B = [GEN_START, "## Generated dependency map", ""];
    B.push("> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.");
    B.push(`> Covers ${list.length} source file(s) in \`${dir}/\`${list.some((n) => path.posix.dirname(n.file) !== dir) ? " and its subfolders that have no AGENT_CONTEXT.md of their own" : ""}. Paths are repo-relative; \`(type)\` = \`import type\` only.`, "");
    for (const n of list) B.push(...describeFile(n, m, dir, hand), "");
    B.push(GEN_END);
    out.set(docPath, spliceBlock(current, B, docPath));
  }

  if (docDirs.has("public")) {
    const docPath = `public/${DOC_NAME}`;
    const current = fs.readFileSync(path.join(ROOT, docPath), "utf8");
    const total = m.publicAssets.reduce((n, a) => n + a.bytes, 0);
    const byType = new Map();
    for (const a of m.publicAssets) byType.set(a.type, (byType.get(a.type) ?? 0) + 1);
    const B = [GEN_START, "## Generated asset index", ""];
    B.push("> Written by `npm run graph` (`tools/graph.mjs`); overwritten on every run, edit the prose above instead. **Referenced by** = scanned source/CSS files containing the exact path string or a `@/public/...` import; template-built paths (`/about-us/${city}.webp`) are not detected, so `unreferenced` means \"no literal reference\", not \"safe to delete\".");
    B.push(`> ${m.publicAssets.length} files, ${total} bytes. By type: ${[...byType.keys()].sort(cmp).map((t) => `${t} ${byType.get(t)}`).join(", ")}. Unreferenced: ${m.summary.unreferencedPublicAssets}.`, "");
    B.push("| Path | Type | Bytes | Referenced by |", "|---|---|---|---|");
    for (const a of m.publicAssets) {
      const refs = a.referencedBy.length ? capList(a.referencedBy.map(code), ASSET_REF_CAP) : "unreferenced";
      B.push(`| \`${a.url}\` | ${a.type} | ${a.bytes} | ${refs} |`);
    }
    B.push("", GEN_END);
    out.set(docPath, spliceBlock(current, B, docPath));
  }
  return out;
}

// ---------------------------------------------------------------------------------------
// --file

function printFile(m, input) {
  let p = toPosix(path.isAbsolute(input) ? path.relative(ROOT, input) : input).replace(/^\.\//, "");
  if (!m.files.has(p)) {
    const ci = [...m.files.keys()].find((f) => f.toLowerCase() === p.toLowerCase());
    if (ci) p = ci;
  }
  const asset = m.publicAssets.find((a) => `public${a.url}` === p || a.url === `/${p}` || a.url === p);
  if (!m.files.has(p) && asset) {
    console.log(`Asset: public${asset.url}  (URL ${asset.url}, ${asset.type}, ${asset.bytes} bytes)`);
    console.log(`Referenced by (${asset.referencedBy.length}):`);
    for (const r of asset.referencedBy) console.log(`  ${r}`);
    if (!asset.referencedBy.length) console.log("  none (no literal reference found)");
    return 0;
  }
  const n = m.files.get(p);
  if (!n) {
    console.error(`graph: ${p} is not a scanned source file (scan roots: ${SCAN_ROOTS.join(", ")}, plus root config files) or public/ asset.`);
    return 1;
  }
  const out = [];
  const list = (title, items) => {
    out.push(`${title} (${items.length}):`);
    if (!items.length) out.push("  none");
    for (const i of items) out.push(`  ${i}`);
  };
  out.push(`File: ${n.file}`);
  out.push(`Runtime: ${n.runtime}   Kind: ${n.kind}${n.route ? ` ${n.route.url}` : ""}${n.entry ? "   (entry point)" : ""}`);
  out.push("");
  list("Imports - internal", n.edges.map((e) => `${e.to}${e.typeOnly ? "  [type-only]" : e.dynamic ? "  [dynamic]" : ""}`));
  list("Imports - packages", n.packages);
  if (n.otherFiles.length) list("Imports - other files", n.otherFiles);
  out.push("");
  list("Importers - direct", n.importedBy.map((i) => `${i.from}${i.typeOnly ? "  [type-only]" : ""}`));
  const direct = new Set(n.importedBy.map((i) => i.from));
  const all = m.transitive(n.file);
  list("Importers - transitive (excluding direct)", all.filter((f) => !direct.has(f)));
  const impacted = [...new Set([n.file, ...all])].map((f) => m.files.get(f));
  const routes = new Map();
  for (const x of impacted) {
    if (x.route) routes.set(x.file, `${x.route.url}  (${x.file})`);
    else if (x.root === "app" && x.entry) {
      // layout/template/loading/error/not-found wrap every page below their folder
      const dir = `${path.posix.dirname(x.file)}/`;
      for (const p of m.pages) if (p.file.startsWith(dir) && !routes.has(p.file)) routes.set(p.file, `${p.url}  (${p.file}, via ${x.file})`);
    }
  }
  list("Routes affected if this file changes", [...routes.values()].sort(cmp));
  out.push("");
  list("Assets (public/)", n.assetList);
  list("Fetched APIs", n.fetchList.map((f) => `${f.method} ${f.url}  (line ${f.line}) -> ${f.handler ?? "NO HANDLER"}${f.problem && f.handler ? `  [${f.problem}]` : ""}`));
  if (n.parsed.dynamicFetches) out.push(`  + ${n.parsed.dynamicFetches} fetch call(s) with a non-static URL`);
  list("Hazards", n.hazards.map((h) => `${h.kind}${h.line ? ` (line ${h.line})` : ""}: ${h.detail}`));
  console.log(out.join("\n"));
  return 0;
}
