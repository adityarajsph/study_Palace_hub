import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";
import BlogSectionTabs from "@/components/cms/records/blog/BlogSectionTabs";
import BlogRedirectsManager from "@/components/cms/records/blog/BlogRedirectsManager";

export const dynamic = "force-dynamic";
export default async function BlogRedirectsPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.blog.write"))) redirect("/admin/dashboard");
  return <UniversityWorkspaceShell title="Blog Redirects" description="Permanent redirects for changed Blog article URLs." crumbs={[{ label: "Dashboard", href: "/admin/dashboard" }, { label: "Blog", href: "/admin/dashboard/blogs" }, { label: "Redirects" }]}><BlogSectionTabs active="redirects" /><BlogRedirectsManager /></UniversityWorkspaceShell>;
}
