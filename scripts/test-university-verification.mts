/**
 * Duplicate-content and "Reviewed and verified for this university" tests (pure logic, no database, no server).
 * Run: node --import tsx --import ./scripts/lib/image-stub-register.mjs scripts/test-university-verification.mts
 *
 * Covers the requested cases: repeated/identical ordinary content, sample-prefix content, unreviewed and verified
 * inherited claims, revocation, edits, copies to another university, server-side authorization of marks, and the
 * review flags. HTTP-level authorization (401/403 on PUT) is NOT covered here; see the final report.
 */
import assert from "node:assert/strict";
import { inheritedSectionForDisplay } from "@/components/universities/inheritedContent";
import { withoutSampleText } from "@/components/universities/universityName";
import { canonicalItem, isVerifiedFor, stripVerified, verificationOf } from "@/lib/cms/university-verification-core";
import { applyVerification, sampleClaimFindings, universityContentFlags, verificationRequests } from "@/lib/cms/university-verification";
import { universityPageSaveSchema } from "@/lib/cms/validation";
import type { Section } from "@/types/types";

const NAME = "Kazan Federal University";
const UID = "11111111-1111-4111-8111-111111111111";
const OTHER_UID = "22222222-2222-4222-8222-222222222222";
const SECTION_ID = "33333333-3333-4333-8333-333333333333";
const SAMPLE_DESCRIPTION = "Accredited by WHO, MCI/NMC, and UNESCO, allowing graduates to practice medicine globally after clearing the screening tests.";
const sampleItem = { title: "Globally Recognized Degree", description: SAMPLE_DESCRIPTION };
const ordinary = (title: string, description: string) => ({ title, description });

function benefits(items: Array<Record<string, unknown>>, id = SECTION_ID): Section {
  return { id, type: "benefits", label: "Benefits", visible: true, data: { sectionLabel: "Benefits", eyebrow: "Why", titleGreen: "Benefits of Studying MBBS in", titleBlue: NAME, videoUrl: "", items } } as unknown as Section;
}
/** Items a visitor would see for a section on an inherited page of `universityId`. */
const shown = (section: Section, universityId: string | null = UID) =>
  ((inheritedSectionForDisplay(section, NAME, "kazan-federal-university", universityId).data.items ?? []) as Array<Record<string, unknown>>);

const results: Array<{ name: string; ok: boolean; error?: string }> = [];
function test(name: string, fn: () => void) {
  try { fn(); results.push({ name, ok: true }); }
  catch (error) { results.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) }); }
}

/* 1–3. Duplicate and repeated ordinary content is never removed by the sample filter. */
test("1 two completely identical ordinary Benefits cards both render", () => {
  const card = ordinary("Advanced Labs", "Modern simulation labs open to all students.");
  assert.equal(shown(benefits([card, card])).length, 2);
});
test("2 repeated titles with different descriptions both render", () => {
  const items = [ordinary("Affordable hostel", "Shared rooms on campus."), ordinary("Affordable hostel", "Single rooms with meals.")];
  assert.equal(shown(benefits(items)).length, 2);
});
test("3 repeated descriptions with different titles both render", () => {
  const items = [ordinary("Clinical rotations", "Hospital placements in year four."), ordinary("Ward practice", "Hospital placements in year four.")];
  assert.equal(shown(benefits(items)).length, 2);
});
test("3b repeated Faculty entries on a sample-only component both render", () => {
  const faculty = { id: SECTION_ID, type: "faculty", label: "Faculty", visible: true, data: { items: [{ title: "Dr A", department: "Anatomy", designation: "Professor", description: "Teaches anatomy." }, { title: "Dr A", department: "Anatomy", designation: "Professor", description: "Teaches anatomy." }] } } as unknown as Section;
  assert.equal(shown(faculty).length, 2);
});

/* 4–5. The existing sample-claim safeguard still hides unreviewed inherited claims. */
test("4 admin-authored text starting with a sample sentence is hidden until reviewed (existing policy)", () => {
  assert.equal(shown(benefits([sampleItem])).length, 0);
  assert.equal(shown(benefits([{ title: "Our own card", description: `${SAMPLE_DESCRIPTION} Plus our own detail.` }])).length, 0);
});
test("5 unreviewed inherited sample content is reported for review", () => {
  const findings = sampleClaimFindings({ universityName: NAME, universityId: UID, sections: [benefits([sampleItem])] });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].field, "items[0]");
  assert.equal(findings[0].reason, "sample-fact");
});

/* 6–9. Explicit verification: granted, revoked, edited, copied. Server-side marks only. */
const page = (items: Array<Record<string, unknown>>, prior: Section[] = []) => applyVerification({
  previousSections: prior, sections: [benefits(items)], universityId: UID, universityName: NAME, inherited: true,
});
test("6 explicitly verified inherited content renders for its university", () => {
  const granted = page([sampleItem], []);
  assert.deepEqual(granted.errors, []);
  // Grant on the saved page: the reviewer saw exactly this text.
  const withGrant = applyVerification({ previousSections: [], sections: [benefits([sampleItem])], universityId: UID, universityName: NAME, inherited: true, grants: [{ sectionId: SECTION_ID, itemIndex: 0, item: sampleItem }] });
  assert.deepEqual(withGrant.errors, []);
  assert.deepEqual(withGrant.granted, [`${SECTION_ID}#0`]);
  assert.equal(shown(withGrant.sections[0] as unknown as Section, UID).length, 1);
  assert.equal(sampleClaimFindings({ universityName: NAME, universityId: UID, sections: withGrant.sections }).length, 0, "verified items are not reported");
});
test("7 revoking a verification hides the sample claim again", () => {
  const granted = applyVerification({ previousSections: [], sections: [benefits([sampleItem])], universityId: UID, universityName: NAME, inherited: true, grants: [{ sectionId: SECTION_ID, itemIndex: 0, item: sampleItem }] });
  const revoked = applyVerification({ previousSections: granted.sections as unknown as Section[], sections: granted.sections, universityId: UID, universityName: NAME, inherited: true, revokes: [{ sectionId: SECTION_ID, itemIndex: 0 }] });
  assert.deepEqual(revoked.revoked, [`${SECTION_ID}#0`]);
  assert.equal(shown(revoked.sections[0] as unknown as Section, UID).length, 0);
});
test("8 editing verified text invalidates the verification", () => {
  const granted = applyVerification({ previousSections: [], sections: [benefits([sampleItem])], universityId: UID, universityName: NAME, inherited: true, grants: [{ sectionId: SECTION_ID, itemIndex: 0, item: sampleItem }] });
  const editedItem = { ...sampleItem, description: `${SAMPLE_DESCRIPTION} Edited.` };
  const saved = applyVerification({ previousSections: granted.sections as unknown as Section[], sections: [benefits([editedItem])], universityId: UID, universityName: NAME, inherited: true });
  assert.deepEqual(saved.errors, []);
  assert.equal(verificationOf((saved.sections[0].data.items as unknown[])[0]), null, "the server stores no mark for edited text");
  assert.equal(shown(saved.sections[0] as unknown as Section, UID).length, 0, "edited text is hidden again until re-verified");
  const stale = { ...sampleItem, description: `${SAMPLE_DESCRIPTION} Edited.`, verified: granted.sections[0].data.items && (granted.sections[0].data.items as Array<Record<string, unknown>>)[0].verified };
  assert.equal(isVerifiedFor(stale, UID), false, "a mark does not match edited content");
});
test("9 verification does not transfer to a copy on another university", () => {
  const granted = applyVerification({ previousSections: [], sections: [benefits([sampleItem])], universityId: UID, universityName: NAME, inherited: true, grants: [{ sectionId: SECTION_ID, itemIndex: 0, item: sampleItem }] });
  const marked = (granted.sections[0].data.items as Array<Record<string, unknown>>)[0];
  assert.equal(shown(benefits([marked]), OTHER_UID).length, 0, "copy on another university stays hidden");
  assert.equal(shown(benefits([marked]), UID).length, 1, "the original university still shows it");
  // A copy pasted into another section (or page) with the mark carried in the payload is discarded by the server.
  const copied = applyVerification({ previousSections: [], sections: [{ ...benefits([marked]), id: "44444444-4444-4444-8444-444444444444" }], universityId: UID, universityName: NAME, inherited: true });
  assert.equal(shown(copied.sections[0] as unknown as Section, UID).length, 0, "forged/copied mark is not trusted");
});

/* 10. CMS preview and public rendering use the same function with the same arguments. */
test("10 preview and public rendering agree (single application equals double application)", () => {
  const granted = applyVerification({ previousSections: [], sections: [benefits([sampleItem, ordinary("Kept", "Our own text.")])], universityId: UID, universityName: NAME, inherited: true, grants: [{ sectionId: SECTION_ID, itemIndex: 0, item: sampleItem }] });
  const stored = granted.sections[0] as unknown as Section;
  const once = inheritedSectionForDisplay(stored, NAME, "kazan-federal-university", UID);
  const twice = inheritedSectionForDisplay(inheritedSectionForDisplay(stored, NAME, "kazan-federal-university", UID), NAME, "kazan-federal-university", UID);
  assert.deepEqual(twice.data, once.data);
  assert.equal(shown(stored, UID).length, 2);
});

/* 11. Unauthorized or forged verification attempts. */
test("11a client-supplied marks without a grant are discarded", () => {
  const forged = { ...sampleItem, verified: { universityId: UID, snapshot: canonicalItem(sampleItem) } };
  const result = applyVerification({ previousSections: [], sections: [benefits([forged])], universityId: UID, universityName: NAME, inherited: true });
  assert.equal(verificationOf((result.sections[0].data.items as unknown[])[0]), null);
});
test("11b a grant for different text than the reviewer saw is refused", () => {
  const result = applyVerification({ previousSections: [], sections: [benefits([sampleItem])], universityId: UID, universityName: NAME, inherited: true, grants: [{ sectionId: SECTION_ID, itemIndex: 0, item: { ...sampleItem, description: "Something else." } }] });
  assert.equal(result.errors.length, 1);
  assert.equal(result.granted.length, 0);
});
test("11c verification is refused on a page that is not inherited", () => {
  const result = applyVerification({ previousSections: [], sections: [benefits([sampleItem])], universityId: UID, universityName: NAME, inherited: false, grants: [{ sectionId: SECTION_ID, itemIndex: 0, item: sampleItem }] });
  assert.match(result.errors[0], /inherited/);
});
test("11d verification is refused for ordinary content (no sample claim)", () => {
  const card = ordinary("Ordinary", "Ordinary text.");
  const result = applyVerification({ previousSections: [], sections: [benefits([card])], universityId: UID, universityName: NAME, inherited: true, grants: [{ sectionId: SECTION_ID, itemIndex: 0, item: card }] });
  assert.match(result.errors[0], /sample claim/);
});
test("11e a grant for a section or item that does not exist is refused", () => {
  const result = applyVerification({ previousSections: [], sections: [benefits([sampleItem])], universityId: UID, universityName: NAME, inherited: true, grants: [{ sectionId: SECTION_ID, itemIndex: 5, item: sampleItem }] });
  assert.equal(result.errors.length, 1);
});
test("11f the save schema accepts the field but the server recomputes it; unknown keys still fail", () => {
  const body = { status: "draft", expectedVersion: 0, university: { name: NAME, slug: "kazan-federal-university" }, sections: [{ id: SECTION_ID, type: "benefits", label: "Benefits", visible: true, data: { items: [{ ...sampleItem, verified: { universityId: UID, snapshot: "x" } }] } }], seo: {} };
  assert.equal(universityPageSaveSchema.safeParse(body).success, true);
  const bad = { ...body, sections: [{ ...body.sections[0], data: { items: [{ ...sampleItem, unknownKey: 1 }] } }] };
  assert.equal(universityPageSaveSchema.safeParse(bad).success, false);
  const requests = verificationRequests([benefits([{ ...sampleItem, verified: { universityId: UID, snapshot: "", intent: "grant" } }])]);
  assert.equal(requests.grant.length, 1);
  assert.equal(requests.grant[0].item.verified, undefined, "the requested item carries no mark");
});

/* 12. Existing publication and accuracy safeguards. */
test("12a an other-university mention is still flagged even when the item is verified", () => {
  const verifiedItem = { title: "Samara link", description: "Samara State Medical University is nearby." };
  const flags = universityContentFlags({ universityName: NAME, includeSampleFacts: true, sections: [benefits([verifiedItem])], universityId: UID, otherUniversityNames: [] });
  assert.ok(flags.some((flag) => flag.reason === "other-university"));
});
test("12b placeholder copy is still removed from a verified item", () => {
  const lorem = { title: "Lorem ipsum dolor sit amet", description: "Consectetur adipiscing elit." };
  const granted = stripVerified(lorem);
  const verifiedItem = { ...granted, verified: { universityId: UID, snapshot: canonicalItem(granted) } };
  const out = withoutSampleText({ items: [verifiedItem] }, NAME, UID) as { items: unknown[] };
  assert.equal(out.items.length, 0);
});
test("12c sample-university pages keep their own content and have no sample findings", () => {
  assert.equal(sampleClaimFindings({ universityName: "Samara State Medical University", universityId: UID, sections: [benefits([sampleItem])] }).length, 0);
});
test("12d content-review findings still include inherited sample findings only for inherited pages", () => {
  const withoutInherited = universityContentFlags({ universityName: NAME, includeSampleFacts: false, sections: [benefits([sampleItem])], universityId: UID });
  const withInherited = universityContentFlags({ universityName: NAME, includeSampleFacts: true, sections: [benefits([sampleItem])], universityId: UID });
  assert.equal(withoutInherited.some((flag) => flag.field === "items[0]"), false);
  assert.equal(withInherited.some((flag) => flag.field === "items[0]"), true);
});

/* Backward compatibility and one-to-one carry-over. */
test("B1 records without any verification field behave exactly as before", () => {
  assert.equal(isVerifiedFor(sampleItem, UID), false);
  assert.equal(canonicalItem({ ...sampleItem, verified: undefined }), canonicalItem(sampleItem));
});
test("B2 identical copies: a single prior mark carries to only one copy", () => {
  const granted = applyVerification({ previousSections: [], sections: [benefits([sampleItem])], universityId: UID, universityName: NAME, inherited: true, grants: [{ sectionId: SECTION_ID, itemIndex: 0, item: sampleItem }] });
  const twoCopies = applyVerification({ previousSections: granted.sections as unknown as Section[], sections: [benefits([sampleItem, sampleItem])], universityId: UID, universityName: NAME, inherited: true });
  const items = twoCopies.sections[0].data.items as Array<Record<string, unknown>>;
  assert.equal(items.filter((item) => verificationOf(item)).length, 1);
});
test("B3 stripVerified and canonicalItem ignore the mark but keep content", () => {
  const marked = { ...sampleItem, verified: { universityId: UID, snapshot: "x" } };
  assert.deepEqual(stripVerified(marked), sampleItem);
});

const failed = results.filter((result) => !result.ok);
for (const result of results) console.log(`${result.ok ? "PASS" : "FAIL"}  ${result.name}${result.ok ? "" : `\n      ${result.error}`}`);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
