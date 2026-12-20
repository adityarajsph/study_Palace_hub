import Link from "next/link";
import UniversityNavigationLink from "@/components/universities/UniversityNavigationLink";
import { listActiveCountryRecords, listActiveUniversityRecords } from "@/lib/cms/records";

export const revalidate = 300;
// Self-referencing canonical (filter query strings excluded), resolved against the root layout's metadataBase.
export const metadata = { alternates: { canonical: "/universities" } };
type Props = { searchParams: Promise<{ q?: string; country?: string; type?: string }> };

export default async function UniversitiesPage({ searchParams }: Props) {
  const params = await searchParams;
  const q = (params.q ?? "").trim().toLowerCase();
  const countrySlug = params.country ?? "";
  const type = params.type ?? "";
  const [countries, all] = await Promise.all([listActiveCountryRecords(), listActiveUniversityRecords(countrySlug || undefined)]);
  const types = [...new Set(all.map((university) => university.universityType).filter((value): value is string => Boolean(value)))].sort();
  const universities = all.filter((university) =>
    (!q || `${university.name} ${university.slug} ${university.city ?? ""}`.toLowerCase().includes(q)) &&
    (!type || university.universityType === type),
  );
  return <main className="min-h-[70vh] bg-slate-50 px-4 py-12 sm:px-8"><div className="mx-auto max-w-7xl">
    <header className="mb-8"><p className="text-sm font-bold uppercase tracking-[.16em] text-emerald-700">Study destinations</p><h1 className="mt-2 text-3xl font-bold text-slate-900">Universities</h1><p className="mt-2 text-slate-600">Browse active universities by country.</p></header>
    <form method="get" className="mb-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[1fr_230px_200px_auto] [&>*]:min-w-0"><input name="q" defaultValue={params.q} placeholder="Search university, slug, or city" aria-label="Search universities" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /><select name="country" defaultValue={countrySlug} aria-label="Filter by country" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="">All countries</option>{countries.map((country)=><option key={country.id} value={country.slug}>{country.name}</option>)}</select><select name="type" defaultValue={type} aria-label="Filter by type" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="">All types</option>{types.map((item)=><option key={item} value={item}>{item}</option>)}</select><button className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">Search</button></form>
    <p className="mb-4 text-sm text-slate-500">{universities.length} active {universities.length===1?"university":"universities"}</p>
    {universities.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{universities.map((university)=><article key={university.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">{university.featuredImage&&<img src={university.featuredImage} alt="" className="h-44 w-full object-cover" />}<div className="p-5"><p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{university.countryName}</p><UniversityNavigationLink href={`/${university.slug}`} className="mt-2 block text-lg font-bold text-slate-900 hover:text-emerald-800">{university.name}</UniversityNavigationLink>{(university.city||university.universityType)&&<p className="mt-2 text-sm text-slate-500">{[university.city,university.universityType].filter(Boolean).join(" · ")}</p>}<Link href={`/${university.countrySlug}`} className="mt-4 inline-block text-sm font-semibold text-blue-700 hover:underline">Country details</Link></div></article>)}</div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">No active universities match those filters.</div>}
  </div></main>;
}
