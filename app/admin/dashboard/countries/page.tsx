import { redirect } from "next/navigation";
import { adminPermissionKeys, verifyAdmin } from "@/lib/cms/auth";
import UniversityCountriesClient from "@/components/cms/records/UniversityCountriesClient";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";

export const dynamic = "force-dynamic";
export default async function CountryRecordsPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  // Create Country and Activate/Deactivate are offered only with this permission (the APIs behind them check it again).
  const canEditCountryPages = (await adminPermissionKeys(admin.id)).includes("cms.countries.write");
  return <UniversityWorkspaceShell title="All Countries"><UniversityCountriesClient canEditCountryPages={canEditCountryPages} /></UniversityWorkspaceShell>;
}
