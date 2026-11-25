import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";
import BlogSectionTabs from "@/components/cms/records/blog/BlogSectionTabs";
import BlogManagementClient from "@/components/cms/records/BlogManagementClient";

export const dynamic = "force-dynamic";
export default async function BlogsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.blog.write"))) redirect("/admin/dashboard");
  const { status = "all" } = await searchParams;
  const safeStatus = ["all", "draft", "published", "scheduled", "in_review", "archived"].includes(status) ? status : "all";
  return <UniversityWorkspaceShell title="All Blog Posts" crumbs={[{ label: "Dashboard", href: "/admin/dashboard" }, { label: "Collections", href: "/admin/dashboard/blogs" }, { label: "Blog posts" }]} description="Independent draft and published articles for the Collections blog."><BlogSectionTabs active={safeStatus} /><BlogManagementClient key={safeStatus} mode="list" initialStatus={safeStatus} /></UniversityWorkspaceShell>;
}
