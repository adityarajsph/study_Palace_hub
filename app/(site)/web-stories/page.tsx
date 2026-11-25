import MBBSAbroadHero from "@/components/homepage/MBBSAbroadHero";
import PageBanner from "@/components/ui/PageBanner";
import WebStoriesCarousel from "@/components/web-stories/WebStoriesCarousel";
import WebStoriesViewer from "@/components/web-stories/WebStoriesViewer";
import SitePageRenderer from "@/components/site-pages/SitePageRenderer";
import { getPublishedSitePage } from "@/lib/cms/site-pages/page";

export const metadata = {
  title: "Web Stories | StudyPalace Hub",
  description: "Visual web stories about MBBS abroad, university reviews, and student experiences.",
};

// Website Pages CMS: a published version (Admin › Website pages) replaces the original page below,
// rendered with the same components; without one the original page is shown unchanged.
export default async function WebStoriesPage() {
  const published = await getPublishedSitePage("web-stories");
  if (published) return <SitePageRenderer pageKey="web-stories" sections={published} />;

  return (
    <div className="flex flex-col min-h-screen @container" style={{ backgroundColor: "#f8fafc" }}>
      <PageBanner
        title="Web Stories"
        subtitle="Explore quick visual stories and updates about medical education abroad"
        backgroundImage="/home/about-graduation.jpg"
        overlayOpacity={0.6}
      />
        <WebStoriesViewer />
      <div className="mx-auto px-4 py-16 w-full bg-brand-sky">
        <WebStoriesCarousel />
      </div>

      <MBBSAbroadHero/>
    </div>
  );
}
