/**
 * Russia Template samples (lib/cms/country-templates.ts): recognised while unchanged, resolved by replacing or checking,
 * never raised for the Russia page itself. Pure logic, no database, no server.
 * Run: node --import tsx --import ./scripts/lib/image-stub-register.mjs scripts/test-country-template-samples.mts
 */
import assert from "node:assert/strict";
import { builtInCountryPage } from "@/components/cms/records/countryBuiltInContent";
import { COUNTRY_PAGE_SECTIONS, blankCountryPage, type CountryPageContent } from "@/lib/cms/country-page-schema";
import { COUNTRY_SECTION_GUIDANCE, countryTemplatePage, findSamples, sampleIssues } from "@/lib/cms/country-templates";

let passed = 0, failed = 0;
function test(name: string, run: () => void) {
  try { run(); passed++; console.log(`PASS ${name}`); } catch (error) { failed++; console.log(`FAIL ${name}: ${error instanceof Error ? error.message : error}`); }
}
const page = (name = "America") => countryTemplatePage("russia", name)!.content;
const ids = (content: CountryPageContent, name = "America") => findSamples(content, name).map((sample) => sample.id);

test("the template keeps its order, headings, titles, steps, labels and sample text; SEO is empty", () => {
  const { content, seo } = countryTemplatePage("russia", "America")!;
  assert.deepEqual(Object.keys(content), COUNTRY_PAGE_SECTIONS.map(({ key }) => key));
  assert.equal(content.why.heading, "Why America is a Top Destination for MBBS Abroad?");
  assert.deepEqual([content.eligibility.cards.length, content.admission.steps.length, content.about.facts.length, content.documents.items.length], [5, 4, 8, 11]);
  assert.ok(content.admission.steps.every((step) => step.title && step.description));
  assert.deepEqual(seo, { title: "", description: "", keywords: "" });
});
test("every sample is recognised once; Russia's 10 own values are facts", () => {
  const samples = findSamples(page(), "America");
  assert.equal(new Set(samples.map((sample) => sample.id)).size, samples.length);
  assert.equal(samples.filter((sample) => sample.kind === "fact").length, 10);
  for (const id of ["hero.subtitle", "intro.paragraphs.0", "why.outro", "eligibility.cards.4", "durations.stages.0", "documents.items.7", "admission.steps.2", "about.facts.2"]) assert.ok(samples.some((sample) => sample.id === id), id);
});
test("renaming the country, reordering, and changes of case or spacing do not hide a sample", () => {
  const content = page("america"), before = ids(content);
  assert.deepEqual(ids(content, "United States of America"), before);
  content.about.facts.reverse(); content.about.facts[0].value = `  ${content.about.facts[0].value.toUpperCase()} `;
  assert.deepEqual(ids(content), before);
});
test("replacing or checking resolves exactly that sample; hidden components are not checked", () => {
  const content = page(), all = ids(content);
  content.about.facts[2].value = "Washington, D.C.";
  assert.deepEqual(ids(content), all.filter((id) => id !== "about.facts.2"));
  assert.match(sampleIssues(content, "America").join(), /“Population”/);
  assert.doesNotMatch(sampleIssues(content, "America", ["about.facts.0"]).join(), /“Population”/);
  assert.deepEqual(sampleIssues(content, "America", ids(content)), []);
  content.about.visible = false;
  assert.doesNotMatch(sampleIssues(content, "America").join(), /About the country/);
});
test("the Russia page and a blank page have no samples; the built-in Kyrgyzstan page is flagged only for Russia's figures it shows", () => {
  const russia = builtInCountryPage("mbbs-in-russia", { shortDescription: null, description: null }, {})!;
  for (const name of ["Russia", "MBBS in Russia"]) assert.deepEqual(findSamples(russia, name), []);
  const kyrgyzstan = builtInCountryPage("mbbs-in-kyrgyzstan", { shortDescription: null, description: null }, {})!;
  assert.ok(findSamples(kyrgyzstan, "Kyrgyzstan").every((sample) => sample.kind === "fact"));
  assert.equal(findSamples(page("Kyrgyzstan"), "Kyrgyzstan").length, 10);
  assert.deepEqual(findSamples(blankCountryPage("America"), "America"), []);
});
test("components with their own content have writing guidance", () => {
  for (const section of COUNTRY_PAGE_SECTIONS) assert.equal(Boolean(COUNTRY_SECTION_GUIDANCE[section.key]), !("shared" in section), section.key);
});
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
