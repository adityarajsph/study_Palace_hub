import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";
import Link from "next/link";
import EventsDashboard from "@/components/cms/events/EventsDashboard";

export const dynamic = "force-dynamic";

/** Events management: statistics, filters, the Upcoming/Ongoing/Past/Drafts/Scheduled/Archived views and row actions. */
export default async function EventsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.events.write"))) redirect("/admin/dashboard");
  const { tab = "all" } = await searchParams;
  const canPublish = await hasAdminPermission(admin.id, "cms.events.publish");
  const canWrite = await hasAdminPermission(admin.id, "cms.events.write");
  return <UniversityWorkspaceShell title="Events" crumbs={[{ label: "Dashboard", href: "/admin/dashboard" }, { label: "Collections", href: "/admin/dashboard/events" }, { label: "Events" }]} description="Upcoming MBBS events: drafts, publication, lifecycle and registrations. The public Event pages use the same published records." actions={<Link href="/admin/dashboard/events/new" className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800">Create Event</Link>}>
    <EventsDashboard initialTab={tab} canPublish={canPublish} canWrite={canWrite} />
  </UniversityWorkspaceShell>;
}
