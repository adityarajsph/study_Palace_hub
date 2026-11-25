"use client";

/**
 * "Website pages" items of the admin sidebar, in public Navbar order (lib/cms/site-pages/nav.ts),
 * with expandable About Us / Collections / Gallery groups. Home opens the Main Page editor and
 * Countries the country landing pages (All Countries → Edit Page).
 */
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, FileText, FolderOpen, Globe2, House, Images, Info, Mail, Scale } from "lucide-react";
import { WEBSITE_PAGES_NAV, type WebsiteNavItem } from "@/lib/cms/site-pages/nav";

const ICONS: Record<string, typeof FileText> = { Home: House, "About Us": Info, Collections: FolderOpen, Countries: Globe2, Gallery: Images, "Contact Us": Mail, "Legal & Information": Scale };
const TIPS: Record<string, string> = { Home: "Homepage — opens the Main Page editor", Countries: "Country landing pages — open a country, then Edit Page" };
const item = (active: boolean) => `flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${active ? "bg-emerald-50 text-emerald-900" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`;
const child = (active: boolean) => `block rounded-md px-3 py-1.5 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${active ? "bg-emerald-50 text-emerald-900" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`;

/** Entries that already have one canonical place in the sidebar (Homepage, Countries, Listing Page Designer); hidden here so no destination appears twice. */
export const DUPLICATE_LABELS_HIDDEN_IN_SIDEBAR = ["Home", "Countries", "Blog"];

export default function WebsitePagesNav({ onNavigate, hide = [] }: { onNavigate?: () => void; hide?: string[] }) {
  const pathname = usePathname() ?? "";
  const isActive = (href: string) => {
    // All Countries (university management) and Countries (landing pages) share /admin/dashboard/countries.
    if (href === "/admin/dashboard/countries") return pathname.startsWith("/admin/dashboard/countries") && pathname.includes("/edit-page");
    return pathname === href || pathname.startsWith(`${href}/`);
  };
  const groupActive = (entry: WebsiteNavItem) => "children" in entry && entry.children.some((link) => isActive(link.href));
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(WEBSITE_PAGES_NAV.filter((entry) => "children" in entry).map((entry) => [entry.label, groupActive(entry)])));
  return <nav id="website-pages-list" aria-label="Website pages" className="space-y-0.5">
    <style>{"@keyframes spx-nav-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}"}</style>
    {WEBSITE_PAGES_NAV.filter((entry) => !hide.includes(entry.label)).map((entry) => {
      const Icon = ICONS[entry.label] ?? FileText;
      if (!("children" in entry)) {
        const active = isActive(entry.href);
        return <Link key={entry.label} href={entry.href} title={TIPS[entry.label]} onClick={onNavigate} aria-current={active ? "page" : undefined} className={item(active)}><Icon size={16} className={`shrink-0 ${active ? "text-emerald-700" : "text-slate-400"}`} />{entry.label}</Link>;
      }
      const expanded = open[entry.label] ?? false;
      const id = `website-pages-${entry.label.toLowerCase().replace(/\s+/g, "-")}`;
      const highlighted = !expanded && groupActive(entry);
      return <div key={entry.label}>
        <button type="button" onClick={() => setOpen((current) => ({ ...current, [entry.label]: !expanded }))} aria-expanded={expanded} aria-controls={id} className={`${item(highlighted)} justify-between`}><span className="flex items-center gap-2.5"><Icon size={16} className={`shrink-0 ${highlighted ? "text-emerald-700" : "text-slate-400"}`} />{entry.label}</span><ChevronDown size={14} aria-hidden className={`shrink-0 text-slate-400 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} /></button>
        {expanded && <ul id={id} style={{ animation: "spx-nav-in .18s ease-out" }} className="ml-[1.35rem] mt-0.5 space-y-0.5 border-l border-slate-200 pl-2">
          {entry.children.filter((link) => !hide.includes(link.label)).map((link) => <li key={link.href}><Link href={link.href} title={TIPS[link.label]} onClick={onNavigate} aria-current={isActive(link.href) ? "page" : undefined} className={child(isActive(link.href))}>{link.label}</Link></li>)}
        </ul>}
      </div>;
    })}
  </nav>;
}
