import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import ts from "typescript";
import postgres from "postgres";
import { collisionMessage, planLegacyPost, postgresExecutor } from "./lib/legacy-post-root-slug.mjs";
// Root-slug ownership rules shared with the CMS (needs the tsx + image-stub loaders: see package.json db:seed:legacy-posts).
const registry = await import("../lib/cms/root-slugs/registry.ts");
const legacyCatalog = JSON.parse(fs.readFileSync(path.resolve("lib/cms/legacy-catalog.json"), "utf8"));

const sourcePath = path.resolve("lib/constants.tsx");
const source = fs.readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
} }).outputText;
const contentModule = new Module(sourcePath);
contentModule.filename = sourcePath;
contentModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
contentModule._compile(compiled, sourcePath);
const { COUNTRY_CONTENT } = contentModule.exports;

const toText = (value) => {
  if (value == null || typeof value === "boolean") return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join("\n");
  if (typeof value === "object" && value.props) {
    if (value.type === "br") return "\n";
    return toText(value.props.children);
  }
  return "";
};
const contentField = (heading, { body = "", items = [] } = {}) => ({ heading, ...(body ? { body } : {}), ...(items.length ? { items } : {}) });
const section = (type, name, heading, data) => ({ type, name, heading, visible: true, content: contentField(heading, data) });
const legacyPosts = [
  { countrySlug: "mbbs-in-russia", slug: "mbbs-in-russia", universityNames: legacyCatalog.universitiesByCountry["mbbs-in-russia"].slice(0, 5) },
  { countrySlug: "mbbs-in-kyrgyzstan", slug: "mbbs-in-kyrgyzstan", universityNames: legacyCatalog.universitiesByCountry["mbbs-in-kyrgyzstan"] },
];

function buildSections(sourceCopy) {
  const sections = [];
  const introParagraphs = (sourceCopy.introParagraphs ?? []).map(toText).filter(Boolean);
  sections.push(section("introduction", "Introduction", sourceCopy.introHeading ?? sourceCopy.heroTitle, {
    body: sourceCopy.intro ?? "", items: introParagraphs,
  }));
  sections.push(section("why-country", "Why study here", sourceCopy.whyHeading, {
    body: [sourceCopy.whyAdditionalLabel, toText(sourceCopy.whyOutro)].filter(Boolean).join("\n\n"),
    items: [...(sourceCopy.whyPoints ?? []), ...(sourceCopy.whyBenefits ?? []), ...(sourceCopy.whyExams ?? [])],
  }));
  const eligibilityItems = [
    ...(sourceCopy.eligibility ?? []),
    ...(sourceCopy.eligibilityCards ?? []).map((card) => [card.title, toText(card.description)].filter(Boolean).join(" — ")),
  ];
  sections.push(section("eligibility", "Eligibility Criteria", sourceCopy.eligibilityHeading ?? "Eligibility", { items: eligibilityItems }));
  if (sourceCopy.durations) {
    const durationBody = [
      sourceCopy.durations.university ? `University: ${sourceCopy.durations.university}` : "",
      sourceCopy.durations.totalYears ? `Total duration: ${sourceCopy.durations.totalYears} years` : "",
    ].filter(Boolean).join("\n");
    const durationItems = (sourceCopy.durations.stages ?? []).map((stage) => [stage.title, stage.badge, stage.description].filter(Boolean).join(" — "));
    sections.push(section("text", "Course duration", "Course duration", { body: durationBody, items: durationItems }));
  }
  const processItems = (sourceCopy.admissionSteps ?? []).map((step) => typeof step === "string" ? step : [step.title, toText(step.description)].filter(Boolean).join(" — "));
  sections.push(section("admission-process", "Admission Process", sourceCopy.admissionHeading, { items: processItems }));
  const documentItems = sourceCopy.documents?.items ?? [];
  if (documentItems.length) sections.push(section("text", "Required Documents", sourceCopy.documents.heading, {
    body: sourceCopy.documents.intro ?? "",
    items: documentItems.map((item) => [item.label, toText(item.description)].filter(Boolean).join(" — ")),
  }));
  const aboutParagraphs = (sourceCopy.about?.paragraphs ?? []).map(toText).filter(Boolean);
  const facts = (sourceCopy.about?.facts ?? []).map((fact) => [fact.label, fact.value].filter(Boolean).join(": "));
  if (aboutParagraphs.length || facts.length) sections.push(section("text", "About the Country", sourceCopy.about?.heading, { body: [sourceCopy.about?.subtitle, ...aboutParagraphs].filter(Boolean).join("\n\n"), items: facts }));
  return sections;
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");
const sql = postgres(connectionString, { max: 1 });
try {
  const result = await sql.begin(async (tx) => {
    let inserted = 0;
    let repaired = 0;
    let skipped = 0;
    const collisions = [];
    for (const descriptor of legacyPosts) {
      const country = descriptor.countrySlug;
      const sourceCopy = COUNTRY_CONTENT[country.replace("mbbs-in-", "")];
      if (!sourceCopy) throw new Error(`No built-in source content for ${country}`);
      const [countryRow] = await tx`select id, name, featured_image from public.countries where slug=${country} limit 1`;
      if (!countryRow) throw new Error(`Country is missing: ${country}`);
      const [existing] = await tx`select id,created_at,updated_at,created_by,updated_by from public.cms_pages where slug=${descriptor.slug} limit 1`;
      // Same ownership rule as the CMS: never insert (or repair) a post whose root slug another record owns.
      const plan = await planLegacyPost(registry, postgresExecutor(tx), descriptor.slug, existing?.id ?? null);
      if (plan.action === "skip") {
        console.warn(collisionMessage(descriptor.slug, existing?.id ?? null, plan.reason));
        collisions.push({ slug: descriptor.slug, existingPostId: existing?.id ?? null, reason: plan.reason });
        skipped += 1;
        continue;
      }
      const matchedUniversities = descriptor.universityNames.length
        ? await tx`select id,name from public.universities where country_id=${countryRow.id} and name=any(${descriptor.universityNames})`
        : [];
      if (matchedUniversities.length !== descriptor.universityNames.length) {
        const found = new Set(matchedUniversities.map((row) => row.name));
        throw new Error(`Some source university records are missing or not assigned to ${country}: ${descriptor.universityNames.filter((name) => !found.has(name)).join(", ")}`);
      }
      const universitiesByName = new Map(matchedUniversities.map((row) => [row.name, row]));
      const universityRows = descriptor.universityNames.map((name) => universitiesByName.get(name));
      const sections = buildSections(sourceCopy);
      const snapshot = { importedFrom: "lib/constants.tsx", sourceCountrySlug: country, title: sourceCopy.heroTitle, description: sourceCopy.heroSubtitle, universityNames: descriptor.universityNames, sections };
      if (existing) {
        const versions = await tx`select version_number,snapshot from public.cms_page_versions where page_id=${existing.id} order by version_number desc`;
        const isUntouchedImport = versions.length === 1 && versions[0].version_number === 1 &&
          versions[0].snapshot?.importedFrom === "lib/constants.tsx" &&
          existing.created_by === null && existing.updated_by === null &&
          existing.created_at.getTime() === existing.updated_at.getTime();
        if (!isUntouchedImport) { skipped += 1; continue; }

        let changed = false;
        const desiredStoredSections = [
          { section_type: "main-content", section_name: "Main content", content: { body: "" }, sort_order: -1 },
          ...sections.map((item, index) => ({ section_type: item.type, section_name: item.name, content: item.content, sort_order: index })),
        ];
        const currentSections = new Map((await tx`select id,section_type,section_name,content,sort_order,is_visible from public.cms_sections where page_id=${existing.id}`).map((row) => [row.section_name, row]));
        for (const item of desiredStoredSections) {
          const current = currentSections.get(item.section_name);
          if (!current) {
            await tx`insert into public.cms_sections (page_id,section_type,section_name,content,sort_order,is_visible)
              values (${existing.id},${item.section_type},${item.section_name},${tx.json(item.content)},${item.sort_order},true)`;
            changed = true;
            continue;
          }
          if (current.section_type !== item.section_type || current.sort_order !== item.sort_order || !current.is_visible || JSON.stringify(current.content) !== JSON.stringify(item.content)) {
            await tx`update public.cms_sections set section_type=${item.section_type},content=${tx.json(item.content)},sort_order=${item.sort_order},is_visible=true,updated_at=now() where id=${current.id}`;
            changed = true;
          }
        }
        const currentLinks = new Map((await tx`select university_id,sort_order from public.cms_page_universities where page_id=${existing.id}`).map((row) => [row.university_id, row.sort_order]));
        for (const [order, university] of universityRows.entries()) {
          const currentOrder = currentLinks.get(university.id);
          if (currentOrder === undefined) {
            await tx`insert into public.cms_page_universities (page_id,university_id,sort_order) values (${existing.id},${university.id},${order})`;
            changed = true;
          } else if (currentOrder !== order) {
            await tx`update public.cms_page_universities set sort_order=${order} where page_id=${existing.id} and university_id=${university.id}`;
            changed = true;
          }
        }
        if (changed) {
          const [lastVersion] = await tx`select coalesce(max(version_number),0)::int as value from public.cms_page_versions where page_id=${existing.id}`;
          await tx`insert into public.cms_page_versions (page_id,version_number,snapshot) values (${existing.id},${lastVersion.value+1},${tx.json(snapshot)})`;
          await tx`insert into public.cms_audit_logs (action,entity_type,entity_id,new_values) values ('post.legacy-import.repaired','cms_post',${existing.id},${tx.json({sectionNames:sections.map((item)=>item.name),universityNames:universityRows.map((row)=>row.name)})})`;
          await tx`update public.cms_pages set updated_at=now() where id=${existing.id}`;
          repaired += 1;
        } else skipped += 1;
        continue;
      }
      const [page] = await tx`
        insert into public.cms_pages (title,slug,description,featured_image,status,country_id,content_type,published_at)
        values (${sourceCopy.heroTitle},${descriptor.slug},${sourceCopy.heroSubtitle},'/bg-doctor.jpg','published',${countryRow.id},'post',null)
        returning id
      `;
      const storedSections = [{ section_type: "main-content", section_name: "Main content", content: { body: "" }, sort_order: -1 }, ...sections.map((item, index) => ({ section_type: item.type, section_name: item.name, content: item.content, sort_order: index }))];
      for (const item of storedSections) {
        await tx`insert into public.cms_sections (page_id,section_type,section_name,content,sort_order,is_visible)
          values (${page.id},${item.section_type},${item.section_name},${tx.json(item.content)},${item.sort_order},true)`;
      }
      for (const [order, university] of universityRows.entries()) {
        await tx`insert into public.cms_page_universities (page_id,university_id,sort_order) values (${page.id},${university.id},${order})`;
      }
      await tx`insert into public.cms_seo (page_id,meta_title,meta_description) values (${page.id},${sourceCopy.metaTitle ?? null},${sourceCopy.metaDescription ?? null})`;
      await tx`insert into public.cms_page_versions (page_id,version_number,snapshot) values (${page.id},1,${tx.json(snapshot)})`;
      inserted += 1;
    }
    return { inserted, repaired, skipped, expected: legacyPosts.length, collisions };
  });
  console.log(JSON.stringify(result, null, 2));
  console.log("Only source-backed Russia/Kyrgyzstan copy was imported; generic FAQ copy and unprovided SEO fields were left empty. Existing records are repaired only while they remain untouched imports, and university references point to existing database records.");
} finally {
  await sql.end();
  // The registry's legacy-Blog lookup opens the app's lazy pool (drizzle/index.ts); close it so the process exits.
  await globalThis.__spDb?.$client?.end();
}
