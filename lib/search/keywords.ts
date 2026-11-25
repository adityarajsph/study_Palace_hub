/** Small Roman-Hindi vocabulary; each group is OR, distinct concepts are AND. */
const synonyms: Readonly<Record<string, readonly string[]>> = {
  kharcha: ["cost", "fee", "expense"], paisa: ["cost", "fee"], paise: ["cost", "fee"],
  fees: ["fee", "cost", "tuition"], fee: ["fee", "cost", "tuition"], cost: ["cost", "fee", "expense"],
  sasta: ["affordable", "low fee", "low cost", "cheap"], sasti: ["affordable", "low fee", "low cost", "cheap"],
  mehnga: ["expensive", "high fee", "high cost"], mehngi: ["expensive", "high fee", "high cost"],
  jaruri: ["required", "requirement", "mandatory", "necessary"], zaruri: ["required", "requirement", "mandatory", "necessary"],
  zaroori: ["required", "requirement", "mandatory", "necessary"],
  kaise: ["how", "process", "procedure"], college: ["college", "university"],
  university: ["university", "college"], padhai: ["study", "education"],
  lakh: ["lakh", "lac"], lakhs: ["lakh", "lac"],
};
const fillers: ReadonlySet<string> = new Set(["me", "mein", "ka", "ki", "ke", "hai", "hain", "kya", "in", "the", "of", "for", "a", "an", "and", "or", "not", "select", "union", "where", "drop", "delete", "insert", "update", "from", "--", "kitne", "kitna", "lagenge", "le"]);

export function normalizeSearch(value: string): string {
  return value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

export function searchConcepts(value: string): string[][] {
  if (value.length > 160) return [];
  // Ignore single-character and numeric-only fragments. Besides being poor search
  // terms, these fragments make malformed input such as `x' OR 1=1 --` match
  // incidental digits or letters throughout otherwise unrelated page content.
  const words = [...new Set(normalizeSearch(value).split(" ").filter((word) =>
    word.length > 1 && /[a-z]/.test(word) && !fillers.has(word),
  ))];
  if (words.length > 12) return [];
  return words.map((word) => [...(synonyms[word] ?? [word])]);
}

export type SearchResult = { title: string; url: string; type: string; description: string; score: number };
