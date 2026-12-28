/**
 * Content review for inherited sample claims, and the server policy for "Reviewed and verified for this
 * university" marks. Used by the save route (authoritative), the builder (live warnings and grant requests)
 * and tests. Pure: no database access.
 *
 * Rules:
 *  - Ordinary content (including identical or repeated items) is never changed or hidden by this module.
 *  - Only text matching a reviewed inherited sample rule (`SAMPLE_CONTENT_RULES`) needs verification.
 *  - A mark is granted explicitly (`grant`), is carried over only to an unchanged item of the SAME section on the
 *    SAME university, and is removed by `revoke` or by any edit to the item.
 *  - Client-sent `verified` fields are never trusted: they are dropped and recomputed here.
 */
import { findContentAccuracyFlags, type ContentFlag, type TextFlagOptions } from "@/lib/cms/content-accuracy";
import { masterTemplateFactFields, masterTemplateFlags } from "@/lib/cms/university-master-template";
import { canonicalItem, isVerifiedFor, stripVerified, verificationOf } from "@/lib/cms/university-verification-core";
import { isSampleUniversityName, sampleRuleFor } from "@/components/universities/universityName";

type Item = Record<string, unknown>;
type SectionLike = { id: string; label?: string; type?: string; data: Record<string, unknown> };

/** Keys that hold links, media, design attributes or the verification mark itself: never matched against sample rules. */
const NON_COPY_KEYS = new Set(["imageUrl", "imageSrc", "imageAlt", "href", "ctaHref", "icon", "color", "tone", "videoUrl", "logoSrc", "logoAlt", "verified", "anchorId", "id"]);

function* copyStrings(value: unknown, key = ""): Generator<string> {
  if (NON_COPY_KEYS.has(key)) return;
  if (typeof value === "string") { if (value.trim()) yield value; return; }
  if (Array.isArray(value)) { for (const item of value) yield* copyStrings(item); return; }
  if (value && typeof value === "object") for (const [childKey, child] of Object.entries(value)) yield* copyStrings(child, childKey);
}

/** The reviewed sample texts an item contains (empty when the item carries no inherited sample claim). */
export function itemSampleClaims(item: unknown, universityName: string): string[] {
  if (!item || typeof item !== "object" || isSampleUniversityName(universityName)) return [];
  return [...copyStrings(item)].filter((text) => sampleRuleFor(text.trim(), universityName.trim()));
}

export type SampleClaimFinding = ContentFlag;

/**
 * Review findings for inherited sample claims on one page. Verified items produce no finding; every other item
 * with sample text does, and so does sample text in a plain (non-item) field, which is hidden until it is edited.
 */
export function sampleClaimFindings(input: { universityName: string; universityId?: string | null; sections: SectionLike[] }): SampleClaimFinding[] {
  if (isSampleUniversityName(input.universityName)) return [];
  const findings: SampleClaimFinding[] = [];
  for (const section of input.sections) {
    const items = Array.isArray(section.data.items) ? section.data.items : [];
    items.forEach((item, index) => {
      if (itemSampleClaims(item, input.universityName).length === 0 || isVerifiedFor(item, input.universityId)) return;
      findings.push({
        sectionId: section.id, sectionLabel: section.label ?? section.id, field: `items[${index}]`,
        excerpt: itemSampleClaims(item, input.universityName)[0].slice(0, 140), reason: "sample-fact",
        detail: "Inherited sample claim: hidden on the public page until it is edited or reviewed and verified for this university",
      });
    });
    for (const [key, value] of Object.entries(section.data)) {
      if (key === "items" || typeof value !== "string") continue;
      if (sampleRuleFor(value.trim(), input.universityName.trim())) {
        findings.push({
          sectionId: section.id, sectionLabel: section.label ?? section.id, field: key, excerpt: value.trim().slice(0, 140), reason: "sample-fact",
          detail: "Inherited sample text: hidden on the public page until it is edited for this university",
        });
      }
    }
  }
  return findings;
}

/**
 * Every content-review finding for a page: the existing accuracy scan plus, for inherited pages, the sample-claim
 * findings, or for pages started from the master template its unedited facts. The save route and the builder both
 * use this, so the review dialog and the server agree.
 */
export function universityContentFlags(input: TextFlagOptions & { sections: SectionLike[]; description?: string | null; universityId?: string | null; fromMasterTemplate?: boolean }): ContentFlag[] {
  const flags = findContentAccuracyFlags({ ...input, includeSampleFacts: input.includeSampleFacts || input.fromMasterTemplate, sections: input.sections.map((section) => ({ ...section, label: section.label ?? section.id })) });
  if (input.fromMasterTemplate) {
    // Skip a general finding only for a field that still holds unedited template text (already reported, grouped).
    const covered = masterTemplateFactFields(input.sections);
    return [...masterTemplateFlags(input.sections), ...flags.filter((flag) => flag.reason !== "sample-fact" || !covered.has(`${flag.sectionId}:${flag.field}`))];
  }
  if (!input.includeSampleFacts) return flags;
  return [...flags, ...sampleClaimFindings({ universityName: input.universityName, universityId: input.universityId, sections: input.sections })];
}

export type VerificationGrant = { sectionId: string; itemIndex: number; item: Item };
export type VerificationRevoke = { sectionId: string; itemIndex: number };
export type VerificationApplied = { sections: SectionLike[]; granted: string[]; revoked: string[]; errors: string[] };

const itemsOf = (section: SectionLike): Item[] | null => (Array.isArray(section.data.items) ? section.data.items as Item[] : null);

/**
 * Server policy for one save. Returns the sections to store (with server-owned marks) and the errors that must stop
 * the save. Marks from the client are discarded; the previous saved marks carry over only to an identical item in the
 * same section; grants and revokes are applied last.
 */
export function applyVerification(input: {
  previousSections: SectionLike[];
  sections: SectionLike[];
  universityId: string;
  universityName: string;
  /** The page is inherited (contentSource "inherited-legacy"): verification applies to inherited sample content only. */
  inherited: boolean;
  grants?: VerificationGrant[];
  revokes?: VerificationRevoke[];
}): VerificationApplied {
  const errors: string[] = [];
  const granted: string[] = [];
  const revoked: string[] = [];
  const previousById = new Map(input.previousSections.map((section) => [section.id, section]));

  // 1. Discard client marks; carry verified items over unchanged (one-to-one, same section, same university).
  const sections: SectionLike[] = input.sections.map((section) => {
    const items = itemsOf(section);
    if (!items) return { ...section, data: { ...section.data } };
    const previous = previousById.get(section.id);
    const pool = (previous ? itemsOf(previous) ?? [] : []).filter((item) => isVerifiedFor(item, input.universityId)).map((item) => canonicalItem(item));
    const nextItems = items.map((raw) => {
      const item = stripVerified(raw);
      const snapshot = canonicalItem(item);
      const match = pool.indexOf(snapshot);
      if (match < 0) return item;
      pool.splice(match, 1);
      return { ...item, verified: { universityId: input.universityId, snapshot } };
    });
    return { ...section, data: { ...section.data, items: nextItems } };
  });
  const findItem = (sectionId: string, itemIndex: number) => {
    const section = sections.find((candidate) => candidate.id === sectionId);
    const items = section ? itemsOf(section) : null;
    return items && items[itemIndex] ? { section, items, item: items[itemIndex] } : null;
  };

  // 2. Revokes: remove the mark of an item (verified or not, nothing else changes).
  for (const revoke of input.revokes ?? []) {
    const found = findItem(revoke.sectionId, revoke.itemIndex);
    if (!found) { errors.push("A verified item no longer exists. Reload the page and try again."); continue; }
    if (verificationOf(found.item)) {
      found.items[revoke.itemIndex] = stripVerified(found.item);
      revoked.push(`${revoke.sectionId}#${revoke.itemIndex}`);
    }
  }

  // 3. Grants: only for an inherited page, only for an item that carries a sample claim, and only for the exact text the reviewer saw.
  for (const grant of input.grants ?? []) {
    const found = findItem(grant.sectionId, grant.itemIndex);
    if (!found) { errors.push("The item to verify no longer exists. Reload the page and try again."); continue; }
    if (canonicalItem(grant.item) !== canonicalItem(found.item)) { errors.push("The text changed after it was reviewed. Reload the page and verify the current text."); continue; }
    if (!input.inherited) { errors.push("Verification applies only to inherited sample content."); continue; }
    if (itemSampleClaims(found.item, input.universityName).length === 0) { errors.push("Only text that matches an inherited sample claim needs verification."); continue; }
    if (isVerifiedFor(found.item, input.universityId)) continue;
    found.items[grant.itemIndex] = { ...found.item, verified: { universityId: input.universityId, snapshot: canonicalItem(found.item) } };
    granted.push(`${grant.sectionId}#${grant.itemIndex}`);
  }

  return { sections, granted, revoked, errors };
}

/**
 * The verification requests an editor has pending: items whose `verified.intent` is "grant" or "revoke". Indices
 * refer to the sections exactly as they are sent in the save request.
 */
export function verificationRequests(sections: SectionLike[]): { grant: VerificationGrant[]; revoke: VerificationRevoke[] } {
  const grant: VerificationGrant[] = [];
  const revoke: VerificationRevoke[] = [];
  for (const section of sections) {
    (itemsOf(section) ?? []).forEach((item, itemIndex) => {
      const mark = verificationOf(item);
      if (mark?.intent === "grant") grant.push({ sectionId: section.id, itemIndex, item: stripVerified(item) });
      if (mark?.intent === "revoke") revoke.push({ sectionId: section.id, itemIndex });
    });
  }
  return { grant, revoke };
}
