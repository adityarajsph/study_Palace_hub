import type { ReactNode } from "react";
import AdminSidebar from "@/components/cms/AdminSidebar";
import AdminPageHeader, { type Crumb } from "@/components/cms/AdminPageHeader";

/**
 * Admin screen shell: the shared sidebar plus the consistent page header. Without `title` only the
 * sidebar is rendered (for screens that bring their own header, e.g. Global Components › Footer).
 */
export default function UniversityWorkspaceShell({ title, crumbs, description, actions, children }: { title?: string; crumbs?: Crumb[]; description?: string; actions?: ReactNode; children: ReactNode }) {
  return <div className="min-h-dvh bg-[#f5f7f6] text-slate-900">
    <AdminSidebar />
    {/* The desktop sidebar is a fixed 272px column (AdminSidebar). */}
    <div className="min-h-dvh lg:pl-[var(--admin-sidebar-w,264px)]">
      {title ? <>
        <AdminPageHeader crumbs={crumbs ?? [{ label: "Dashboard", href: "/admin/dashboard" }, { label: "University management" }]} title={title} description={description} actions={actions} />
        <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6 lg:px-8">{children}</main>
      </> : <div className="pt-14 lg:pt-0">{children}</div>}
    </div>
  </div>;
}
