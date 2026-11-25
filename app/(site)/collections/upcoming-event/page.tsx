
import PageBanner from "@/components/ui/PageBanner";
import UpcomingEventsGrid from "@/components/collections/UpcomingEventsGrid";
import PreviousEventsSection from "@/components/collections/PreviousEventsSection";
import SitePageRenderer from "@/components/site-pages/SitePageRenderer";
import { getPublishedSitePage } from "@/lib/cms/site-pages/page";
import { liveEvents, withLiveEvents } from "@/lib/cms/events/cards";

export const metadata = {
    title: "Upcoming Events | Study Palace Hub",
    description:
        "Explore upcoming MBBS Admission Gateway events hosted by Study Palace Hub across India.",
};

// Event records and their lifecycle (upcoming → ongoing → past) are read on each request, so expired events
// leave the list without a rebuild or a manual refresh.
export const dynamic = "force-dynamic";

// Website Pages CMS: a published version (Admin › Website pages) replaces the original page below,
// rendered with the same components; without one the original page is shown unchanged.
export default async function UpcomingEventPage() {
  const live = await liveEvents();
  const eventCards = live.upcoming;
  const published = await getPublishedSitePage("upcoming-events");
  // The published Website Pages version keeps its headings, visibility and layout; its cards are the live Event records.
  if (published) return <SitePageRenderer pageKey="upcoming-events" sections={withLiveEvents(published, live)} />;

    return (
        <div
            className="flex flex-col"
            style={{
                background:
                    "linear-gradient(90deg, #e4f4eb 0%, #e9f0fe 100%)",
            }}
        >
            {/* ── Banner ── */}
            <PageBanner
                title="Upcoming Events"
                subtitle="Join us at an MBBS Admission Gateway seminar near you. Meet our counsellors, explore top universities, and take the first step towards your medical career abroad."
                backgroundImage="/home/about-graduation.jpg"
                overlayOpacity={0.5}
            />

            {/* ── Upcoming Events Grid ── */}
            {/* Live Event records (published, current). When none exist the grid is not shown: no demo cards. */}
            {eventCards.length > 0 && <UpcomingEventsGrid events={eventCards} />}

            {/* ── Previous Events (Past Seminars) ── */}
            {live.previous.length > 0 && <PreviousEventsSection groups={live.previous} />}
        </div>
    );
}
