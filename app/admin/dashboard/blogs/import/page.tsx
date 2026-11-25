import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";
import BlogSectionTabs from "@/components/cms/records/blog/BlogSectionTabs";
import BlogLegacyImport from "@/components/cms/records/blog/BlogLegacyImport";

export const dynamic = "force-dynamic";
export default async function BlogImportPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.blog.publish"))) redirect("/admin/dashboard");
  return <UniversityWorkspaceShell title="Legacy Blog Import" description="Import the original static Blog articles into the CMS (dry run first)." crumbs={[{ label: "Dashboard", href: "/admin/dashboard" }, { label: "Blog", href: "/admin/dashboard/blogs" }, { label: "Legacy Import" }]}><BlogSectionTabs active="import" /><BlogLegacyImport /></UniversityWorkspaceShell>;
}
