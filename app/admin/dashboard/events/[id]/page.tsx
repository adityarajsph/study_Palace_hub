import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import EventPageBuilder from "@/components/cms/events/EventPageBuilder";

export const dynamic = "force-dynamic";

/** Edit Event (Page Builder). The stored draft and version are loaded by the builder through the Event API. */
export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.events.write"))) redirect("/admin/dashboard");
  const { id } = await params;
  const canPublish = await hasAdminPermission(admin.id, "cms.events.publish");
  const canWrite = await hasAdminPermission(admin.id, "cms.events.write");
  return <EventPageBuilder key={id} eventId={id} canPublish={canPublish} canWrite={canWrite} />;
}
