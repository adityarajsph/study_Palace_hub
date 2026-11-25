/**
 * Publication dates for Blog articles, shared by the editor, the server and the public pages.
 *  - Stored format: ISO calendar date "YYYY-MM-DD" (chosen with the date picker).
 *  - Existing text dates from the original articles ("July 15, 2023") remain valid and are shown as they are.
 *  - Empty = automatic: the date of first publication is recorded when the article is published.
 *  - Anything else is invalid: it is refused on save and not shown publicly (the stored value is never rewritten).
 */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_LABELS = MONTHS.flatMap((month, index) => [
  { label: month, index },
  { label: month.slice(0, 3), index },
  ...(month === "September" ? [{ label: "Sept", index }] : []),
]);
const TEXT = new RegExp(`^(${MONTH_LABELS.map(({ label }) => label).join("|")}) (\\d{1,2}), (\\d{4})$`, "i");

/** True for a real calendar date in ISO format (rejects 2026-02-30 and similar). */
export function isIsoDate(value: string): boolean {
  const match = ISO.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** True for an accepted stored value: empty (automatic), a valid ISO date, or an original text date. */
export function isValidPublicationDate(value: string): boolean {
  if (value === "") return true;
  if (isIsoDate(value)) return true;
  const match = TEXT.exec(value);
  const month = match && MONTH_LABELS.find(({ label }) => label.toLowerCase() === match[1].toLowerCase());
  return Boolean(match && month) && isIsoDate(`${match![3]}-${String(month!.index + 1).padStart(2, "0")}-${match![2].padStart(2, "0")}`);
}

/** Display text for a stored value: "July 15, 2023". Invalid or empty values give "" (nothing is shown publicly). */
export function formatPublicDate(value: string | null | undefined): string {
  const text = String(value ?? "").trim();
  if (text === "") return "";
  if (isIsoDate(text)) {
    const [year, month, day] = text.split("-").map(Number);
    return `${MONTHS[month - 1]} ${day}, ${year}`;
  }
  return isValidPublicationDate(text) ? text : "";
}

/** Today as a stored ISO date (UTC), used when an article is published without a publication date. */
export const todayIsoDate = () => new Date().toISOString().slice(0, 10);
