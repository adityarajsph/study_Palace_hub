import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import CountryPageEditorClient from "@/components/cms/records/CountryPageEditorClient";

export const dynamic = "force-dynamic";
/** Country landing page editor (All Countries -> Edit Page). `?preview=1` is the private full-page draft preview. */
export default async function CountryPageEditorPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.countries.write"))) redirect("/admin/dashboard/countries");
  return <CountryPageEditorClient />;
}
