import { redirect } from "next/navigation";
import { verifyAdmin } from "@/lib/cms/auth";
import CountryUniversitiesClient from "@/components/cms/records/CountryUniversitiesClient";
import UniversityWorkspaceShell from "@/components/cms/records/UniversityWorkspaceShell";

export const dynamic = "force-dynamic";
export default async function CountryUniversitiesPage() {
  if (!(await verifyAdmin())) redirect("/admin/login");
  return <UniversityWorkspaceShell title="Country Universities"><CountryUniversitiesClient /></UniversityWorkspaceShell>;
}
