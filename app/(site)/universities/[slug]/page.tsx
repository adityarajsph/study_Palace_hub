import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import PublicUniversityPage from "@/components/universities/PublicUniversityPage";
import { slugToUniversityName } from "@/components/universities/universityName";
import { getPageOverrides, getPublishedEntry } from "@/lib/cms/content";
import { UNIVERSITY_CONTENT } from "@/lib/constants";
import { getUniversityRecord } from "@/lib/cms/records";
import { getCmsRedirect, resolveCmsRedirectPath } from "@/lib/cms/posts";
import { getPublishedUniversityPage, getUniversityPageBySlug } from "@/lib/cms/university-pages";
import { resolveRootSlug, typedRootRedirect, withQuery } from "@/lib/cms/root-slugs/registry";

// Cached; the dashboard calls revalidatePath on every save, so edits show up at
// once. The timer is only a safety net (e.g. edits made directly in the DB).
export const revalidate = 300;

type Props = { params: Promise<{ slug: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const cmsPage = await getUniversityPageBySlug(slug);
  if (cmsPage) {
    const page = await getPublishedUniversityPage(cmsPage.countrySlug, cmsPage.universitySlug);
    if (page) return { metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://studypalacehub.com"), title: page.metaTitle, description: page.metaDescription, alternates: { canonical: page.canonicalUrl }, openGraph: { title: page.metaTitle, description: page.metaDescription, images: page.ogImage ? [page.ogImage] : undefined } };
  }
  const [entry, record] = await Promise.all([
    getPublishedEntry("universities", slug),
    getUniversityRecord(slug),
  ]);
  const known = UNIVERSITY_CONTENT[slug];
  const validRecord = record?.published && record.countryActive ? record : null;
  if (record && !validRecord) notFound();
  if (!entry && !validRecord && !known) notFound();
  const name = validRecord?.name ?? entry?.title ?? known?.name ?? slugToUniversityName(slug);
  const entryDescription = entry?.data.description;
  const description =
    (typeof entryDescription === "string" && entryDescription) ||
    validRecord?.seoDescription || validRecord?.description ||
    known?.metaDescription ||
    `Study MBBS at ${name} with Study Palace Hub.`;
  let metadataBase: URL;
  try { metadataBase = new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://studypalacehub.com"); }
  catch { metadataBase = new URL("https://studypalacehub.com"); }
  const title = validRecord?.seoTitle || known?.metaTitle || `${name} | Study Palace Hub`;
  return {
    metadataBase,
    title,
    description,
    alternates: { canonical: `/universities/${slug}` },
    openGraph: { title, description, type: "website", images: validRecord?.featuredImage ? [validRecord.featuredImage] : undefined },
  };
}

export default async function UniversityPage({ params, searchParams }: Props) {
  const { slug } = await params;
  // Universities now live at the root URL `/{slug}`; this legacy address permanently redirects there once verified.
  if ((await resolveRootSlug(slug))?.type === "university") permanentRedirect(withQuery(`/${slug}`, await searchParams));
  const cmsPage = await getUniversityPageBySlug(slug);
  if (cmsPage) redirect(`/mbbs-abroad/${cmsPage.countrySlug}/${cmsPage.universitySlug}`);
  const [entry, overrides, record] = await Promise.all([
    getPublishedEntry("universities", slug),
    getPageOverrides("universities", slug),
    getUniversityRecord(slug),
  ]);
  if (!record) {
    const oldPath = `/universities/${slug}`;
    // Renamed university: its root redirect reaches the current address in one hop; older nested redirects follow.
    const rootTarget = await typedRootRedirect(slug, ["university"]);
    if (rootTarget) permanentRedirect(withQuery(rootTarget, await searchParams));
    if (await getCmsRedirect(oldPath)) redirect(await resolveCmsRedirectPath(oldPath));
  }
  const known = UNIVERSITY_CONTENT[slug];
  if (record && (!record.published || !record.countryActive)) notFound();
  if (!entry && !record && !known) notFound();
  const name = record?.name ?? entry?.title ?? known?.name ?? slugToUniversityName(slug);
  return <PublicUniversityPage slug={slug} name={name} overrides={overrides} entry={entry} record={record} />;
}
