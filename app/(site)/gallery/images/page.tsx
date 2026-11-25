/**
 * /gallery/images — Gallery Images page. Albums and categories come from the Image Gallery CMS (published records only).
 * Accessible from "Images" in the Gallery navbar dropdown.
 */

import PageBanner from "@/components/ui/PageBanner";
import GalleryGrid from "@/components/images/GalleryGrid";
import SitePageRenderer from "@/components/site-pages/SitePageRenderer";
import { getPublishedSitePage } from "@/lib/cms/site-pages/page";
import { liveGallery, withLiveGallery } from "@/lib/cms/gallery/cards";

export const metadata = {
  title: "Gallery — Images | Study Palace Hub",
  description:
    "Explore our gallery of events, seminars, academic fests, and Events at Study Palace Hub.",
};

// Albums are read on each request, so a newly published album appears without a rebuild.
export const dynamic = "force-dynamic";

const EMPTY_TABS = {
  emptyMessage: "No albums are published in this category yet.",
  emptyMessageMobile: "No albums are published yet.",
};

// Website Pages CMS: a published version (Admin › Website pages) replaces the original layout below; the album cards
// always come from the Gallery CMS (render-time data, never stored in the page).
export default async function GalleryImagesPage() {
  const [published, live] = await Promise.all([getPublishedSitePage("gallery-images"), liveGallery()]);
  if (published) return <SitePageRenderer pageKey="gallery-images" sections={withLiveGallery(published, live)} />;

  return (
    <div className="flex flex-col @container" style={{ backgroundColor: "#e8f0f9" }}>
      {/* ── Section 1: Banner ── */}
      <PageBanner
        title="Seminars, Academic Fests & Events at Study Palace Hub in pictures"
        subtitle="Explore our memorable moments from events, seminars, and academic fests. Celebrate inspiration, learning of students. Look at community workshops and events through our gallery. "
        backgroundImage="/home/about-graduation.jpg"
        overlayOpacity={0.5}
      />

      {/* ── Section 2: Filter + Grid (published albums only) ── */}
      <GalleryGrid albums={live.albums} categories={live.categories} categoryOptions={live.categoryOptions} {...EMPTY_TABS} />
    </div>
  );
}
