"use client";

/**
 * Admin sidebar shared by every CMS screen (dashboard overview, module pages and the page builders' shells).
 *
 * Structure: OVERVIEW · CONTENT MANAGEMENT · WEBSITE APPEARANCE · ASSETS · ACCOUNT. Status views (Drafts, Published,
 * Scheduled, Archived, ...) are not sidebar items: they are tabs inside each module dashboard. Every item is shown only
 * when the signed-in administrator holds the permission the page itself checks; the server still enforces access.
 *
 * Desktop (lg+): a collapsible column (expanded 264px, collapsed 72px). The width is published as the CSS variable
 * --admin-sidebar-w, so the content area beside it expands and contracts with no duplicate offsets. Preferences (collapsed
 * column, expanded groups) are stored in localStorage and read through useSyncExternalStore, so the server markup and the
 * first client render are identical (no hydration mismatch). Below lg the sidebar is a drawer (hamburger, Escape, backdrop).
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen, CalendarDays, ChevronDown, FolderOpen, FolderTree, Globe, Images, Inbox, Layers, LayoutDashboard, LogOut, Map, Menu,
  PanelLeftClose, PanelLeftOpen, PanelTop, PanelsTopLeft, Plus, Search, Ticket, X, FilePlus2, ImagePlus, House,
  GraduationCap, FileText, type LucideIcon,
} from "lucide-react";
import WebsitePagesNav, { DUPLICATE_LABELS_HIDDEN_IN_SIDEBAR } from "@/components/cms/WebsitePagesNav";

type Props = { email?: string; onLogout?: () => void; activeOverview?: boolean; onOverview?: () => void };
type Icon = ComponentType<{ size?: number; className?: string }> | LucideIcon;

/** One destination. `match` decides the highlight; `perm` is the permission the destination's page requires. */
type Leaf = { label: string; href: string; icon: Icon; perm?: string; match: (path: string) => boolean; title?: string };
type Group = { id: string; label: string; icon: Icon; children: Leaf[] | "website-pages" };
type Entry = Leaf | Group;

const WIDTH_EXPANDED = "264px";
const WIDTH_COLLAPSED = "72px";
const COLLAPSED_KEY = "admin-nav-collapsed";
const GROUPS_KEY = "admin-nav-groups";
const CHANGE_EVENT = "admin-nav-change";

const startsAt = (prefix: string) => (path: string) => path === prefix || path.startsWith(`${prefix}/`);
const exact = (href: string) => (path: string) => path === href;

/** The sidebar's full navigation (single source of truth). Routes are the real admin pages; nothing here is invented. */
const SECTIONS: Array<{ title: string; items: Entry[] }> = [
  { title: "Overview", items: [
    { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard, match: exact("/admin/dashboard") },
    { label: "Lead Management", href: "/admin/dashboard/leads", icon: Inbox, perm: "leads.read", match: startsAt("/admin/dashboard/leads"), title: "Enquiries and applications from the website" },
  ] },
  { title: "Content management", items: [
    { label: "Homepage", href: "/admin/dashboard/main-page", icon: House, perm: "cms.pages.write", match: startsAt("/admin/dashboard/main-page") },
    { id: "website-pages", label: "Website Pages", icon: Layers, children: "website-pages" } as Group,
    { id: "countries-universities", label: "Countries & Universities", icon: Map, children: [
      { label: "Total Countries", href: "/admin/dashboard/pages/countries", icon: PanelsTopLeft, perm: "cms.pages.write", match: exact("/admin/dashboard/pages/countries"), title: "Edit the public /countries listing page" },
      { label: "Countries", href: "/admin/dashboard/countries", icon: Globe, perm: "cms.countries.write", match: (p) => startsAt("/admin/dashboard/countries")(p) && !p.includes("/edit-page"), title: "Country pages and the universities in each country" },
      { label: "Universities", href: "/admin/dashboard/universities", icon: GraduationCap, perm: "cms.universities.write", match: startsAt("/admin/dashboard/universities") },
    ] } as Group,
    { id: "blogs", label: "Blogs", icon: BookOpen, children: [
      { label: "All Posts", href: "/admin/dashboard/blogs", icon: FileText, perm: "cms.blog.write", match: (p) => startsAt("/admin/dashboard/blogs")(p) && !p.endsWith("/new") },
      { label: "Create Post", href: "/admin/dashboard/blogs/new", icon: FilePlus2, perm: "cms.blog.write", match: (p) => p === "/admin/dashboard/blogs/new" },
      { label: "Listing Page Designer", href: "/admin/dashboard/pages/blog", icon: PanelsTopLeft, perm: "cms.pages.write", match: exact("/admin/dashboard/pages/blog"), title: "Design the public Blog listing page" },
    ] } as Group,
    { id: "events", label: "Events", icon: CalendarDays, children: [
      { label: "All Events", href: "/admin/dashboard/events", icon: CalendarDays, perm: "cms.events.write", match: exact("/admin/dashboard/events") },
      { label: "Create Event", href: "/admin/dashboard/events/new", icon: Plus, perm: "cms.events.write", match: exact("/admin/dashboard/events/new") },
      { label: "Registrations", href: "/admin/dashboard/events/registrations", icon: Ticket, perm: "cms.events.registrations.read", match: startsAt("/admin/dashboard/events/registrations") },
    ] } as Group,
    { id: "gallery", label: "Image Gallery", icon: Images, children: [
      { label: "All Albums", href: "/admin/dashboard/gallery", icon: FolderOpen, perm: "cms.gallery.write", match: (p) => startsAt("/admin/dashboard/gallery")(p) && !p.endsWith("/new") && !p.endsWith("/categories") },
      { label: "Create Album", href: "/admin/dashboard/gallery/new", icon: ImagePlus, perm: "cms.gallery.write", match: exact("/admin/dashboard/gallery/new") },
      { label: "Categories", href: "/admin/dashboard/gallery/categories", icon: FolderTree, perm: "cms.gallery.write", match: exact("/admin/dashboard/gallery/categories") },
    ] } as Group,
  ] },
  { title: "Website appearance", items: [
    { label: "Navbar", href: "/admin/dashboard/global/navbar", icon: PanelTop, perm: "cms.pages.write", match: startsAt("/admin/dashboard/global/navbar"), title: "The navigation bar shown on every page" },
    { label: "Footer", href: "/admin/dashboard/global/footer", icon: PanelsTopLeft, perm: "cms.pages.write", match: startsAt("/admin/dashboard/global/footer"), title: "The footer shown on every page" },
  ] },
  { title: "Assets", items: [
    { label: "Media Library", href: "/admin/dashboard/media", icon: Images, perm: "cms.media.read", match: startsAt("/admin/dashboard/media"), title: "Images and PDF documents" },
  ] },
];

const isGroup = (entry: Entry): entry is Group => "id" in entry;
const leafVisible = (leaf: Leaf, has: (perm: string) => boolean) => !leaf.perm || has(leaf.perm);

/** Flat list of every destination the administrator may open (used by search). */
function destinations(has: (perm: string) => boolean): Array<{ label: string; href: string; group: string }> {
  const out: Array<{ label: string; href: string; group: string }> = [];
  for (const section of SECTIONS) for (const entry of section.items) {
    if (isGroup(entry)) {
      if (entry.children === "website-pages") continue;
      for (const leaf of entry.children) if (leafVisible(leaf, has)) out.push({ label: leaf.label, href: leaf.href, group: entry.label });
    } else if (leafVisible(entry, has)) out.push({ label: entry.label, href: entry.href, group: section.title });
  }
  return out;
}

// Preferences are read from localStorage through useSyncExternalStore: the server snapshot is always the default.
const subscribe = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener(CHANGE_EVENT, notify);
  return () => { window.removeEventListener("storage", notify); window.removeEventListener(CHANGE_EVENT, notify); };
};
const subscribeDesktop = (notify: () => void) => {
  const query = window.matchMedia("(min-width: 1024px)");
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
const readDesktop = () => window.matchMedia("(min-width: 1024px)").matches;
const readCollapsed = () => { try { return window.localStorage.getItem(COLLAPSED_KEY) === "1"; } catch { return false; } };
const readGroups = () => { try { return window.localStorage.getItem(GROUPS_KEY) ?? "{}"; } catch { return "{}"; } };
const writeStorage = (key: string, value: string) => { try { window.localStorage.setItem(key, value); } catch { /* private mode: the preference simply is not kept */ } window.dispatchEvent(new Event(CHANGE_EVENT)); };

export default function AdminSidebar({ email, onLogout, activeOverview, onOverview }: Props) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [fetchedEmail, setFetchedEmail] = useState("");
  const [permissions, setPermissions] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const storedCollapsed = useSyncExternalStore(subscribe, readCollapsed, () => false);
  const desktop = useSyncExternalStore(subscribeDesktop, readDesktop, () => false);
  // Collapsed applies to the desktop column only; the mobile drawer always shows labels.
  const collapsed = storedCollapsed && desktop;
  const groupsJson = useSyncExternalStore(subscribe, readGroups, () => "{}");
  const storedGroups = (() => { try { return JSON.parse(groupsJson) as Record<string, boolean>; } catch { return {}; } })();
  const closeButton = useRef<HTMLButtonElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const shownEmail = email ?? fetchedEmail;
  const has = useCallback((perm: string) => permissions.includes(perm), [permissions]);

  // Permissions only decide which items are shown; every page and API checks access itself.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/me", { cache: "no-store" }).then((response) => response.ok ? response.json() : null)
      .then((payload) => {
        if (cancelled) return;
        setFetchedEmail(String(payload?.data?.email ?? ""));
        setPermissions(Array.isArray(payload?.data?.permissions) ? payload.data.permissions : []);
      })
      .catch(() => { /* the account block falls back to "Administrator" */ });
    return () => { cancelled = true; };
  }, []);

  // The content area beside the desktop column follows the sidebar width (CSS variable, set after mount).
  useEffect(() => {
    document.documentElement.style.setProperty("--admin-sidebar-w", collapsed ? WIDTH_COLLAPSED : WIDTH_EXPANDED);
  }, [collapsed]);

  // Drawer behaviour (below lg): Escape closes, the page behind does not scroll, the drawer closes on desktop widths.
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); openButton.current?.focus(); } };
    const media = window.matchMedia("(min-width: 1024px)");
    const onMedia = () => { if (media.matches) setOpen(false); };
    window.addEventListener("keydown", onKey);
    media.addEventListener("change", onMedia);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); media.removeEventListener("change", onMedia); document.body.style.overflow = previous; };
  }, [open]);

  async function logout() {
    if (onLogout) { onLogout(); return; }
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
  }

  const isLeafActive = (leaf: Leaf) => leaf.match(pathname);
  const groupContainsActive = (group: Group) => Array.isArray(group.children) && group.children.some(isLeafActive)
    || (group.children === "website-pages" && pathname.startsWith("/admin/dashboard/pages/") && !pathname.startsWith("/admin/dashboard/pages/blog") && !pathname.startsWith("/admin/dashboard/pages/countries"));
  /** A group is open when the administrator opened it, or when it holds the current page and was never closed by hand. */
  const groupOpen = (group: Group) => storedGroups[group.id] ?? groupContainsActive(group);
  const toggleGroup = (group: Group) => writeStorage(GROUPS_KEY, JSON.stringify({ ...storedGroups, [group.id]: !groupOpen(group) }));
  const toggleCollapsed = () => writeStorage(COLLAPSED_KEY, collapsed ? "0" : "1");

  const overviewActive = activeOverview ?? pathname === "/admin/dashboard";
  const results = query.trim() ? destinations(has).filter((item) => `${item.label} ${item.group}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8) : [];
  const go = (href: string) => { setQuery(""); setOpen(false); router.push(href); };

  const rowBase = "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-emerald-600/40";
  const rowState = (active: boolean) => active ? "bg-emerald-50 font-semibold text-emerald-900 ring-1 ring-emerald-100" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900";
  const iconState = (active: boolean) => `shrink-0 ${active ? "text-emerald-700" : "text-slate-400"}`;

  return <>
    <button ref={openButton} type="button" onClick={() => setOpen(true)} aria-label="Open navigation" aria-expanded={open} aria-controls="admin-sidebar" className="fixed left-4 top-3 z-30 grid h-10 w-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm lg:hidden"><Menu size={18} /></button>
    {open && <div onClick={close} aria-hidden className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" />}

    {/* Closed below lg: off-screen AND invisible, so its links are not in the keyboard tab order; visibility is in the transition so the slide-out still animates. */}
    <aside id="admin-sidebar" aria-label="Admin sidebar"
      className={`${open ? "translate-x-0" : "-translate-x-full max-lg:invisible"} fixed inset-y-0 left-0 z-50 flex w-[264px] max-w-[85vw] flex-col overflow-hidden border-r border-slate-200 bg-white transition-[transform,width,visibility] duration-200 ease-out lg:translate-x-0 lg:w-[var(--admin-sidebar-w,264px)]`}>
      {/* Brand and collapse control */}
      <div className={`flex items-center gap-2 py-4 ${collapsed ? "justify-center px-2" : "justify-between px-4"}`}>
        <Link href="/admin/dashboard" title="StudyPalaceHub Admin" className="flex min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-700 text-xs font-black tracking-tight text-white">SP</span>
          {!collapsed && <span className="min-w-0"><span className="block truncate text-[13px] font-bold text-slate-900">StudyPalaceHub</span><span className="block text-[11px] font-medium text-slate-500">Admin</span></span>}
        </Link>
        {!collapsed && <button type="button" onClick={toggleCollapsed} aria-label="Collapse sidebar" title="Collapse sidebar" className="hidden h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 lg:grid"><PanelLeftClose size={17} /></button>}
        <button ref={closeButton} type="button" onClick={close} aria-label="Close navigation" className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"><X size={18} /></button>
      </div>
      {collapsed && <button type="button" onClick={toggleCollapsed} aria-label="Expand sidebar" title="Expand sidebar" className="mx-auto mb-2 hidden h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 lg:grid"><PanelLeftOpen size={17} /></button>}

      {/* Search (expanded only) */}
      {!collapsed && <div className="relative px-3 pb-2">
        <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 focus-within:border-emerald-600 focus-within:bg-white">
          <Search size={14} className="shrink-0 text-slate-400" /><span className="sr-only">Search admin destinations</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && results[0]) go(results[0].href); if (event.key === "Escape") setQuery(""); }}
            placeholder="Search" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" />
        </label>
        {query.trim() && <ul className="absolute left-3 right-3 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg" aria-label="Search results">
          {results.length === 0 && <li className="px-3 py-2 text-xs text-slate-500">No destination matches.</li>}
          {results.map((item) => <li key={item.href}><button type="button" onClick={() => go(item.href)} className="flex w-full flex-col rounded-lg px-3 py-1.5 text-left hover:bg-emerald-50"><span className="text-[13px] font-semibold text-slate-800">{item.label}</span><span className="text-[11px] text-slate-500">{item.group}</span></button></li>)}
        </ul>}
      </div>}

      {/* Scrollable navigation */}
      <nav aria-label="Admin navigation" className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2 pb-3">
        {SECTIONS.map((section) => {
          const visibleEntries = section.items.filter((entry) => isGroup(entry) ? (entry.children === "website-pages" ? has("cms.pages.write") : entry.children.some((leaf) => leafVisible(leaf, has))) : leafVisible(entry, has));
          if (visibleEntries.length === 0) return null;
          return <div key={section.title} className="mt-3">
            {!collapsed && <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[.14em] text-slate-400">{section.title}</p>}
            {collapsed && <div className="mx-auto my-2 h-px w-8 bg-slate-200" aria-hidden />}
            <ul className="space-y-0.5">
              {visibleEntries.map((entry) => {
                if (!isGroup(entry)) {
                  const active = entry.href === "/admin/dashboard" ? overviewActive : isLeafActive(entry);
                  const LeafIcon = entry.icon as LucideIcon;
                  return <li key={entry.href}><Link href={entry.href} onClick={(event) => { setOpen(false); if (entry.href === "/admin/dashboard" && onOverview && pathname === "/admin/dashboard") { event.preventDefault(); onOverview(); } }} aria-current={active ? "page" : undefined} title={entry.title ?? entry.label} aria-label={entry.label}
                    className={`${rowBase} ${collapsed ? "justify-center px-0" : ""} ${rowState(active)}`}><LeafIcon size={16} className={iconState(active)} />{!collapsed && <span className="min-w-0 truncate">{entry.label}</span>}</Link></li>;
                }
                const expanded = !collapsed && groupOpen(entry);
                const active = groupContainsActive(entry);
                const GroupIcon = entry.icon as LucideIcon;
                const childId = `admin-group-${entry.id}`;
                return <li key={entry.id}>
                  <button type="button" aria-expanded={expanded} aria-controls={childId} title={entry.label}
                    onClick={() => (collapsed ? toggleCollapsed() : toggleGroup(entry))}
                    className={`${rowBase} ${collapsed ? "justify-center px-0" : ""} ${active && !expanded ? "bg-emerald-50 text-emerald-900" : "text-slate-700 hover:bg-slate-100"}`}>
                    <GroupIcon size={16} className={iconState(active)} />
                    {!collapsed && <><span className="min-w-0 flex-1 truncate text-left">{entry.label}</span><ChevronDown size={14} className={`shrink-0 text-slate-400 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} /></>}
                    {collapsed && <span className="sr-only">{entry.label}</span>}
                  </button>
                  {!collapsed && <div id={childId} className={`grid transition-[grid-template-rows] duration-200 ease-out ${expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                    <div className="min-h-0 overflow-hidden">
                      <ul className="mb-1 ml-[18px] space-y-0.5 border-l border-slate-200 pl-2 pt-0.5">
                        {entry.children === "website-pages"
                          ? <li><WebsitePagesNav onNavigate={() => setOpen(false)} hide={DUPLICATE_LABELS_HIDDEN_IN_SIDEBAR} /></li>
                          : entry.children.filter((leaf) => leafVisible(leaf, has)).map((leaf) => {
                            const leafActive = isLeafActive(leaf);
                            return <li key={leaf.href}><Link href={leaf.href} onClick={() => setOpen(false)} aria-current={leafActive ? "page" : undefined} title={leaf.title ?? leaf.label}
                              className={`flex h-8 items-center rounded-lg px-2.5 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${leafActive ? "bg-emerald-50 font-semibold text-emerald-900" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}>{leaf.label}</Link></li>;
                          })}
                      </ul>
                    </div>
                  </div>}
                </li>;
              })}
            </ul>
          </div>;
        })}
      </nav>

      {/* Account (fixed at the bottom, outside the scrolling navigation) */}
      <div className="shrink-0 border-t border-slate-200 bg-white px-2 py-2.5">
        <div className={`flex items-center gap-2.5 px-1.5 py-1 ${collapsed ? "justify-center" : ""}`}>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-100 text-xs font-bold uppercase text-emerald-800" aria-hidden>{shownEmail ? shownEmail.slice(0, 1) : "A"}</span>
          {!collapsed && <span className="min-w-0"><span className="block text-[13px] font-semibold text-slate-800">Administrator</span><span className="block truncate text-[11px] text-slate-500" title={shownEmail || undefined}>{shownEmail || "Signed-in admin"}</span></span>}
        </div>
        <button type="button" onClick={() => void logout()} title="Sign out" className={`${rowBase} mt-1 font-semibold hover:bg-rose-50 hover:text-rose-700 ${collapsed ? "justify-center px-0" : ""} text-slate-600`}>
          <LogOut size={16} className="shrink-0" />{!collapsed && "Sign out"}{collapsed && <span className="sr-only">Sign out</span>}
        </button>
      </div>
    </aside>
  </>;
}
