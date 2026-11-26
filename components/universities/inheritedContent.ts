/**
 * What an INHERITED university page shows (server-safe: used by the public route before the sections reach the
 * browser, and by the builder's preview and component list through `components/cms/univLayoutPreview`).
 *
 * Inherited pages were imported from the original designs (`contentSource: "inherited-legacy"`) and stored the
 * sample university's content with only the name swapped. For any university other than the sample one:
 *  - a sample-only component (accreditation, FMGE classes, duration, fees, faculty, events) whose body text is
 *    entirely the unedited sample text shows nothing; once an editor changes any of its text it is authored
 *    content and shows as stored (the builder keeps flagging it for review);
 *  - the hero's shipped rating, languages and currency (`DEFAULT_UNIVERSITY_CONTENT`) are not shown, as on pages
 *    without the university's own content;
 *  - other components: the reviewed sample sentences and placeholder text are left out (`withoutSampleText`).
 * Display only: stored drafts, published versions and their history are never changed.
 */
import { DEFAULT_UNIVERSITY_CONTENT, UNIVERSITY_CONTENT } from "@/lib/constants";
import type { Section } from "@/types/types";
import {
    ACCREDITATION_SAMPLE_CONTENT, DURATION_SAMPLE_CONTENT, EVENTS_SAMPLE_CONTENT, FACULTY_SAMPLE_CONTENT, FEES_SAMPLE_CONTENT, FMGE_SAMPLE_CONTENT,
} from "./sampleContent";
import { SAMPLE_ONLY_SECTION_TYPES, isSampleUniversityName, withUniversityName, withoutSampleText } from "./universityName";
import { isVerifiedFor } from "@/lib/cms/university-verification-core";

/** Shipped content of each sample-only component (the same objects the components use as DEFAULT_CONTENT). */
const SAMPLE_CONTENT: Readonly<Record<string, unknown>> = {
    accreditation: ACCREDITATION_SAMPLE_CONTENT,
    "fmge-classes": FMGE_SAMPLE_CONTENT,
    "mbbs-duration": DURATION_SAMPLE_CONTENT,
    "fees-structure": FEES_SAMPLE_CONTENT,
    faculty: FACULTY_SAMPLE_CONTENT,
    events: EVENTS_SAMPLE_CONTENT,
};

/** Keys that hold links, images, design attributes or labels for assistive technology, not visible copy. */
const NON_COPY_KEYS: ReadonlySet<string> = new Set([
    "icon", "color", "tone", "imageSrc", "imageAlt", "logoSrc", "logoAlt", "imageUrl", "videoUrl", "href", "ctaHref", "sectionLabel", "anchorId",
]);

/**
 * Component headings carry no facts (the original import also rewrote some of them, e.g. "<name>" + "Fee 2026"), so
 * they do not decide whether a component was authored; its body and items do.
 */
const HEADING_KEYS: ReadonlySet<string> = new Set(["titleGreen", "titleBlue", "title", "titleMain", "titleAccent", "heading", "eyebrow"]);

const textOf = (value: unknown): string => typeof value === "string" ? value.trim() : "";

/** Every text of a sample-only component's shipped content, as written and with `name` swapped in. */
function sampleTexts(type: string, name: string): Set<string> {
    const texts = new Set<string>();
    const add = (value: unknown) => {
        if (typeof value === "string") {
            if (value.trim()) texts.add(value.trim());
        } else if (Array.isArray(value)) value.forEach(add);
        else if (value && typeof value === "object" && (value as { $$typeof?: unknown }).$$typeof === undefined) Object.values(value).forEach(add);
    };
    const shipped = SAMPLE_CONTENT[type];
    add(shipped);
    add(withUniversityName(shipped, name));
    return texts;
}

/** True when the component has body text and every body text is still the sample university's shipped text (nothing authored). */
function isUneditedSample(section: Section, name: string, universityId?: string | null): boolean {
    // An item an administrator verified for this university is authored content, so the component is not unedited.
    if (Array.isArray(section.data.items) && section.data.items.some((item) => isVerifiedFor(item, universityId))) return false;
    const sample = sampleTexts(section.type, name);
    let hasText = false;
    const unedited = (value: unknown, key?: string, topLevel = false): boolean => {
        if (key !== undefined && (NON_COPY_KEYS.has(key) || (topLevel && HEADING_KEYS.has(key)))) return true;
        if (typeof value === "string") {
            const text = value.trim();
            if (!text) return true;
            hasText = true;
            return sample.has(text);
        }
        if (Array.isArray(value)) return value.every((item) => unedited(item));
        if (value && typeof value === "object") return Object.entries(value).every(([childKey, child]) => unedited(child, childKey));
        return true;
    };
    return Object.entries(section.data).every(([key, value]) => unedited(value, key, true)) && hasText;
}

/**
 * One stored section of an inherited page as visitors see it (returns `section` itself when nothing is left out).
 * `universityId` is the page's university: verification marks apply only to that university.
 */
export function inheritedSectionForDisplay(section: Section, universityName: string, slug?: string, universityId?: string | null): Section {
    if (isSampleUniversityName(universityName)) return section;
    if (SAMPLE_ONLY_SECTION_TYPES.has(section.type) && isUneditedSample(section, universityName, universityId)) return { ...section, data: {} };
    let data = section.data;
    if (section.type === "hero" && !(slug && slug in UNIVERSITY_CONTENT)) {
        const shipped = (key: "rating" | "languages" | "currency") => textOf(data[key]) === DEFAULT_UNIVERSITY_CONTENT[key];
        if (shipped("rating") || shipped("languages") || shipped("currency")) {
            data = { ...data };
            if (shipped("rating")) {
                data.rating = "";
                data.ratingLabel = "";
            }
            if (shipped("languages")) data.languages = "";
            if (shipped("currency")) data.currency = "";
        }
    }
    data = withoutSampleText(data, universityName, universityId);
    return data === section.data ? section : { ...section, data };
}
