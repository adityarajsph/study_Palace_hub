/**
 * Empty, source-safe structure for a new university page. Content is
 * university-specific, so every component starts blank: the editor shows each
 * component's real fields, and admins can start a component from an approved
 * template (cms_component_templates) instead of typing it from scratch.
 * Only list containers are seeded so the matching editors open ready to use.
 */
export const UNIVERSITY_TEMPLATE = [
  { type: "hero", label: "Hero", data: {} },
  { type: "overview", label: "University Overview", data: {} },
  { type: "accreditation", label: "Accreditation", data: { items: [] } },
  { type: "fmge-classes", label: "FMGE Classes", data: { items: [] } },
  { type: "why-choose-us", label: "Why Choose Us", data: { items: [] } },
  { type: "eligibility", label: "Eligibility", data: { items: [] } },
  { type: "mbbs-duration", label: "MBBS Duration", data: { items: [] } },
  { type: "admission-process", label: "Admission Process", data: { items: [] } },
  { type: "documents", label: "Documents", data: { items: [] } },
  { type: "benefits", label: "Benefits", data: { items: [] } },
  { type: "fees-structure", label: "Fee Structure", data: { feeCards: [] } },
  { type: "faculty", label: "Faculty", data: { items: [] } },
  { type: "hostel-facilities", label: "Hostel & Facilities", data: { items: [] } },
  { type: "events", label: "Events", data: { items: [] } },
  { type: "testimonials", label: "Testimonials", data: { testimonials: [] } },
  { type: "faq", label: "FAQs", data: { faqs: [] } },
] as const;

/** The 16 standard component types, in template order (also used by the builder's coverage list). */
export const STANDARD_UNIVERSITY_COMPONENT_TYPES: readonly string[] = UNIVERSITY_TEMPLATE.map((section) => section.type);

/** Uses the global Web Crypto API, so this module also works in the browser (builder) and Node scripts. */
export function createUniversityTemplateSections() {
  return UNIVERSITY_TEMPLATE.map((section) => ({ ...section, id: globalThis.crypto.randomUUID(), visible: true }));
}
