import { listActiveCountryRecordsResult, listActiveUniversityRecords } from "@/lib/cms/records";
import { FALLBACK_COUNTRY_IMAGE, type LiveCountriesListing } from "@/lib/cms/site-pages/countries";
import { PublicDataUnavailableError } from "@/lib/cms/public-data";
import { ambiguousRootSlugs } from "@/lib/cms/root-slugs/registry";
import { publicPathFor } from "@/lib/cms/root-slugs/rules";

/** Server-only loader of the /countries listing records (same queries and rules as the original page). */
export async function liveCountriesListing(): Promise<LiveCountriesListing> {
  const catalog = await listActiveCountryRecordsResult();
  // The failure is already logged; never render (or cache) the built-in country list as if it were the catalogue.
  if (!catalog.available) throw new PublicDataUnavailableError("liveCountriesListing");
  const russia = catalog.data.find((country) => country.slug === "mbbs-in-russia");
  const universities = russia ? await listActiveUniversityRecords(russia.slug) : [];
  const ambiguous = await ambiguousRootSlugs();
  return {
    // Canonical address (root `/{slug}`, or `/countries/{slug}` while the slug is shared), so cards skip the legacy 308.
    countries: catalog.data.map((country) => ({ id: country.id, name: country.name, src: country.featuredImage ?? FALLBACK_COUNTRY_IMAGE, href: publicPathFor("country", country.slug, ambiguous) })),
    useFallback: false,
    showUniversities: Boolean(russia),
    // The card shows the university's logo when it has one; otherwise its featured image (the university page image).
    universities: universities.map((university) => ({ id: university.id, name: university.name, featuredImage: university.logo || university.featuredImage })),
  };
}
