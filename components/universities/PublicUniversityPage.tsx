"use client";

/** Public university page body. Database records supply country, SEO fields, and optional image/content. */
import type { ComponentProps } from "react";
import Link from "next/link";
import RussiaBanner from "@/components/countries/mbbs-russia/RussiaBanner";
import UnivNav, { SECTION_SCROLL_CLASS, getOptions } from "@/components/universities/univNav";
import Faq, { UNIQUE_DEFAULT_FAQ_ITEMS } from "@/components/ui/Faq";
import { SAMPLE_ONLY_SECTION_TYPES, isSampleUniversityName } from "@/components/universities/universityName";
import EventContactForm from "@/components/images/EventContactForm";
import UnivLayoutPreview from "@/components/cms/univLayoutPreview";
import { SectionErrorBoundary, UNIVERSITY_SECTIONS, UNIV_TYPE_BY_ANCHOR, buildSectionProps } from "@/components/cms/universitySectionRegistry";
import { UNIVERSITY_CONTENT, getUniversityContent } from "@/lib/constants";
import type { Entry, Section } from "@/types/types";

type UniversityRecord = {
  name: string; slug: string; description: string | null; featuredImage: string | null;
  city: string | null; website: string | null; countryName: string; countrySlug: string; countryCode: string | null;
};
type Props = {
  slug: string; name: string; overrides: Record<string, Record<string, unknown>>;
  entry: Entry | null; record?: UniversityRecord | null;
};

function CountryLink({ record }: { record: UniversityRecord }) {
  return <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 text-sm sm:px-8"><span className="text-slate-500">Country:</span><Link href={`/countries/${record.countrySlug}`} className="font-semibold text-emerald-800 hover:underline">{record.countryName}</Link>{record.city&&<span className="text-slate-500">City: {record.city}</span>}{record.website&&<a href={record.website} target="_blank" rel="noreferrer" className="font-semibold text-blue-700 hover:underline">Official website</a>}</div>;
}

export default function PublicUniversityPage({ slug, name, overrides, entry, record = null }: Props) {
  const sections: Section[] = entry && Array.isArray(entry.data.sections) ? (entry.data.sections as Section[]) : [];
  if (entry && sections.length > 0) return <div className="flex flex-col @container">{record&&<CountryLink record={record} />}<UnivLayoutPreview selected={entry} sections={sections} /></div>;

  const content = getUniversityContent(slug);
  const hasOwnContent = slug in UNIVERSITY_CONTENT;
  const ov = (type: string) => overrides[type] ?? {};
  const sampleOnly: ReadonlySet<string> = isSampleUniversityName(name) ? new Set() : SAMPLE_ONLY_SECTION_TYPES;
  const typeOf = (href: string) => { const anchor = href.slice(1); return UNIV_TYPE_BY_ANCHOR[anchor] ?? anchor; };
  // Components made only of the sample university's facts appear once this university has its own
  // content; the sub-nav lists only the components on the page.
  const options = getOptions(name).filter((option) => !(sampleOnly.has(typeOf(option.href)) && Object.keys(ov(typeOf(option.href))).length === 0));
  // Rating, languages and currency come only from this university's own content or edits; the shared
  // fallback values ("4.0", Russian ruble …) are never shown as its facts (empty = not shown).
  const heroRating = String(ov("hero").rating ?? (hasOwnContent ? content.rating : ""));
  return <div className="flex flex-col @container">
    <RussiaBanner
      {...(ov("hero") as Partial<ComponentProps<typeof RussiaBanner>>)}
      sectionLabel={String(ov("hero").sectionLabel ?? (name.trim() ? `${name} hero banner` : "University hero banner"))}
      backgroundImage={record?.featuredImage || undefined}
      title={String(ov("hero").title ?? name)}
      subtitle={String(ov("hero").subtitle ?? (record?.description || (hasOwnContent ? content.heroSubtitle : `Enroll at ${name} with expert guidance, ensuring a smooth application process.`)))}
      rating={heroRating}
      ratingLabel={String(ov("hero").ratingLabel ?? (heroRating ? `Rating: ${heroRating} out of 5 stars` : ""))}
      languages={String(ov("hero").languages ?? (hasOwnContent ? content.languages : ""))}
      currency={String(ov("hero").currency ?? (hasOwnContent ? content.currency : ""))}
    />
    {record&&<CountryLink record={record} />}
    {record?.description&&<section className="mx-auto w-full max-w-6xl px-5 py-8 text-base leading-8 text-slate-600 sm:px-8">{record.description}</section>}
    <UnivNav universityName={name} options={options} />
    {options.map((option) => {
      const anchor = option.href.slice(1); const type = UNIV_TYPE_BY_ANCHOR[anchor] ?? anchor;
      const def = UNIVERSITY_SECTIONS[type]; const edits = ov(type);
      const base = type === "fees-structure" ? { titleGreen: name, titleBlue: "Fee 2026" } : {};
      return <div id={anchor} key={option.id} className={SECTION_SCROLL_CLASS}><SectionErrorBoundary sectionName={option.name}>{def && Object.keys(edits).length > 0 ? <def.Component {...buildSectionProps(type, name, { ...base, ...edits })} /> : option.component ?? null}</SectionErrorBoundary></div>;
    })}
    {/* No placeholder testimonials: the default quotes were sample text, not real students. */}
    <Faq items={UNIQUE_DEFAULT_FAQ_ITEMS} /><EventContactForm />
  </div>;
}
