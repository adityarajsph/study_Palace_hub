import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import BlogManagementClient from "@/components/cms/records/BlogManagementClient";

export const dynamic = "force-dynamic";
/** Edit Blog Post: the full-screen Blog Page Builder with the saved components loaded. */
export default async function EditBlogPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.blog.write"))) redirect("/admin/dashboard");
  const { id } = await params;
  return <BlogManagementClient mode="editor" postId={id} />;
}
