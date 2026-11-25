/**
 * /gallery/images/[slug] — legacy album address. Albums now live at the root URL `/{slug}`: this route permanently
 * redirects there whenever the root URL renders this album, and only renders it itself when it cannot (a slug
 * collision). Drafts, archived albums and albums in hidden categories are not found (404).
 */
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { albumMetadata, renderAlbum } from "@/components/gallery/AlbumRoute";
import { getCmsRedirect } from "@/lib/cms/posts";
import { resolveRootSlug, typedRootRedirect, withQuery } from "@/lib/cms/root-slugs/registry";
import { legacyAlbumPath } from "@/lib/cms/root-slugs/rules";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  return albumMetadata(slug, legacyAlbumPath(slug));
}

export default async function GalleryAlbumPage({ params, searchParams }: Params) {
  const { slug } = await params;
  const query = await searchParams;
  if ((await resolveRootSlug(slug))?.type === "gallery-album") permanentRedirect(withQuery(`/${slug}`, query));
  const page = await renderAlbum(slug, legacyAlbumPath(slug));
  if (page) return page;
  // A renamed album: earlier nested redirects, then root-level ones (single hop to the current address).
  const nested = await getCmsRedirect(legacyAlbumPath(slug));
  if (nested?.startsWith("/gallery/images/")) {
    const targetSlug = nested.slice("/gallery/images/".length);
    permanentRedirect(withQuery((await resolveRootSlug(targetSlug))?.type === "gallery-album" ? `/${targetSlug}` : nested, query));
  }
  const rootTarget = await typedRootRedirect(slug, ["gallery-album"]);
  if (rootTarget) permanentRedirect(withQuery(rootTarget, query));
  notFound();
}
