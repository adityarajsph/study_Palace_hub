import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";
import BlogSectionTabs from "@/components/cms/records/blog/BlogSectionTabs";
import BlogTaxonomyManager from "@/components/cms/records/blog/BlogTaxonomyManager";

export const dynamic = "force-dynamic";
export default async function BlogAuthorsPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.blog.write"))) redirect("/admin/dashboard");
  return <UniversityWorkspaceShell title="Blog Authors" description="Author profiles shown on articles and author pages." crumbs={[{ label: "Dashboard", href: "/admin/dashboard" }, { label: "Blog", href: "/admin/dashboard/blogs" }, { label: "Authors" }]}><BlogSectionTabs active="authors" /><BlogTaxonomyManager kind="author" /></UniversityWorkspaceShell>;
}
