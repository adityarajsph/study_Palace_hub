import PageBanner from "@/components/ui/PageBanner";
import CountryUniversityList, { type CountryUniversitySummary as UniversitySummary } from "@/components/countries/CountryUniversityList";

type CountryPageRecord = {
  name: string; slug: string; countryCode: string | null; flag: string | null;
  description: string | null; shortDescription: string | null; featuredImage: string | null;
};

export default function CountryRecordPage({ country, universities }: { country: CountryPageRecord; universities: UniversitySummary[] }) {
  const summary = country.shortDescription || country.description || `Explore study opportunities and universities in ${country.name}.`;
  return <div className="flex flex-col">
    <PageBanner title={`MBBS in ${country.name}`} subtitle={summary} backgroundImage={country.featuredImage || "/bg-doctor.jpg"} overlayOpacity={0.8} />
    <section className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 lg:py-20">
      <div className="mb-12 flex flex-wrap items-start gap-4">
        {country.flag && <img src={country.flag} alt={`${country.name} flag`} className="mt-1 h-8 w-12 rounded border border-slate-200 object-cover" />}
        <div><p className="text-sm font-bold uppercase tracking-[.16em] text-emerald-700">Study abroad destination</p><h2 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">Study in {country.name}</h2>{country.description && <p className="mt-4 max-w-3xl whitespace-pre-line text-base leading-8 text-slate-600">{country.description}</p>}</div>
      </div>
      <CountryUniversityList countryName={country.name} countrySlug={country.slug} universities={universities} />
    </section>
  </div>;
}
