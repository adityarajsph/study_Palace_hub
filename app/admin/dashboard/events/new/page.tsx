import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import EventPageBuilder from "@/components/cms/events/EventPageBuilder";

export const dynamic = "force-dynamic";

/** Create Event: the saved professional component designs load automatically; nothing is saved until Save Draft. */
export default async function NewEventPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.events.write"))) redirect("/admin/dashboard");
  return <EventPageBuilder eventId={null} />;
}
