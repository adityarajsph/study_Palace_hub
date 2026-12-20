import { notFound, permanentRedirect } from "next/navigation";
import { countryMetadata, renderCountry } from "@/components/countries/CountryRoute";
import { getCountryRecord } from "@/lib/cms/records";
import { resolveRootSlug, withQuery } from "@/lib/cms/root-slugs/registry";

/**
 * Legacy country landing address (including the old aliases such as /countries/russia). Countries now live at the
 * root URL `/{country slug}`: this route permanently redirects there whenever the root URL renders this country,
 * and only renders the page itself when it cannot (a slug shared with another record — see
 * work/root-slug-migration/) or for the built-in pages that have no country record.
 */
export const revalidate = 300;
type PageProps = { params: Promise<{ slug: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  const metadata = await countryMetadata(slug, false);
  if (!metadata) notFound();
  return metadata;
}

export default async function CountryPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const record = await getCountryRecord(slug);
  if (record?.isActive) {
    const owner = await resolveRootSlug(record.slug);
    if (owner?.type === "country" && owner.id === record.id) permanentRedirect(withQuery(`/${record.slug}`, await searchParams));
  }
  const page = await renderCountry(slug, false);
  if (!page) notFound();
  return page;
}
