import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";
import ts from "typescript";
import { createUniversityTemplateSections } from "../lib/cms/university-template.ts";

const target = {
  id: "43ea280d-e3ac-4ac7-b1a6-5b8b5ed4a576",
  slug: "samara-state-medical-university",
  name: "Samara State Medical University",
  countryId: "256a1565-40a2-4840-95ab-0dc4a4d3d16e",
  countrySlug: "mbbs-in-russia",
};
const root = path.resolve(import.meta.dirname, "..");
const sourceText = await readFile(path.join(root, "lib/constants.tsx"), "utf8");
const sourceFile = ts.createSourceFile("constants.tsx", sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let universityMap;
function propertyName(property) {
  return ts.isIdentifier(property.name) || ts.isStringLiteral(property.name) ? property.name.text : "";
}
function readUniversityContent(node) {
  if (!ts.isVariableDeclaration(node) || !ts.isIdentifier(node.name) || node.name.text !== "UNIVERSITY_CONTENT" || !node.initializer || !ts.isObjectLiteralExpression(node.initializer)) return;
  const entry = node.initializer.properties.find((property) => ts.isPropertyAssignment(property) && propertyName(property) === target.slug);
  assert.ok(entry && ts.isPropertyAssignment(entry) && ts.isObjectLiteralExpression(entry.initializer), `Source entry ${target.slug} is required`);
  universityMap = Object.fromEntries(entry.initializer.properties
    .filter((property) => ts.isPropertyAssignment(property) && ts.isStringLiteral(property.initializer))
    .map((property) => [propertyName(property), property.initializer.text]));
}
function walk(node) { readUniversityContent(node); ts.forEachChild(node, walk); }
walk(sourceFile);
assert.ok(universityMap, `No source-backed metadata found for ${target.slug}`);
assert.equal(universityMap.name, target.name);
assert.equal(universityMap.country, "Russia");

const imported = {
  heroTitle: universityMap.heroTitle,
  heroSubtitle: universityMap.heroSubtitle,
  languages: universityMap.languages,
  currency: universityMap.currency,
  establishedYear: Number.parseInt(universityMap.established, 10),
  duration: universityMap.duration,
  seoTitle: universityMap.metaTitle,
  seoDescription: universityMap.metaDescription,
};
assert.ok(Number.isInteger(imported.establishedYear));
const durationMatch = imported.duration.match(/^(\d+)\s+Years?\b/i);
assert.ok(durationMatch, "The source duration must map to the existing Duration component fields");

const sections = createUniversityTemplateSections().map((section) => {
  if (section.type === "hero") return { ...section, data: { ...section.data, title: imported.heroTitle, subtitle: imported.heroSubtitle, languages: imported.languages, currency: imported.currency } };
  if (section.type === "mbbs-duration") return { ...section, data: { ...section.data, totalDuration: durationMatch[1], totalUnit: "Years", cardIntro: imported.duration } };
  return section;
});
assert.equal(sections.length, 16);
const seo = { title: imported.seoTitle, description: imported.seoDescription, keywords: "" };
const excluded = {
  rating: "The public University Page Builder renderer does not currently render the legacy rating field.",
  tuitionFee: "Excluded because the source inventory does not independently verify this fee; no fee row is created.",
  medium: "No matching editable/rendered field exists in the 16-component CMS template.",
  recognition: "Excluded because these are unverified accreditation/recognition claims.",
  sourceImages: "The keyed Samara metadata contains no image mapping; legacy component defaults are ambiguous.",
  facultyEventsFaqTestimonials: "No Samara-keyed values; legacy defaults and samples are shared/ambiguous.",
  nameCountry: "Used only to verify the existing catalog record; never changed.",
};

const db = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
const counts = async (sql) => (await sql`select
  (select count(*)::int from countries) countries,
  (select count(*)::int from universities) universities,
  (select count(*)::int from cms_pages) pages,
  (select count(*)::int from cms_sections) sections,
  (select count(*)::int from cms_page_versions) versions,
  (select count(*)::int from cms_media) media,
  (select count(*)::int from admin_users) admins`)[0];
const contentFingerprint = async (sql) => {
  const rows = await sql`select id,name,slug,country_id,description,featured_image,logo,city,established_year,website,tuition_fee,published,sort_order,seo_title,seo_description from universities where id<>${target.id} order by id`;
  return JSON.stringify(rows);
};

try {
  const before = await counts(db);
  const otherUniversitiesBefore = await contentFingerprint(db);
  const [university] = await db`select u.id,u.name,u.slug,u.country_id,c.name country_name,c.slug country_slug,u.description,u.featured_image,u.logo,u.city,u.established_year,u.website,u.tuition_fee,u.published,u.seo_title,u.seo_description from universities u join countries c on c.id=u.country_id where u.id=${target.id} and u.slug=${target.slug}`;
  assert.ok(university, "Samara university must match the verified ID and slug");
  assert.equal(university.name, target.name);
  assert.equal(university.country_id, target.countryId);
  assert.equal(university.country_name, "Russia");
  assert.equal(university.country_slug, target.countrySlug);
  const existingPages = await db`select id,status from cms_pages where content_type='page' and university_id=${target.id}`;
  const [admin] = await db`select id from admin_users order by created_at,id limit 1`;
  assert.ok(admin, "An existing admin account is required for CMS page authorship");
  const pageFingerprint = existingPages.length ? JSON.stringify(await db`select p.id,p.status,p.title,p.slug,p.country_id,p.featured_image,p.updated_at,(select count(*)::int from cms_sections s where s.page_id=p.id) section_count,(select count(*)::int from cms_page_versions v where v.page_id=p.id) version_count from cms_pages p where p.university_id=${target.id}`) : null;
  const dryRun = {
    target: { id: university.id, name: university.name, slug: university.slug, countryId: university.country_id, country: university.country_name, countrySlug: university.country_slug, universityPublishedBefore: university.published },
    existingCmsPage: existingPages[0] ?? null,
    action: existingPages.length ? "skip-existing-page-without-touching-it" : "create-draft-page-with-16-template-sections-and-source-metadata",
    importedFields: [
      { source: "heroTitle", destination: "Hero.title", value: imported.heroTitle },
      { source: "heroSubtitle", destination: "Hero.subtitle", value: imported.heroSubtitle },
      { source: "languages", destination: "Hero.languages", value: imported.languages },
      { source: "currency", destination: "Hero.currency", value: imported.currency },
      { source: "established", destination: "Draft university details.establishedYear", value: imported.establishedYear, existingCatalogValuePreserved: university.established_year },
      { source: "duration", destination: "MBBS Duration.totalDuration/totalUnit/cardIntro", value: imported.duration },
      { source: "metaTitle", destination: "Draft SEO.title", value: imported.seoTitle },
      { source: "metaDescription", destination: "Draft SEO.description", value: imported.seoDescription },
    ],
    excludedFields: excluded,
    templateTypes: sections.map((section) => section.type),
    pageStatusAfterApply: "draft",
    publishAction: false,
    databaseCountsBefore: before,
  };
  console.log(JSON.stringify({ dryRun, mode: process.argv.includes("--apply") ? "apply" : "dry-run" }, null, 2));
  if (!process.argv.includes("--apply")) {
    await writeFile(path.join(root, "work/samara-draft-import-dry-run.json"), JSON.stringify(dryRun, null, 2));
    process.exitCode = 0;
  } else {
    const result = await db.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext('cms_university_page'), hashtext(${target.id}))`;
      const [locked] = await tx`select u.id,u.name,u.slug,u.country_id,c.name country_name,c.slug country_slug,u.description,u.featured_image,u.logo,u.city,u.established_year,u.website,u.published from universities u join countries c on c.id=u.country_id where u.id=${target.id} for update of u`;
      assert.ok(locked && locked.name === target.name && locked.slug === target.slug && locked.country_id === target.countryId && locked.country_name === "Russia" && locked.country_slug === target.countrySlug, "Target catalog identity changed after dry-run");
      const duplicate = await tx`select id,status from cms_pages where content_type='page' and university_id=${target.id} for update`;
      if (duplicate.length) return { skipped: true, page: duplicate[0], reason: "A CMS page now exists; it was preserved without changes." };
      const [page] = await tx`insert into cms_pages (title,slug,description,status,created_by,updated_by,country_id,featured_image,content_type,university_id) values (${locked.name},${`university-${target.id}`},${locked.description},'draft',${admin.id},${admin.id},${locked.country_id},${locked.featured_image},'page',${target.id}) returning id,status`;
      const now = new Date();
      await tx`insert into cms_sections ${tx(sections.map((section, index) => ({
        id: section.id,
        page_id: page.id,
        section_type: section.type,
        section_name: section.label,
        content: tx.json(section.data),
        sort_order: index,
        is_visible: true,
        created_at: now,
        updated_at: now,
      })))}`;
      const snapshotUniversity = {
        name: locked.name,
        slug: locked.slug,
        description: locked.description ?? "",
        featuredImage: locked.featured_image ?? "",
        logo: locked.logo ?? "",
        city: locked.city ?? "",
        establishedYear: locked.established_year ?? imported.establishedYear,
        website: locked.website ?? "",
        heroButtonText: "Apply Now",
        heroButtonUrl: "/contact-us",
      };
      await tx`insert into cms_page_versions (page_id,version_number,snapshot,created_by) values (${page.id},1,${tx.json({ status: "draft", university: snapshotUniversity, sections, seo })},${admin.id})`;
      return { skipped: false, page, importedSections: sections.length, status: "draft", version: 1 };
    });
    const after = await counts(db);
    const otherUniversitiesAfter = await contentFingerprint(db);
    assert.equal(otherUniversitiesAfter, otherUniversitiesBefore, "The import must not change any other university");
    if (!result.skipped) {
      assert.equal(after.universities, before.universities);
      assert.equal(after.countries, before.countries);
      assert.equal(after.pages, before.pages + 1);
      assert.equal(after.sections, before.sections + 16);
      assert.equal(after.versions, before.versions + 1);
      assert.equal(after.media, before.media);
      assert.equal(after.admins, before.admins);
    }
    const [pageState] = await db`select p.id,p.status,(select count(*)::int from cms_sections s where s.page_id=p.id) sections,(select count(*)::int from cms_page_versions v where v.page_id=p.id) versions from cms_pages p where p.university_id=${target.id}`;
    if (!result.skipped) {
      assert.equal(pageState.status, "draft");
      assert.equal(pageState.sections, 16);
      assert.equal(pageState.versions, 1);
      const [currentUniversity] = await db`select id,slug,country_id,published,established_year from universities where id=${target.id}`;
      assert.equal(currentUniversity.slug, university.slug);
      assert.equal(currentUniversity.country_id, university.country_id);
      assert.equal(currentUniversity.published, university.published);
      assert.equal(currentUniversity.established_year, university.established_year);
    } else if (pageFingerprint) {
      assert.deepEqual(after, before, "An idempotent rerun must not change database counts");
      const [afterPage] = await db`select p.id,p.status,p.title,p.slug,p.country_id,p.featured_image,p.updated_at,(select count(*)::int from cms_sections s where s.page_id=p.id) section_count,(select count(*)::int from cms_page_versions v where v.page_id=p.id) version_count from cms_pages p where p.university_id=${target.id}`;
      assert.equal(JSON.stringify([afterPage]), pageFingerprint, "An existing Samara page must remain unchanged");
    }
    const applied = { result, databaseCountsBefore: before, databaseCountsAfter: after, noOtherUniversitiesChanged: true, page: pageState };
    await writeFile(path.join(root, "work/samara-draft-import-result.json"), JSON.stringify(applied, null, 2));
    console.log(JSON.stringify(applied, null, 2));
  }
} finally {
  await db.end();
}
