// Focused, database-free tests for the Blog-equivalent SEO of the 13 MBBS Country Pages (lib/cms/country-page-seo.ts):
// scope, schema compatibility with existing snapshots, validation, metadata (title/description/canonical/robots/OG/
// Twitter), JSON-LD and the readiness checklist.
//   node --import tsx scripts/test-country-page-seo.mts
import assert from "node:assert/strict";
import {
  MBBS_COUNTRY_PAGE_SLUGS, basicSeo, countryPageJsonLd, countryPageReadiness, countryPageSeoMetadata, countryPageStructuredData,
  isMbbsCountryPageSlug, readCountryPageSeoExtra, type CountryPageFullSeo,
} from "@/lib/cms/country-page-seo";
import { blankCountryPage, countryPageSaveSchema, countryPageSeoSchema, type CountryPageContent } from "@/lib/cms/country-page-schema";
import { siteOrigin } from "@/lib/cms/blogs/seo";

let passed = 0;
const failures: string[] = [];
function test(name: string, run: () => void) {
  try { run(); passed += 1; console.log(`PASS ${name}`); }
  catch (error) { failures.push(name); console.error(`FAIL ${name}\n  ${error instanceof Error ? error.message : String(error)}`); }
}

function content(): CountryPageContent {
  const page = blankCountryPage("Russia");
  page.hero = { ...page.hero, visible: true, title: "MBBS in Russia for Indian Students 2026-27", subtitle: "Enroll at top **Russian** medical universities with expert guidance.", imageUrl: "/uploads/russia.jpg" };
  page.intro = { ...page.intro, visible: true, heading: "Why MBBS in Russia", paragraphs: ["See [universities](/universities) and the [NMC](https://www.nmc.org.in/)."], imageUrl: "/uploads/intro.jpg", imageAlt: "" };
  page.faq = { ...page.faq, visible: true, heading: "FAQs", items: [{ question: "Is NEET required?", answer: "Yes." }, { question: "Duration?", answer: "Six years." }] };
  return page;
}
const seo = (extra: Partial<CountryPageFullSeo> = {}): CountryPageFullSeo => ({ title: "", description: "", keywords: "mbbs russia, study in russia", ...extra });

test("exactly the 13 specified country slugs are in scope", () => {
  assert.deepEqual([...MBBS_COUNTRY_PAGE_SLUGS].sort(), ["mbbs-in-armenia", "mbbs-in-bangladesh", "mbbs-in-china", "mbbs-in-georgia", "mbbs-in-india", "mbbs-in-kazakhstan", "mbbs-in-kyrgyzstan", "mbbs-in-nepal", "mbbs-in-philippines", "mbbs-in-russia", "mbbs-in-tajikistan", "mbbs-in-ukraine", "mbbs-in-uzbekistan"]);
  for (const slug of MBBS_COUNTRY_PAGE_SLUGS) assert.equal(isMbbsCountryPageSlug(slug), true);
});
test("other countries, universities and other slugs are out of scope", () => {
  for (const slug of ["russia", "egypt", "mbbs-in-egypt", "kazan-federal-university", "mbbs-in-russia-copy", "MBBS-IN-RUSSIA", "", null, undefined]) assert.equal(isMbbsCountryPageSlug(slug), false, String(slug));
});
test("existing snapshots/payloads ({title, description, keywords}) still validate", () => {
  assert.equal(countryPageSeoSchema.safeParse({ title: "", description: "", keywords: "" }).success, true);
  assert.equal(countryPageSaveSchema.safeParse({ action: "draft", expectedVersion: 3, content: content(), seo: { title: "t", description: "d", keywords: "k" } }).success, true);
  assert.equal(countryPageSaveSchema.safeParse({ action: "unpublish", expectedVersion: 3 }).success, true);
});
test("extras validate: types, limits, canonical, social image, schema type, unknown keys", () => {
  const ok = { title: "t", description: "d", keywords: "k", primaryKeyword: "MBBS in Russia", canonical: "/mbbs-in-russia", ogTitle: "o", ogDescription: "od", ogImage: "/uploads/og.jpg", robotsIndex: false, robotsFollow: true, schemaType: "Article" };
  assert.equal(countryPageSeoSchema.safeParse(ok).success, true);
  for (const bad of [{ robotsIndex: "no" }, { schemaType: "BlogPosting" }, { canonical: "http://insecure.example/x" }, { canonical: "javascript:alert(1)" }, { canonical: "//evil.example" }, { ogImage: "javascript:alert(1)" }, { primaryKeyword: "x".repeat(121) }, { ogTitle: "x".repeat(201) }, { ogDescription: "x".repeat(401) }, { secondaryKeywords: ["a"] }])
    assert.equal(countryPageSeoSchema.safeParse({ ...ok, ...bad }).success, false, JSON.stringify(bad));
});
test("tags: valid lists accepted; case-insensitive duplicates, empty, too long and too many rejected", () => {
  const base = { title: "", description: "", keywords: "" };
  assert.equal(countryPageSeoSchema.safeParse({ ...base, tags: ["MBBS in Russia", "Study abroad"] }).success, true);
  assert.equal(countryPageSeoSchema.safeParse({ ...base, tags: [] }).success, true);
  for (const tags of [["Russia", "russia"], [""], ["x".repeat(81)], Array.from({ length: 31 }, (_, i) => `t${i}`), "a,b"])
    assert.equal(countryPageSeoSchema.safeParse({ ...base, tags }).success, false, JSON.stringify(tags));
  assert.deepEqual(readCountryPageSeoExtra({ tags: ["Kazan city", "Fees"] }), { tags: ["Kazan city", "Fees"] });
  assert.deepEqual(readCountryPageSeoExtra({ tags: ["A", "a"] }), {});
});
test("tags never reach meta keywords; other pages cannot store tags", () => {
  const meta = countryPageSeoMetadata(content(), seo({ keywords: "", tags: ["Kazan city"] }), "Russia", "/p", null);
  assert.equal(meta.keywords, undefined);
  assert.ok(!JSON.stringify(meta).includes("Kazan city"));
  assert.ok(!("tags" in basicSeo(seo({ tags: ["x"] }))));
});
test("pages outside the 13 keep only title/description/keywords", () => {
  assert.deepEqual(basicSeo(seo({ title: "T", robotsIndex: false, canonical: "/x", ogImage: "/y.jpg", tags: ["x"] })), { title: "T", description: "", keywords: "mbbs russia, study in russia" });
});
test("stored extras load tolerantly", () => {
  assert.deepEqual(readCountryPageSeoExtra({ title: "t", description: "d", keywords: "k" }), {});
  assert.deepEqual(readCountryPageSeoExtra(null), {});
  assert.deepEqual(readCountryPageSeoExtra({ robotsIndex: "no", schemaType: "BlogPosting", canonical: "ftp://x", primaryKeyword: "MBBS in Russia", robotsFollow: false }), { primaryKeyword: "MBBS in Russia", robotsFollow: false });
});
test("metadata defaults match the existing public rule; canonical = served path; indexable", () => {
  const meta = countryPageSeoMetadata(content(), seo(), "Russia", "/mbbs-in-russia", null);
  assert.equal(meta.title, "MBBS in Russia for Indian Students 2026-27 | Study Palace Hub");
  assert.equal(meta.description, "Enroll at top Russian medical universities with expert guidance.");
  assert.equal(meta.alternates.canonical, `${siteOrigin()}/mbbs-in-russia`);
  assert.deepEqual(meta.robots, { index: true, follow: true });
  assert.deepEqual(meta.keywords, ["mbbs russia", "study in russia"]);
  assert.equal(meta.openGraph.images?.[0].url, `${siteOrigin()}/uploads/russia.jpg`);
  assert.equal(meta.twitter.card, "summary_large_image");
  assert.equal(countryPageSeoMetadata(content(), seo(), "Russia", "/countries/mbbs-in-russia", null).alternates.canonical, `${siteOrigin()}/countries/mbbs-in-russia`);
});
test("metadata overrides: title, description, canonical, robots, Open Graph and Twitter", () => {
  const meta = countryPageSeoMetadata(content(), seo({ title: "Custom", description: "Custom description", canonical: "https://example.org/x", robotsIndex: false, robotsFollow: false, ogTitle: "Share", ogDescription: "Share description", ogImage: "/uploads/og.jpg" }), "Russia", "/mbbs-in-russia", null);
  assert.equal(meta.title, "Custom"); assert.equal(meta.description, "Custom description");
  assert.equal(meta.alternates.canonical, "https://example.org/x");
  assert.deepEqual(meta.robots, { index: false, follow: false });
  assert.equal(meta.openGraph.title, "Share"); assert.equal(meta.twitter.description, "Share description");
  assert.deepEqual(meta.twitter.images, [`${siteOrigin()}/uploads/og.jpg`]);
  const empty = content(); empty.hero.imageUrl = "";
  assert.equal(countryPageSeoMetadata(empty, seo(), "Russia", "/p", null).twitter.card, "summary");
  assert.equal(countryPageSeoMetadata(empty, seo(), "Russia", "/p", "/uploads/record.jpg").twitter.card, "summary_large_image");
});
test("structured data: WebPage default, breadcrumbs, visible FAQs only, safe serialisation", () => {
  const graph = countryPageStructuredData(content(), seo(), "Russia", "/mbbs-in-russia", { publishedAt: new Date("2026-01-01T00:00:00Z"), updatedAt: new Date("2026-02-01T00:00:00Z") });
  assert.equal(graph[0]["@type"], "WebPage"); assert.equal(graph[0].url, `${siteOrigin()}/mbbs-in-russia`);
  assert.equal(graph[1]["@type"], "BreadcrumbList");
  assert.equal((graph.find((item) => item["@type"] === "FAQPage") as { mainEntity: unknown[] }).mainEntity.length, 2);
  const text = countryPageJsonLd(graph);
  assert.ok(!text.includes("<")); assert.deepEqual(JSON.parse(text), JSON.parse(JSON.stringify(graph)));
  assert.ok(!JSON.stringify(graph).includes("BlogPosting"));
  const hidden = content(); hidden.faq.visible = false;
  assert.equal(countryPageStructuredData(hidden, seo({ schemaType: "Article" }), "Russia", "/p", { publishedAt: null, updatedAt: null }).some((item) => item["@type"] === "FAQPage"), false);
  assert.equal(countryPageStructuredData(hidden, seo({ schemaType: "Article" }), "Russia", "/p", { publishedAt: null, updatedAt: null })[0]["@type"], "Article");
});
test("readiness: country checklist, no blog author/category checks, bounded score", () => {
  const result = countryPageReadiness(content(), seo({ primaryKeyword: "MBBS in Russia" }), "Russia", "/mbbs-in-russia");
  assert.ok(result.score >= 0 && result.score <= 100); assert.equal(result.critical, 0);
  const ids = result.checks.map((check) => check.id);
  for (const id of ["author", "category"]) assert.ok(!ids.includes(id));
  for (const id of ["keyword-title", "faq", "hero-image", "intro-alt", "internal-links", "external-links", "canonical", "indexing"]) assert.ok(ids.includes(id), id);
  assert.equal(result.checks.find((check) => check.id === "intro-alt")?.status, "improve");
  assert.equal(result.checks.find((check) => check.id === "external-links")?.status, "good");
});
test("readiness: invalid canonical is a fix, noindex an improvement", () => {
  const result = countryPageReadiness(content(), seo({ canonical: "ftp://x", robotsIndex: false }), "Russia", "/p");
  assert.equal(result.checks.find((check) => check.id === "canonical")?.status, "fix");
  assert.equal(result.checks.find((check) => check.id === "indexing")?.status, "improve");
});

console.log(`\n${passed}/${passed + failures.length} passed`);
if (failures.length) process.exit(1);
