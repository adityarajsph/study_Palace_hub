/**
 * Verification of inherited sample-content items: dependency-free helpers shared by the save route, the
 * builder, the public renderer and tests.
 *
 * A verified item carries `verified: { universityId, snapshot }`. `snapshot` is the canonical JSON of the
 * item's own content when an administrator reviewed it, so any edit to the item (or a copy placed on another
 * university) no longer matches and the verification does not apply. Only the server issues these marks
 * (see applyVerification in university-verification.ts); the editor may send an `intent` ("grant" / "revoke")
 * that is never stored as a mark and never counts as verified in the preview or on the public page.
 */

export type ItemVerification = { universityId: string; snapshot: string; intent?: "grant" | "revoke" };

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (isPlainObject(value)) return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortKeys(value[key])]));
  return value;
}

/** The item without its own verification mark: the content a verification refers to. */
export function stripVerified<T>(item: T): T {
  if (!isPlainObject(item) || !("verified" in item)) return item;
  const copy: Record<string, unknown> = { ...item };
  delete copy.verified;
  return copy as T;
}

/** Canonical (key-sorted) JSON of an item's content, excluding its verification mark. */
export function canonicalItem(item: unknown): string {
  return JSON.stringify(sortKeys(stripVerified(item)));
}

/** The verification mark of an item, or null when it has none (or a malformed one). */
export function verificationOf(item: unknown): ItemVerification | null {
  if (!isPlainObject(item) || !isPlainObject(item.verified)) return null;
  const { universityId, snapshot, intent } = item.verified;
  if (typeof universityId !== "string" || typeof snapshot !== "string") return null;
  return { universityId, snapshot, ...(intent === "grant" || intent === "revoke" ? { intent } : {}) };
}

/**
 * True when the item is verified for `universityId` and unchanged since it was reviewed. Pending editor
 * intents never count: the preview and the public page only change after the save succeeds.
 */
export function isVerifiedFor(item: unknown, universityId: string | null | undefined): boolean {
  const mark = verificationOf(item);
  return Boolean(universityId && mark && !mark.intent && mark.universityId === universityId && mark.snapshot === canonicalItem(item));
}
