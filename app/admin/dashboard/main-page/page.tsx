import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import HomepageEditorClient from "@/components/cms/homepage/HomepageEditorClient";

export const dynamic = "force-dynamic";
/** Main Page: homepage component manager and editor. `?preview=1` is the private full-page draft preview. */
export default async function MainPageEditorPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.pages.write"))) redirect("/admin/dashboard");
  return <HomepageEditorClient />;
}
