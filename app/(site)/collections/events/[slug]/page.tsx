import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getEventRedirect } from "@/lib/cms/events/store";
import { eventMetadata, renderEvent } from "@/components/events/EventRoute";
import { resolveRootSlug, typedRootRedirect, withQuery } from "@/lib/cms/root-slugs/registry";
import { legacyEventPath } from "@/lib/cms/root-slugs/rules";

/**
 * Legacy Event Details address. Events now live at the root URL `/{slug}`: this route permanently redirects there
 * whenever the root URL renders this event, and only renders it itself when it cannot (a slug collision).
 * Shows only PUBLISHED revisions; drafts, archived and unknown slugs return 404.
 */
export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  return eventMetadata(slug, legacyEventPath(slug));
}

export default async function EventPage({ params, searchParams }: { params: Params; searchParams?: Search }) {
  const { slug } = await params;
  const query = await searchParams;
  if ((await resolveRootSlug(slug))?.type === "event") permanentRedirect(withQuery(`/${slug}`, query));
  const page = await renderEvent(slug, legacyEventPath(slug));
  if (page) return page;
  // An address whose slug changed while it was live keeps working through a permanent redirect.
  const target = await getEventRedirect(legacyEventPath(slug));
  if (target) {
    const targetSlug = target.slice("/collections/events/".length);
    permanentRedirect(withQuery((await resolveRootSlug(targetSlug))?.type === "event" ? `/${targetSlug}` : target, query));
  }
  const rootTarget = await typedRootRedirect(slug, ["event"]);
  if (rootTarget) permanentRedirect(withQuery(rootTarget, query));
  notFound();
}
