import type { Metadata } from "next";
import { redirect } from "next/navigation";
import LoginForm from "@/components/admin/LoginForm";
import { verifyAdmin } from "@/lib/cms/auth";

export const metadata: Metadata = {
  title: "Admin login | Study Palace",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  if (await verifyAdmin()) redirect("/admin/dashboard");
  return (
    <section className="flex min-h-[calc(100vh-7rem)] items-center
     justify-center bg-[#e8f0f9] px-5 py-12">
      <LoginForm />
    </section>
  );
}
