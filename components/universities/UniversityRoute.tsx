/**
 * One public university (published record in an active country), rendered as its former canonical page did:
 * the published CMS university page (formerly /mbbs-abroad/{country}/{slug}) when there is one, otherwise the
 * record page (formerly /universities/{slug}). Shared by the root URL `/{slug}` and the legacy routes.
 * `path` is the address it is served at; a custom canonical saved in the page SEO settings is kept.
 */
import type { Metadata } from "next";
import PublicUniversityPage from "@/components/universities/PublicUniversityPage";
import UnivLayoutPreview from "@/components/cms/univLayoutPreview";
// Inherited pages: the stored sample university content is left out here, so it never reaches the browser.
import { inheritedSectionForDisplay } from "@/components/universities/inheritedContent";
import { getPageOverrides, getPublishedEntry } from "@/lib/cms/content";
import { UNIVERSITY_CONTENT } from "@/lib/constants";
import { getUniversityRecord } from "@/lib/cms/records";
import { getPublishedUniversityPage } from "@/lib/cms/university-pages";
import type { Entry, Section } from "@/types/types";

function metadataBase() {
  try { return new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://studypalacehub.com"); }
  catch { return new URL("https://studypalacehub.com"); }
}

async function publicRecord(slug: string) {
  const record = await getUniversityRecord(slug);
  return record?.published && record.countryActive ? record : null;
}

export async function universityMetadata(slug: string, path: string): Promise<Metadata | null> {
  const record = await publicRecord(slug);
  if (!record) return null;
  const page = await getPublishedUniversityPage(record.countrySlug, slug);
  if (page) return { metadataBase: metadataBase(), title: page.metaTitle, description: page.metaDescription, alternates: { canonical: page.customCanonical || path }, openGraph: { title: page.metaTitle, description: page.metaDescription, url: path, images: page.ogImage ? [page.ogImage] : undefined } };
  const entry = await getPublishedEntry("universities", slug);
  const known = UNIVERSITY_CONTENT[slug];
  const entryDescription = entry?.data.description;
  const description = (typeof entryDescription === "string" && entryDescription) || record.seoDescription || record.description || known?.metaDescription || `Study MBBS at ${record.name} with Study Palace Hub.`;
  const title = record.seoTitle || known?.metaTitle || `${record.name} | Study Palace Hub`;
  return { metadataBase: metadataBase(), title, description, alternates: { canonical: path }, openGraph: { title, description, type: "website", url: path, images: record.featuredImage ? [record.featuredImage] : undefined } };
}

export async function renderUniversity(slug: string): Promise<React.ReactNode | null> {
  const record = await publicRecord(slug);
  if (!record) return null;
  const page = await getPublishedUniversityPage(record.countrySlug, slug);
  if (page) {
    const selected: Entry = { id: page.universityId, type: "universities", slug: page.universitySlug, title: page.universityName, status: "published", data: { description: page.universityDescription || "", heroImage: page.featuredImage || "", heroButtonText: page.heroButtonText, heroButtonUrl: page.heroButtonUrl } };
    return <main className="min-h-screen bg-white"><UnivLayoutPreview selected={selected} sections={page.contentSource === "inherited-legacy" ? (page.sections as Section[]).map((section) => inheritedSectionForDisplay(section, page.universityName, page.universitySlug, selected.id)) : page.sections as Section[]} clearDefaults={page.contentSource !== "inherited-legacy"} /></main>;
  }
  const [entry, overrides] = await Promise.all([getPublishedEntry("universities", slug), getPageOverrides("universities", slug)]);
  return <PublicUniversityPage slug={slug} name={record.name} overrides={overrides} entry={entry} record={record} />;
}
