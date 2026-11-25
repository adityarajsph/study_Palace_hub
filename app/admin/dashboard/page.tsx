import { redirect } from "next/navigation";
import DashboardClient from "@/components/cms/dashboardClient";
import { verifyAdmin } from "@/lib/cms/auth";

// Admin-only. Every /api/admin/* route also checks the session itself, so this
// redirect is a convenience, not the only protection.
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  if (!(await verifyAdmin())) redirect("/admin/login");
  return <DashboardClient />;
}
