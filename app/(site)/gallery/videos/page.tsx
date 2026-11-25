/**
 * /gallery/videos — Gallery Videos page
 * Accessible from "Videos" in the Gallery navbar dropdown.
 */

import PageBanner from "@/components/ui/PageBanner";
import VideoGrid from "@/components/videos/VideoGrid";
import SitePageRenderer from "@/components/site-pages/SitePageRenderer";
import { getPublishedSitePage } from "@/lib/cms/site-pages/page";

export const metadata = {
  title: "Gallery — Videos | Study Palace Hub",
  description:
    "Watch our video highlights from events, seminars, fresher's parties, and academic fests at Study Palace Hub.",
};

// Website Pages CMS: a published version (Admin › Website pages) replaces the original page below,
// rendered with the same components; without one the original page is shown unchanged.
export default async function GalleryVideosPage() {
  const published = await getPublishedSitePage("gallery-videos");
  if (published) return <SitePageRenderer pageKey="gallery-videos" sections={published} />;

  return (
    <div className="flex flex-col" style={{ backgroundColor: "#e8f0f9" }}>
      {/* ── Section 1: Banner ── */}
      <PageBanner
        title="Gallery"
        subtitle="Watch our memorable moments from events, seminars, and academic fests"
        backgroundImage="/home/about-graduation.jpg"
        overlayOpacity={0.5}
      />

      {/* ── Section 2: Featured video + grid ── */}
      <VideoGrid />
    </div>
  );
}
