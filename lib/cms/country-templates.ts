/**
 * Starting points offered by Create Country. "Russia Template" is a fixed copy of the Russia country page that shows
 * administrators what belongs in each component. It never reads the live Russia page or record, so later edits on
 * either side cannot affect the other.
 *
 *  - Headings, card titles, steps and fact labels are ready to use, with the new country's name.
 *  - Descriptions and values are SAMPLES, not facts about the new country. findSamples() recognises each one while its
 *    text is unchanged; the editor marks it, and sampleIssues() blocks publishing until it is replaced or marked as
 *    checked for this country (`checkedSamples` in the page version's snapshot).
 *  - SEO and images are left empty.
 *
 * Pure and client-safe: used by the create and page routes, the All Countries screen, the page editor and tests.
 */
import { COUNTRY_PAGE_SECTIONS, blankCountryPage, type CountryPageContent, type CountryPageSectionKey, type CountryPageSeo } from "@/lib/cms/country-page-schema";

export const COUNTRY_TEMPLATE_IDS = ["blank", "russia"] as const;
export type CountryTemplateId = (typeof COUNTRY_TEMPLATE_IDS)[number];

export const COUNTRY_TEMPLATES: ReadonlyArray<{ id: CountryTemplateId; label: string; description: string }> = [
  { id: "blank", label: "Blank Country", description: "Start with empty page components." },
  { id: "russia", label: "Russia Template", description: "Start with the Russia page as a worked example. Its descriptions and figures are samples: replace each one, or mark it as correct for this country, before publishing. SEO starts empty." },
];

/** A new, independent page draft for the template, or null when it has none (Blank: the editor starts empty). */
export function countryTemplatePage(template: CountryTemplateId, name: string): { content: CountryPageContent; seo: CountryPageSeo } | null {
  if (template === "blank") return null;
  const page = blankCountryPage(name);
  const fact = (label: string, value: string, wide = false) => ({ label, value, wide });
  const document = (label: string, tone: "" | "red" = "", wide = false) => ({ label, tone, wide });
  const content: CountryPageContent = {
    ...page,
    hero: {
      ...page.hero, title: `MBBS in ${name} for Indian Students 2026-27`,
      subtitle: `Enroll at top medical universities in ${name} with expert guidance.`,
      languages: "English, Russian, Tatar, Bashkir, and Ukrainian", currency: "Russian Ruble",
    },
    intro: {
      ...page.intro, heading: `MBBS in ${name} for Indian Students 2026-27`,
      paragraphs: [
        `${name} is known for its education system and medical studies. With universities recognized by the National Medical Commission (NMC) and the ==World Health Organization== (WHO), it is a destination for students pursuing MBBS in ${name}.`,
        `${name} offers a blend of modern infrastructure and rich culture, creating a welcoming environment for Indian students.`,
        `In 2026, MBBS in ${name} remains a popular choice due to **affordable fees, high-quality education, and global recognition**.`,
        "At Study Palace Hub, we guide students at every step - from choosing the right university to complete admission support - ensuring a smooth journey to study MBBS abroad.",
      ],
    },
    why: {
      ...page.why, heading: `Why ${name} is a Top Destination for MBBS Abroad?`,
      points: [
        "NMC & WHO recognised medical universities",
        "Low tuition fees compared to private Indian colleges",
        "No donation or capitation fees",
        "English-medium programs with local language support",
        "Excellent hostel and Indian food facilities",
      ],
      exams: ["FMGE (India)", "USMLE (USA)", "PLAB (UK)", "MCI Screening Test"],
      additionalLabel: `Additionally, ${name} provides:`,
      benefits: [
        "Low tuition fees compared to Western countries,",
        "No donation or entrance exams (only NEET required)",
        "Safe environment & Indian student communities.",
      ],
      outro: `With globally accredited degrees, affordable education, and strong career prospects, ${name} remains one of the best destinations for [MBBS abroad](/mbbs-abroad). Students gain international exposure, advanced medical training, and a pathway to practice medicine in India or overseas.`,
    },
    eligibility: {
      ...page.eligibility, heading: `MBBS in ${name} Eligibility for Indian Students`,
      cards: [
        { number: "1.", title: "Educational Qualification", description: ": Candidates must have completed **10+2 (Higher Secondary)** with **Physics, Chemistry, and Biology (PCB)** as mandatory subjects." },
        { number: "2.", title: "Minimum Marks", description: ": A minimum aggregate of 50% in PCB is required for general category students, while reserved category students (SC/ST/OBC) need at least 40%." },
        { number: "3.", title: "Age Requirement", description: ": The student must be at least 17 years old by December 31st of the admission year." },
        { number: "4.", title: "NEET Qualification", description: `: Indian students must qualify for the NEET (National Eligibility cum Entrance Test) to be eligible to Study MBBS in ${name}.` },
        { number: "5.", title: "No Entrance Exam", description: `: Most universities in ${name} do not require additional entrance exams, making the admission process straightforward.` },
      ],
    },
    durations: {
      ...page.durations, university: `Medical Universities in ${name}`, totalYears: 6,
      stages: [
        { badge: "5 YEARS", title: "Academic study", description: "Theoretical + practical medical training", years: 5 },
        { badge: "1 YEAR", title: "Compulsory internship", description: "Clinical practice", years: 1 },
      ],
    },
    documents: {
      ...page.documents, heading: `Documents Required For MBBS in ${name}`,
      intro: [
        "All Indian medical aspirants must ensure that they properly gather and organise the required documentation to avoid any unnecessary delays in the review process.",
        `The following documents are required to be submitted by Indian students for the MBBS program in ${name}:`,
      ],
      items: [
        document("10th certificate and Mark Sheet"), document("Scan copy of 12th certificate and Mark Sheet"), document("Passport-size photos"),
        document("NEET Result / Admit Card", "red"), document(`Official invitation letter of the Medical University in ${name}`),
        document("Issue of all documents by the Ministry of Foreign Affairs, New Delhi"),
        document("Medical report with HIV test result required at the time of Visa stamping"),
        document(`Legalization of all documents of the Embassy of ${name}.`), document("Valid visa."), document("Valid Passport."),
        document("Bank receipt for enrollment in the first year (required for some universities).", "", true),
      ],
    },
    admission: {
      ...page.admission, heading: `MBBS Admission Process in ${name}`,
      steps: [
        { number: "01", title: "Research & Apply", description: "Choose WHO/NMC-recognised universities, check eligibility (50% in PCB), gather your documents and apply online to receive the admission letter." },
        { number: "02", title: "Visa & Travel", description: "Apply for a student visa with the admission letter, pay the tuition fees, book your flights and complete university registration on arrival." },
        { number: "03", title: "Start MBBS Program", description: "Begin the 6-year course (including internship), learn the basics of the local language (optional) and participate in clinical practice for hands-on experience." },
        { number: "04", title: "Post-Admission Support", description: "Prepare for licensing exams (FMGE/USMLE), stay updated on deadlines and maintain academic performance for a successful medical career." },
      ],
    },
    about: {
      ...page.about, heading: `About ${name}`,
      subtitle: `Discover the rich culture, history, and opportunities that await you in ${name}.`,
      paragraphs: [
        `++${name}++ offers a blend of cultural heritage and modern education. It attracts international students with its affordable and high-quality MBBS programs.`,
        `Medical universities in ${name} offer degrees recognised by major medical bodies such as the WHO and NMC. What makes studying in ${name} appealing is its combination of modern medical facilities, English-taught programs, and tuition fees lower than those of Western countries.`,
        `For aspiring doctors seeking a quality education at reasonable costs, ${name} combines academic rigor with an enriching cultural experience. Medical education here offers strong theoretical foundations and emphasizes practical training, preparing students for the global healthcare sector.`,
      ],
      facts: [
        fact("Population", "14.38 crores"), fact("Currency", "Russian Ruble"), fact("Capital and Largest City", "Moscow"),
        fact("Country Spanning", "Eastern Europe and North Asia"), fact("Travel Time from Delhi", "6 hours and 38 minutes"),
        fact("Time Difference", "+2.5 hours IST"), fact("Number of International Students", "351,500+ in 2022"),
        fact("Languages Spoken", "English, Russian, Tatar, Bashkir, and Ukrainian", true),
      ],
    },
    faq: {
      ...page.faq,
      items: [
        { question: "What are the basic eligibility criteria for studying MBBS abroad?", answer: "Students generally need at least 50% marks in Physics, Chemistry, and Biology in 10+2 (40% for reserved categories) and a qualified NEET score." },
        { question: "Is NEET required for MBBS abroad?", answer: "Yes, qualifying NEET is mandatory for Indian students planning to study MBBS abroad if they wish to practice in India after graduation." },
        { question: "Are medical degrees from foreign universities recognized in India?", answer: "Yes, provided the university is recognized by WHO and approved by the National Medical Commission (NMC)." },
      ],
    },
  };
  return { content, seo: { title: "", description: "", keywords: "" } };
}

/** What belongs in each component, shown above its fields in the page editor. */
export const COUNTRY_SECTION_GUIDANCE: Partial<Record<CountryPageSectionKey, string>> = {
  hero: "One sentence on studying MBBS in this country, then the languages spoken there and its currency.",
  intro: "Three or four short paragraphs: why students choose this country, what student life is like, and how Study Palace Hub helps. Name universities only if they are in this country.",
  why: "Short reasons that are true for this country (recognition, fees, language of teaching, hostels), the exams graduates can sit, and a closing paragraph.",
  eligibility: "One card per requirement: subjects, minimum marks, age, NEET and any entrance exam. Check each rule against this country's universities.",
  durations: "The real length of the course here: one stage per part (study, internship) with its years. Check Total years too.",
  documents: "One card per document this country's universities or embassy ask for. Remove the ones that do not apply.",
  admission: "The steps in order, from application to arrival. Say what the student does and receives at each step.",
  about: "A short profile of the country, then fact cards. Every value (population, capital, travel time, time difference…) must be this country's own.",
  faq: "Questions students ask about studying here, each with a short, direct answer.",
};

/** A sample description or value of the Russia Template. A "fact" is Russia's own value, so each one is checked separately. */
export type CountrySample = { id: string; section: CountryPageSectionKey; label: string; kind: "text" | "fact"; matches: (value: string) => boolean };
const NAME_TOKEN = "\u0001";
const normalize = (value: string) => value.replace(/\s+/g, " ").trim().toLowerCase();

const SAMPLES: CountrySample[] = (() => {
  const { hero, intro, why, eligibility, durations, documents, admission, about } = countryTemplatePage("russia", NAME_TOKEN)!.content;
  const samples: CountrySample[] = [];
  const add = (section: CountryPageSectionKey, field: string, label: string, text: string, kind: CountrySample["kind"] = "text") => {
    // Any country name matches, so renaming the country does not hide its samples.
    const pattern = new RegExp(`^${normalize(text).split(NAME_TOKEN).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".{1,200}?")}$`);
    samples.push({ id: `${section}.${field}`, section, label, kind, matches: (value) => pattern.test(normalize(value)) });
  };
  add("hero", "subtitle", "Subtitle", hero.subtitle);
  add("hero", "languages", "Languages spoken", hero.languages, "fact");
  add("hero", "currency", "Currency", hero.currency, "fact");
  intro.paragraphs.forEach((text, index) => add("intro", `paragraphs.${index}`, `Paragraph ${index + 1}`, text));
  why.points.forEach((text, index) => add("why", `points.${index}`, `Reason ${index + 1}`, text));
  why.benefits.forEach((text, index) => add("why", `benefits.${index}`, `Benefit ${index + 1}`, text));
  add("why", "outro", "Closing paragraph", why.outro);
  eligibility.cards.forEach((card, index) => add("eligibility", `cards.${index}`, card.title, card.description));
  durations.stages.forEach((stage, index) => add("durations", `stages.${index}`, stage.title, stage.badge));
  documents.items.forEach((item, index) => add("documents", `items.${index}`, `Document ${index + 1}`, item.label));
  admission.steps.forEach((step, index) => add("admission", `steps.${index}`, step.title, step.description));
  about.paragraphs.forEach((text, index) => add("about", `paragraphs.${index}`, `Paragraph ${index + 1}`, text));
  about.facts.forEach((fact, index) => add("about", `facts.${index}`, fact.label, fact.value, "fact"));
  return samples;
})();

const texts = (value: unknown): string[] => typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(texts) : [];

/**
 * Samples whose text is still on the page. The Russia page is where they come from, so it has none. Kyrgyzstan's original
 * built-in page shares the general wording as its own text, so only Russia's values count there.
 */
export function findSamples(content: CountryPageContent, countryName: string): CountrySample[] {
  if (/\brussia\b/i.test(countryName)) return [];
  const bySection = new Map(COUNTRY_PAGE_SECTIONS.map(({ key }) => [key, texts(content[key])]));
  const ownText = /\bkyrgyzstan\b/i.test(countryName);
  return SAMPLES.filter((sample) => !(ownText && sample.kind === "text") && bySection.get(sample.section)!.some(sample.matches));
}

/** What still has to be replaced or marked as checked before publishing. Hidden components are not checked. */
export function sampleIssues(content: CountryPageContent, countryName: string, checked: readonly string[] = []): string[] {
  const open = findSamples(content, countryName).filter((sample) => content[sample.section].visible && !checked.includes(sample.id));
  return COUNTRY_PAGE_SECTIONS.flatMap(({ key, name }) => {
    const labels = open.filter((sample) => sample.section === key).map((sample) => `“${sample.label}”`);
    return labels.length ? [`${name}: replace the sample content, or mark it as correct for ${countryName} (${labels.join(", ")}).`] : [];
  });
}
