import Link from "next/link";

/** Secondary Blog navigation shown above every Blog management screen. Every entry is a working screen. */
const TABS = [
  { key: "all", label: "All", href: "/admin/dashboard/blogs" },
  { key: "published", label: "Published", href: "/admin/dashboard/blogs?status=published" },
  { key: "draft", label: "Drafts", href: "/admin/dashboard/blogs?status=draft" },
  { key: "scheduled", label: "Scheduled", href: "/admin/dashboard/blogs?status=scheduled" },
  { key: "in_review", label: "In review", href: "/admin/dashboard/blogs?status=in_review" },
  { key: "archived", label: "Archived", href: "/admin/dashboard/blogs?status=archived" },
  { key: "authors", label: "Authors", href: "/admin/dashboard/blogs/authors" },
  { key: "categories", label: "Categories", href: "/admin/dashboard/blogs/categories" },
  { key: "tags", label: "Tags", href: "/admin/dashboard/blogs/tags" },
  { key: "redirects", label: "Redirects", href: "/admin/dashboard/blogs/redirects" },
  { key: "import", label: "Legacy import", href: "/admin/dashboard/blogs/import" },
] as const;

export default function BlogSectionTabs({ active }: { active: string }) {
  return <nav aria-label="Blog sections" className="mb-5">
    <ul className="flex flex-wrap gap-x-1 border-b border-slate-200">{TABS.map((tab) => <li key={tab.key}>
      <Link href={tab.href} aria-current={tab.key === active ? "page" : undefined} className={`-mb-px block border-b-2 px-3 py-2 text-sm font-semibold ${tab.key === active ? "border-emerald-600 text-emerald-800" : "border-transparent text-slate-600 hover:text-slate-900"}`}>{tab.label}</Link>
    </li>)}</ul>
  </nav>;
}
