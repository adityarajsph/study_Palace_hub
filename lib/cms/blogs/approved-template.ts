/**
 * The approved Blog article design (customer-approved reference page:
 * /collections/blog/navigating-the-visa-process-step-by-step-guide) as editable Blog components.
 *
 * The reference body is components/blog-details/BlogContent.tsx. Every element of it maps to one "article-*" block
 * whose renderer (BlogPostView) reproduces the same markup, classes and spacing (spacing = style.margin):
 *   lead paragraph → section heading (+ divider) → paragraphs → highlight quote → paragraphs → … image grids,
 *   checklist and large captioned image.
 *
 *  - `approvedBodyBlocks(true)`  = the reference body WITH its current text and images: used when importing the
 *    original articles, so each imported article keeps rendering exactly what it renders today, now editable.
 *  - `approvedBodyBlocks(false)` = the Default Blog Template: the same component arrangement, styles, spacing and
 *    responsive behaviour with EMPTY content (editor shows placeholders; nothing placeholder-like is published).
 * Page-level parts of the design (banner, title card, introduction, contents, share bar, author card, tags,
 * related posts, sidebar, newsletter) are rendered by BlogPostView from article settings (`page`).
 */
import type { BlogArticleBlock } from "@/lib/cms/blogs/public";

const R1 = "/countries/russia/chhattisgarh.webp";
const R2 = "/countries/russia/delhi.webp";
const EMPTY = { heading: "", text: "", image: "", imageAlt: "", caption: "", items: [] as string[], rows: [] as string[], buttonText: "", buttonUrl: "", videoUrl: "", anchor: "" };

/** Text of the approved reference body (components/blog-details/BlogContent.tsx), verbatim. */
const TEXT = {
  lead: "Embark on a transformative journey with our comprehensive guide to studying abroad. Discover top destinations, application tips, and cultural insights for a fulfilling international education. Your adventure awaits!",
  h1: "Visa Requirements and Application Tips",
  p1: "Choosing the Right Program: Factors to Consider. Explore your academic interests and career goals to find the perfect fit. Research program rankings, faculty expertise, and curriculum to make an informed decision.",
  quote: "Learn about the local culture, customs, and traditions. Respect diversity and embrace new experiences. Connect with locals and fellow international students to build a supportive community. Stay open-minded and adapt to new environments.",
  quoteCaption: "Cultural Immersion",
  p2: [
    "Pack essential items, such as clothing, toiletries, and medications. Learn basic phrases in the local language. Arrive early to settle in and explore your surroundings. Attend orientation programs and connect with resources for international students.",
    "Stay connected with family and friends back home. Share your experiences and seek support when needed. Practice self-care and maintain a healthy lifestyle. Explore your interests and hobbies to enrich your study abroad experience.",
    "Network with professionals in your field and attend career fairs. Seek internships or volunteer opportunities to gain practical experience. Tailor your resume and cover letter to highlight your international experience.",
    "Reflect on your experiences and document your achievements. Share your story with others and inspire them to study abroad. Stay connected with your international network and continue to grow personally and professionally.",
    "Plan your return and prepare for reverse culture shock. Maintain relationships with international friends and colleagues. Seek opportunities to apply your international experience in your future endeavors.",
  ].join("\n\n"),
  h2: "Accommodation Options for Students Abroad",
  p3: "Immerse yourself in a new culture and broaden your horizons. Develop valuable skills, such as adaptability, communication, and problem-solving. Gain a global perspective and enhance your career prospects.",
  p4: "Learn about the local culture, customs, and traditions. Respect diversity and embrace new experiences. Connect with locals and fellow international students to build a supportive community. Stay open-minded and adapt to new environments.",
  checklist: ["Career Development and Networking Opportunities.", "Reflect on Your Experiences and Share Your Story", "Returning Home and Applying Your International Experience", "Stay Connected with Family and Friends Back Home.", "Explore Your Interests and Hobbies."],
  h3: "Budgeting and Financial Planning for International Studies",
  p5: "Research universities and programs that align with your interests. Prepare transcripts, recommendation letters, and personal essays. Meet deadlines and submit a compelling application to increase your chances of acceptance.",
  figureAlt: "Embrace Diversity and Build Connections — students studying together", figureCaption: "Embrace Diversity and Build Connections",
  h4: "Health and Safety Tips for Students Abroad",
  p6: "Gather required documents, such as passport, acceptance letter, and financial statements. Complete the visa application form accurately and attend the interview with confidence. Seek guidance from embassy or consulate if needed.",
  p7: [
    "Explore on-campus housing, off-campus apartments, and homestays. Consider factors like cost, location, and amenities. Read reviews and connect with current students to find the best option for your needs and preferences.",
    "Create a budget that covers tuition, accommodation, food, transportation, and personal expenses. Explore scholarships, grants, and student loans to finance your studies. Track your spending and make informed financial decisions.",
    "Research healthcare options and insurance requirements in your host country. Register with local authorities and familiarize yourself with emergency services. Take precautions to protect your health and safety while studying abroad.",
  ].join("\n\n"),
};
const mosaic = [[R1, "Accommodation option 1"], [R2, "Accommodation option 2"], [R2, "Student accommodation abroad"], [R1, "Campus housing"], [R2, "Off-campus housing"], [R1, "Homestay option"]];
const portraits = [[R1, "Student health abroad — preparation"], [R1, "Student health abroad — wellness"], [R1, "Student health abroad — safety resources"]];

type Spec = { type: string; content: Record<string, unknown>; margin?: number };
function specs(withContent: boolean): Spec[] {
  const t = (value: string) => withContent ? value : "";
  const images = (list: string[][]) => withContent ? list.map(([image, alt]) => ({ image, alt, caption: "" })) : [];
  return [
    { type: "article-lead", content: { text: t(TEXT.lead) }, margin: 56 },
    { type: "article-heading", content: { heading: t(TEXT.h1), anchor: withContent ? "visa-requirements" : "", divider: true } },
    { type: "article-text", content: { text: t(TEXT.p1) }, margin: 32 },
    { type: "article-highlight", content: { text: t(TEXT.quote), caption: t(TEXT.quoteCaption), divider: true }, margin: 32 },
    { type: "article-text", content: { text: t(TEXT.p2) }, margin: 0 },
    { type: "article-heading", content: { heading: t(TEXT.h2), anchor: withContent ? "top-destinations" : "", divider: false } },
    { type: "article-text", content: { text: t(TEXT.p3) }, margin: 32 },
    { type: "article-gallery", content: { layout: "mosaic", images: images(mosaic) }, margin: 32 },
    { type: "article-text", content: { text: t(TEXT.p4) }, margin: 24 },
    { type: "article-checklist", content: { items: withContent ? TEXT.checklist : [] }, margin: 24 },
    { type: "article-text", content: { text: t(TEXT.p4) }, margin: 0 },
    { type: "article-heading", content: { heading: t(TEXT.h3), anchor: withContent ? "why-study-abroad" : "", divider: false } },
    { type: "article-text", content: { text: t(TEXT.p5) }, margin: 32 },
    { type: "article-figure", content: { image: withContent ? R1 : "", imageAlt: t(TEXT.figureAlt), caption: t(TEXT.figureCaption) }, margin: 24 },
    { type: "article-text", content: { text: t(TEXT.p5) }, margin: 0 },
    { type: "article-heading", content: { heading: t(TEXT.h4), anchor: withContent ? "application-process" : "", divider: false }, margin: 40 },
    { type: "article-text", content: { text: t(TEXT.p6) }, margin: 32 },
    { type: "article-gallery", content: { layout: "triple", images: images(portraits) }, margin: 32 },
    { type: "article-text", content: { text: t(TEXT.p7) }, margin: 0 },
  ];
}

/** The approved body as blocks; `newId` gives every block its own id (fresh per article / template use). */
export function approvedBodyBlocks(withContent: boolean, newId: (index: number) => string = () => crypto.randomUUID()): BlogArticleBlock[] {
  return specs(withContent).map((spec, index) => ({
    id: newId(index), type: spec.type, content: { ...EMPTY, ...spec.content },
    style: spec.margin === undefined ? {} : { margin: spec.margin }, responsive: {}, visible: true,
  }));
}

/** Article-level settings of the approved design that imported articles keep (exact current rendering). */
export const APPROVED_TOC = [
  { label: "Why Study Abroad?", anchor: "why-study-abroad" },
  { label: "Top Destinations for International Students", anchor: "top-destinations" },
  { label: "Application Process: A Step-by-Step Guide", anchor: "application-process" },
  { label: "Visa Requirements and Application Tips", anchor: "visa-requirements" },
];
