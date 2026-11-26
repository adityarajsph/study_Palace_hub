import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import UniversityNavigationLink from "@/components/universities/UniversityNavigationLink";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { resolveRootSlug, typedRootRedirect, withQuery } from "@/lib/cms/root-slugs/registry";
import PostPublicView from "@/components/cms/public/PostPublicView";
import { getCmsRedirect, getPublishedPost, resolveCmsRedirectPath } from "@/lib/cms/posts";
import { getPublishedUniversitiesForCountry } from "@/lib/cms/university-pages";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };
const metadataBase = () => { try { return new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://studypalacehub.com"); } catch { return new URL("https://studypalacehub.com"); } };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params; const post = await getPublishedPost(slug);
  if (!post) {
    const listing = await getPublishedUniversitiesForCountry(slug);
    if (!listing) return { title: "Page not found | Study Palace Hub" };
    const title = `MBBS in ${listing.country.name} | Study Palace Hub`;
    return { metadataBase: metadataBase(), title, description: `Explore published university pages for studying MBBS in ${listing.country.name}.`, alternates: { canonical: `/mbbs-abroad/${slug}` } };
  }
  const title=post.seoTitle||post.title;const description=post.seoDescription||post.shortDescription||undefined;
  return { metadataBase:metadataBase(),title,description,keywords:post.seoKeywords?.split(",").map((word)=>word.trim()).filter(Boolean),alternates:{canonical:post.canonicalUrl||`/mbbs-abroad/${post.slug}`},openGraph:{title,description,type:"article",images:post.socialImage||post.featuredImage?[post.socialImage||post.featuredImage!]:undefined,publishedTime:post.publishedAt?.toISOString()} };
}
export default async function MbbsAbroadPostPage({ params, searchParams }: Props) {
  const { slug }=await params;const post=await getPublishedPost(slug);
  // Country posts now live at the root URL `/{slug}`: permanent redirect once the root URL renders this post.
  if (post) { const owner = await resolveRootSlug(slug); if (owner?.type === "country-post" && owner.id === post.id) permanentRedirect(withQuery(`/${slug}`, await searchParams)); }
  if (!post) {
    const oldPath = `/mbbs-abroad/${slug}`;
    const destination = await getCmsRedirect(oldPath);
    if (destination) redirect(await resolveCmsRedirectPath(oldPath));
    const listingExists = await getPublishedUniversitiesForCountry(slug);
    const rootTarget = listingExists ? null : await typedRootRedirect(slug, ["country-post"]);
    if (rootTarget) permanentRedirect(withQuery(rootTarget, await searchParams));
  }
  const listing = await getPublishedUniversitiesForCountry(slug);
  if (!post && !listing) notFound();
  return <>
    {post && <PostPublicView post={post} />}
    {!post && listing && <main className="min-h-[60vh] bg-slate-50 px-5 py-12 sm:px-8 sm:py-16"><div className="mx-auto max-w-6xl"><p className="text-sm font-semibold text-emerald-800">MBBS Abroad <span className="mx-1 text-slate-400">/</span> {listing.country.name}</p><h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-5xl">MBBS in {listing.country.name}</h1><p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">Explore universities with published Study Palace Hub pages.</p></div></main>}
    {listing && listing.universities.length > 0 && <section className="bg-slate-50 px-5 pb-14 sm:px-8 sm:pb-20"><div className="mx-auto max-w-6xl"><div className="mb-6 flex items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.14em] text-emerald-700">{listing.country.name}</p><h2 className="mt-1 text-2xl font-bold text-slate-950 sm:text-3xl">Universities</h2></div><span className="text-sm text-slate-500">{listing.universities.length} published</span></div><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{listing.universities.map((university) => <UniversityNavigationLink key={university.id} href={`/${university.slug}`} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"><div className="relative h-48 bg-slate-100">{university.featuredImage && <Image src={university.featuredImage} alt="" fill unoptimized sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover transition group-hover:scale-[1.02]" />}</div><div className="p-5"><h3 className="text-lg font-bold text-slate-900 group-hover:text-emerald-800">{university.name}</h3>{university.city && <p className="mt-1 text-sm text-slate-500">{university.city}</p>}{university.description && <p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-600">{university.description}</p>}<span className="mt-4 inline-flex text-sm font-semibold text-emerald-800">View university page →</span></div></UniversityNavigationLink>)}</div></div></section>}
  </>;
}
