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

/**
 * Countries that had no page content: the editor opens them on a complete Russia Template page that can be published as
 * it is. Russia's values are replaced by the country's own, and the lines that differ between countries (fees, teaching
 * language, entrance tests, course length) are worded to hold for it. Last entry: years per study stage; empty when the
 * length depends on the route taken, which hides the duration component. Population: World Bank, 2025.
 */
const STARTERS = new Map<string, [population: string, currency: string, capital: string, languages: string, years: number[]]>([
  ["india", ["About 146 crores", "Indian Rupee", "New Delhi", "Hindi, English and regional languages", [4.5, 1]]],
  ["china", ["About 141 crores", "Chinese Yuan (Renminbi)", "Beijing", "Mandarin Chinese", [5, 1]]],
  ["philippines", ["About 11.7 crores", "Philippine Peso", "Manila", "Filipino and English", []]],
  ["bangladesh", ["About 17.6 crores", "Bangladeshi Taka", "Dhaka", "Bengali", [5, 1]]],
  ["nepal", ["About 3 crores", "Nepalese Rupee", "Kathmandu", "Nepali", [4.5, 1]]],
  ["armenia", ["About 31 lakhs", "Armenian Dram", "Yerevan", "Armenian", [6]]],
  ["canada", ["About 4.2 crores", "Canadian Dollar", "Ottawa", "English and French", []]],
  ["australia", ["About 2.8 crores", "Australian Dollar", "Canberra", "English", []]],
  ["germany", ["About 8.4 crores", "Euro", "Berlin", "German", [6]]],
  ["japan", ["About 12.3 crores", "Japanese Yen", "Tokyo", "Japanese", [6]]],
  ["france", ["About 6.9 crores", "Euro", "Paris", "French", []]],
  ["belarus", ["About 91 lakhs", "Belarusian Ruble", "Minsk", "Belarusian and Russian", [6]]],
]);

/** The ready-to-publish page of a country listed in STARTERS, or null for any other country. */
export function countryStarterPage(countryName: string): { content: CountryPageContent; seo: CountryPageSeo } | null {
  const name = countryName.trim(), key = name.toLowerCase();
  const own = STARTERS.get(key);
  if (!own) return null;
  const [population, currency, capital, languages, years] = own;
  const { content } = countryTemplatePage("russia", name)!;
  const { hero, intro, why, eligibility, durations, documents, admission, about, faq } = content;
  hero.languages = languages;
  hero.currency = currency;
  intro.paragraphs[2] = `Fees, teaching language and entry rules differ between universities in ${name}, so **compare them carefully before you apply**.`;
  why.points = [why.points[0], "Fees that differ by university, so you can choose within your budget", "Courses taught in English or the local language, depending on the university", "Clinical training in teaching hospitals", "Hostel or student housing options"];
  why.benefits = ["Practical training alongside classroom study", "A multicultural student community", why.benefits[2]];
  why.outro = why.outro.replace("affordable education, ", "practical training, ");
  eligibility.cards[4] = { number: "5.", title: "Entrance Test", description: `: Some universities in ${name} also ask for a national or university entrance test. Check the rule of your chosen university before you apply.` };
  const [study, internship] = durations.stages;
  durations.visible = years.length > 0;
  durations.university = years.length ? durations.university : "";
  durations.totalYears = years.length ? years.reduce((sum, count) => sum + count, 0) : null;
  durations.stages = [{ ...study, badge: `${years[0]} YEARS`, years: years[0] }, internship].slice(0, years.length);
  admission.steps[2].description = "Begin the course, learn the basics of the local language and take part in clinical practice for hands-on experience.";
  about.paragraphs = [
    about.paragraphs[0].replace("affordable and high-quality", "high-quality"),
    `Medical universities in ${name} offer degrees recognised by major medical bodies such as the WHO and NMC. What makes studying in ${name} appealing is its combination of modern medical facilities and practical hospital training.`,
    about.paragraphs[2].replace(" at reasonable costs", ""),
  ];
  about.facts = [["Population", population], ["Currency", currency], ["Capital", capital], ["Languages Spoken", languages]].map(([label, value], index) => ({ label, value, wide: index === 3 }));

  // Indian citizens do not need a visa for Nepal.
  if (key === "nepal") {
    documents.items = documents.items.filter((item) => !/visa/i.test(item.label));
    admission.steps[1] = { number: "02", title: "Travel & Registration", description: "Indian citizens do not need a visa for Nepal. Pay the tuition fees, arrange your travel and complete university registration on arrival." };
  }
  // Indian students stay in their own country: no visa, embassy or foreign-graduate steps.
  if (key === "india") {
    intro.paragraphs = [
      "India has one of the largest medical education systems in the world, regulated by the ==National Medical Commission== (NMC).",
      "Students can choose between government, private and deemed medical colleges, with clinical training in the attached teaching hospitals.",
      "Fees and cut-offs differ between colleges and states, so **compare them carefully before counselling**.",
      "At Study Palace Hub, we guide students at every step - from choosing the right college to complete admission support.",
    ];
    why.heading = "Why Study MBBS in India?";
    why.points = ["Medical colleges regulated by the National Medical Commission (NMC)", "One national entrance exam, NEET UG", "Government, private and deemed colleges to choose from", "Courses taught mainly in English", "Clinical training in the attached teaching hospital"];
    why.exams = ["NEET PG (India)", "USMLE (USA)", "PLAB (UK)"];
    why.benefits = ["No student visa or travel abroad", "No foreign graduate screening test (FMGE)", "Internship completed in India"];
    why.outro = "With an MBBS from an NMC-recognised college, you can register and practise in India after the internship, or prepare for postgraduate study. You can also compare your options for [MBBS abroad](/mbbs-abroad).";
    eligibility.cards[4] = { number: "5.", title: "No Other Entrance Exam", description: ": NEET UG is the only entrance exam for MBBS in India. Medical colleges do not hold a separate one." };
    documents.items = ["10th certificate and Mark Sheet", "12th certificate and Mark Sheet", "Passport-size photos", "NEET Result / Admit Card", "Seat allotment letter from the counselling authority", "Government photo ID proof", "Category certificate (if applicable)", "Domicile certificate (for state quota seats)", "Medical fitness certificate (if the college asks for it)"]
      .map((label, index) => ({ label, tone: index === 3 ? "red" as const : "" as const, wide: false }));
    admission.steps = [
      { number: "01", title: "NEET UG", description: "Register for NEET UG, take the exam and check your score, rank and category cut-off." },
      { number: "02", title: "Counselling", description: "Register with the Medical Counselling Committee (MCC) for All India Quota, central and deemed university seats, and with your state authority for state quota seats." },
      { number: "03", title: "Start MBBS Program", description: "Report to the allotted college with your original documents, pay the fees and begin the 5.5-year course, including the one-year internship." },
      { number: "04", title: "After MBBS", description: "Register with the medical council and prepare for postgraduate entrance exams such as NEET PG." },
    ];
    faq.items = [
      { question: "What are the basic eligibility criteria for studying MBBS in India?", answer: "Students need at least 50% marks in Physics, Chemistry, and Biology in 10+2 (40% for SC/ST/OBC categories), must be at least 17 years old by December 31st of the admission year, and need a qualifying NEET UG score." },
      { question: "Is NEET required for MBBS in India?", answer: "Yes, qualifying NEET UG is mandatory for admission to every MBBS course in India." },
      { question: "How long is the MBBS course in India?", answer: "5.5 years: 4.5 years of academic study and a compulsory one-year internship." },
    ];
  }
  return { content, seo: {
    title: `MBBS in ${name} 2026-27 | Eligibility, Documents & Admission`,
    description: `Explore MBBS in ${name} for Indian students. Check university options, eligibility criteria, admission process and required documents.`,
    keywords: `MBBS in ${name}, MBBS abroad`,
  } };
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
 * built-in page shares the general wording as its own text, so only Russia's values count there. A starter page's wording
 * is that country's own as well.
 */
export function findSamples(content: CountryPageContent, countryName: string): CountrySample[] {
  if (/\brussia\b/i.test(countryName)) return [];
  const bySection = new Map(COUNTRY_PAGE_SECTIONS.map(({ key }) => [key, texts(content[key])]));
  const ownText = /\bkyrgyzstan\b/i.test(countryName);
  const starter = countryStarterPage(countryName)?.content;
  return SAMPLES.filter((sample) => !(ownText && sample.kind === "text") && bySection.get(sample.section)!.some(sample.matches)
    && !(starter && texts(starter[sample.section]).some(sample.matches)));
}

/** What still has to be replaced or marked as checked before publishing. Hidden components are not checked. */
export function sampleIssues(content: CountryPageContent, countryName: string, checked: readonly string[] = []): string[] {
  const open = findSamples(content, countryName).filter((sample) => content[sample.section].visible && !checked.includes(sample.id));
  return COUNTRY_PAGE_SECTIONS.flatMap(({ key, name }) => {
    const labels = open.filter((sample) => sample.section === key).map((sample) => `“${sample.label}”`);
    return labels.length ? [`${name}: replace the sample content, or mark it as correct for ${countryName} (${labels.join(", ")}).`] : [];
  });
}
