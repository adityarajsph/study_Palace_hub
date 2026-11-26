import { redirect } from "next/navigation";
import { verifyAdmin } from "@/lib/cms/auth";
import MediaLibraryClient from "@/components/cms/media/MediaLibraryClient";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";

export const dynamic = "force-dynamic";
export default async function MediaLibraryPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  return <UniversityWorkspaceShell title="Media Library" crumbs={[{ label: "Dashboard", href: "/admin/dashboard" }, { label: "Media" }]} description="Images and PDF documents used across the website."><MediaLibraryClient /></UniversityWorkspaceShell>;
}
