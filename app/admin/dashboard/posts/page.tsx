import { redirect } from "next/navigation";
import { verifyAdmin } from "@/lib/cms/auth";
import PostsClient from "@/components/cms/records/postsClient";

export const dynamic = "force-dynamic";
export default async function PostsPage({ searchParams }: { searchParams: Promise<{ status?: string; new?: string }> }) {
  if (!(await verifyAdmin())) redirect("/admin/login");
  const params = await searchParams;
  const status = ["all", "draft", "published", "archived"].includes(params.status ?? "") ? params.status! : "all";
  return <PostsClient initialStatus={status} initialNew={params.new === "1"} />;
}
