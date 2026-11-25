import { mkdir, readFile, writeFile } from "node:fs/promises";
import postgres from "postgres";

// Read-only inventory and import dry-run. It deliberately never writes CMS data.
const root = new URL("../", import.meta.url);
const constants = await readFile(new URL("lib/constants.tsx", root), "utf8");
const block = constants.match(/export const UNIVERSITY_CONTENT[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
const keyedSlugs = [...(block?.[1] ?? "").matchAll(/^\s*"([a-z0-9-]+)":\s*\{/gm)].map((match) => match[1]);
const sourceFiles = [
  ["Hero", "components/countries/mbbs-russia/RussiaBanner.tsx", "Hero renderer + UNIVERSITY_CONTENT metadata"],
  ["Overview", "components/universities/overview.tsx", "DEFAULT_CONTENT (shared route fallback)"],
  ["Accreditation", "components/universities/accreditation.tsx", "DEFAULT_CONTENT (shared route fallback)"],
  ["FMGE Classes", "components/universities/fmgeClasses.tsx", "DEFAULT_CONTENT (shared route fallback)"],
  ["Why Choose Us", "components/universities/whyChooseUs.tsx", "DEFAULT_CONTENT (shared route fallback)"],
  ["Eligibility", "components/universities/eligibility.tsx", "DEFAULT_CONTENT (shared route fallback)"],
  ["MBBS Duration", "components/universities/duration.tsx", "DEFAULT_CONTENT (shared route fallback)"],
  ["Admission Process", "components/universities/admissionProcess.tsx", "DEFAULT_CONTENT (shared route fallback)"],
  ["Documents", "components/universities/documents.tsx", "DEFAULT_CONTENT (shared route fallback)"],
  ["Benefits", "components/universities/benefits.tsx", "DEFAULT_CONTENT (shared route fallback)"],
  ["Fee Structure", "components/universities/feesStructure.tsx", "DEFAULT_CONTENT (shared route fallback)"],
  ["Faculty", "components/universities/faculty.tsx", "DEFAULT_CONTENT (shared route fallback)"],
  ["Hostel & Facilities", "components/universities/hostelFacilities.tsx", "DEFAULT_CONTENT (shared route fallback)"],
  ["Events", "components/universities/events.tsx", "DEFAULT_CONTENT (shared route fallback)"],
  ["Testimonials", "components/universities/studentTestimonials.tsx", "Hardcoded carousel sample; excluded from import"],
  ["FAQs", "components/ui/Faq.tsx", "Shared FAQ component; no university-keyed source"],
];
const db = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
try {
  const universities = await db`select u.id,u.name,u.slug,u.country_id,c.name country_name,c.slug country_slug,cp.id page_id,cp.status page_status,(select count(*)::int from cms_sections s where s.page_id=cp.id) section_count,(select count(*)::int from cms_page_versions v where v.page_id=cp.id) version_count from universities u join countries c on c.id=u.country_id left join cms_pages cp on cp.university_id=u.id and cp.content_type='page' order by c.name,u.name`;
  const keyed = new Set(keyedSlugs);
  const contents = universities.map((row) => ({ ...row,
    sourceClass: keyed.has(row.slug) ? "Verified university-keyed metadata exists; section defaults still require review" : "No university-keyed content; shared defaults are not imported",
    action: row.page_id ? (keyed.has(row.slug) ? "Existing page found; safe importer skips it without overwriting" : "Preserve existing page; no verified source import") : "No page row; do not create/import until an approved source map exists",
  }));
  const lines = [
    "# University source inventory and import dry-run",
    "",
    "Generated read-only from PostgreSQL and checked-in route/component sources. This report did not modify universities, CMS pages, sections or versions.",
    "",
    `Catalog: ${universities.length} universities across ${new Set(universities.map((row) => row.country_id)).size} countries. Slug-keyed university-specific source entries: ${keyedSlugs.length} (${keyedSlugs.join(", ") || "none"}).`,
    "",
    "## University route inventory",
    "",
    "- `app/(site)/universities/[slug]/page.tsx` is the legacy slug route. It redirects to the canonical CMS route only when a published University CMS page exists; otherwise it renders `PublicUniversityPage` from shared defaults plus any university-keyed `UNIVERSITY_CONTENT` entry.",
    "- `app/(site)/mbbs-abroad/[slug]/[universitySlug]/page.tsx` is the canonical country/university route. It renders the shared `UnivLayoutPreview` only from a published University CMS page; an existing private CMS page returns not found.",
    "- Per-record candidate paths are shown below. A candidate URL is not evidence that a legacy shared fallback is university-specific.",
    "",
    "## University-specific keyed content",
    "",
    keyedSlugs.length ? `- ${keyedSlugs.join("\n- ")}` : "- None",
    "",
    "Only `samara-state-medical-university` has a university-keyed literal in `lib/constants.tsx`. It contains metadata fields: name, country, hero title/subtitle, rating, languages, currency, established year, tuition fee, duration, medium, recognition and SEO title/description. The explicitly mapped, supported subset is in Samara's draft snapshot; see `work/samara-draft-import-dry-run.json`. This source inventory itself is read-only.",
    "",
    "## Source-to-component map",
    "",
    "| Builder component | Source | Classification |",
    "| --- | --- | --- |",
    ...sourceFiles.map(([name, file, classification]) => `| ${name} | \`${file}\` | ${classification} |`),
    "",
    "## Dry-run university records",
    "",
    "| University ID | University | Country ID | Slug | Source route(s) | Source classification | CMS page | Sections | Versions | Dry-run action |",
    "| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |",
    ...contents.map((row) => `| ${row.id} | ${row.name} | ${row.country_id} | ${row.slug} | \`/universities/${row.slug}\`; \`/mbbs-abroad/${row.country_slug}/${row.slug}\` | ${keyed.has(row.slug) ? "Samara keyed subset imported to draft; other fields excluded" : "No keyed source; shared defaults only"} | ${row.page_id ? `${row.page_status} ${row.page_id}` : "none"} | ${row.section_count ?? 0} | ${row.version_count ?? 0} | ${row.action} |`),
    "",
    "## Classification and exclusions",
    "",
    "- Verified university-specific source: the Samara literal metadata above. Supported fields were imported only into Samara's new draft snapshot. Existing drafts/pages are skipped on reruns.",
    "- Generic reusable design: JSX, layout, typography, component structure, and allowlisted rendering. Reusable design is not university-specific data.",
    "- Ambiguous: section `DEFAULT_CONTENT` exported from the university components. The legacy route applies those same defaults to any slug via `getOptions(name)`, while `withUniversityName` replaces some names. These defaults include Samara/Russia claims, sample images, fees, faculty, and event copy; route rendering alone does not verify ownership. Excluded for every slug pending source review.",
    "- Excluded sample data: hardcoded student testimonial carousel entries and shared FAQ component content. They are not keyed to a verified university source.",
    "- Missing: component-specific source fields for universities without keyed content. Keep their CMS template data empty; no facts, tables, links, images, accreditation, faculty, events, fees or FAQs are inferred.",
    "- Unsupported/needs review: JSX-valued default icons, images imported as modules, shared arrays, links and nested tables inside the component defaults. The dry-run reports their source files but does not serialize them into CMS records.",
    "",
    "## Write safety",
    "",
    "No writes are made by this read-only inventory script. The separate Samara importer matched ID, slug and Russia association, used a transaction and advisory lock, created a draft only when no page existed, and skipped the existing draft unchanged on its idempotency rerun. It never publishes imported data.",
  ];
  await mkdir(new URL("work/", root), { recursive: true });
  await writeFile(new URL("work/university-source-inventory.md", root), `${lines.join("\n")}\n`);
  console.log(JSON.stringify({ universities: universities.length, countries: new Set(universities.map((row) => row.country_id)).size, keyedSlugs, output: "work/university-source-inventory.md", writesApplied: false }, null, 2));
} finally {
  await db.end();
}
