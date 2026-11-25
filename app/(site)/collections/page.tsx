import PageBanner from "@/components/ui/PageBanner";
import UpcomingEventsGrid from "@/components/collections/UpcomingEventsGrid";
import PreviousEventsSection from "@/components/collections/PreviousEventsSection";
import SitePageRenderer from "@/components/site-pages/SitePageRenderer";
import { getPublishedSitePage } from "@/lib/cms/site-pages/page";
import { liveEvents, withLiveEvents } from "@/lib/cms/events/cards";

export const metadata = {
  title: "Collections & Events | StudyPalace Hub",
  description: "Explore our collections, webinars, and upcoming events.",
};

// Website Pages CMS: a published version (Admin › Website pages) replaces the original page below,
// rendered with the same components; without one the original page is shown unchanged.
export default async function CollectionsPage() {
  const [published, events, live] = await Promise.all([getPublishedSitePage("collections"), getPublishedSitePage("upcoming-events"), liveEvents()]);
  const cards = live.upcoming;
  // Events are managed on Upcoming Events; when they are published this page shows them too.
  // The overview's Upcoming Events mirror shows the live Event records (same cards as the Upcoming Events page).
  if (published || events) return <SitePageRenderer pageKey="collections" sections={published} sources={{ "upcoming-events": withLiveEvents(events, live, { asSource: true }) }} />;

  return (
    <div className="flex flex-col min-h-screen" style={{ backgroundColor: "#f8fafc" }}>
      <PageBanner
        title="Events & Collections"
        subtitle="Stay updated with our latest webinars, educational fairs, and events"
        backgroundImage="/home/about-graduation.jpg"
        overlayOpacity={0.6}
      />
      <div className="py-12">
        {/* Live Event records only; the grid is not shown when no event is published (no demo cards). */}
        {cards.length > 0 && <UpcomingEventsGrid events={cards} />}
        {live.previous.length > 0 && <PreviousEventsSection groups={live.previous} />}
      </div>
    </div>
  );
}
