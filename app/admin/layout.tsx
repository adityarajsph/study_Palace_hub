import type { ReactNode } from "react";
import { AdminFeedbackProvider } from "@/components/cms/AdminFeedbackProvider";

export const metadata = {
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminFeedbackProvider><div className="min-h-screen bg-gray-50">{children}</div></AdminFeedbackProvider>;
}
