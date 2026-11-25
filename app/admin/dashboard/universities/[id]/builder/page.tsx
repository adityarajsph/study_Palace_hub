import { redirect } from "next/navigation";
import { verifyAdmin } from "@/lib/cms/auth";
import UniversityPageBuilderClient from "@/components/cms/records/UniversityPageBuilderClient";

export const dynamic = "force-dynamic";
/**
 * The builder is a full-screen editor with its own header (back link, save, preview, publish),
 * so it is not wrapped in the workspace shell. `?preview=1` is the private full-page draft preview.
 */
export default async function UniversityPageBuilderPage() {
  if (!(await verifyAdmin())) redirect("/admin/login");
  return <UniversityPageBuilderClient />;
}
