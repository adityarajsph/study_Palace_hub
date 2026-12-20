import ClassicHomePage from "@/components/homepage/ClassicHomePage";
import HomePageRenderer from "@/components/homepage/HomePageRenderer";
import { getPublishedHomepage } from "@/lib/cms/homepage/page";
import { listPublicCountryCatalogue } from "@/lib/cms/records";
import { LATEST_BLOG_DEFAULT_COUNT, getLatestBlogCards, latestBlogCount } from "@/lib/cms/blogs/latest";

/**
 * Homepage. Visitors see the published CMS homepage (Admin -> Main Page) when one exists; otherwise
 * the original built-in composition (ClassicHomePage), unchanged. Rendered on demand (the original
 * page was a client component with no caching), so a publish or unpublish is visible immediately.
 *
 * The Countries catalogue is read here so the "Study MBBS abroad" country cards are final in the
 * server HTML. Before, the page first showed a built-in five-country list and swapped it for the
 * catalogue after hydration, so the same homepage looked different depending on load speed (the QA
 * "unpublish did not restore the original homepage" mismatch). An empty catalogue (database
 * unavailable) keeps the original built-in list.
 */
export const dynamic = "force-dynamic";
// Self-referencing canonical, resolved against the root layout's metadataBase (siteOrigin()), like the sitemap URL.
export const metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const [sections, catalogue] = await Promise.all([getPublishedHomepage(), listPublicCountryCatalogue()]);
  const catalogueCards = catalogue.length ? catalogue : undefined;
  // "Our Latest Blogs" reads the newest published Blogs here, once, for whichever homepage is rendered. Its count
  // comes from the homepage section; a hidden section (or no section) fetches nothing.
  const latestSection = sections?.find((section) => section.type === "latest-blogs");
  const latestBlogs = !sections || latestSection?.visible
    ? await getLatestBlogCards(sections ? latestBlogCount(latestSection?.data?.count) : LATEST_BLOG_DEFAULT_COUNT)
    : [];
  return sections
    ? <HomePageRenderer sections={sections} catalogueCards={catalogueCards} latestBlogs={latestBlogs} />
    : <ClassicHomePage catalogueCards={catalogueCards} latestBlogs={latestBlogs} />;
}
