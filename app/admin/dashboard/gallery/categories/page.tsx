import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";
import GalleryCategoriesManager from "@/components/cms/gallery/GalleryCategoriesManager";

export const dynamic = "force-dynamic";

/** Gallery categories: create, edit, reorder, show/hide and delete (with album reassignment). */
export default async function GalleryCategoriesPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.gallery.write"))) redirect("/admin/dashboard");
  const canManage = await hasAdminPermission(admin.id, "cms.gallery.categories.manage");
  return <UniversityWorkspaceShell title="Gallery categories" crumbs={[{ label: "Dashboard", href: "/admin/dashboard" }, { label: "Gallery", href: "/admin/dashboard/gallery" }, { label: "Categories" }]}
    description="Categories group albums on the public Gallery. Hidden categories are not shown to visitors.">
    <GalleryCategoriesManager canManage={canManage} />
  </UniversityWorkspaceShell>;
}
