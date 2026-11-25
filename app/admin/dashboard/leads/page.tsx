import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";
import LeadsClient from "@/components/cms/leads/LeadsClient";

export const dynamic = "force-dynamic";

/**
 * Lead Management (`leads.read`). Every API it calls checks the permission itself; this page check
 * only avoids showing an empty screen to admins without access.
 */
export default async function LeadsPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "leads.read"))) redirect("/admin/dashboard");
  return (
    <UniversityWorkspaceShell title="Leads" crumbs={[{ label: "Dashboard", href: "/admin/dashboard" }, { label: "Lead management" }]} description="Enquiries and applications submitted on the website.">
      <LeadsClient />
    </UniversityWorkspaceShell>
  );
}
