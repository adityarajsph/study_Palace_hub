// Unit tests for lib/cms/content-accuracy.ts.   npm run test:content-accuracy
import assert from "node:assert/strict";
import { findContentAccuracyFlags, findTextFlags } from "../lib/cms/content-accuracy.ts";

let passed = 0;
const ok = (name, fn) => { fn(); passed += 1; console.log("PASS", name); };
const kazan = { universityName: "Kazan Federal University", otherUniversityNames: ["Kazan Federal University", "Bashkir State Medical University", "Samara State Medical University"] };

ok("a page's own university is never flagged", () => {
  assert.deepEqual(findTextFlags("Kazan Federal University offers MBBS.", { ...kazan, includeSampleFacts: true }), []);
  assert.deepEqual(findTextFlags("Samara State Medical University, established in 1919, is WFME accredited.", { universityName: "Samara State Medical University", includeSampleFacts: true }), []);
});
ok("the shared sample university is flagged on other universities' pages", () => {
  const flags = findTextFlags("Located in the city of Samara, with cold winters.", kazan);
  assert.equal(flags.length, 1);
  assert.equal(flags[0].reason, "other-university");
  assert.match(flags[0].excerpt, /city of Samara/);
});
ok("SamSMU / SemSMU abbreviations are flagged", () => {
  assert.equal(findTextFlags("Graduates from SemSMU are eligible.", kazan).length, 1);
});
ok("other catalog universities are flagged by full name", () => {
  const flags = findTextFlags("Compared with Bashkir State Medical University, fees are lower.", kazan);
  assert.ok(flags.some((flag) => flag.detail === "Mentions another university: Bashkir State Medical University"));
});
ok("sample facts are flagged only when checking inherited content", () => {
  const text = "Established in 1919, WFME accredited, tuition 4,50,000 RUB, 14+ Years.";
  assert.deepEqual(findTextFlags(text, kazan), []);
  assert.equal(findTextFlags(text, { ...kazan, includeSampleFacts: true }).filter((flag) => flag.reason === "sample-fact").length, 4);
});
ok("links and media URLs are not treated as content", () => {
  const flags = findContentAccuracyFlags({ ...kazan, sections: [{ id: "s1", label: "Overview", data: { imageUrl: "/uploads/cms/samara.png", ctaHref: "/samara", videoUrl: "https://www.youtube.com/embed/samara" } }] });
  assert.deepEqual(flags, []);
});
ok("flags carry the component, field path and description field", () => {
  const flags = findContentAccuracyFlags({ ...kazan, includeSampleFacts: true, description: "Near Samara.", sections: [{ id: "s2", label: "Hostel", data: { items: [{ title: "Heating", description: "Warmth during Samara's cold winters." }] } }] });
  assert.deepEqual(flags.map((flag) => [flag.sectionId, flag.sectionLabel, flag.field]), [["university", "University details", "description"], ["s2", "Hostel", "items[0].description"]]);
});
console.log(JSON.stringify({ passed, failed: 0 }, null, 2));
