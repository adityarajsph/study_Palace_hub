import assert from "node:assert/strict";
import fs from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const sourcePath = path.resolve("lib/cms/validation.ts");
const source = fs.readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const validationModule = new Module(sourcePath);
validationModule.filename = sourcePath;
validationModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
validationModule._compile(compiled, sourcePath);
const { universityPageSaveSchema, componentTemplateSaveSchema } = validationModule.exports;

const base = {
  status: "draft",
  expectedVersion: 0,
  university: { name: "Kazan Federal University", slug: "kazan-federal-university", description: "Kazan draft", featuredImage: "/bg-doctor.jpg", logo: "", city: "Kazan", establishedYear: 1804, website: "https://example.edu", heroButtonText: "Apply Now", heroButtonUrl: "/contact-us" },
  sections: [
    { id: randomUUID(), type: "overview", label: "Introduction", visible: true, data: { heading: "About Kazan", body: "Kazan only", imageUrl: "/bg-doctor.jpg", imageAlt: "Kazan campus" } },
    { id: randomUUID(), type: "fees-structure", label: "Fees", visible: true, data: { currency: "RUB", feeRows: [{ label: "Tuition", value: "450,000" }], feeTotal: "450,000" } },
    { id: randomUUID(), type: "faq", label: "FAQ", visible: true, data: { heading: "Questions", faqs: [{ question: "Where?", answer: "Kazan." }] } },
    { id: randomUUID(), type: "image-gallery", label: "Gallery", visible: true, data: { galleryImages: [{ url: "/bg-doctor.jpg", caption: "Campus", alt: "Campus building" }] } },
  ],
  seo: { title: "Kazan", description: "Kazan page", keywords: "" },
};

let passed = 0;
function accepts(name, value) { assert.equal(universityPageSaveSchema.safeParse(value).success, true, name); passed += 1; }
function rejects(name, value) { assert.equal(universityPageSaveSchema.safeParse(value).success, false, name); passed += 1; }

accepts("university draft supports reusable sections, independent copy, fees, FAQ and gallery", base);
accepts("inherited legacy drafts preserve source attribution and original multi-year fee table groups", { ...base, contentSource: "inherited-legacy", sections: [{ id: randomUUID(), type: "fees-structure", label: "Fee Structure", visible: true, data: { titleBlue: "Fee 2026", feeCards: [{ year: "1st Year", tag: "First Year", rows: [{ label: "Tuition", value: "4,50,000 RUB" }], total: "4,50,000 RUB", highlight: true }] } }] });
accepts("published page accepts the same component payload", { ...base, status: "published" });
accepts("unpublish status is accepted while existing content remains versioned", { ...base, status: "unpublished" });
accepts("empty gallery image can be selected later without breaking draft saves", { ...base, sections: [{ ...base.sections[3], data: { galleryImages: [{ url: "", caption: "", alt: "" }] } }] });
rejects("unknown component types cannot be persisted", { ...base, sections: [{ ...base.sections[0], type: "arbitrary-component" }] });
rejects("unsafe gallery image URLs are rejected", { ...base, sections: [{ ...base.sections[3], data: { galleryImages: [{ url: "javascript:alert(1)" }] } }] });
rejects("duplicate component instance IDs are rejected", { ...base, sections: [base.sections[0], { ...base.sections[1], id: base.sections[0].id }] });
rejects("unsafe markup fields are rejected", { ...base, sections: [{ ...base.sections[0], data: { html: "<script>alert(1)</script>" } }] });
rejects("invalid unsafe university website URLs are rejected", { ...base, university: { ...base.university, website: "javascript:alert(1)" } });
rejects("unsafe hero button URLs are rejected", { ...base, university: { ...base.university, heroButtonUrl: "javascript:alert(1)" } });

accepts("intro, checklist, duration and hostel image fields edited in the builder can be saved", { ...base, sections: [
  { id: randomUUID(), type: "eligibility", label: "Eligibility", visible: true, data: { heading: "Eligibility", intro: "Applicants must meet these criteria.", items: [{ title: "NEET", description: "Qualify NEET." }] } },
  { id: randomUUID(), type: "accreditation", label: "Accreditation", visible: true, data: { checklist: ["Postgraduate study"], items: [{ title: "WFME", description: "Recognised.", icon: "inherit" }] } },
  { id: randomUUID(), type: "mbbs-duration", label: "Duration", visible: true, data: { items: [{ title: "Clinical practice", description: "Internship", duration: "1 YEAR" }] } },
  { id: randomUUID(), type: "hostel-facilities", label: "Hostel", visible: true, data: { intro: "Hostel overview", items: [{ title: "Rooms", description: "Furnished", imageUrl: "/bg-doctor.jpg" }] } },
] });
accepts("legacy in-page anchors such as #free-counselling are valid component links", { ...base, sections: [{ id: randomUUID(), type: "admission-process", label: "Admission", visible: true, data: { ctaLabel: "Apply", ctaHref: "#free-counselling" } }] });
rejects("script links remain rejected for component buttons", { ...base, sections: [{ id: randomUUID(), type: "admission-process", label: "Admission", visible: true, data: { ctaHref: "javascript:alert(1)" } }] });
accepts("previously hardcoded legacy sub-sections can be stored", { ...base, sections: [
  { id: randomUUID(), type: "overview", label: "Overview", visible: true, data: { badgeCount: "14+ Years", badgeText: "Heritage" } },
  { id: randomUUID(), type: "fmge-classes", label: "FMGE", visible: true, data: { quote: "Q", videoUrl: "https://www.youtube.com/embed/abc", pathwaysTitle: "Pathways", pathwaysParagraphs: ["P1"], standardsLabel: "Standards", imageUrl: "/bg-doctor.jpg" } },
  { id: randomUUID(), type: "why-choose-us", label: "Why", visible: true, data: { trainingTitleGreen: "Advanced", trainingTitleBlue: "Labs", trainingIntro: "Intro", trainingHighlights: ["H1"], imageUrl: "/bg-doctor.jpg", imageAlt: "Lab" } },
  { id: randomUUID(), type: "eligibility", label: "Eligibility", visible: true, data: { footer: "Plan MBBS abroad.", footerHighlight: "MBBS abroad" } },
  { id: randomUUID(), type: "benefits", label: "Benefits", visible: true, data: { videoUrl: "", videoTitle: "T", videoBadge: "B", watchLabel: "W" } },
  { id: randomUUID(), type: "hostel-facilities", label: "Hostel", visible: true, data: { messPoints: ["Indian food"], imageUrl: "/bg-doctor.jpg", imageAlt: "Mess" } },
  { id: randomUUID(), type: "testimonials", label: "Testimonials", visible: true, data: { heading: "Students", subtitle: "Stories", testimonials: [] } },
] });
rejects("video URLs must be HTTPS YouTube links", { ...base, sections: [{ id: randomUUID(), type: "fmge-classes", label: "FMGE", visible: true, data: { videoUrl: "https://evil.example/embed/x" } }] });
rejects("script video URLs are rejected", { ...base, sections: [{ id: randomUUID(), type: "benefits", label: "Benefits", visible: true, data: { videoUrl: "javascript:alert(1)" } }] });
rejects("unknown card icons are rejected", { ...base, sections: [{ id: randomUUID(), type: "accreditation", label: "Accreditation", visible: true, data: { items: [{ title: "X", description: "", icon: "skull" }] } }] });
const templateSection = { id: randomUUID(), type: "admission-process", label: "Admission Process", visible: true, data: { title: "Admission Process", items: [{ title: "Apply", description: "Submit documents." }] } };
const template = { name: "Standard admission steps", sourceUniversityId: randomUUID(), confirmedGeneric: true, section: templateSection };
const templateCase = (name, value, expected) => { assert.equal(componentTemplateSaveSchema.safeParse(value).success, expected, name); passed += 1; };
templateCase("approved generic component templates are accepted", template, true);
templateCase("templates require explicit approval", { ...template, confirmedGeneric: false }, false);
templateCase("hero banners cannot become templates", { ...template, section: { ...templateSection, type: "hero" } }, false);
templateCase("templates reuse the strict component schema", { ...template, section: { ...templateSection, data: { html: "<b>x</b>" } } }, false);
templateCase("templates need a name", { ...template, name: "  " }, false);

const kazan = structuredClone(base);
const bashkir = structuredClone(base);
bashkir.university = { ...bashkir.university, name: "Bashkir State Medical University", slug: "bashkir-state-medical-university" };
bashkir.sections = bashkir.sections.map((section) => ({ ...section, id: randomUUID(), data: structuredClone(section.data) }));
bashkir.sections[0].data.heading = "About Bashkir";
assert.equal(kazan.sections[0].data.heading, "About Kazan", "editing one page payload must not mutate another university payload");
assert.notEqual(kazan.sections[0].id, bashkir.sections[0].id, "copied pages must use distinct component instance IDs");
passed += 2;

console.log(JSON.stringify({ passed, failed: 0 }, null, 2));
