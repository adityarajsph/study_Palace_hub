import Link from "next/link";
import UniversityNavigationLink from "@/components/universities/UniversityNavigationLink";

export type CountryUniversitySummary = { id: string; name: string; slug: string; city: string | null; featuredImage: string | null };

/**
 * "Universities in {country}" directory: the country's published universities (listActiveUniversityRecords), each
 * card linking to the university's root URL. Shared by every country layout — the record page, the built-in
 * Russia/Kyrgyzstan layout, published CMS country pages and content entries — so no layout loses the listing.
 */
export default function CountryUniversityList({ countryName, countrySlug, universities }: { countryName: string; countrySlug: string; universities: CountryUniversitySummary[] }) {
  return <>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-bold uppercase tracking-[.14em] text-emerald-700">University directory</p><h2 className="mt-2 text-2xl font-bold text-slate-900">Universities in {countryName}</h2></div><Link href={`/universities?country=${encodeURIComponent(countrySlug)}`} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">Explore all colleges</Link></div>
    {universities.length ? <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{universities.map((university)=><UniversityNavigationLink key={university.id} href={`/${university.slug}`} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md">{university.featuredImage&&<img src={university.featuredImage} alt="" className="mb-4 h-36 w-full rounded-xl object-cover" />}<h3 className="font-semibold text-slate-900 group-hover:text-emerald-800">{university.name}</h3>{university.city&&<p className="mt-1 text-sm text-slate-500">{university.city}</p>}</UniversityNavigationLink>)}</div> : <p className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">No active universities are listed for {countryName} yet.</p>}
  </>;
}

/** Standalone section wrapper (same container as the record page) for layouts that have no directory of their own. */
export function CountryUniversitySection(props: { countryName: string; countrySlug: string; universities: CountryUniversitySummary[] }) {
  return <section className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 lg:py-20" aria-label={`Universities in ${props.countryName}`}>
    <CountryUniversityList {...props} />
  </section>;
}
