import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";
import BlogSectionTabs from "@/components/cms/records/blog/BlogSectionTabs";
import BlogTaxonomyManager from "@/components/cms/records/blog/BlogTaxonomyManager";

export const dynamic = "force-dynamic";
export default async function BlogCategoriesPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.blog.write"))) redirect("/admin/dashboard");
  return <UniversityWorkspaceShell title="Blog Categories" description="Topic and country categories for Blog articles." crumbs={[{ label: "Dashboard", href: "/admin/dashboard" }, { label: "Blog", href: "/admin/dashboard/blogs" }, { label: "Categories" }]}><BlogSectionTabs active="categories" /><BlogTaxonomyManager kind="category" /></UniversityWorkspaceShell>;
}
