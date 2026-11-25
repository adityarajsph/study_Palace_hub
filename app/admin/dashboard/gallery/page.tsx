import { redirect } from "next/navigation";
import Link from "next/link";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";
import GalleryAlbumsDashboard from "@/components/cms/gallery/GalleryAlbumsDashboard";

export const dynamic = "force-dynamic";

/** Gallery · Images: album statistics, filters, the All / Published / Drafts / Archived views and row actions. */
export default async function GalleryAlbumsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.gallery.write"))) redirect("/admin/dashboard");
  const { tab = "all" } = await searchParams;
  const canPublish = await hasAdminPermission(admin.id, "cms.gallery.publish");
  return <UniversityWorkspaceShell title="Gallery · Images" crumbs={[{ label: "Dashboard", href: "/admin/dashboard" }, { label: "Gallery" }, { label: "Images" }]}
    description="Photo albums for the public Image Gallery. Published albums appear automatically under their category."
    actions={<div className="flex gap-2">
      <Link href="/admin/dashboard/gallery/categories" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Categories</Link>
      <Link href="/admin/dashboard/gallery/new" className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800">Create Album</Link>
    </div>}>
    <GalleryAlbumsDashboard initialTab={tab} canPublish={canPublish} />
  </UniversityWorkspaceShell>;
}
