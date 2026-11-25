import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import GlobalFooterEditorClient from "@/components/cms/global/GlobalFooterEditorClient";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";

export const dynamic = "force-dynamic";

export default async function GlobalFooterPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.pages.write"))) redirect("/admin/dashboard");
  // The editor keeps its own header and toolbar; the shell adds the shared sidebar.
  return <UniversityWorkspaceShell><GlobalFooterEditorClient /></UniversityWorkspaceShell>;
}