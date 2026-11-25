import { redirect } from "next/navigation";
import { verifyAdmin } from "@/lib/cms/auth";
import UniversityCountriesClient from "@/components/cms/records/UniversityCountriesClient";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";

export const dynamic = "force-dynamic";
export default async function CountryRecordsPage() {
  if (!(await verifyAdmin())) redirect("/admin/login");
  return <UniversityWorkspaceShell title="All Countries"><UniversityCountriesClient /></UniversityWorkspaceShell>;
}
