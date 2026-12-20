/**
 * One country landing page, moved unchanged from app/(site)/countries/[slug]/page.tsx: the published CMS country page
 * when there is one, otherwise the published content entry, the built-in Russia/Kyrgyzstan layout or the record page.
 * Shared by the root URL `/{slug}` and the legacy `/countries/{slug}` route (which keeps the old slug aliases).
 */
import type { Metadata } from "next";
import RussiaBanner from "@/components/countries/mbbs-russia/RussiaBanner";
import CountryIntro from "@/components/countries/mbbs-russia/CountryIntro";
import WhyRussia from "@/components/countries/mbbs-russia/WhyRussia";
import EligibilitySection from "@/components/countries/mbbs-russia/EligibilitySection";
import SSMUDurations from "@/components/countries/mbbs-russia/ssmuDurations";
import EventContactForm from "@/components/images/EventContactForm";
import StepsSSMU from "@/components/countries/mbbs-russia/stepsSSMU";
import AdmissionProcess from "@/components/countries/mbbs-russia/stepSection";
import Faq from "@/components/ui/Faq";
import MBBSAbroadHero from "@/components/homepage/MBBSAbroadHero";
import AboutRussia from "@/components/countries/mbbs-russia/AboutRussia";
import { COUNTRY_CONTENT, getCountryContent, DEFAULT_COUNTRY_CONTENT } from "@/lib/constants";
import CountryEntryPage from "@/components/countries/CountryEntryPage";
import CountryRecordPage from "@/components/countries/CountryRecordPage";
import { entrySections, getPageOverrides, getPublishedEntry } from "@/lib/cms/content";
import { applyCountryOverrides } from "@/lib/cms/overrides";
import { getCountryRecord, listActiveUniversityRecords } from "@/lib/cms/records";
import { getPublishedCountryPage } from "@/lib/cms/country-pages";
import { countryPageJsonLd, countryPageSeoMetadata, countryPageStructuredData, isMbbsCountryPageSlug } from "@/lib/cms/country-page-seo";
import CountryLandingPage from "@/components/countries/CountryLandingPage";
import { CountryUniversitySection } from "@/components/countries/CountryUniversityList";

/** Published universities of an active country record, as country page cards (same filter as the record page). */
async function countryUniversities(record: { name: string; slug: string } | null) {
  if (!record) return null;
  const rows = await listActiveUniversityRecords(record.slug);
  const universities = rows.map(({ id, name, slug, city, featuredImage }) => ({ id, name, slug, city, featuredImage }));
  return <CountryUniversitySection countryName={record.name} countrySlug={record.slug} universities={universities} />;
}

const contentSlugFor = (slug: string) => slug === "mbbs-in-russia" || slug === "russia" ? "russia"
  : slug === "mbbs-in-kyrgyzstan" || slug === "kyrgyzstan" ? "kyrgyzstan" : slug;
function countryMetadataBase() {
  try { return new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://studypalacehub.com"); }
  catch { return new URL("https://studypalacehub.com"); }
}

/** Metadata, or null for an unknown or inactive country. `atRoot`: the page is served at `/{record slug}`. */
export async function countryMetadata(slug: string, atRoot: boolean): Promise<Metadata | null> {
  const canonicalFor = (recordSlug: string) => atRoot ? `/${recordSlug}` : `/countries/${recordSlug}`;
  const contentSlug = contentSlugFor(slug);
  const record = await getCountryRecord(slug);
  if (record && !record.isActive) return null;
  // A published CMS country page (admin "Edit Page") takes precedence; otherwise the existing page below.
  const cmsPage = record ? await getPublishedCountryPage(record.id, { withSeoExtra: isMbbsCountryPageSlug(record.slug) }) : null;
  // The 13 MBBS pages: Blog-equivalent metadata (robots, custom canonical, Open Graph, Twitter) from the published SEO.
  if (record && cmsPage?.seoExtra) {
    return { metadataBase: countryMetadataBase(), ...countryPageSeoMetadata(cmsPage.content, { title: cmsPage.seo.title, description: cmsPage.seo.description, keywords: cmsPage.seo.keywords, ...cmsPage.seoExtra }, record.name, canonicalFor(record.slug), record.featuredImage) };
  }
  if (record && cmsPage) {
    const title = cmsPage.seo.title || `${cmsPage.content.hero.title || `MBBS in ${record.name}`} | Study Palace Hub`;
    const description = cmsPage.seo.description || cmsPage.content.hero.subtitle || `Study MBBS in ${record.name} with Study Palace Hub.`;
    const image = cmsPage.seo.ogImage || record.featuredImage || undefined;
    return {
      metadataBase: countryMetadataBase(), title, description,
      keywords: cmsPage.seo.keywords ? cmsPage.seo.keywords.split(",").map((keyword) => keyword.trim()).filter(Boolean) : undefined,
      alternates: { canonical: canonicalFor(record.slug) },
      openGraph: { title, description, type: "website", images: image ? [image] : undefined },
    };
  }
  const entry = await getPublishedEntry("countries", slug) ??
    (contentSlug !== slug ? await getPublishedEntry("countries", contentSlug) : null);
  if (entry) {
    const description = entry.data.metaDescription ?? entry.data.description;
    const image = typeof entry.data.socialImage === "string" && entry.data.socialImage
      ? entry.data.socialImage
      : typeof entry.data.heroImage === "string" && entry.data.heroImage ? entry.data.heroImage : undefined;
    return {
      metadataBase: countryMetadataBase(),
      title: typeof entry.data.metaTitle === "string" && entry.data.metaTitle ? entry.data.metaTitle : `${/^mbbs/i.test(entry.title) ? entry.title : `MBBS in ${entry.title}`} | Study Palace Hub`,
      description: typeof description === "string" && description ? description : `Study MBBS in ${entry.title} with Study Palace Hub.`,
      keywords: typeof entry.data.metaKeywords === "string" ? entry.data.metaKeywords.split(",").map((keyword) => keyword.trim()).filter(Boolean) : undefined,
      alternates: typeof entry.data.canonicalUrl === "string" && entry.data.canonicalUrl ? { canonical: entry.data.canonicalUrl } : undefined,
      openGraph: { title: typeof entry.data.metaTitle === "string" && entry.data.metaTitle ? entry.data.metaTitle : entry.title, description: typeof description === "string" && description ? description : `Study MBBS in ${entry.title} with Study Palace Hub.`, type: "website", images: image ? [image] : undefined },
    };
  }
  if (record) {
    const fallback = Object.hasOwn(COUNTRY_CONTENT, contentSlug) ? getCountryContent(contentSlug) : null;
    const description = record.seoDescription || record.shortDescription || record.description || fallback?.metaDescription || `Study MBBS in ${record.name} with Study Palace Hub.`;
    return {
      metadataBase: countryMetadataBase(),
      title: record.seoTitle || fallback?.metaTitle || `MBBS in ${record.name} | Study Palace Hub`,
      description,
      alternates: { canonical: canonicalFor(record.slug) },
      openGraph: { title: record.seoTitle || `MBBS in ${record.name}`, description, type: "website", images: record.featuredImage ? [record.featuredImage] : undefined },
    };
  }
  if (!Object.hasOwn(COUNTRY_CONTENT, contentSlug)) return null;
  const fallback = getCountryContent(contentSlug);
  return { title: fallback.metaTitle, description: fallback.metaDescription };
}

/** The country page, or null for an unknown or inactive country (the caller shows 404). */
export async function renderCountry(slug: string, atRoot = true): Promise<React.ReactNode | null> {
  const contentSlug = contentSlugFor(slug);
  const record = await getCountryRecord(slug);
  if (record && !record.isActive) return null;
  const cmsPage = record ? await getPublishedCountryPage(record.id, { withSeoExtra: isMbbsCountryPageSlug(record.slug) }) : null;
  // The 13 MBBS pages: JSON-LD (WebPage/Article, breadcrumbs, visible FAQs) before the unchanged page design.
  if (record && cmsPage?.seoExtra) {
    const data = countryPageStructuredData(cmsPage.content, { title: cmsPage.seo.title, description: cmsPage.seo.description, keywords: cmsPage.seo.keywords, ...cmsPage.seoExtra }, record.name, atRoot ? `/${record.slug}` : `/countries/${record.slug}`, { publishedAt: cmsPage.publishedAt ?? null, updatedAt: cmsPage.updatedAt ?? null });
    return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: countryPageJsonLd(data) }} /><CountryLandingPage content={cmsPage.content} countryName={record.name} universities={await countryUniversities(record)} /></>;
  }
  if (record && cmsPage) return <CountryLandingPage content={cmsPage.content} countryName={record.name} universities={await countryUniversities(record)} />;
  const entry = await getPublishedEntry("countries", slug) ??
    (contentSlug !== slug ? await getPublishedEntry("countries", contentSlug) : null);
  if (entry) return <><CountryEntryPage entry={entry} sections={entrySections(entry, "countries")} />{await countryUniversities(record?.isActive ? record : null)}</>;

  if (Object.hasOwn(COUNTRY_CONTENT, contentSlug)) {
    const content = applyCountryOverrides(getCountryContent(contentSlug), await getPageOverrides("countries", contentSlug));
    const c = { ...DEFAULT_COUNTRY_CONTENT, ...content };
    if (record?.shortDescription) c.heroSubtitle = record.shortDescription;
    if (record?.description) c.intro = record.description;
    return (
      <div className="flex flex-col @container">
        <RussiaBanner title={content.heroTitle} subtitle={c.heroSubtitle} currency={content.currency} languages={content.languages} />
        <CountryIntro heading={c.introHeading} paragraphs={c.introParagraphs} intro={c.intro} />
        <WhyRussia points={c.whyPoints} heading={c.whyHeading} exams={c.whyExams} additionalLabel={c.whyAdditionalLabel} benefits={c.whyBenefits} outro={c.whyOutro} />
        <EligibilitySection heading={c.eligibilityHeading} cards={c.eligibilityCards} />
        <SSMUDurations university={c.durations?.university} totalYears={c.durations?.totalYears} stages={c.durations?.stages} />
        <StepsSSMU heading={c.documents?.heading} intro={c.documents?.intro} documents={c.documents?.items} />
        <AdmissionProcess heading={c.admissionHeading} steps={c.admissionSteps} />
        {await countryUniversities(record)}
        <EventContactForm /><MBBSAbroadHero />
        <AboutRussia heading={c.about?.heading} subtitle={c.about?.subtitle} paragraphs={c.about?.paragraphs} facts={c.about?.facts} />
        <Faq />
      </div>
    );
  }
  if (record) {
    const universities = await listActiveUniversityRecords(record.slug);
    return <CountryRecordPage country={record} universities={universities.map(({ id, name, slug, city, featuredImage }) => ({ id, name, slug, city, featuredImage }))} />;
  }
  return null;
}
