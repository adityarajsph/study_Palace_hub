import Link from "next/link";
import { notFound } from "next/navigation";
import PageBanner from "@/components/ui/PageBanner";
import BlogCard from "@/components/blog-details/BlogCard";
import OptionalImage from "@/components/ui/OptionalImage";
import { getActiveAuthorBySlug, getPublishedBlogs } from "@/lib/cms/blogs/store";
import { blogPath, siteOrigin } from "@/lib/cms/blogs/seo";
import JsonLd from "@/components/seo/JsonLd";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

/** Public author profile: genuine profile fields only (nothing is invented) and the author's published articles. */
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const author = await getActiveAuthorBySlug(slug);
  if (!author) return { title: "Author | Study Palace Hub Blog" };
  return {
    title: `${author.name} | Study Palace Hub Blog`,
    description: author.bio.slice(0, 160) || `Articles by ${author.name} on the Study Palace Hub blog.`,
    alternates: { canonical: `${siteOrigin()}/collections/blog/author/${author.slug}` },
  };
}

export default async function BlogAuthorPage({ params }: Props) {
  const { slug } = await params;
  const author = await getActiveAuthorBySlug(slug);
  if (!author) notFound();
  const articles = (await getPublishedBlogs()).filter(({ article }) => article.authorId === author.id);
  const social = Object.entries(author.social ?? {}).filter(([, url]) => typeof url === "string" && /^https:\/\//i.test(url));
  const person = { "@context": "https://schema.org", "@type": "Person", name: author.name, jobTitle: author.designation || undefined, description: author.bio || undefined, url: `${siteOrigin()}/collections/blog/author/${author.slug}`, sameAs: social.length ? social.map(([, url]) => url) : undefined };
  return <div className="flex flex-col" style={{ backgroundColor: "#f6f7fb" }}>
    <JsonLd id="author-structured-data" data={person} />
    <PageBanner title="Blog Author" subtitle={author.name} backgroundImage="/bg-doctor.jpg" overlayOpacity={0.7} />
    <div className="mx-auto w-full max-w-350 px-4 py-14 sm:px-8 lg:px-16">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-slate-500"><Link href="/collections/blog" className="hover:text-emerald-700">Blog</Link> <span aria-hidden>›</span> <span className="text-slate-700">{author.name}</span></nav>
      <section className="flex flex-col gap-6 rounded-3xl bg-white p-6 shadow-sm sm:flex-row sm:items-start sm:p-10" aria-labelledby="author-name">
        {author.photo && <div className="relative size-28 shrink-0 overflow-hidden rounded-full bg-slate-100 sm:size-36"><OptionalImage src={author.photo} alt={author.name} fill className="object-cover" sizes="144px" /></div>}
        <div className="min-w-0">
          <h1 id="author-name" className="text-3xl font-bold text-slate-900 sm:text-4xl">{author.name}</h1>
          {author.designation && <p className="mt-2 font-semibold text-emerald-700">{author.designation}</p>}
          {author.qualifications && <p className="mt-1 text-sm text-slate-500">{author.qualifications}</p>}
          {author.bio && <p className="mt-4 max-w-3xl whitespace-pre-line leading-7 text-slate-700">{author.bio}</p>}
          {social.length > 0 && <ul className="mt-4 flex flex-wrap gap-3">{social.map(([name, url]) => <li key={name}><a href={url} rel="noopener noreferrer me" target="_blank" className="text-sm font-semibold capitalize text-emerald-800 underline underline-offset-2">{name}</a></li>)}</ul>}
        </div>
      </section>
      <h2 className="mb-6 mt-12 text-2xl font-bold text-slate-900">Articles by {author.name}</h2>
      {articles.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{articles.map(({ article }) => <BlogCard key={article.slug} title={article.title} category={article.category} author={author.name} authorImg={author.photo || article.authorImage} date={article.publishDate} coverImg={article.featuredImage} href={blogPath(article.slug)} />)}</div>
        : <p className="rounded-2xl bg-white p-8 text-center text-slate-500">No published articles yet.</p>}
    </div>
  </div>;
}
