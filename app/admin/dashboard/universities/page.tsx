import { redirect } from "next/navigation";
import { verifyAdmin } from "@/lib/cms/auth";
import UniversityRecordsClient from "@/components/cms/records/universityRecordsClient";

export const dynamic = "force-dynamic";
export default async function UniversityRecordsPage({ searchParams }: { searchParams: Promise<{ countryId?: string }> }) {
  if (!(await verifyAdmin())) redirect("/admin/login");
  const { countryId = "" } = await searchParams;
  return <UniversityRecordsClient initialCountryId={countryId} />;
}
