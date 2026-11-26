/**
 * Content-accuracy checks for university pages. Legacy university pages were rendered from one
 * shared sample (Samara State Medical University) with only the name substituted, so inherited
 * content can contain another university's identity or facts. This module only REPORTS such
 * text for administrator review; it never rewrites content. Pure functions: used by the
 * builder (live warnings), the page API (publish enforcement) and the content audit script.
 */

export type ContentFlagReason = "other-university" | "sample-fact";
export type ContentFlag = {
  sectionId: string;
  sectionLabel: string;
  field: string;
  excerpt: string;
  reason: ContentFlagReason;
  detail: string;
};

type SectionLike = { id: string; label: string; data: Record<string, unknown> };

/** The university the shared legacy sample content was written about. */
const SAMPLE_UNIVERSITY_NAME = "Samara State Medical University";
const SAMPLE_UNIVERSITY_PATTERNS = [/\bSamara\b/i, /\bSamSMU\b/i, /\bSemSMU\b/i];

/** University-specific claims in the shared sample content (true for the sample university only). */
const SAMPLE_FACTS: Array<{ pattern: RegExp; detail: string }> = [
  { pattern: /\b1919\b/, detail: "Founding year (1919) from the sample university's content" },
  { pattern: /\bWFME\b/, detail: "WFME accreditation claim from the sample content" },
  { pattern: /\bIAAR\b|\bNAAR\b/, detail: "IAAR/NAAR accreditation claim from the sample content" },
  { pattern: /4,50,000|5,07,000|22,000 RUB|25,000 RUB|1400 USD/, detail: "Fee figure from the sample university's fee table" },
  { pattern: /\b14\+ Years\b/i, detail: "Heritage badge figure from the sample content" },
];

/**
 * Placeholder copy: the standard "Lorem ipsum" passage, including its later sentences ("Ut enim ad minim veniam…",
 * "Duis aute irure dolor…", "Excepteur sint occaecat…"). Shared with
 * components/universities/universityName#withoutSampleText. Not global, so it is safe to reuse with .test().
 */
export const PLACEHOLDER_TEXT_PATTERN = /\b(?:lorem ipsum|dolor sit amet|consectetur adipiscing|minim veniam|nostrud exercitation|irure dolor|reprehenderit in voluptate|occaecat cupidatat|qui officia deserunt)\b/i;

/** Placeholder copy that must never be published as real content (checked for every page). */
const PLACEHOLDER_PATTERNS: Array<{ pattern: RegExp; detail: string }> = [
  { pattern: PLACEHOLDER_TEXT_PATTERN, detail: "Placeholder text (lorem ipsum)" },
];

/** Keys holding links or media, not readable content. */
const NON_TEXT_KEYS = new Set(["imageUrl", "href", "ctaHref", "buttonUrl", "videoUrl", "consultationHref", "url", "image", "icon", "id", "verified"]);

function* textFields(value: unknown, path: string): Generator<{ field: string; text: string }> {
  if (typeof value === "string") { if (value.trim()) yield { field: path, text: value }; return; }
  if (Array.isArray(value)) { for (const [index, item] of value.entries()) yield* textFields(item, `${path}[${index}]`); return; }
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) if (!NON_TEXT_KEYS.has(key)) yield* textFields(child, path ? `${path}.${key}` : key);
  }
}

const excerptAround = (text: string, index: number, length: number) => {
  const start = Math.max(0, index - 40);
  const end = Math.min(text.length, index + length + 40);
  return `${start > 0 ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ").trim()}${end < text.length ? "…" : ""}`;
};
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export type TextFlagOptions = {
  /** The university this page belongs to. */
  universityName: string;
  /** Names of every other university in the catalog. */
  otherUniversityNames?: string[];
  /** Check sample-content facts (inherited/legacy content only). */
  includeSampleFacts?: boolean;
};

/** Flags in one piece of text. */
export function findTextFlags(text: string, options: TextFlagOptions): Array<Pick<ContentFlag, "excerpt" | "reason" | "detail">> {
  const flags: Array<Pick<ContentFlag, "excerpt" | "reason" | "detail">> = [];
  const own = options.universityName.trim().toLowerCase();
  const isSampleUniversity = own.includes("samara");
  const seen = new Set<string>();
  const add = (index: number, length: number, reason: ContentFlagReason, detail: string) => {
    const key = `${reason}:${detail}`;
    if (seen.has(key)) return;
    seen.add(key);
    flags.push({ excerpt: excerptAround(text, index, length), reason, detail });
  };
  if (!isSampleUniversity) {
    for (const pattern of SAMPLE_UNIVERSITY_PATTERNS) {
      const match = pattern.exec(text);
      if (match) add(match.index, match[0].length, "other-university", `Mentions ${SAMPLE_UNIVERSITY_NAME}, the university the shared sample content was written for`);
    }
  }
  for (const name of options.otherUniversityNames ?? []) {
    const other = name.trim();
    if (other.length < 8 || other.toLowerCase() === own || own.includes(other.toLowerCase())) continue;
    const match = new RegExp(`\\b${escapeRegExp(other)}\\b`, "i").exec(text);
    if (match) add(match.index, match[0].length, "other-university", `Mentions another university: ${other}`);
  }
  for (const placeholder of PLACEHOLDER_PATTERNS) {
    const match = placeholder.pattern.exec(text);
    if (match) add(match.index, match[0].length, "sample-fact", placeholder.detail);
  }
  if (options.includeSampleFacts && !isSampleUniversity) {
    for (const fact of SAMPLE_FACTS) {
      const match = fact.pattern.exec(text);
      if (match) add(match.index, match[0].length, "sample-fact", fact.detail);
    }
  }
  return flags;
}

/** Flags across a page's components (and optional university description). */
export function findContentAccuracyFlags(input: TextFlagOptions & { sections: SectionLike[]; description?: string | null }): ContentFlag[] {
  const flags: ContentFlag[] = [];
  const scan = (sectionId: string, sectionLabel: string, value: unknown, root: string) => {
    for (const { field, text } of textFields(value, root)) {
      for (const flag of findTextFlags(text, input)) flags.push({ sectionId, sectionLabel, field, ...flag });
    }
  };
  if (input.description) scan("university", "University details", input.description, "description");
  for (const section of input.sections) scan(section.id, section.label, section.data, "");
  return flags;
}
