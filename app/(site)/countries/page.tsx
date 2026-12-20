import PageBanner from "@/components/ui/PageBanner";
import { CountryCarousal } from "@/components/countries/countryCarousal";
import { RussianUni } from "@/components/countries/russianUni";
import CollegeCards from "@/components/countries/collegeCards";
import SitePageRenderer from "@/components/site-pages/SitePageRenderer";
import { getPublishedSitePage } from "@/lib/cms/site-pages/page";
import { withLiveCountries } from "@/lib/cms/site-pages/countries";
import { liveCountriesListing } from "@/lib/cms/site-pages/countries-data";

export const revalidate = 300;
// Self-referencing canonical, resolved against the root layout's metadataBase (siteOrigin()), like the sitemap URL.
export const metadata = { alternates: { canonical: "/countries" } };

// Countries & Universities › Total Countries: a published version replaces the original page below, rendered with the
// same components and the live Country/University records; without one the original page is shown unchanged.
export default async function Countries() {
  const [published, live] = await Promise.all([getPublishedSitePage("countries"), liveCountriesListing()]);
  if (published) return <SitePageRenderer pageKey="countries" sections={withLiveCountries(published, live)} />;
  return <>
    <PageBanner
      title="Top Countries for studies in Abroad"
      subtitle="Explore the best countries for studying abroad, offering diverse cultures, world-class education, and unique experiences."
      overlayOpacity={0.9}
      backgroundImage="/bg-doctor.jpg"
    />
    <CountryCarousal extra={live.countries} useFallback={live.useFallback} />
    {live.showUniversities && <><RussianUni /><CollegeCards universities={live.universities} /></>}
  </>;
}
