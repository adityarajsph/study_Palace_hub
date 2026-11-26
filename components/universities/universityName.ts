/**
 * University-name plumbing for the `components/universities/*` sections.
 *
 * The section files ship sample copy ("Samara State Medical University …") in
 * their exported `DEFAULT_CONTENT`. To reuse them for ANY university, the
 * `/universities/[slug]` page derives the display name from the slug and wires
 * it down; `withUniversityName` deep-clones a defaults object and substitutes
 * the hard-coded name tokens in every string — so sections stay generic and
 * CMS-compatible (a CMS can still override any prop explicitly).
 */
import { PLACEHOLDER_TEXT_PATTERN } from "@/lib/cms/content-accuracy";
import { isVerifiedFor } from "@/lib/cms/university-verification-core";

/** Sample university used in the shipped defaults. */
export const DEFAULT_UNIVERSITY_NAME = "Samara State Medical University";

/** Turn "samara-state-medical-university" into "Samara State Medical University". */
export function slugToUniversityName(
    slug?: string | string[],
): string {
    if (!slug) return DEFAULT_UNIVERSITY_NAME;
    const raw = Array.isArray(slug) ? slug[0] : slug;
    if (!raw) return DEFAULT_UNIVERSITY_NAME;
    return raw.replace(
        /(^|-)([a-z])/g,
        (_, sep: string, char: string) => (sep ? " " : "") + char.toUpperCase(),
    );
}

/**
 * Replace the hard-coded university tokens in a piece of copy.
 * Ordered longest-first so the shorter tokens only catch leftovers.
 * Phrases that refer to the CITY of Samara ("city of Samara",
 * "Samara is considered a safe city…") intentionally do NOT match and survive.
 */
function replaceTokens(text: string, universityName: string): string {
    return text
        .split("Samara State Medical University (SamSMU)")
        .join(universityName)
        .split("Samara State Medical University")
        .join(universityName)
        .split("Samara State University")
        .join(universityName)
        .split("Samara State")
        .join(universityName);
}

/**
 * Deep-clone `defaults`, swapping the hard-coded name tokens inside every
 * string. Non-string leaves are preserved by reference:
 *  - React elements (icons etc.) are spared (detected via `$$typeof`) —
 *    cloning them would corrupt the element tree.
 *  - Static image imports, numbers, booleans, functions are untouched.
 */
export function withUniversityName<T>(defaults: T, universityName?: string): T {
    const name = universityName?.trim();
    if (!name || name === DEFAULT_UNIVERSITY_NAME) return defaults;

    const walk = (value: unknown): unknown => {
        if (typeof value === "string") return replaceTokens(value, name);
        if (Array.isArray(value)) return value.map((item) => walk(item));
        if (
            value &&
            typeof value === "object" &&
            (value as { $$typeof?: unknown }).$$typeof === undefined
        ) {
            const source = value as Record<string, unknown>;
            const output: Record<string, unknown> = {};
            for (const key of Object.keys(source)) {
                output[key] = walk(source[key]);
            }
            return output;
        }
        return value;
    };

    return walk(defaults) as T;
}

/* ------------------------------------------------------------------------------------------------
 * Safe defaults for universities other than the sample university
 *
 * The shipped DEFAULT_CONTENT was written about Samara State Medical University. Swapping the name
 * (above) is not enough: the copy also carries Samara's own facts (founding year, fees, faculties,
 * accreditation claims, the city and its climate) and Russia-only steps. For every other university
 * those facts are removed or rewritten neutrally here, at the single point where the defaults are
 * applied (legacy pages, CMS pages built on the original designs, the builder's legacy import and
 * the legacy page editor). Nothing is invented: removed text is not replaced with new facts.
 * The sample university's own page keeps its content unchanged.
 * ---------------------------------------------------------------------------------------------- */

/** True for the sample university (or no name: generic previews outside a university page). */
export function isSampleUniversityName(universityName?: string | null): boolean {
    const name = universityName?.trim();
    return !name || name.toLowerCase() === DEFAULT_UNIVERSITY_NAME.toLowerCase();
}

/**
 * Components whose default content consists only of the sample university's facts (accreditation
 * bodies, FMGE classes and video at that university, programme duration, fee table, its faculties,
 * a freshers' event). For other universities they start empty: the component stays available in
 * the builder and appears on the page once real content is entered.
 */
export const SAMPLE_ONLY_SECTION_TYPES: ReadonlySet<string> = new Set([
    "accreditation", "fmge-classes", "mbbs-duration", "fees-structure", "faculty", "events",
]);

export type SampleContentRule = {
    /** Start of the original (sample) text the rule applies to. */
    prefix: string;
    /** Neutral text to use instead (`{name}` = the university), or null to leave it out. */
    replace: string | null;
    /** Why (shown in the cleanup report). */
    reason: string;
};

/**
 * Reviewed rules for the components that keep generic default content. A string left out (null)
 * removes its list item (a reason, benefit, feature) or leaves a single field empty.
 */
export const SAMPLE_CONTENT_RULES: readonly SampleContentRule[] = [
    // Overview
    { prefix: "Located in the city of Samara", replace: null, reason: "Sample university's city" },
    { prefix: "Established in 1919", replace: null, reason: "Sample university's founding year" },
    { prefix: "14+ Years", replace: null, reason: "Sample heritage badge figure" },
    { prefix: "Academic Excellence & Heritage", replace: null, reason: "Caption of the sample heritage badge" },
    // Why Choose Us
    { prefix: "Choosing the right university is a crucial decision for every medical aspirant. Here are compelling reasons to study at SamSMU.", replace: "Choosing the right university is a crucial decision for every medical aspirant. Here are compelling reasons to study at {name}.", reason: "Sample university's abbreviation" },
    { prefix: "Recognized by major medical bodies such as WHO and NMC", replace: null, reason: "Unsupported recognition claim" },
    { prefix: "The MBBS program is offered in English", replace: null, reason: "Unverified medium of instruction" },
    { prefix: "Significant number of Indian students", replace: null, reason: "Unverified student-population claim" },
    { prefix: "Samara is considered a safe city", replace: null, reason: "Sample university's city" },
    // Admission Process
    { prefix: "Students must apply for a Russian visa", replace: "Students apply for a student visa with the necessary documents.", reason: "Russia-only step" },
    { prefix: "After receiving the visa, students travel to Russia", replace: "After receiving the visa, students travel to the university and complete their enrolment.", reason: "Russia-only step" },
    // Documents
    { prefix: "Official invitation letter of the Medical University of Russia", replace: "Official invitation letter from the university", reason: "Russia-only document" },
    // Benefits
    { prefix: "Samara State Medical University, Russia", replace: "{name}", reason: "Sample university's country" },
    { prefix: "Accredited by WHO, MCI/NMC, and UNESCO", replace: null, reason: "Unsupported accreditation claim" },
    { prefix: "Home to some of Russia's most specialized", replace: null, reason: "Sample university's research centres" },
    { prefix: "A dedicated faculty for international students providing 100% English-medium", replace: null, reason: "Unverified medium of instruction" },
    { prefix: "FMGE Classes at Samara State Medical University", replace: null, reason: "Sample university's video title" },
    // Hostel & Facilities
    { prefix: "Advanced heating infrastructure providing consistent warmth during Samara's cold winters.", replace: null, reason: "Sample university's city climate" },
];


/** The reviewed rule for a sample sentence, in its original form or with the university name already swapped in. */
export function sampleRuleFor(text: string, universityName: string): SampleContentRule | undefined {
    return SAMPLE_CONTENT_RULES.find((rule) => text.startsWith(rule.prefix) || text.startsWith(replaceTokens(rule.prefix, universityName)));
}

const SUPPRESSED = Symbol("suppressed");
const KEEP_WHEN_CLEARED = new Set(["anchorId", "sectionLabel"]);
const isReactElement = (value: unknown) => Boolean(value) && typeof value === "object" && (value as { $$typeof?: unknown }).$$typeof !== undefined;
/** Static image imports ({ src, width, height }) are design assets, not copy. */
const isStaticImage = (value: unknown) => Boolean(value) && typeof value === "object" && typeof (value as { src?: unknown }).src === "string" && typeof (value as { width?: unknown }).width === "number";

/**
 * Default content of one university component for `universityName`:
 *  - the sample university (or no name): the shipped content, unchanged;
 *  - a component in SAMPLE_ONLY_SECTION_TYPES: every text and list empty (images, icons, anchors kept);
 *  - otherwise: SAMPLE_CONTENT_RULES applied, then the name tokens swapped (withUniversityName).
 */
export function universityDefaults<T>(type: string, defaults: T, universityName?: string): T {
    const name = universityName?.trim() ?? "";
    if (isSampleUniversityName(name)) return defaults;
    if (SAMPLE_ONLY_SECTION_TYPES.has(type) && defaults && typeof defaults === "object") {
        return Object.fromEntries(Object.entries(defaults as Record<string, unknown>).map(([key, value]) => [
            key,
            KEEP_WHEN_CLEARED.has(key) ? value : typeof value === "string" ? "" : Array.isArray(value) ? [] : value,
        ])) as T;
    }
    const rewrite = (text: string): string | typeof SUPPRESSED => {
        const rule = sampleRuleFor(text, name);
        if (!rule) return text;
        return rule.replace === null ? SUPPRESSED : rule.replace.split("{name}").join(name);
    };
    const walk = (value: unknown, inList: boolean): unknown => {
        if (typeof value === "string") return rewrite(value);
        if (Array.isArray(value)) return value.map((item) => walk(item, true)).filter((item) => item !== SUPPRESSED);
        if (value && typeof value === "object" && !isReactElement(value) && !isStaticImage(value)) {
            const output: Record<string, unknown> = {};
            for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
                const next = walk(child, false);
                if (next === SUPPRESSED) {
                    // A removed sentence removes the list item it belongs to (a reason, a card).
                    if (inList) return SUPPRESSED;
                    output[key] = "";
                } else output[key] = next;
            }
            return output;
        }
        return value;
    };
    return withUniversityName(walk(defaults, false) as T, name);
}

/**
 * The same reviewed rules for plain CMS data that was imported from the shipped defaults (an
 * "inherited" page: the sample text was stored with only the name swapped), plus placeholder
 * (lorem ipsum) text. A matching list item is removed, a single field becomes "". Authored text that
 * does not start like a sample sentence is kept. Returns `data` itself when nothing matched.
 * Used at render time only: stored versions are never changed.
 */
export function withoutSampleText<T>(data: T, universityName: string, universityId?: string | null): T {
    const name = universityName.trim();
    if (isSampleUniversityName(name)) return data;
    let changed = false;
    /**
     * `rulesOff`: inside an item an administrator verified for this university (see university-verification-core).
     * Only the sample-rule matching is skipped there; placeholder copy is still removed.
     */
    const walk = (value: unknown, inList: boolean, rulesOff: boolean): unknown => {
        if (typeof value === "string") {
            // Placeholder copy (sample testimonials etc.) is never this university's content.
            if (PLACEHOLDER_TEXT_PATTERN.test(value)) {
                changed = true;
                return SUPPRESSED;
            }
            if (rulesOff) return value;
            const rule = sampleRuleFor(value, name);
            if (!rule) return value;
            changed = true;
            return rule.replace === null ? SUPPRESSED : rule.replace.split("{name}").join(name);
        }
        if (Array.isArray(value)) {
            return value
                .map((item) => walk(item, true, rulesOff || isVerifiedFor(item, universityId)))
                .filter((item) => item !== SUPPRESSED);
        }
        if (value && typeof value === "object") {
            const output: Record<string, unknown> = {};
            for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
                // The verification mark is not copy: it is kept as stored.
                if (key === "verified") { output[key] = child; continue; }
                const next = walk(child, false, rulesOff);
                if (next === SUPPRESSED) {
                    if (inList) return SUPPRESSED;
                    output[key] = "";
                } else output[key] = next;
            }
            return output;
        }
        return value;
    };
    const result = walk(data, false, false);
    return changed ? result as T : data;
}
