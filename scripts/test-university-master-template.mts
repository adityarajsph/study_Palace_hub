/**
 * Master template for new universities (lib/cms/university-master-template.ts): pure logic, no database, no server.
 * Run: node --import tsx --import ./scripts/lib/image-stub-register.mjs scripts/test-university-master-template.mts
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { UNIVERSITY_SECTIONS } from "@/components/cms/universitySectionRegistry";
import { DEFAULT_CONTENT as TRAINING } from "@/components/universities/advancedTraining";
import { SAMPLE_CONTENT_RULES } from "@/components/universities/universityName";
import { UNIQUE_DEFAULT_FAQ_ITEMS } from "@/components/ui/Faq";
import { PLACEHOLDER_TEXT_PATTERN } from "@/lib/cms/content-accuracy";
import { UNIVERSITY_MASTER_TEMPLATE, createMasterTemplateSections, masterTemplateFlags } from "@/lib/cms/university-master-template";
import { STANDARD_UNIVERSITY_COMPONENT_TYPES } from "@/lib/cms/university-template";
import { universityContentFlags } from "@/lib/cms/university-verification";
import { universityPageSectionsSchema } from "@/lib/cms/validation";

const NAME = "Tbilisi Test University", COUNTRY = "Georgia";
const make = (name = NAME, country = COUNTRY) => createMasterTemplateSections({ name, country });
const dataOf = (sections: ReturnType<typeof make>, type: string) => sections.find((section) => section.type === type)!.data;
const review = (sections: ReturnType<typeof make>, name = NAME) =>
  universityContentFlags({ universityName: name, otherUniversityNames: ["Samara State Medical University"], sections, fromMasterTemplate: true });
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (value && typeof value === "object" && (value as { $$typeof?: unknown }).$$typeof === undefined) Object.values(value).forEach((child) => strings(child, out));
  return out;
}
let failed = 0, passed = 0;
function test(name: string, fn: () => void) {
  try { fn(); passed++; console.log("PASS", name); } catch (error) { failed++; console.error("FAIL", name, "\n ", error instanceof Error ? error.message : error); }
}

test("16 standard components in the standard order, valid for the save schema", () => {
  assert.deepEqual(make().map((section) => section.type), [...STANDARD_UNIVERSITY_COMPONENT_TYPES]);
  assert.equal(universityPageSectionsSchema.safeParse(make()).success, true);
});
test("every component except Testimonials has content", () => {
  for (const section of make()) if (section.type !== "testimonials") assert.ok(strings(section.data).filter(Boolean).length > 3, section.type);
  assert.deepEqual(dataOf(make(), "testimonials").testimonials, []);
});
test("no Samara, Russia-only, placeholder or unfilled text (outside the flagged hero languages/currency)", () => {
  for (const section of make()) for (const text of strings(section.data)) {
    if (section.type === "hero" && /Russian/.test(text)) continue;
    assert.doesNotMatch(text.startsWith("/") ? "" : text, /samara|samsmu|semsmu|russia|\{name\}|\{country\}/i, `${section.type}: ${text}`);
    assert.doesNotMatch(text, PLACEHOLDER_TEXT_PATTERN);
  }
});
test("no placeholder video; every image exists under public/", () => {
  assert.doesNotMatch(JSON.stringify(make()), /youtu\.be|youtube(-nocookie)?\.com/i);
  const images = strings(make().map((section) => section.data)).filter((text) => /^\/.*\.(jpg|webp|png)$/.test(text));
  assert.ok(images.length >= 10);
  for (const image of images) assert.ok(existsSync(`public${image}`), image);
});
test("content matches the shipped Samara defaults (except the reviewed neutral wording)", () => {
  // The FAQ heading is the one the existing inherited import uses (it is not a component default).
  const shipped = new Set(strings(["Frequently Asked Questions", ...Object.values(UNIVERSITY_SECTIONS).map((def) => def.defaults), TRAINING, UNIQUE_DEFAULT_FAQ_ITEMS])
    .map((text) => text.replaceAll("Samara State Medical University (SamSMU)", "{name}").replaceAll("Samara State Medical University", "{name}").replaceAll("Samara State University", "{name}").replaceAll("Samara State", "{name}").replace(/SamSMU|SemSMU/g, "{name}").replaceAll("Russia", "{country}")));
  const neutral = new Set(SAMPLE_CONTENT_RULES.map((rule) => rule.replace));
  const reworded: string[] = [];
  for (const section of UNIVERSITY_MASTER_TEMPLATE) {
    if (["hero", "testimonials"].includes(section.type)) continue;
    for (const text of strings(section.data)) if (text.length > 25 && !text.startsWith("/") && !shipped.has(text) && !neutral.has(text)) reworded.push(`${section.type}: ${text.slice(0, 60)}`);
  }
  assert.deepEqual(reworded.map((text) => text.split(":")[0]), ["overview", "why-choose-us", "hostel-facilities"], reworded.join("\n"));
});
test("two universities share no section id and no object; the template itself cannot be changed through a copy", () => {
  const template = JSON.stringify(UNIVERSITY_MASTER_TEMPLATE);
  const a = make(), b = make();
  assert.equal(new Set([...a, ...b].map((section) => section.id)).size, 32);
  const objects = (value: unknown, out = new Set<unknown>()): Set<unknown> => { if (value && typeof value === "object") { out.add(value); Object.values(value).forEach((child) => objects(child, out)); } return out; };
  const ofB = objects(b), ofTemplate = objects(UNIVERSITY_MASTER_TEMPLATE);
  for (const object of objects(a)) assert.ok(!ofB.has(object) && !ofTemplate.has(object));
  const before = JSON.stringify(b);
  for (const object of objects(a)) for (const key of Object.keys(object as object)) if (typeof (object as Record<string, unknown>)[key] === "string") (object as Record<string, unknown>)[key] = "changed";
  assert.equal(JSON.stringify(b), before); assert.equal(JSON.stringify(UNIVERSITY_MASTER_TEMPLATE), template);
});
test("names are inserted literally (placeholders, $ patterns, spaces)", () => {
  assert.equal(dataOf(make(" A {country} $& B "), "hero").title, "A {country} $& B");
});
test("every kind of university fact is flagged on an unedited page, once per component", () => {
  const flags = review(make());
  const types = new Set(flags.map((flag) => make().find((section) => section.label === flag.sectionLabel)!.type));
  assert.deepEqual([...types].sort(), ["accreditation", "benefits", "events", "faculty", "fees-structure", "fmge-classes", "hero", "hostel-facilities", "mbbs-duration", "overview", "why-choose-us"]);
  assert.equal(new Set(flags.map((flag) => `${flag.sectionId}:${flag.detail}`)).size, flags.length);
  console.log(`     ${flags.length} findings on an unedited page`);
});
test("editing a fact clears its finding; the others stay", () => {
  const sections = make(), before = review(sections).length;
  Object.assign(dataOf(sections, "hero"), { rating: "4.6", ratingLabel: "Rated 4.6" });
  assert.equal(review(sections).length, before - 1);
  dataOf(sections, "fees-structure").feeCards = [{ year: "1st Year", rows: [{ label: "Tuition Fee", value: "6000 USD" }], total: "6000 USD" }];
  assert.ok(review(sections).some((flag) => /Fee amounts/.test(flag.detail)), "approximate total is still the template's");
  Object.assign(dataOf(sections, "fees-structure"), { approxTotal: "36000 USD", messChargeNote: "" });
  assert.ok(!review(sections).some((flag) => /Fee amounts/.test(flag.detail)));
});
test("renaming the university, reordering items or hiding a component does not hide a fact", () => {
  const sections = make();
  const faculty = dataOf(sections, "faculty"); (faculty.items as unknown[]).reverse();
  for (const section of sections) section.visible = false;
  assert.equal(review(sections, "Renamed University").length, review(make()).length);
});
test("other problems in a component with template facts are still reported (lorem ipsum, reworded 1919, Samara)", () => {
  const sections = make(), overview = dataOf(sections, "overview");
  overview.paragraphs = [(overview.paragraphs as string[])[0], "Lorem ipsum dolor sit amet", "Founded in 1919 near Samara."];
  const details = review(sections).filter((flag) => flag.sectionLabel === "University Overview").map((flag) => flag.detail).join("|");
  assert.match(details, /lorem ipsum/); assert.match(details, /1919/); assert.match(details, /Mentions Samara/);
});
test("a missing video is flagged until one is added", () => {
  const sections = make();
  assert.equal(masterTemplateFlags(sections).filter((flag) => flag.field === "videoUrl").length, 2);
  for (const type of ["fmge-classes", "benefits"]) dataOf(sections, type).videoUrl = "https://youtu.be/abcdefghijk";
  assert.equal(masterTemplateFlags(sections).filter((flag) => flag.field === "videoUrl").length, 0);
});
test("authored and inherited pages are reviewed exactly as before", () => {
  assert.equal(universityContentFlags({ universityName: NAME, sections: make() }).length, 0);
  assert.ok(!universityContentFlags({ universityName: NAME, sections: make(), includeSampleFacts: true }).some((flag) => /from the template/.test(flag.detail)));
});
console.log(JSON.stringify({ passed, failed }));
process.exit(failed ? 1 : 0);
