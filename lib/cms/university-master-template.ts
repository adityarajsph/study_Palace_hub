/**
 * Master template for NEW universities: the 16 standard components pre-filled with the content the original
 * designs ship for Samara State Medical University (each component's DEFAULT_CONTENT), as plain JSON.
 *
 * It is a fixed copy on purpose. It never reads or writes the Samara record, so editing Samara cannot change
 * future universities and creating a university cannot change Samara. `createMasterTemplateSections` returns a
 * deep copy with fresh section ids, so universities never share an id or an object.
 *
 *  - `{name}` / `{country}` are filled in once, when the university is created.
 *  - Left out: the sample testimonials (lorem ipsum) and the FMGE video (a placeholder). Samara's city, its
 *    abbreviation and the Russia-only steps use neutral wording (the same rules as SAMPLE_CONTENT_RULES).
 *  - The remaining facts (fees, faculties, accreditation, founding year, ...) are Samara's. They are copied so the
 *    administrator can edit them, and `masterTemplateFlags` lists every one that is still unedited: the editor
 *    shows them and the server refuses to publish until an administrator confirms them.
 *
 * Pure module (no database, no React): used by the create route, the page save route, the builder and tests.
 */
import type { ContentFlag } from "@/lib/cms/content-accuracy";

/** `contentSource` of a page that started from this template (cms_page_versions.snapshot). Set by the server only. */
export const MASTER_TEMPLATE_SOURCE = "master-template" as const;

type TemplateSection = { type: string; label: string; data: Record<string, unknown> };
type SectionLike = { id: string; label?: string; type?: string; visible?: boolean; data: Record<string, unknown> };

const laterYear = (year: string) => ({
  year,
  rows: [
    { label: "Tuition Fee", value: "4,50,000 RUB" },
    { label: "Accommodation", value: "—" },
    { label: "Medical & Visa", value: "PCC Only" },
    { label: "Admin Charges", value: "N/A" },
  ],
  total: "4,50,000 RUB",
});

export const UNIVERSITY_MASTER_TEMPLATE: readonly TemplateSection[] = [
  {
    type: "hero", label: "Hero", data: {
      // No image: the hero falls back to the university's own featured image.
      title: "{name}",
      subtitle: "Enroll at {name} with expert guidance, ensuring a smooth application process.",
      rating: "4.0", ratingLabel: "Rating: 4.0 out of 5 stars",
      languages: "English, Russian, Tatar, Bashkir, and Ukrainian", currency: "Russian Ruble",
      buttonText: "Apply Now", buttonUrl: "/contact-us",
    },
  },
  {
    type: "overview", label: "University Overview", data: {
      sectionLabel: "University overview and introduction",
      titleGreen: "University Overview &", titleBlue: "Introduction",
      paragraphs: [
        "This university has become a preferred destination for international students, especially Indian students who are looking for MBBS in {country}. With modern infrastructure, experienced faculty, and globally recognized degrees, {name} offers a strong foundation for a successful medical career.",
        "One of the key reasons behind its popularity is the balance it offers between quality and affordability. Students not only receive theoretical excellence but also gain practical exposure through clinical training in well-equipped hospitals.",
        "Established in 1919, the university has a long-standing academic excellence and is highly trusted for MBBS in {country} for Indian students, offering a stable and reputed medical education system.",
      ],
      ctaHref: "/contact-us", ctaLabel: "Read More About Us",
      imageUrl: "/countries/russia/chhattisgarh.webp", imageAlt: "University campus interior",
      badgeCount: "14+ Years", badgeText: "Academic Excellence & Heritage",
    },
  },
  {
    type: "accreditation", label: "Accreditation", data: {
      sectionLabel: "Recognition and accreditation", eyebrow: "Global Standards", heading: "Recognition & Accreditation",
      paragraphs: ["{name} holds strong international recognition due to its high academic standards and globally accepted medical education system."],
      quote: "With this dual accreditation system, graduates from {name} are eligible to practice in various countries, as the acceptance of their degree is significantly improved.",
      checklistLabel: "Practicing medicine in different countries (after required licensing exam):",
      checklist: ["Pursue postgraduate medical studies abroad", "Securing better international career opportunities"],
      items: [
        { title: "WFME Accredited", description: "Accredited by the World Federation of Medical Education (WFME), meeting international standards comparable to global medical schools.", icon: "badge-check" },
        { title: "IAAR/NAAR Recognized", description: "Ensuring medical degrees are aligned with European education standards, improving degree acceptance worldwide.", icon: "building" },
      ],
      highlightTitle: "Global Career Pathway (USA & Canada)",
      highlightText: "Accreditation also emphasizes the importance of qualifying your qualifications recognized in various countries. Furthermore, the WFME accreditation qualifies graduates to pursue the Educational Commission for Foreign Medical Graduates (ECFMG) certification, which is a prerequisite for medical careers in the USA and Canada. Graduates can also potentially apply for United States Medical Licensing Examination (USMLE), which is a crucial step for medical licensure in the USA.",
    },
  },
  {
    type: "fmge-classes", label: "FMGE Classes", data: {
      sectionLabel: "FMGE Classes", title: "FMGE Classes at {name}",
      intro: "FMGE Classes at {name} help Indian students pursuing MBBS in {country} prepare effectively for the FMGE exam.",
      items: [
        { title: "FMGE focused syllabus", description: "" },
        { title: "Weekly & Monthly mock tests", description: "" },
        { title: "Revision & exam strategy", description: "" },
      ],
      quote: "Structured guidance for better FMGE results.",
      videoUrl: "", imageUrl: "/bg-doctor.jpg",
      videoTitle: "FMGE Classes at {name}", videoCaption: "FMGE Classes at {name}",
      pathwaysTitle: "Global Career Pathways",
      pathwaysParagraphs: [
        "Furthermore, the WFME accreditation qualifies graduates to pursue the Educational Commission for Foreign Medical Graduates (ECFMG) certification, which is a prerequisite for medical careers in the USA and Canada. Accreditation also emphasizes the importance of qualifying your qualifications recognized in various countries.",
        "Graduates can also potentially apply for United States Medical Licensing Examination USMLE, which is a crucial step for medical license in the USA.",
      ],
      standardsLabel: "International standards",
    },
  },
  {
    type: "why-choose-us", label: "Why Choose Us", data: {
      sectionLabel: "Why choose this university", titleGreen: "Why Choose", titleBlue: "{name}?",
      subtitle: "Choosing the right university is a crucial decision for every medical aspirant. Here are compelling reasons to study at {name}.",
      items: [
        { title: "Globally Recognized Degree", description: "Recognized by major medical bodies such as WHO and NMC, making its degree valid for practicing in India after qualifying licensing exams like FMGE/NExT." },
        { title: "Affordable MBBS Fees", description: "Compared to private medical colleges in India, the fees are much more affordable, making it an excellent option for middle-class families." },
        { title: "English Medium Curriculum", description: "The MBBS program is offered in English, which ensures that international students can easily understand and adapt to the course." },
        { title: "Advanced Infrastructure", description: "Equipped with modern laboratories, digital classrooms, and simulation-based training facilities for hands-on experience." },
        { title: "Indian Student-Friendly", description: "Significant number of Indian students, availability of Indian food, and cultural inclusivity adds to the comfort." },
        { title: "Safe Living Environment", description: "The city is considered a safe city for international students, with good public transport and a peaceful environment." },
      ],
      trainingTitleGreen: "Advanced Clinical", trainingTitleBlue: "Training & Labs",
      trainingIntro: "Strong focus on both theoretical knowledge and practical clinical training, helping students build deep medical understanding along with real-world skills. Our modern laboratories and research centers support hands-on learning and scientific research.",
      trainingHighlights: ["Modern simulation-based training", "Well-equipped medical research labs", "Extensive medical libraries"],
      imageUrl: "/home/univ-campus.jpg", imageAlt: "University clinical training laboratory",
    },
  },
  {
    type: "eligibility", label: "Eligibility", data: {
      sectionLabel: "Eligibility criteria", heading: "Eligibility Criteria",
      intro: "To secure admission in {name} for MBBS, students must fulfill the following criteria:",
      items: [
        { title: "Education", description: "The applicant must have completed 10+2 education with Physics, Chemistry, and Biology." },
        { title: "PCB marks", description: "A minimum of 50% marks in PCB subjects is required for general category students (40% for reserved categories)." },
        { title: "NEET", description: "The student must qualify for the NEET examination." },
        { title: "Age", description: "The minimum age should be 17 years at the time of admission." },
      ],
      footer: "These requirements are in line with the guidelines for Indian students planning to study MBBS abroad, ensuring eligibility for future medical licensing exams.",
      footerHighlight: "MBBS abroad",
    },
  },
  {
    type: "mbbs-duration", label: "MBBS Duration", data: {
      sectionLabel: "Duration of MBBS at {name}", titleGreen: "Duration Of MBBS At", titleBlue: "{name}",
      totalLabel: "Total Duration", totalDuration: "6", totalUnit: "Years",
      cardTitle: "Duration of MBBS at {name}, {country}",
      cardIntro: "The total duration of the MBBS course at {name} is 6 years.",
      items: [
        { title: "Theoretical + practical medical training", description: "Academic study", duration: "5 YEARS" },
        { title: "Clinical practice", description: "Compulsory internship", duration: "1 YEAR" },
      ],
    },
  },
  {
    type: "admission-process", label: "Admission Process", data: {
      sectionLabel: "University admission process", title: "{name} Admission Process",
      subtitle: "The admission process is simple and transparent, here's a step-by-step guide.",
      items: [
        { title: "Application Submission", description: "Students need to fill out the application form and submit the required documents, including academic certificates, passport copy, and NEET scorecard." },
        { title: "Admission Letter", description: "Once the documents are verified, the university issues an official admission letter." },
        { title: "Invitation Letter", description: "After confirmation, students receive an official invitation from the university, which is required for the visa process." },
        { title: "Visa Application", description: "Students apply for a student visa with the necessary documents." },
        { title: "Travel and Enrolment", description: "After receiving the visa, students travel to the university and complete their enrolment." },
      ],
      // The page's own contact page: a template page has no Free Counselling section to jump to.
      ctaLabel: "Start Your Admission Process", ctaHref: "/contact-us",
      imageUrl: "/home/univ-campus.jpg", imageAlt: "",
    },
  },
  {
    type: "documents", label: "Documents", data: {
      sectionLabel: "Documents required", titleGreen: "Documents Required For", titleBlue: "{name}",
      paragraphs: [
        "All Indian medical aspirants must ensure that they properly gather and organise the required documentation to avoid any unnecessary delays in the review process.",
        "The following documents are required to be submitted by Indian students for the MBBS program at {name}.",
      ],
      items: [
        { title: "10th certificate and Mark Sheet", description: "" },
        { title: "Scan copy of 12th certificate and Mark Sheet", description: "" },
        { title: "Passport-size photos", description: "" },
        { title: "NEET Result / Admit Card", description: "" },
        { title: "Official invitation letter from the university", description: "" },
        { title: "Issue of all documents by the Ministry of Foreign Affairs, New Delhi", description: "" },
        { title: "Medical report with HIV test result required at the time of Visa stamping", description: "" },
        { title: "Xerox copy of Passport (First & Last pages)", description: "" },
      ],
      imageUrl: "/bg-doctor.jpg", imageAlt: "Doctor in a white coat putting on surgical gloves",
    },
  },
  {
    type: "benefits", label: "Benefits", data: {
      sectionLabel: "Benefits of studying at this university", eyebrow: "Why {name}",
      titleGreen: "Benefits of Studying MBBS in", titleBlue: "{name}, {country}",
      items: [
        { title: "Globally Recognized Degree", description: "Accredited by WHO, MCI/NMC, and UNESCO, allowing graduates to practice medicine globally after clearing the screening tests." },
        { title: "Advanced Research Facilities", description: "Home to some of {country}'s most specialized medical research centers, including their own specialized university hospitals." },
        { title: "English Medium Education", description: "A dedicated faculty for international students providing 100% English-medium instruction for the entire duration of the course." },
        { title: "Affordable Tuition & Living", description: "High-quality education at a fraction of the cost compared to private medical colleges in India or the West." },
      ],
      videoUrl: "", videoTitle: "FMGE Classes at {name}", videoBadge: "Study Palace Hub", watchLabel: "Watch on YouTube",
      imageUrl: "/home/univ-campus.jpg",
    },
  },
  {
    type: "fees-structure", label: "Fee Structure", data: {
      sectionLabel: "University fee structure", titleGreen: "{name}", titleBlue: "Fee 2026",
      feeCards: [
        {
          year: "1st Year", tag: "First Year",
          rows: [
            { label: "Tuition Fee", value: "4,50,000 RUB" },
            { label: "Accommodation", value: "22,000 RUB" },
            { label: "Medical & Visa", value: "25,000 RUB" },
            { label: "Admin Charges", value: "1400 USD" },
          ],
          total: "5,07,000 RUB + 1400 USD", highlight: true,
        },
        laterYear("2nd Year"), laterYear("3rd Year"), laterYear("4th Year"), laterYear("5th Year"), laterYear("6th Year"),
      ],
      approxLabel: "Approx. 6 years", approxTotal: "27,57,000 RUB + 1400 USD",
      messChargeNote: "Mess Charge = 1200$ for 1st Year only",
    },
  },
  {
    type: "faculty", label: "Faculty", data: {
      sectionLabel: "University faculties", title: "Faculty of {name}, {country}",
      intro: "The Faculty of {name} offers comprehensive MBBS programs with experienced faculty dedicated to student success.",
      items: [
        "General Medicine", "Institute of Pediatrics", "Institute of Pharmacy", "Institute of Dentistry",
        "The adapted physical education center", "The faculty of Sports Medicine", "Institute of Nursing Education",
        "Pre-university education", "The faculty of Clinical Psychology", "Faculty for foreign students",
      ].map((title) => ({ title, description: "" })),
    },
  },
  {
    type: "hostel-facilities", label: "Hostel & Facilities", data: {
      sectionLabel: "Hostel and mess facilities", eyebrow: "Campus Life", title: "Hostel & Mess Facilities",
      intro: "Accommodation is one of the major concerns for students going abroad. {name} ensures that students feel at home by providing comfortable and secure hostel facilities.",
      featuresHeading: "Hostel Features",
      items: [
        { title: "Fully Furnished Rooms", description: "Equipped with essential furniture including study desks, wardrobes, and comfortable bedding.", imageUrl: "/home/about-graduation.jpg", imageAlt: "Fully furnished hostel room" },
        { title: "Separate Accommodation", description: "Dedicated and secure wings for boys and girls to ensure privacy and comfort.", imageUrl: "/home/blog-graduation.jpg", imageAlt: "Separate hostel accommodation corridor" },
        { title: "24/7 Security & CCTV", description: "Round-the-clock surveillance and on-site security personnel for a safe living environment.", imageUrl: "/home/univ-campus.jpg", imageAlt: "Security desk with CCTV monitors" },
        { title: "Central Heating System", description: "Advanced heating infrastructure providing consistent warmth during cold winters.", imageUrl: "/home/hero-bg.jpg", imageAlt: "Warm hostel room during winter" },
        { title: "Wi-Fi & Study Areas", description: "High-speed internet access and quiet zones designed for academic focus and research.", imageUrl: "/home/mbbs-abroad-russia.jpg", imageAlt: "Wi-Fi enabled shared study area" },
      ],
      messEyebrow: "Dining Services", messTitle: "Indian Mess Facilities",
      messIntro: "One of the biggest advantages for Indian students is the availability of Indian food. The university or nearby facilities offer Indian mess services where students can get familiar meals, reducing the struggle of adapting to a new cuisine.",
      messPoints: ["Authentic Indian Spices & Recipes", "Hygienic and Nutritious Meal Plans"],
      imageUrl: "/home/mbbs-abroad-kazakhstan.jpg", imageAlt: "Indian mess serving a variety of dishes",
      closingNote: "This combination of safe housing and food availability makes life easier for first-year students who are new to a foreign country.",
    },
  },
  {
    type: "events", label: "Events", data: {
      sectionLabel: "University event highlights",
      titleMain: "Rythm 3.0 2026 – Relive the", titleAccent: "Most Electrifying Freshers' Night",
      paragraphs: [
        "Rythm 3.0 – 2025 Freshers' Party, hosted by Study Palace Hub & others, turned into an electrifying celebration of new beginnings with an incredible crowd of 500+ Indian students. The evening was filled with energy, enthusiasm, and unforgettable moments, creating a grand welcome for the newest batch.",
        "The night sparkled with DJ beats, dance, engaging games, and spectacular stage performances. Special gratitude goes to our dedicated senior volunteers and team members who set up a perfect platform for freshers to interact, bond, and step into their academic journey with confidence, fun, and unity.",
        "Rythm 3.0 – 2026 not only brought smiles and memories but also built friendships that will last throughout the upcoming medical years. A night that truly marked the start of an exciting chapter!",
      ],
      imageUrl: "/home/partyone.webp", imageAlt: "Students celebrating at the freshers party",
      items: [],
    },
  },
  {
    // Empty on purpose: the design's sample quotes are lorem ipsum, not real students.
    type: "testimonials", label: "Testimonials", data: {
      heading: "What Our Students Say",
      subtitle: "Hear from our happy students! See how we've helped them achieve their goals and create lasting impact.",
      testimonials: [],
    },
  },
  {
    type: "faq", label: "FAQs", data: {
      heading: "Frequently Asked Questions",
      faqs: [
        { question: "What are the basic eligibility criteria for studying MBBS abroad?", answer: "Students generally need at least 50% marks in Physics, Chemistry, and Biology in 10+2 (40% for reserved categories) and a qualified NEET score." },
        { question: "Is NEET required for MBBS abroad?", answer: "Yes, qualifying NEET is mandatory for Indian students planning to study MBBS abroad if they wish to practice in India after graduation." },
        { question: "Are medical degrees from foreign universities recognized in India?", answer: "Yes, provided the university is recognized by WHO and approved by the National Medical Commission (NMC)." },
      ],
    },
  },
];

/** Deep copy of a JSON value with the placeholders filled in (one pass, so a name containing "{country}" stays literal). */
function fill(value: unknown, values: { name: string; country: string }): unknown {
  if (typeof value === "string") return value.replace(/\{(name|country)\}/g, (_, key: "name" | "country") => values[key]);
  if (Array.isArray(value)) return value.map((item) => fill(item, values));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, fill(child, values)]));
  return value;
}

/** The template for one new university: independent objects and a fresh id for every section. */
export function createMasterTemplateSections(input: { name: string; country: string }) {
  const values = { name: input.name.trim(), country: input.country.trim() };
  return UNIVERSITY_MASTER_TEMPLATE.map((section) => ({
    id: globalThis.crypto.randomUUID(), type: section.type, label: section.label, visible: true,
    data: fill(section.data, values) as Record<string, unknown>,
  }));
}

/* ---------- facts an administrator must verify ---------- */

/** Template fields that state a fact about one university. `detail` is shown in the editor and the publish dialog. */
const FACT_RULES: ReadonlyArray<{ type: string; field: RegExp; detail: string }> = [
  { type: "hero", field: /^rating(Label)?$/, detail: "Star rating from the template" },
  { type: "hero", field: /^languages$/, detail: "Languages from the template" },
  { type: "hero", field: /^currency$/, detail: "Currency from the template" },
  { type: "overview", field: /^paragraphs\[2\]$/, detail: "Founding year (1919) and reputation claim from the template" },
  { type: "overview", field: /^paragraphs\[[01]\]$/, detail: "Reputation, facilities and affordability claims from the template" },
  { type: "overview", field: /^badge(Count|Text)$/, detail: "Heritage badge from the template" },
  { type: "accreditation", field: /^(paragraphs|quote|checklist\[|items|highlightText)/, detail: "Recognition and accreditation claims from the template" },
  { type: "fmge-classes", field: /^(intro|items|pathwaysParagraphs)/, detail: "FMGE classes and WFME/ECFMG claims from the template" },
  { type: "why-choose-us", field: /^items\[\d+\]\.description$/, detail: "Recognition, fee, language, student and safety claims from the template" },
  { type: "why-choose-us", field: /^training(Intro|Highlights)/, detail: "Laboratory and training claims from the template" },
  { type: "mbbs-duration", field: /^(totalDuration|cardIntro|items\[\d+\]\.duration)$/, detail: "Course duration from the template" },
  { type: "benefits", field: /^items\[\d+\]\.description$/, detail: "Accreditation, research, language and cost claims from the template" },
  { type: "fees-structure", field: /^(feeCards\[\d+\]\.(rows\[\d+\]\.value|total)|approxTotal|messChargeNote)$/, detail: "Fee amounts from the template" },
  { type: "faculty", field: /^(intro|items\[\d+\]\.title)$/, detail: "Faculties and institutes from the template" },
  { type: "hostel-facilities", field: /^(intro|items\[\d+\]\.description|messIntro|messPoints)/, detail: "Hostel and mess claims from the template" },
  { type: "events", field: /^(titleMain|titleAccent|paragraphs)/, detail: "Event description from the template" },
];

function* textFields(value: unknown, path = ""): Generator<{ field: string; text: string }> {
  if (typeof value === "string") { if (value.trim()) yield { field: path, text: value.trim() }; return; }
  if (Array.isArray(value)) { for (const [index, item] of value.entries()) yield* textFields(item, `${path}[${index}]`); return; }
  if (value && typeof value === "object") for (const [key, child] of Object.entries(value)) yield* textFields(child, path ? `${path}.${key}` : key);
}

/** Fact texts per component type. Placeholders match any text, so a later rename of the university does not hide a fact. */
const FACT_TEXTS: ReadonlyMap<string, ReadonlyArray<{ pattern: RegExp; detail: string }>> = new Map(UNIVERSITY_MASTER_TEMPLATE.map((section) => [
  section.type,
  [...textFields(section.data)].flatMap(({ field, text }) => {
    const rule = FACT_RULES.find((item) => item.type === section.type && item.field.test(field));
    // Table fillers such as "—" and "N/A" state nothing.
    if (!rule || (section.type === "fees-structure" && !/\d/.test(text))) return [];
    const source = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{(?:name|country)\\\}/g, ".{1,200}?");
    return [{ pattern: new RegExp(`^${source}$`, "s"), detail: rule.detail }];
  }),
]));

/** Every field of a section that still holds an unedited template fact. */
function factFields(section: SectionLike) {
  const facts = FACT_TEXTS.get(section.type ?? "") ?? [];
  if (!facts.length) return [];
  return [...textFields(section.data)].flatMap(({ field, text }) => {
    const fact = facts.find((item) => item.pattern.test(text));
    return fact ? [{ field, text, detail: fact.detail }] : [];
  });
}

/** Keys (`<section id>:<field>`) of every unedited template fact on the page. */
export function masterTemplateFactFields(sections: readonly SectionLike[]): Set<string> {
  return new Set(sections.flatMap((section) => factFields(section).map(({ field }) => `${section.id}:${field}`)));
}

/** Components whose design shows a play picture when no video is set. */
const VIDEO_TYPES: ReadonlySet<string> = new Set(["fmge-classes", "benefits"]);

/**
 * Template facts still unedited on a page that started from the template: one finding per component and kind of
 * fact. Editing the text removes the finding. Hidden components are included, because they can be shown later.
 */
export function masterTemplateFlags(sections: readonly SectionLike[]): ContentFlag[] {
  const flags: ContentFlag[] = [];
  for (const section of sections) {
    const base = { sectionId: section.id, sectionLabel: section.label ?? section.id, reason: "sample-fact" as const };
    const seen = new Set<string>();
    for (const { field, text, detail } of factFields(section)) {
      if (seen.has(detail)) continue;
      seen.add(detail);
      flags.push({ ...base, field, excerpt: text.slice(0, 140), detail: `${detail}: replace it or confirm it is true for this university` });
    }
    if (VIDEO_TYPES.has(section.type ?? "") && !String(section.data.videoUrl ?? "").trim()) {
      flags.push({ ...base, field: "videoUrl", excerpt: String(section.data.videoTitle ?? ""), detail: "No video added: visitors would see a play picture that does not play" });
    }
  }
  return flags;
}
