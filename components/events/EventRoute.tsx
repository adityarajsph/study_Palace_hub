/**
 * One published event, rendered exactly as the former app/(site)/collections/events/[slug]/page.tsx did. Shared by the
 * root URL `/{slug}` and the legacy `/collections/events/{slug}` route. `path` is the address it is served at
 * (canonical and JSON-LD use it). Drafts, archived and unknown slugs return null (the caller shows 404).
 */
import type { Metadata } from "next";
import EventDetails, { type RelatedEventCard } from "@/components/events/EventDetails";
import { getPublishedEvent, listCurrentPublishedEvents } from "@/lib/cms/events/store";
import { DEFAULT_EVENT_TIMEZONE, formatEventWhen } from "@/lib/cms/events/dates";
import type { EventRecord } from "@/lib/cms/events/public";
import JsonLd from "@/components/seo/JsonLd";
import { siteOrigin } from "@/lib/cms/blogs/seo";


export async function eventMetadata(slug: string, path: string): Promise<Metadata> {
  const item = await getPublishedEvent(slug);
  if (!item) return { title: "Event not found | Study Palace Hub", robots: { index: false, follow: false } };
  const seo = item.event.seo;
  const title = seo.title || `${item.event.title} | Study Palace Hub`;
  const description = seo.description || item.event.subtitle || item.event.shortDescription || undefined;
  return {
    title, description,
    alternates: { canonical: seo.canonical || path },
    robots: { index: seo.robotsIndex, follow: seo.robotsFollow },
    openGraph: { title: seo.ogTitle || title, description: seo.ogDescription || description, images: seo.ogImage || item.event.featuredImage ? [seo.ogImage || item.event.featuredImage] : undefined, type: "website" },
  };
}

/** Event and breadcrumb structured data built only from published facts (no invented prices or claims). */
function structuredData(path: string, event: EventRecord, lifecycle: string) {
  // Configured public origin (NEXT_PUBLIC_SITE_URL), not a hard-coded domain.
  const SITE_URL = siteOrigin();
  const url = `${SITE_URL}${path}`;
  const offers = event.entryType === "free" || event.entryFee > 0 ? [{ "@type": "Offer", price: event.entryType === "free" ? "0" : String(event.entryFee), priceCurrency: event.currency || "INR", availability: lifecycle === "cancelled" ? "https://schema.org/SoldOut" : "https://schema.org/InStock", url }] : undefined;
  const location = event.mapUrl || event.venueName || event.city ? {
    "@type": event.eventMode === "online" ? "VirtualLocation" : "Place",
    ...(event.eventMode === "online" ? { url } : { name: event.venueName || event.city, address: { "@type": "PostalAddress", streetAddress: event.venueAddress || undefined, addressLocality: event.city || undefined, addressRegion: event.state || undefined, postalCode: event.postalCode || undefined, addressCountry: event.country || undefined } }),
  } : undefined;
  const eventData = {
    "@context": "https://schema.org", "@type": "Event", name: event.title, url, description: event.subtitle || event.shortDescription || undefined,
    startDate: event.startAt || undefined, endDate: event.endAt || undefined, eventStatus: lifecycle === "cancelled" ? "https://schema.org/EventCancelled" : lifecycle === "postponed" ? "https://schema.org/EventPostponed" : "https://schema.org/EventScheduled",
    eventAttendanceMode: event.eventMode === "online" ? "https://schema.org/OnlineEventAttendanceMode" : event.eventMode === "hybrid" ? "https://schema.org/MixedEventAttendanceMode" : "https://schema.org/OfflineEventAttendanceMode",
    location, image: event.featuredImage ? [event.featuredImage.startsWith("/") ? `${SITE_URL}${event.featuredImage}` : event.featuredImage] : undefined,
    organizer: { "@type": "Organization", name: event.organizer || "Study Palace Hub", url: SITE_URL }, offers,
  };
  const breadcrumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
    { "@type": "ListItem", position: 2, name: "Upcoming Events", item: `${SITE_URL}/collections/upcoming-event` },
    { "@type": "ListItem", position: 3, name: event.title, item: url },
  ] };
  return [eventData, breadcrumbs];
}

export async function renderEvent(slug: string, path: string): Promise<React.ReactNode | null> {
  const item = await getPublishedEvent(slug);
  if (!item) return null;
  const now = new Date();
  const related: RelatedEventCard[] = (await listCurrentPublishedEvents(now, 7))
    .filter((other) => other.slug !== slug)
    .slice(0, 6)
    .map((other) => ({
      slug: other.slug, title: other.event.title, city: other.event.city, venue: other.event.venueName,
      when: other.event.startAt ? formatEventWhen(other.event.startAt, other.event.timezone || DEFAULT_EVENT_TIMEZONE) : "",
      image: other.event.featuredImage, imageAlt: other.event.featuredImageAlt || other.event.title,
    }));
  const data = structuredData(path, item.event, item.lifecycle);
  return <>
    <JsonLd id="event-structured-data" data={data[0]} />
    <JsonLd id="event-breadcrumb-structured-data" data={data[1]} />
    <EventDetails event={item.event} slug={slug} lifecycle={item.lifecycle} related={related} />
  </>;
}
