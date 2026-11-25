import { listActiveCountryRecordsResult, listActiveUniversityRecords } from "@/lib/cms/records";
import { FALLBACK_COUNTRY_IMAGE, type LiveCountriesListing } from "@/lib/cms/site-pages/countries";

/** Server-only loader of the /countries listing records (same queries and rules as the original page). */
export async function liveCountriesListing(): Promise<LiveCountriesListing> {
  const catalog = await listActiveCountryRecordsResult();
  if (!catalog.available) return { countries: [], useFallback: true, showUniversities: true };
  const russia = catalog.data.find((country) => country.slug === "mbbs-in-russia");
  const universities = russia ? await listActiveUniversityRecords(russia.slug) : [];
  return {
    countries: catalog.data.map((country) => ({ id: country.id, name: country.name, src: country.featuredImage ?? FALLBACK_COUNTRY_IMAGE, href: `/countries/${country.slug}` })),
    useFallback: false,
    showUniversities: Boolean(russia),
    // The card shows the university's logo when it has one; otherwise its featured image (the university page image).
    universities: universities.map((university) => ({ id: university.id, name: university.name, featuredImage: university.logo || university.featuredImage })),
  };
}
