import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/drizzle";
import { cmsPages, countries } from "@/drizzle/schema";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";

export const dynamic = "force-dynamic";
export default async function PageBuilderIndex() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.posts.read"))) redirect("/admin/dashboard");
  let posts: Array<{ id: string; title: string; slug: string; status: string; updatedAt: Date; countryName: string | null }> = [];
  let error = "";
  try {
    posts = await getDb().select({ id: cmsPages.id, title: cmsPages.title, slug: cmsPages.slug, status: cmsPages.status, updatedAt: cmsPages.updatedAt, countryName: countries.name })
      .from(cmsPages).leftJoin(countries, eq(cmsPages.countryId, countries.id)).where(eq(cmsPages.contentType, "post")).orderBy(desc(cmsPages.updatedAt), asc(cmsPages.title));
  } catch { error = "The page builder could not load posts from PostgreSQL."; }
  return <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-8"><div className="mx-auto max-w-6xl"><div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><Link href="/admin/dashboard" className="text-xs font-semibold text-slate-400 hover:text-emerald-700">CMS / Dashboard</Link><h1 className="mt-2 text-2xl font-bold text-slate-900">Page Builder</h1><p className="mt-1 text-sm text-slate-500">Choose a country post to configure its reusable sections.</p></div><Link href="/admin/dashboard/posts?new=1" className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white">Create Post</Link></div>{error&&<p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{posts.map((post)=><Link key={post.id} href={`/admin/dashboard/posts/${post.id}?tab=builder`} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow"><span className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{post.countryName??"Unassigned country"}</span><h2 className="mt-2 font-bold text-slate-900">{post.title}</h2><p className="mt-1 truncate text-sm text-slate-500">/mbbs-abroad/{post.slug}</p><div className="mt-4 flex justify-between text-xs text-slate-500"><span className="capitalize">{post.status}</span><span>Updated {new Date(post.updatedAt).toLocaleDateString()}</span></div></Link>)}</div>{!posts.length&&!error&&<p className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-600">No post records yet. Create a post to start building a page.</p>}</div></main>;
}
