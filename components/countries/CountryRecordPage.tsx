import Link from "next/link";
import PageBanner from "@/components/ui/PageBanner";

type CountryPageRecord = {
  name: string; slug: string; countryCode: string | null; flag: string | null;
  description: string | null; shortDescription: string | null; featuredImage: string | null;
};
type UniversitySummary = { id: string; name: string; slug: string; city: string | null; featuredImage: string | null };

export default function CountryRecordPage({ country, universities }: { country: CountryPageRecord; universities: UniversitySummary[] }) {
  const summary = country.shortDescription || country.description || `Explore study opportunities and universities in ${country.name}.`;
  return <div className="flex flex-col">
    <PageBanner title={`MBBS in ${country.name}`} subtitle={summary} backgroundImage={country.featuredImage || "/bg-doctor.jpg"} overlayOpacity={0.8} />
    <section className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 lg:py-20">
      <div className="mb-12 flex flex-wrap items-start gap-4">
        {country.flag && <img src={country.flag} alt={`${country.name} flag`} className="mt-1 h-8 w-12 rounded border border-slate-200 object-cover" />}
        <div><p className="text-sm font-bold uppercase tracking-[.16em] text-emerald-700">Study abroad destination</p><h2 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">Study in {country.name}</h2>{country.description && <p className="mt-4 max-w-3xl whitespace-pre-line text-base leading-8 text-slate-600">{country.description}</p>}</div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-bold uppercase tracking-[.14em] text-emerald-700">University directory</p><h2 className="mt-2 text-2xl font-bold text-slate-900">Universities in {country.name}</h2></div><Link href={`/universities?country=${encodeURIComponent(country.slug)}`} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">Explore all colleges</Link></div>
      {universities.length ? <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{universities.map((university)=><Link key={university.id} href={`/${university.slug}`} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md">{university.featuredImage&&<img src={university.featuredImage} alt="" className="mb-4 h-36 w-full rounded-xl object-cover" />}<h3 className="font-semibold text-slate-900 group-hover:text-emerald-800">{university.name}</h3>{university.city&&<p className="mt-1 text-sm text-slate-500">{university.city}</p>}</Link>)}</div> : <p className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">No active universities are listed for {country.name} yet.</p>}
    </section>
  </div>;
}
