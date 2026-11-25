import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import PostWorkspace from "@/components/cms/records/PostWorkspace";

export const dynamic = "force-dynamic";
export default async function PostWorkspacePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.posts.read"))) redirect("/admin/dashboard");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return <PostWorkspace postId={id} initialTab={query.tab} />;
}
