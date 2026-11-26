import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import UniversityNavigationLink from "@/components/universities/UniversityNavigationLink";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { resolveRootSlug, typedRootRedirect, withQuery } from "@/lib/cms/root-slugs/registry";
import { getCmsRedirect, getPublishedPost, resolveCmsRedirectPath } from "@/lib/cms/posts";
import StructuredContent from "@/components/cms/records/StructuredContent";
import type { JSONContent } from "@tiptap/core";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };
function metadataBaseForSite() {
  try { return new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://studypalacehub.com"); }
  catch { return new URL("https://studypalacehub.com"); }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) return { title: "Post not found | Study Palace Hub" };
  const title = post.seoTitle || post.title;
  const description = post.seoDescription || post.shortDescription || undefined;
  return {
    metadataBase: metadataBaseForSite(), title, description,
    keywords: post.seoKeywords?.split(",").map((word) => word.trim()).filter(Boolean),
    alternates: { canonical: post.canonicalUrl || `/mbbs-abroad/${post.slug}` },
    openGraph: { title, description, type: "article", images: post.socialImage || post.featuredImage ? [post.socialImage || post.featuredImage!] : undefined, publishedTime: post.publishedAt?.toISOString() },
  };
}

type PostSection = { sectionType: string; sectionName: string | null; content: Record<string, unknown> };
const textValue = (value: unknown) => typeof value === "string" ? value : "";
const stringItems = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

export default async function PostDetailPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  // Country posts now live at the root URL `/{slug}`: permanent redirect once the root URL renders this post.
  if (post) { const owner = await resolveRootSlug(slug); if (owner?.type === "country-post" && owner.id === post.id) permanentRedirect(withQuery(`/${slug}`, await searchParams)); }
  if (!post) {
    const oldPath = `/posts/${slug}`;
    if (await getCmsRedirect(oldPath)) redirect(await resolveCmsRedirectPath(oldPath));
    const rootTarget = await typedRootRedirect(slug, ["country-post"]);
    if (rootTarget) permanentRedirect(withQuery(rootTarget, await searchParams));
    notFound();
  }
  const sections = post.sections as PostSection[];
  const hasUniversitySection = sections.some((section) => section.sectionType === "top-universities");
  return <main className="min-h-screen bg-slate-50">
    <header className="relative isolate flex min-h-[360px] items-end overflow-hidden bg-slate-950 px-5 py-12 text-white sm:min-h-[460px] sm:px-10">
      {post.featuredImage&&<><Image src={post.featuredImage} alt="" fill priority sizes="100vw" className="-z-20 object-cover" /><div className="absolute inset-0 -z-10 bg-slate-950/65" /></>}
      <div className="mx-auto w-full max-w-6xl"><Link href={`/countries/${post.countrySlug}`} className="text-sm font-semibold text-emerald-300 hover:underline">{post.countryName}</Link><h1 className="mt-3 max-w-4xl text-3xl font-bold leading-tight sm:text-5xl">{post.title}</h1>{post.shortDescription&&<p className="mt-4 max-w-3xl text-base leading-7 text-white/85 sm:text-lg">{post.shortDescription}</p>}</div>
    </header>
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:py-14">
      <article className="min-w-0">
        {post.mainContent&&<div className="whitespace-pre-wrap text-base leading-8 text-slate-700">{post.mainContent}</div>}
        <StructuredContent content={post.contentDocument as JSONContent|null} />
        <div className="space-y-8">{sections.map((section) => {
          const heading = textValue(section.content.heading) || section.sectionName || "";
          const body = textValue(section.content.body);
          const items = stringItems(section.content.items);
          const faqs = Array.isArray(section.content.faqs) ? section.content.faqs.filter((item): item is {question:string;answer:string} => typeof item === "object" && item !== null && typeof (item as {question?:unknown}).question === "string" && typeof (item as {answer?:unknown}).answer === "string") : [];
          if (section.sectionType === "top-universities") return <section key={section.sectionType + heading}><h2 className="text-2xl font-bold text-slate-900">{heading || "Universities"}</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">{post.universities.map((university) => <UniversityNavigationLink key={university.id} href={`/${university.slug}`} className="rounded-xl border border-slate-200 bg-white p-4 font-semibold text-slate-800 hover:border-emerald-300 hover:text-emerald-800">{university.name}{university.city&&<span className="mt-1 block text-sm font-normal text-slate-500">{university.city}</span>}</UniversityNavigationLink>)}</div></section>;
          return <section key={`${section.sectionType}-${heading}`} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"><h2 className="text-2xl font-bold text-slate-900">{heading}</h2>{body&&<p className="mt-4 whitespace-pre-wrap text-base leading-8 text-slate-700">{body}</p>}{items.length>0&&<ul className="mt-4 space-y-3">{items.map((item,index)=><li key={index} className="flex gap-3 text-base leading-7 text-slate-700"><span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-emerald-600" />{item}</li>)}</ul>}{faqs.length>0&&<div className="mt-4 divide-y divide-slate-200">{faqs.map((faq,index)=><details key={index} className="py-4"><summary className="cursor-pointer font-semibold text-slate-900">{faq.question}</summary><p className="mt-3 whitespace-pre-wrap text-slate-600">{faq.answer}</p></details>)}</div>}</section>;
        })}</div>
        {!hasUniversitySection && post.universities.length > 0 && <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"><h2 className="text-2xl font-bold text-slate-900">Universities to explore</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">{post.universities.map((university) => <UniversityNavigationLink key={university.id} href={`/${university.slug}`} className="rounded-xl border border-slate-200 bg-white p-4 font-semibold text-slate-800 hover:border-emerald-300 hover:text-emerald-800">{university.name}{university.city && <span className="mt-1 block text-sm font-normal text-slate-500">{university.city}</span>}</UniversityNavigationLink>)}</div></section>}
      </article>
      <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Study destination</p><Link href={`/countries/${post.countrySlug}`} className="mt-2 block text-lg font-bold text-emerald-800 hover:underline">{post.countryName}</Link><p className="mt-4 text-sm text-slate-600">{post.universities.length} associated universities</p><Link href={`/universities?country=${encodeURIComponent(post.countrySlug)}`} className="mt-4 inline-block text-sm font-semibold text-blue-700 hover:underline">Browse universities</Link></aside>
    </div>
  </main>;
}
