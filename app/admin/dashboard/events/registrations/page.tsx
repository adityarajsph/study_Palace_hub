import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";
import EventRegistrations from "@/components/cms/events/EventRegistrations";

export const dynamic = "force-dynamic";

/** Event registrations (personal data): readable with cms.events.registrations.read; status changes need the update permission. */
export default async function EventRegistrationsPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.events.registrations.read"))) redirect("/admin/dashboard");
  const canUpdate = await hasAdminPermission(admin.id, "cms.events.registrations.update");
  return <UniversityWorkspaceShell title="Event Registrations" crumbs={[{ label: "Dashboard", href: "/admin/dashboard" }, { label: "Collections", href: "/admin/dashboard/events" }, { label: "Event registrations" }]} description="Registrations submitted from the published Event pages. Personal information: handle with care.">
    <EventRegistrations canUpdate={canUpdate} />
  </UniversityWorkspaceShell>;
}
