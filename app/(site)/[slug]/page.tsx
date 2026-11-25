/**
 * Root-level content URL `/{slug}` for every individual public record: universities, countries, country posts,
 * Blog articles, events and Gallery albums (lib/cms/root-slugs). Static routes (/about-us, /collections, /admin, …)
 * always win over this dynamic segment, and reserved words never resolve here.
 *
 * Resolution: exactly one record must own the slug (any status — drafts reserve their slug) and it must be public;
 * the page is then rendered by the same shared view its previous address used, with `/{slug}` as its canonical.
 * Otherwise a stored root redirect (a renamed record) is followed permanently, else 404.
 */
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { resolveRootSlug, rootRedirectTarget, withQuery, type RootSlugOwner } from "@/lib/cms/root-slugs/registry";
import { rootPath } from "@/lib/cms/root-slugs/rules";
import { blogArticleMetadata, renderBlogArticle } from "@/components/blog-details/BlogArticleRoute";
import { eventMetadata, renderEvent } from "@/components/events/EventRoute";
import { albumMetadata, renderAlbum } from "@/components/gallery/AlbumRoute";
import { renderUniversity, universityMetadata } from "@/components/universities/UniversityRoute";
import { countryMetadata, renderCountry } from "@/components/countries/CountryRoute";
import { countryPostMetadata, renderCountryPost } from "@/components/cms/public/CountryPostRoute";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };

const NOT_FOUND: Metadata = { title: "Page not found | Study Palace Hub", robots: { index: false, follow: false } };

async function metadataFor(owner: RootSlugOwner, slug: string): Promise<Metadata | null> {
  const path = rootPath(slug);
  switch (owner.type) {
    case "university": return universityMetadata(slug, path);
    case "country": return countryMetadata(slug, true);
    case "country-post": return countryPostMetadata(slug, path);
    case "blog": case "blog-legacy": return blogArticleMetadata(slug, path);
    case "event": return eventMetadata(slug, path);
    case "gallery-album": return albumMetadata(slug, path);
  }
}

async function pageFor(owner: RootSlugOwner, slug: string): Promise<React.ReactNode | null> {
  const path = rootPath(slug);
  switch (owner.type) {
    case "university": return renderUniversity(slug);
    case "country": return renderCountry(slug);
    case "country-post": return renderCountryPost(slug);
    case "blog": case "blog-legacy": {
      const result = await renderBlogArticle(slug, path);
      return "page" in result ? result.page : null;
    }
    case "event": return renderEvent(slug, path);
    case "gallery-album": return renderAlbum(slug, path);
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const owner = await resolveRootSlug(slug);
  return (owner && await metadataFor(owner, slug)) || NOT_FOUND;
}

export default async function RootContentPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const owner = await resolveRootSlug(slug);
  const page = owner ? await pageFor(owner, slug) : null;
  if (page) return page;
  // A renamed record: its previous root address permanently redirects to the current one — only when that address
  // renders now (a root URL with a public owner) or is a stored pre-migration address.
  const target = await rootRedirectTarget(slug);
  const targetRenders = target && (target.indexOf("/", 1) !== -1 || await resolveRootSlug(target.slice(1)));
  if (target && targetRenders) permanentRedirect(withQuery(target, await searchParams));
  notFound();
}
