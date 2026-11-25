import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import BlogManagementClient from "@/components/cms/records/BlogManagementClient";

export const dynamic = "force-dynamic";
/** Create Blog Post: the full-screen Blog Page Builder (same frame as the University Page Builder) with the Default Blog Template loaded. */
export default async function NewBlogPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.blog.write"))) redirect("/admin/dashboard");
  return <BlogManagementClient mode="editor" postId="new" />;
}
