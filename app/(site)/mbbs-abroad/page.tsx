import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { listPublishedPosts } from "@/lib/cms/posts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "MBBS Abroad | Study Palace Hub", description: "Explore published country specific MBBS abroad guides." };

export default async function MbbsAbroadIndex() {
  const posts = await listPublishedPosts();
  return <main className="min-h-[70vh] bg-slate-50 px-4 py-12 sm:px-8"><div className="mx-auto max-w-7xl"><header className="mb-8"><p className="text-sm font-bold uppercase tracking-[.16em] text-emerald-700">Study destination guides</p><h1 className="mt-2 text-3xl font-bold text-slate-900 sm:text-4xl">MBBS Abroad</h1><p className="mt-2 max-w-2xl text-slate-600">Browse country guides published by Study Palace Hub.</p></header>{posts.length?<div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{posts.map((post)=><article key={post.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">{post.featuredImage&&<Link href={`/mbbs-abroad/${post.slug}`} className="relative block h-52"><Image src={post.featuredImage} alt="" fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover"/></Link>}<div className="p-5"><p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{post.countryName}</p><h2 className="mt-2 text-xl font-bold text-slate-900"><Link href={`/mbbs-abroad/${post.slug}`} className="hover:text-emerald-800">{post.title}</Link></h2>{post.shortDescription&&<p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{post.shortDescription}</p>}<div className="mt-4 flex items-center justify-between text-xs text-slate-500"><span>{post.universityCount} universities</span><span>{post.publishedAt?new Date(post.publishedAt).toLocaleDateString():new Date(post.updatedAt).toLocaleDateString()}</span></div></div></article>)}</div>:<p className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-600">No published country guides are available yet.</p>}</div></main>;
}
