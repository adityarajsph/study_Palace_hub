// Country management — Activate/Deactivate, Create Country templates and publish checks, database-free (writes nothing).
//   node --import tsx --import ./scripts/lib/image-stub-register.mjs scripts/test-country-management.mts
//
// The real route handlers, public query helpers, sitemap and components run against a small in-memory store: DATABASE_URL
// is blanked and the cached pool slot (globalThis.__spDb) holds a real drizzle instance over a fake postgres.js driver
// that evaluates the few statements these paths issue (same approach as scripts/test-team-editor-gates.mts). It proves
// the application logic and the conditions in the generated SQL, not PostgreSQL itself. The Navbar menus and the All
// Countries screen need a browser: scripts/test-country-management-browser.mjs.
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createElement, type ComponentType, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "@/drizzle/schema";

process.env.DATABASE_URL = "";
process.env.STUDYPALACE_LOCAL_ONLY = "true";
process.env.CMS_STORAGE_DRIVER = "local";
const SECRET = `country-management-${randomUUID()}`;
process.env.CMS_SESSION_SECRET = SECRET;
globalThis.fetch = (async () => { throw new Error("network blocked in this test"); }) as typeof fetch;

let passed = 0;
const failures: string[] = [];
async function step(name: string, work: () => Promise<void> | void) {
  reset();
  try { await work(); passed++; console.log(`PASS ${name}`); }
  catch (error) { failures.push(name); console.log(`FAIL ${name}: ${error instanceof Error ? (error.stack ?? error.message).slice(0, 900) : String(error)}`); }
}

// ── In-memory store + fake driver ─────────────────────────────────────────────
type Row = Record<string, unknown>;
const RUSSIA = "11111111-1111-4111-8111-111111111111", GEORGIA = "22222222-2222-4222-8222-222222222222", DRAFTLAND = "33333333-3333-4333-8333-333333333333";
const STAMP = "2026-01-01T00:00:00.000Z";
let store: { countries: Row[]; universities: Row[]; pages: Row[]; versions: Row[]; audits: Row[] };
let statements: Array<{ query: string; params: unknown[] }> = [];
let revalidated: string[] = [];
let role: "anonymous" | "super" | "countries" | "universities" = "super";
function reset() {
  const country = (id: string, name: string, order: number, active = true): Row => ({ id, name, slug: `mbbs-in-${name.toLowerCase()}`, country_code: null, flag: null, featured_image: null, description: "d", short_description: "s", is_active: active, sort_order: order, seo_title: "seo", seo_description: null, created_at: STAMP, updated_at: STAMP });
  const university = (name: string, countryId: string, published = true): Row => ({ id: randomUUID(), name, slug: name.toLowerCase().replace(/ /g, "-"), country_id: countryId, published, sort_order: 1, created_at: STAMP, updated_at: STAMP });
  store = {
    countries: [country(RUSSIA, "Russia", 1), country(GEORGIA, "Georgia", 2), country(DRAFTLAND, "Draftland", 3, false)],
    universities: [university("Samara State Medical University", RUSSIA), university("Ural State Medical University", RUSSIA), university("Tbilisi State University", GEORGIA)],
    pages: [], versions: [], audits: [],
  };
  statements = []; revalidated = []; role = "super";
}
reset();
const country = (id: string) => store.countries.find((row) => row.id === id)!;
const deactivate = (id: string) => { country(id).is_active = false; };
const PERMISSIONS = { countries: ["cms.countries.write"], universities: ["cms.universities.write"] } as Record<string, string[]>;

/** AND-ed `"table"."column" = $n` conditions (all these queries use nothing else on the two tables). */
const holds = (clause: string, params: unknown[], joined: Record<string, Row>) =>
  [...clause.matchAll(/"(countries|universities)"\."(\w+)" = \$(\d+)/g)].every(([, table, column, index]) => joined[table][column] === params[Number(index) - 1]);
function selectRows(query: string, params: unknown[]): unknown[][] {
  const where = query.split(" where ")[1] ?? "";
  const country = (row: Row) => ({ countries: row, universities: {} as Row });
  let joined: Array<Record<string, Row>>;
  if (/ from "universities"/.test(query)) joined = store.universities.map((row) => ({ universities: row, countries: store.countries.find((c) => c.id === row.country_id)! }));
  else if (query.includes('left join "universities"')) {
    const on = query.split(" on ")[1].split(" where ")[0];
    joined = store.countries.flatMap((row) => {
      const matches = store.universities.filter((u) => u.country_id === row.id && holds(on, params, { countries: row, universities: u }));
      return matches.length ? matches.map((u) => ({ countries: row, universities: u })) : [country(row)];
    });
  } else if (query.includes('from "cms_pages" inner join "countries"')) joined = store.countries.map((row) => ({ countries: row, universities: {}, cms_pages: { slug: `${String(row.name).toLowerCase()}-guide` } })); // one published post per country
  else if (query.includes('inner join "universities"')) joined = store.universities.map((row) => ({ universities: row, countries: store.countries.find((c) => c.id === row.country_id)! }));
  else joined = store.countries.map(country);
  const own = / from "universities"/.test(query) ? "universities" : "countries";
  const columns = query.slice("select ".length, query.indexOf(" from ")).split(", ").map((part) => {
    const match = /^(?:"(\w+)"\.)?"(\w+)"$/.exec(part);
    if (!match) throw new Error(`fake driver cannot select ${part}`);
    return [match[1] ?? own, match[2]];
  });
  if (query.includes('order by "countries"."sort_order" asc, "countries"."name" asc')) joined.sort((a, b) => Number(a.countries.sort_order) - Number(b.countries.sort_order) || String(a.countries.name).localeCompare(String(b.countries.name)));
  return joined.filter((row) => holds(where, params, row)).map((row) => columns.map(([table, column]) => row[table]?.[column] ?? null));
}
function insertRow(query: string, params: unknown[]): Row {
  const [, names, values] = /^insert into "\w+" \(([^)]*)\) values \(([^)]*)\)/.exec(query)!;
  const cells = values.split(", ");
  return Object.fromEntries(names.split(", ").map((name, index) => {
    const column = name.replaceAll('"', ""), value = cells[index];
    return [column, value === "default" ? (column === "id" ? randomUUID() : /_at$/.test(column) ? STAMP : null) : params[Number(value.slice(1)) - 1]];
  }));
}
const returning = (query: string, row: Row) => query.includes(" returning ") ? [query.split(" returning ")[1].split(", ").map((name) => row[name.replaceAll('"', "")])] : [];

/** Rows as objects for raw sql, or as value arrays for drizzle builders. */
function answer(raw: string, params: unknown[]): unknown[] {
  const query = raw.trim();
  if (query.includes("from public.admin_sessions s")) return role === "anonymous" ? [] : [{ id: "44444444-4444-4444-8444-444444444444", email: "test@example.invalid" }];
  if (query.includes(`"admin_permissions"."permission_key" =`)) return role === "super" || PERMISSIONS[role]?.some((key) => params.includes(key)) ? [[1]] : [];
  if (query.startsWith("insert into public.cms_rate_limits")) return [{ hits: 1, window_start: new Date().toISOString() }];
  statements.push({ query, params });
  if (query.includes("select 'university' as type")) {
    assert.match(query, /u\.published and c\.is_active/); assert.match(query, /coalesce\(c\.is_active, false\)/);
    return [
      ...store.universities.filter((u) => u.slug === params[0]).map((u) => ({ type: "university", id: u.id, title: u.name, is_public: u.published === true && country(String(u.country_id)).is_active === true })),
      ...store.countries.filter((c) => c.slug === params[0]).map((c) => ({ type: "country", id: c.id, title: c.name, is_public: c.is_active })),
    ];
  }
  if (query.startsWith('select coalesce(max("sort_order")')) return [[Math.max(0, ...store.countries.map((row) => Number(row.sort_order)))]];
  if (query.startsWith("select distinct on")) return []; // published country page SEO: none
  if (/^select .* from "(countries|universities)"/.test(query) || query.includes('from "cms_pages" inner join')) return selectRows(query, params);
  if (query.startsWith('update "countries" set "is_active"') || query.startsWith('update "countries" set "name"') || query.startsWith('update "countries" set "sort_order" = $1 ')) {
    const row = country(String(params[params.length - 1]));
    for (const [, column, index] of query.split(" where ")[0].matchAll(/"(\w+)" = \$(\d+)/g)) row[column] = params[Number(index) - 1];
    return returning(query, row);
  }
  if (query.startsWith('update "countries" set "sort_order" = "countries"."sort_order" + 1')) { store.countries.forEach((row) => { row.sort_order = Number(row.sort_order) + 1; }); return []; }
  const target = ({ countries: store.countries, cms_pages: store.pages, cms_page_versions: store.versions, cms_audit_logs: store.audits } as Record<string, Row[]>)[/^insert into "(\w+)"/.exec(query)?.[1] ?? ""];
  if (target) { const row = insertRow(query, params); target.push(row); return returning(query, row); }
  if (query.startsWith('select "id", "title", "slug"') && query.includes('from "cms_pages"')) {
    const columns = query.slice(7, query.indexOf(" from ")).split(", ").map((name) => name.replaceAll('"', ""));
    return store.pages.filter((row) => params.includes(row.slug)).map((row) => columns.map((name) => row[name] ?? null));
  }
  if (query.startsWith('select "version_number", "snapshot" from "cms_page_versions"')) return store.versions.filter((row) => row.page_id === params[0]).sort((a, b) => Number(b.version_number) - Number(a.version_number)).slice(0, 1).map((row) => [row.version_number, row.snapshot]);
  if (query.startsWith('update "cms_pages"')) { const page = store.pages.find((row) => row.id === params[params.length - 1]); if (page && params.includes("published")) page.status = "published"; return []; }
  return [];
}
const client = {
  options: { parsers: {}, serializers: {} },
  unsafe: (query: string, params: unknown[] = []) => {
    const settle = async () => answer(query, params);
    return { then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => settle().then(resolve, reject), values: settle };
  },
  // A thrown error restores the store, like a rolled-back transaction.
  begin: async (work: (tx: unknown) => Promise<unknown>) => {
    const before = structuredClone(store);
    try { return await work(client); } catch (error) { store = before; throw error; }
  },
};
(globalThis as { __spDb?: unknown }).__spDb = drizzle({ client: client as never, schema });

// ── Next.js request scope ─────────────────────────────────────────────────────
const payload = Buffer.from(JSON.stringify({ sub: "44444444-4444-4444-8444-444444444444", sid: randomUUID(), exp: Date.now() + 3_600_000 })).toString("base64url");
const token = `${payload}.${createHmac("sha256", SECRET).update(payload).digest("base64url")}`;
const nodeRequire = createRequire(import.meta.url);
const NodeModule = nodeRequire("node:module") as { _resolveFilename: (this: unknown, request: string, ...rest: unknown[]) => string };
const resolveFilename = NodeModule._resolveFilename;
NodeModule._resolveFilename = function (request, ...rest) { return resolveFilename.call(this, request === "server-only" ? "next/dist/compiled/server-only/empty.js" : request, ...rest); };
const stub = (request: string, exports: unknown) => { const path = nodeRequire.resolve(request); nodeRequire.cache[path] = { id: path, filename: path, loaded: true, children: [], paths: [], exports } as unknown as NodeJS.Module; };
stub("next/headers", {
  cookies: async () => ({ get: (name: string) => role !== "anonymous" && name === "sp_admin_session" ? { name, value: token } : undefined, getAll: () => [] }),
  headers: async () => new Headers({ host: "localhost:3000" }), draftMode: async () => ({ isEnabled: false }),
});
stub("next/cache", { revalidatePath: (path: string, type?: string) => { revalidated.push(type ? `${path}|${type}` : path); }, revalidateTag: () => {}, unstable_cache: (work: unknown) => work, unstable_noStore: () => {} });

const [record, collection, pageRoute, catalogue, nested, records, registry, countryRoute, universityRoute, hidden, templates, pageSchema, builtIn, constants] = await Promise.all([
  import("@/app/api/admin/countries/[id]/route"), import("@/app/api/admin/countries/route"), import("@/app/api/admin/countries/[id]/page/route"),
  import("@/app/api/content/[type]/route"), import("@/app/api/content/countries/[slug]/universities/route"), import("@/lib/cms/records"),
  import("@/lib/cms/root-slugs/registry"), import("@/components/countries/CountryRoute"), import("@/components/universities/UniversityRoute"),
  import("@/lib/cms/hidden-catalogue"), import("@/lib/cms/country-templates"), import("@/lib/cms/country-page-schema"),
  import("@/components/cms/records/countryBuiltInContent"), import("@/lib/constants"),
]);
const send = (method: string, path: string, body: unknown, origin = "http://localhost:3000") => new Request(`http://localhost:3000${path}`, { method, headers: { host: "localhost:3000", origin, "content-type": "application/json" }, body: JSON.stringify(body) });
const patch = (id: string, body: unknown, origin?: string) => record.PATCH(send("PATCH", `/api/admin/countries/${id}`, body, origin), { params: Promise.resolve({ id }) });
const create = (body: unknown) => collection.POST(send("POST", "/api/admin/countries", body));
const savePage = (id: string, body: unknown) => pageRoute.PUT(send("PUT", `/api/admin/countries/${id}/page`, body), { params: Promise.resolve({ id }) });
const writes = () => statements.filter(({ query }) => /^(insert|update|delete)/.test(query)).map(({ query }) => query);
const SEO = { title: "Page title", description: "Page description", keywords: "" };

// ── 1–3 Activation API, RBAC, ordering ────────────────────────────────────────
await step("1 deactivate and activate write only is_active and updated_at, with an audit row", async () => {
  const before = structuredClone(store);
  for (const isActive of [false, true]) {
    statements = [];
    const response = await patch(RUSSIA, { isActive });
    assert.equal(response.status, 200); assert.equal((await response.json()).data.isActive, isActive);
    assert.equal(writes().length, 2);
    assert.match(writes()[0], /^update "countries" set "is_active" = \$1, "updated_at" = \$2 where "countries"\."id" = \$3/);
    assert.match(writes()[1], /^insert into "cms_audit_logs"/);
  }
  assert.deepEqual(store.audits.map((row) => row.action), ["country.deactivated", "country.activated"]);
  assert.deepEqual({ ...country(RUSSIA), updated_at: null }, { ...before.countries[0], updated_at: null });
  assert.deepEqual(store.universities, before.universities);
});
await step("1b repeated status is a no-op; unknown country 404; malformed body 400", async () => {
  assert.equal((await patch(RUSSIA, { isActive: true })).status, 200); assert.equal(writes().length, 0);
  assert.equal((await patch(randomUUID(), { isActive: true })).status, 404);
  for (const body of [{ isActive: "false" }, { isActive: false, extra: 1 }, {}]) assert.equal((await patch(RUSSIA, body)).status, 400);
  assert.equal(writes().length, 0);
});
await step("2 RBAC: anonymous 401, wrong permission 403, foreign origin 403, countries permission allowed", async () => {
  role = "anonymous"; assert.equal((await patch(RUSSIA, { isActive: false })).status, 401); assert.equal((await create({ name: "X", slug: "x", isActive: false, sortOrder: 0, template: "russia" })).status, 401);
  role = "universities"; assert.equal((await patch(RUSSIA, { isActive: false })).status, 403); assert.equal((await create({ name: "X", slug: "x", isActive: false, sortOrder: 0, template: "russia" })).status, 403);
  role = "super"; assert.equal((await patch(RUSSIA, { isActive: false }, "https://evil.example")).status, 403);
  assert.equal(writes().length, 0);
  role = "countries"; assert.equal((await patch(RUSSIA, { isActive: false })).status, 200);
});
await step("3 ordering is unchanged by deactivate + activate", async () => {
  const order = () => store.countries.map((row) => [row.id, row.sort_order]);
  const before = order();
  await patch(GEORGIA, { isActive: false }); await patch(GEORGIA, { isActive: true });
  assert.deepEqual(order(), before);
});

const menu = async () => (await (await catalogue.GET(new Request("http://localhost:3000/api/content/countries"), { params: Promise.resolve({ type: "countries" }) })).json()).data.map((row: { title: string }) => row.title.replace("MBBS in ", ""));
await step("3b move up/down swaps two neighbours in the Navbar dropdown's own API and writes nothing but sort_order", async () => {
  country(DRAFTLAND).is_active = true;
  const before = structuredClone(store);
  assert.deepEqual(await menu(), ["Russia", "Georgia", "Draftland"]);
  statements = [];
  const response = await patch(DRAFTLAND, { move: "up" });
  assert.equal(response.status, 200); assert.deepEqual((await response.json()).data.order, [RUSSIA, DRAFTLAND, GEORGIA]);
  assert.deepEqual(writes().map((query) => query.split(" where ")[0].slice(0, 45)), ['update "countries" set "sort_order" = $1', 'update "countries" set "sort_order" = $1', 'insert into "cms_audit_logs" ("id", "admin_id'.slice(0, 45)]);
  assert.ok(statements.some(({ query }) => query.includes("pg_advisory_xact_lock(hashtext('countries_order'), 1)")), "same lock as every other order change");
  assert.deepEqual(await menu(), ["Russia", "Draftland", "Georgia"]);
  assert.deepEqual((await records.listPublicCountryCatalogue()).map((row) => row.title), ["MBBS in Russia", "MBBS in Draftland", "MBBS in Georgia"]);
  assert.deepEqual(revalidated, ["/", "/countries", "/universities"]);
  assert.deepEqual(store.audits.map((row) => row.action), ["country.reordered"]);
  assert.equal((await patch(DRAFTLAND, { move: "down" })).status, 200);
  assert.deepEqual({ ...store, audits: [] }, { ...before, audits: [] }, "down undoes up; no other field changed");
});
await step("3c move: first/last are no-ops, ties and gaps still move one place, bad input and missing permission write nothing", async () => {
  assert.equal((await patch(RUSSIA, { move: "up" })).status, 200); assert.equal((await patch(DRAFTLAND, { move: "down" })).status, 200);
  assert.equal((await patch(randomUUID(), { move: "up" })).status, 404);
  for (const body of [{ move: "top" }, { move: "up", isActive: false }, { move: 1 }]) assert.equal((await patch(RUSSIA, body)).status, 400);
  assert.equal((await patch(GEORGIA, { move: "up" }, "https://evil.example")).status, 403);
  role = "anonymous"; assert.equal((await patch(GEORGIA, { move: "up" })).status, 401);
  role = "universities"; assert.equal((await patch(GEORGIA, { move: "up" })).status, 403);
  assert.equal(writes().length, 0);
  role = "countries";
  store.countries.forEach((row) => { row.sort_order = 0; row.is_active = true; });
  assert.deepEqual(await menu(), ["Draftland", "Georgia", "Russia"], "ties fall back to the name");
  await patch(RUSSIA, { move: "up" });
  assert.deepEqual(await menu(), ["Draftland", "Russia", "Georgia"]);
  country(DRAFTLAND).sort_order = 5; country(RUSSIA).sort_order = 40; country(GEORGIA).sort_order = 900;
  await patch(DRAFTLAND, { move: "down" });
  assert.deepEqual(await menu(), ["Russia", "Draftland", "Georgia"]);
  assert.deepEqual(store.countries.map((row) => row.sort_order).sort(), [1, 2, 3]);
});

// ── 4–6, 8 Public visibility ──────────────────────────────────────────────────
await step("4 universities inherit their country's visibility (listing, public API, country API)", async () => {
  const names = async () => (await records.listActiveUniversityRecords()).map((row) => row.name).sort();
  assert.equal((await names()).length, 3);
  deactivate(RUSSIA);
  assert.deepEqual(await names(), ["Tbilisi State University"]);
  assert.deepEqual(await records.listActiveUniversityRecords("russia"), []);
  const list = await catalogue.GET(new Request("http://localhost:3000/api/content/universities"), { params: Promise.resolve({ type: "universities" }) });
  assert.equal(list.status, 200); assert.doesNotMatch(await list.text(), /Samara|Ural/);
  assert.ok(store.universities.every((row) => row.published === true), "universities are not edited");
});
await step("5 country detail: root address, /countries/{slug} and its alias are not public while inactive", async () => {
  assert.equal((await registry.resolveRootSlug("mbbs-in-russia"))?.type, "country");
  deactivate(RUSSIA);
  assert.equal(await registry.resolveRootSlug("mbbs-in-russia"), null);
  for (const slug of ["mbbs-in-russia", "russia"]) assert.equal(await countryRoute.countryMetadata(slug, false), null, slug);
  country(RUSSIA).is_active = true;
  assert.ok(await registry.resolveRootSlug("mbbs-in-russia"), "activating restores the address");
});
await step("6 university detail: address and metadata are not public while its country is inactive", async () => {
  const slug = "samara-state-medical-university";
  assert.equal((await registry.resolveRootSlug(slug))?.type, "university");
  deactivate(RUSSIA);
  assert.equal(await registry.resolveRootSlug(slug), null);
  const metadata = await universityRoute.universityMetadata(slug, `/${slug}`).catch(() => null);
  assert.doesNotMatch(JSON.stringify(metadata), /Samara State Medical University/);
});

// ── 7 Hardcoded lists ─────────────────────────────────────────────────────────
const { default: Provider } = await import("@/components/ui/HiddenCatalogueProvider");
const { default: Hero } = await import("@/components/homepage/MBBSAbroadHero");
const { default: Destinations } = await import("@/components/homepage/MBBSAbroad");
const { default: Marquee } = await import("@/components/homepage/Marquee");
const { default: Recognized } = await import("@/components/homepage/GloballyRecognizedUniversities");
const render = (component: unknown, list?: Awaited<ReturnType<typeof records.getHiddenCatalogue>>, props = {}) => {
  const element = createElement(component as ComponentType<object>, props);
  return renderToStaticMarkup(list ? createElement(Provider as ComponentType<{ hidden: unknown; children?: ReactNode }>, { hidden: list }, element) : element);
};
await step("7 built-in and saved cards of an inactive country and its universities are not rendered", async () => {
  deactivate(RUSSIA);
  const list = await records.getHiddenCatalogue();
  assert.doesNotMatch(JSON.stringify(list), /russia|draftland/i, "names are not sent to visitors");
  assert.match(render(Hero), /samara-state-medical-university/);
  const hero = render(Hero, list);
  assert.doesNotMatch(hero, /href="\/(samara|ural)-state-medical-university"/);
  assert.match(hero, /href="\/tver-state-medical-university"/, "a card with no matching record is kept");
  assert.doesNotMatch(hero, /Russia, Georgia/); assert.match(hero, /Georgia, Uzbekistan/);
  for (const Strip of [Marquee, Recognized]) {
    assert.match(render(Strip), /Samara State Medical University/);
    const strip = render(Strip, list);
    assert.doesNotMatch(strip, /Samara State|Ural State/); assert.match(strip, /East European University/);
  }
  const saved = [{ name: "MBBS in Russia", image: "", href: "" }, { name: "MBBS in Georgia", image: "", href: "" }];
  const copy = structuredClone(saved);
  const grid = render(Destinations, list, { cards: saved });
  assert.doesNotMatch(grid, /MBBS in Russia/); assert.match(grid, /MBBS in Georgia/);
  assert.deepEqual(saved, copy, "saved cards are not changed");
});
await step("7b matching rules: aliases, links, unrelated items, and nothing hidden by default", () => {
  const list = hidden.hiddenCatalogue([{ name: "Russia", slug: "mbbs-in-russia" }], [{ name: "Samara State Medical University", slug: "samara-state-medical-university" }]);
  for (const item of [{ name: "Russia" }, { name: "MBBS in Russia" }, { href: "/mbbs-in-russia" }, { href: "/countries/russia" }, { href: "/universities?country=russia" }, { href: "/mbbs-abroad/russia/samara-state-medical-university#fees" }, { name: "Samara State Medical University" }]) assert.equal(hidden.isHiddenItem(list, item), true, JSON.stringify(item));
  for (const item of [{ name: "Georgia" }, { name: "Best time to visit Russia" }, { href: "/universities" }, { href: "/contact-us" }, { href: "https://example.com/russia" }, {}]) assert.equal(hidden.isHiddenItem(list, item), false, JSON.stringify(item));
  assert.equal(hidden.isHiddenItem(hidden.NOTHING_HIDDEN, { name: "Russia" }), false);
});
await step("7c the public catalogue (Navbar dropdown, carousel, listing) omits inactive countries", async () => {
  deactivate(RUSSIA);
  assert.deepEqual((await records.listPublicCountryCatalogue()).map((row) => row.title), ["MBBS in Georgia"]);
  assert.deepEqual((await records.listActiveCountryRecords()).map((row) => row.name), ["Georgia"]);
});
await step("8 sitemap omits an inactive country and its universities, and restores them", async () => {
  const { siteSitemapEntries } = await import("@/lib/seo/site-sitemap");
  const urls = async () => (await siteSitemapEntries()).map((entry) => new URL(entry.url).pathname);
  for (const path of ["/mbbs-in-russia", "/russia-guide", "/samara-state-medical-university"]) assert.ok((await urls()).includes(path), path);
  deactivate(RUSSIA);
  const paths = await urls();
  assert.ok(paths.includes("/mbbs-in-georgia")); assert.ok(paths.includes("/georgia-guide"));
  assert.deepEqual(paths.filter((path) => /mbbs-in-russia|countries\/russia|russia-guide|samara-state|ural-state/.test(path)), []);
});

// ── 9 Cache ───────────────────────────────────────────────────────────────────
await step("9 a status change revalidates country, university, post and sitemap paths only; catalogue APIs are not cached", async () => {
  await patch(RUSSIA, { isActive: false });
  for (const path of ["/", "/countries", "/universities", "/mbbs-abroad", "/posts", "/sitemap.xml", "/(site)/[slug]|page", "/(site)/countries/[slug]|page", "/(site)/universities/[slug]|page", "/(site)/mbbs-abroad/[slug]/[universitySlug]|page", "/(site)/posts/[slug]|page"]) assert.ok(revalidated.includes(path), path);
  assert.ok(!revalidated.some((path) => path.endsWith("|layout") || /blog|events|gallery/.test(path)), "no site-wide invalidation");
  const { existsSync } = await import("node:fs");
  for (const path of revalidated.filter((item) => item.endsWith("|page"))) assert.ok(existsSync(`app${path.replace("|page", "")}/page.tsx`), `${path} is a real route`);
  for (const type of ["countries", "universities"]) assert.equal((await catalogue.GET(new Request(`http://localhost:3000/api/content/${type}`), { params: Promise.resolve({ type }) })).headers.get("cache-control"), "no-store");
  assert.equal((await nested.GET(new Request("http://localhost:3000/api/content/countries/mbbs-in-georgia/universities"), { params: Promise.resolve({ slug: "mbbs-in-georgia" }) })).headers.get("cache-control"), "no-store");
});

// ── 10–13 Create Country ──────────────────────────────────────────────────────
const newCountry = { name: "Belarus", slug: "mbbs-in-belarus", isActive: true, sortOrder: 1 };
await step("10 + 12 Russia Template: inactive, last, draft page version 1, audited, in one transaction", async () => {
  const before = structuredClone(store);
  const response = await create({ ...newCountry, template: "russia" });
  assert.equal(response.status, 201);
  const { data } = await response.json();
  assert.equal(data.isActive, false); assert.equal(data.sortOrder, 4);
  assert.deepEqual(store.countries.slice(0, 3), before.countries, "no other country changes");
  assert.equal(store.pages.length, 1);
  assert.deepEqual([store.pages[0].slug, store.pages[0].status, store.pages[0].country_id, store.pages[0].content_type], [`country-${data.id}`, "draft", data.id, "page"]);
  assert.equal(store.versions.length, 1); assert.equal(store.versions[0].version_number, 1);
  const snapshot = JSON.parse(String(store.versions[0].snapshot));
  assert.equal(snapshot.status, "draft"); assert.deepEqual(snapshot.seo, { title: "", description: "", keywords: "" }, "SEO is not prefilled");
  assert.ok(pageSchema.countryPageContentSchema.safeParse(snapshot.content).success);
  assert.deepEqual(store.audits.map((row) => row.action), ["country.created", "country_page.draft_saved"]);
  assert.ok(!statements.some(({ query }) => query.startsWith('insert into "cms_sections"') || query.startsWith('insert into "cms_seo"')), "nothing is published");
});
await step("11 Blank Country: inactive, last, no page", async () => {
  const { data } = await (await create({ ...newCountry, template: "blank" })).json();
  assert.deepEqual([data.isActive, data.sortOrder, store.pages.length, store.versions.length], [false, 4, 0, 0]);
});
await step("11b existing create without a template is unchanged; invalid template and duplicate slug are refused", async () => {
  const { data } = await (await create(newCountry)).json();
  assert.deepEqual([data.isActive, data.sortOrder, store.pages.length], [true, 1, 0]);
  assert.deepEqual(store.countries.slice(0, 3).map((row) => row.sort_order), [2, 3, 4]);
  assert.equal((await create({ ...newCountry, slug: "other", template: "georgia" })).status, 400);
  const count = store.countries.length;
  assert.equal((await create({ name: "Russia 2", slug: "mbbs-in-russia", isActive: false, sortOrder: 0, template: "russia" })).status, 409);
  assert.equal(store.countries.length, count); assert.equal(store.pages.length, 0);
});
await step("13 the template is independent: named for the new country, no shared objects, live Russia not read", async () => {
  await create({ ...newCountry, template: "russia" });
  assert.ok(!statements.some(({ query, params }) => /cms_pages|cms_page_versions/.test(query) && params.some((value) => String(value).includes(RUSSIA))));
  const first = templates.countryTemplatePage("russia", "Belarus")!.content, second = templates.countryTemplatePage("russia", "Belarus")!.content;
  const text = JSON.stringify(first);
  assert.doesNotMatch(text, /\bRussia\b|Samara|Soviet|Siberia/); assert.match(text, /Why Belarus is a Top Destination/);
  for (const { key } of pageSchema.COUNTRY_PAGE_SECTIONS) assert.ok(pageSchema.countrySectionHasContent(key, first), `${key} is filled`);
  // Every value that is Russia's own is listed for review: hero languages and currency, and the 8 fact cards.
  const flagged = pageSchema.findOtherCountryMentions(first, "Belarus", ["Russia", "Georgia"]);
  assert.deepEqual([flagged.filter((flag) => flag.section === "Hero banner").length, flagged.filter((flag) => flag.section === "About the country").length, flagged.length], [2, 8, 10]);
  const before = structuredClone(constants.COUNTRY_CONTENT.russia.about!.facts);
  first.about.facts[0].value = "changed"; first.eligibility.cards.pop(); first.hero.title = "changed";
  assert.equal(JSON.stringify(second), text); assert.equal(JSON.stringify(templates.countryTemplatePage("russia", "Belarus")!.content), text);
  assert.deepEqual(constants.COUNTRY_CONTENT.russia.about!.facts, before);
  // Structure matches the built-in Russia page it was taken from.
  const russia = builtIn.builtInCountryPage("mbbs-in-russia", { shortDescription: null, description: null }, {})!;
  assert.deepEqual(second.eligibility.cards.map((card) => [card.number, card.title]), russia.eligibility.cards.map((card) => [card.number, card.title.trim()]));
  assert.deepEqual(second.admission.steps.map((card) => [card.number, card.title]), russia.admission.steps.map((card) => [card.number, card.title.trim()]));
  assert.deepEqual(second.about.facts.map((fact) => [fact.label, fact.wide]), russia.about.facts.map((fact) => [fact.label, fact.wide]));
  assert.deepEqual(second.about.facts, russia.about.facts);
});

// ── 14 Publishing ─────────────────────────────────────────────────────────────
function completed(name: string) {
  const page = templates.countryTemplatePage("russia", name)!.content;
  page.hero.languages = "English"; page.hero.currency = "Local currency";
  page.hero.subtitle = `Study medicine in ${name}.`; page.intro.paragraphs = [`${name} offers medical degrees taught in English.`];
  page.why.points = ["Taught in English"]; page.why.benefits = ["Student hostels"];
  page.eligibility.cards.forEach((card) => { card.description = "Described."; }); page.admission.steps.forEach((card) => { card.description = "Described."; });
  page.about.facts.forEach((fact) => { fact.value = "Known"; });
  return page;
}
/** Samples an administrator has marked as correct for the country (its shared headings, documents and so on). */
const confirmed = (content: ReturnType<typeof completed>, name: string) => templates.findSamples(content, name).map((sample) => sample.id);
await step("14 the untouched template is refused; it publishes once its samples are confirmed, SEO is written and Russia's values are reviewed", async () => {
  const { data } = await (await create({ ...newCountry, template: "russia" })).json();
  await patch(data.id, { isActive: true });
  const untouched = { action: "publish", expectedVersion: 1, ...templates.countryTemplatePage("russia", "Belarus")! };
  const checkedSamples = confirmed(untouched.content, "Belarus");
  const refused = async (body: object) => { const response = await savePage(data.id, { ...body, reviewConfirmed: true }); assert.equal(response.status, 400); return (await response.json()).error.fieldErrors.join("\n") as string; };
  const errors = await refused(untouched);
  for (const expected of ["“Population”", "“Currency”", "page title", "page description"]) assert.ok(errors.includes(expected), expected);
  assert.match(await refused({ ...untouched, seo: SEO, checkedSamples: checkedSamples.filter((id) => id !== "about.facts.0") }), /“Population”/, "one unresolved Russia value still blocks");
  assert.match(await refused({ ...untouched, checkedSamples }), /page title/, "SEO is required before the first publication");
  assert.equal(store.pages[0].status, "draft"); assert.equal(store.versions.length, 1, "nothing written");
  const body = { ...untouched, seo: SEO, checkedSamples };
  const response = await savePage(data.id, body);
  assert.equal(response.status, 409); assert.equal((await response.json()).error.flags.length, 10);
  assert.equal((await savePage(data.id, { ...body, reviewConfirmed: true })).status, 200);
  assert.equal(store.pages[0].status, "published");
});
await step("14a a page with emptied items cannot be published, can be saved, and names every open item", async () => {
  const { data } = await (await create({ ...newCountry, template: "russia" })).json();
  const content = completed("Belarus"), seo = { title: "", description: "", keywords: "" };
  content.hero.subtitle = ""; content.intro.paragraphs = []; content.about.facts[0].value = "";
  content.eligibility.cards[1].description = ""; content.admission.steps[1].description = "";
  assert.equal((await savePage(data.id, { action: "publish", expectedVersion: 1, content: completed("Belarus"), seo: SEO })).status, 400, "inactive country");
  await patch(data.id, { isActive: true });
  const response = await savePage(data.id, { action: "publish", expectedVersion: 1, content, seo, reviewConfirmed: true });
  assert.equal(response.status, 400);
  const errors: string[] = (await response.json()).error.fieldErrors;
  for (const expected of ["Hero banner", "Introduction", "“Minimum Marks”", "“Visa & Travel”", "“Population”", "page title", "page description"]) assert.ok(errors.some((item) => item.includes(expected)), expected);
  assert.equal(store.versions.length, 1, "nothing written");
  assert.equal((await savePage(data.id, { action: "draft", expectedVersion: 1, content, seo })).status, 200, "drafts can stay incomplete");
  assert.equal((await savePage(data.id, { action: "publish", expectedVersion: 2, content: completed("Belarus"), seo: SEO, checkedSamples: confirmed(completed("Belarus"), "Belarus") })).status, 200, "completed page publishes");
  assert.equal(store.pages[0].status, "published");
});
await step("14b leftover Russia references need confirmation, also in SEO and when Russia is inactive or has no record", async () => {
  deactivate(RUSSIA); store.countries = store.countries.filter((row) => row.id !== RUSSIA);
  const content = completed("Georgia"); content.about.paragraphs = ["The capital, Moscow, is well connected."];
  const body = { action: "publish", expectedVersion: 0, content, seo: { ...SEO, description: "Study MBBS in Russia" }, checkedSamples: confirmed(content, "Georgia") };
  const response = await savePage(GEORGIA, body);
  assert.equal(response.status, 409);
  const { error } = await response.json();
  assert.equal(error.reviewRequired, true);
  assert.deepEqual(error.flags.map((flag: { section: string; country: string }) => [flag.section, flag.country]), [["About the country", "Russia"], ["Search preview", "Russia"]]);
  assert.equal((await savePage(GEORGIA, { ...body, reviewConfirmed: true })).status, 200);
});
await step("14c placeholders block; generic education text, links, hidden and empty components do not", () => {
  const issues = (change: (page: ReturnType<typeof completed>) => void, seo = SEO) => { const page = completed("Georgia"); change(page); return pageSchema.countryPublishIssues(page, seo); };
  assert.deepEqual(issues(() => {}), []);
  for (const text of ["Welcome to {country}", "Study in [Country Name]", "Lorem ipsum dolor sit amet"]) assert.equal(issues((page) => { page.about.paragraphs = [text]; }).length, 1, text);
  assert.equal(issues(() => {}, { ...SEO, title: "MBBS in {name}" }).length, 1);
  assert.deepEqual(issues((page) => { page.about.paragraphs = ["See [your options](/contact-us) and **NEET**, FMGE, USMLE, WHO, NMC, MCI Screening Test."]; page.about.facts = []; page.eligibility = { visible: false, heading: "", cards: [{ number: "1.", title: "x", description: "" }] }; }), []);
  const flags = (text: string, own: string) => { const page = completed(own); page.about.paragraphs = [text]; return pageSchema.findOtherCountryMentions(page, own, ["Georgia", "India"]).length; };
  for (const text of ["Languages: Kazakh and Russian", "The Belarusian ruble", "Qualify NEET in India", "Kazakhstan and Samarkand"]) assert.equal(flags(text, "Kazakhstan"), 0, text);
  for (const own of ["Russia", "MBBS in Russia"]) assert.equal(flags("Moscow, Russia", own), 0, own);
});
await step("14d every existing built-in country page still passes the content checks", () => {
  const slugs = Object.keys(constants.COUNTRY_CONTENT).filter(builtIn.hasBuiltInCountryPage);
  assert.ok(slugs.length > 1);
  for (const slug of slugs) assert.deepEqual(pageSchema.countryPublishIssues(builtIn.builtInCountryPage(slug, { shortDescription: null, description: null }, {})!, SEO), [], slug);
});

// ── 15 Regression ─────────────────────────────────────────────────────────────
await step("15 full-record PATCH is unchanged: updates every field and still moves an activated country first", async () => {
  const response = await patch(DRAFTLAND, { name: "Draftland", slug: "mbbs-in-draftland", isActive: true, sortOrder: 3, description: "new" });
  assert.equal(response.status, 200);
  assert.equal(country(DRAFTLAND).sort_order, 1); assert.equal(country(DRAFTLAND).description, "new");
  assert.equal(store.audits[0].action, "country.activated");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) { console.log(`Failed: ${failures.join("; ")}`); process.exitCode = 1; }
// Imported modules may keep timers open; everything has settled by now.
process.exit(process.exitCode ?? 0);
