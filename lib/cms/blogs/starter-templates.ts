/**
 * Built-in Blog templates: the Default Blog Template (approved design) and nine starter layouts. Structure only: section headings, table column headers and empty text —
 * never fees, admission rules, university facts or claims. Applying one creates fresh block IDs (see
 * instantiateTemplate), so an article never shares blocks with its template or with another article.
 */
import type { BlogArticleBlock } from "@/lib/cms/blogs/public";
import { approvedBodyBlocks } from "@/lib/cms/blogs/approved-template";

type Spec = [type: string, content?: Record<string, unknown>];
export type StarterTemplate = { key: string; name: string; type: string; description: string; components: BlogArticleBlock[] };

const EMPTY = { heading: "", text: "", image: "", imageAlt: "", caption: "", items: [] as string[], rows: [] as string[], buttonText: "", buttonUrl: "", videoUrl: "", anchor: "" };
const block = ([type, content = {}]: Spec, index: number, key: string): BlogArticleBlock => ({
  // Deterministic placeholder IDs (valid UUID shape) for the catalogue; replaced on use.
  id: `00000000-0000-4000-8000-${(key.length * 1000 + index).toString(16).padStart(12, "0")}`,
  type, content: { ...EMPTY, ...content }, style: {}, responsive: {}, visible: true,
});

const SPECS: Array<Omit<StarterTemplate, "components"> & { blocks: Spec[] }> = [
  { key: "blank", name: "Blank Article", type: "Blank", description: "Start from an empty canvas.", blocks: [["paragraph"]] },
  { key: "educational-guide", name: "Educational Guide", type: "Guide", description: "Long-form guide with contents, comparison and FAQ.", blocks: [
    ["author-box"], ["toc", { heading: "In this guide" }], ["rich-text", { heading: "Overview" }], ["image"], ["rich-text", { heading: "Key points" }],
    ["table", { heading: "Comparison", rows: ["Criteria | Option A | Option B"] }], ["faq", { heading: "" }], ["faq", { heading: "" }],
    ["cta", { heading: "Need personal guidance?", buttonText: "Talk to a counsellor", buttonUrl: "/contact-us" }],
  ] },
  { key: "university-guide", name: "University Guide", type: "University", description: "Overview, eligibility, admission, fees and documents for one university.", blocks: [
    ["toc", { heading: "Contents" }], ["rich-text", { heading: "University introduction" }], ["image"], ["rich-text", { heading: "Overview" }],
    ["bullet-list", { heading: "Eligibility" }], ["numbered-list", { heading: "Admission process" }],
    ["table", { heading: "Fee comparison", rows: ["Item | Amount | Notes"] }], ["bullet-list", { heading: "Documents required" }],
    ["faq"], ["enquiry", { heading: "Enquire about this university", text: "", buttonText: "Send enquiry" }],
  ] },
  { key: "country-guide", name: "Country Guide", type: "Country", description: "Studying medicine in one country: universities, costs, living.", blocks: [
    ["toc", { heading: "Contents" }], ["rich-text", { heading: "Why study here" }], ["image"], ["rich-text", { heading: "Universities" }],
    ["table", { heading: "Costs", rows: ["Item | Amount | Notes"] }], ["rich-text", { heading: "Living and student life" }], ["faq"],
    ["cta", { heading: "Plan your admission", buttonText: "Contact us", buttonUrl: "/contact-us" }],
  ] },
  { key: "news-article", name: "News Article", type: "News", description: "Short update with source references.", blocks: [
    ["rich-text", { heading: "What happened" }], ["image"], ["rich-text", { heading: "What it means for students" }], ["references", { heading: "Sources" }],
  ] },
  { key: "event-article", name: "Event Article", type: "Event", description: "Event announcement or report with gallery image and call to action.", blocks: [
    ["rich-text", { heading: "About the event" }], ["image"], ["bullet-list", { heading: "Highlights" }],
    ["cta", { heading: "Join the next event", buttonText: "See events", buttonUrl: "/collections/upcoming-event" }],
  ] },
  { key: "comparison-article", name: "Comparison Article", type: "Comparison", description: "Side-by-side comparison with a verdict section.", blocks: [
    ["rich-text", { heading: "What we compare" }], ["table", { heading: "Comparison", rows: ["Criteria | Option A | Option B"] }],
    ["rich-text", { heading: "Option A" }], ["rich-text", { heading: "Option B" }], ["callout", { heading: "Summary" }], ["faq"],
  ] },
  { key: "student-story", name: "Student Story", type: "Story", description: "A student's journey, quote and photos.", blocks: [
    ["image-text", { heading: "Meet the student" }], ["quote"], ["rich-text", { heading: "The journey" }], ["image"],
    ["cta", { heading: "Start your own journey", buttonText: "Talk to us", buttonUrl: "/contact-us" }],
  ] },
  { key: "faq-article", name: "FAQ Article", type: "FAQ", description: "Introduction followed by question-and-answer blocks.", blocks: [
    ["paragraph", { heading: "" }], ["faq"], ["faq"], ["faq"], ["faq"], ["enquiry", { heading: "Still have a question?", buttonText: "Ask us" }],
  ] },
];

/**
 * Default Blog Template = the customer-approved article design (lib/cms/blogs/approved-template.ts) with empty
 * content. It is listed first and preselected by Create Blog Post; the nine starter layouts follow.
 */
export const DEFAULT_TEMPLATE_KEY = "default";
const DEFAULT_TEMPLATE: StarterTemplate = {
  key: DEFAULT_TEMPLATE_KEY, name: "Default Blog Template", type: "Approved design",
  description: "The approved Blog article design: lead paragraph, sections with dividers, highlight quote, image grids, checklist and a large captioned image.",
  components: approvedBodyBlocks(false, (index) => `00000000-0000-4000-8000-${(0xd000 + index).toString(16).padStart(12, "0")}`),
};
export const STARTER_TEMPLATES: StarterTemplate[] = [DEFAULT_TEMPLATE, ...SPECS.map(({ blocks, ...meta }) => ({ ...meta, components: blocks.map((spec, index) => block(spec, index, meta.key)) }))];

/** Independent copies with fresh IDs (call in the browser or server when a template is applied). */
export function instantiateTemplate(components: BlogArticleBlock[], newId: () => string = () => crypto.randomUUID()): BlogArticleBlock[] {
  return components.map((component) => ({ ...structuredClone(component), id: newId() }));
}
