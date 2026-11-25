/**
 * Consistent header for CMS screens that sit beside the admin sidebar: breadcrumb, page title,
 * optional description, "Preview website" and page actions. No hooks, so it works in server and
 * client components alike. (Full-screen editors keep their own toolbars.)
 */
import type { ReactNode } from "react";
import { ChevronRight, ExternalLink } from "lucide-react";

export type Crumb = { label: string; href?: string };

export default function AdminPageHeader({ crumbs, title, description, actions, previewHref = "/" }: { crumbs: Crumb[]; title: string; description?: string; actions?: ReactNode; previewHref?: string }) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
        <div className="min-w-0 pl-12 lg:pl-0">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-xs text-slate-400">
            {crumbs.map((crumb, index) => <span key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1">
              {index > 0 && <ChevronRight size={12} className="shrink-0" aria-hidden />}
              {crumb.href ? <a href={crumb.href} className="truncate font-medium hover:text-emerald-800">{crumb.label}</a> : <span className="truncate font-medium">{crumb.label}</span>}
            </span>)}
          </nav>
          <h1 className="mt-0.5 truncate text-lg font-bold tracking-tight text-slate-900 sm:text-xl">{title}</h1>
          {description && <p className="hidden truncate text-xs text-slate-500 sm:block">{description}</p>}
        </div>
        <div className="flex items-center gap-2">
          <a href={previewHref} target="_blank" rel="noreferrer" aria-label="Preview website" title="Open the public website in a new tab" className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:px-3.5"><ExternalLink size={15} /><span className="hidden sm:inline">Preview website</span></a>
          {actions}
        </div>
      </div>
    </header>
  );
}
