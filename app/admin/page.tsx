import { redirect } from "next/navigation";
import { verifyAdmin } from "@/lib/cms/auth";

export const dynamic = "force-dynamic";

export default async function AdminIndexPage() {
  redirect((await verifyAdmin()) ? "/admin/dashboard" : "/admin/login");
}
