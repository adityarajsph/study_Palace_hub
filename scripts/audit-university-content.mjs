// Read-only content-accuracy audit of every university page (test database + test server).
//   npm run audit:university-content
// Reports text that names another university or repeats the shared sample university's facts.
// Nothing is modified; findings are written to work/university-content-audit.{json,md}.
import { writeFile } from "node:fs/promises";
import { findContentAccuracyFlags, findTextFlags } from "../lib/cms/content-accuracy.ts";
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const mainText = (html) => {
  const main = html.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? "";
  return main.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
};
try {
  await assertServerUsesTestDatabase(db, base);
  const universities = await db`select u.id, u.name, u.slug, u.published, c.is_active, c.slug country_slug from universities u join countries c on c.id = u.country_id order by c.slug, u.name`;
  const names = universities.map((row) => row.name);
  const others = (name) => names.filter((other) => other !== name);
  const publicPages = [];
  for (const university of universities.filter((row) => row.published && row.is_active)) {
    const response = await fetch(`${base}/universities/${university.slug}`, { redirect: "follow" });
    const text = response.ok ? mainText(await response.text()) : "";
    const flags = findTextFlags(text, { universityName: university.name, otherUniversityNames: others(university.name), includeSampleFacts: true });
    publicPages.push({ university: university.name, slug: university.slug, url: new URL(response.url).pathname, status: response.status, flags });
  }
  const drafts = [];
  for (const page of await db`select p.id, p.status, u.id university_id, u.name, u.slug, (select snapshot from cms_page_versions v where v.page_id = p.id order by version_number desc limit 1) snapshot from cms_pages p join universities u on u.id = p.university_id where p.content_type = 'page' order by u.name`) {
    const sections = Array.isArray(page.snapshot?.sections) ? page.snapshot.sections : [];
    const inherited = page.snapshot?.contentSource === "inherited-legacy";
    const flags = findContentAccuracyFlags({ universityName: page.name, otherUniversityNames: others(page.name), includeSampleFacts: inherited, sections, description: page.snapshot?.university?.description });
    drafts.push({ university: page.name, slug: page.slug, pageStatus: page.status, contentSource: page.snapshot?.contentSource ?? null, versionStatus: page.snapshot?.status ?? null, flags });
  }
  const affectedPublic = publicPages.filter((page) => page.flags.length);
  const byDetail = {};
  for (const page of affectedPublic) for (const flag of page.flags) (byDetail[flag.detail] ??= []).push(page.slug);
  const report = {
    generatedAt: new Date().toISOString(),
    source: "test database copy + test server (read-only)",
    publicPagesAudited: publicPages.length,
    publicPagesWithFindings: affectedPublic.length,
    findingsByType: Object.fromEntries(Object.entries(byDetail).map(([detail, slugs]) => [detail, slugs.length])),
    cmsPages: drafts,
    publicPages,
  };
  await writeFile("work/university-content-audit.json", JSON.stringify(report, null, 2));
  const md = [
    "# University content accuracy audit", "",
    `Generated ${report.generatedAt} from ${report.source}. Nothing was modified.`, "",
    `- Public university pages audited: ${report.publicPagesAudited}`,
    `- Pages with findings: ${report.publicPagesWithFindings}`, "",
    "## Findings on public pages", "", "| Finding | Pages |", "|---|---|",
    ...Object.entries(report.findingsByType).sort((a, b) => b[1] - a[1]).map(([detail, count]) => `| ${detail} | ${count} |`), "",
    "## CMS page drafts", "", "| University | Page | Source | Findings |", "|---|---|---|---|",
    ...drafts.map((draft) => `| ${draft.university} | ${draft.pageStatus} | ${draft.contentSource ?? "authored"} | ${draft.flags.length ? draft.flags.map((flag) => `${flag.sectionLabel}: ${flag.detail}`).filter((item, index, list) => list.indexOf(item) === index).join("; ") : "none"} |`), "",
  ].join("\n");
  await writeFile("work/university-content-audit.md", md);
  console.log(JSON.stringify({ publicPagesAudited: report.publicPagesAudited, publicPagesWithFindings: report.publicPagesWithFindings, findingsByType: report.findingsByType, cmsPagesWithFindings: drafts.filter((draft) => draft.flags.length).map((draft) => `${draft.university} (${draft.flags.length})`) }, null, 2));
} finally {
  await release();
}
