"use client";
import PreviewSection from "@/components/cms/previewSection";
import Link from "next/link";
import AdminSidebar from "@/components/cms/AdminSidebar";
import AdminPageHeader from "@/components/cms/AdminPageHeader";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import {SectionLabel, StatusBadge, Card, Field} from "@/components/cms/smallerComponents";
import {
  LayoutDashboard, LogOut, Search, Globe2, Settings, Eye, Save, AlertCircle,
  Trash2, ChevronRight, Menu, GraduationCap, ExternalLink,
  CheckCircle2, X, Pencil, ArrowUpToLine, Plus,
  ArrowUpRight, ArrowUpDown, Copy, RefreshCw,
  Clock3, PanelsTopLeft, LayoutGrid, Filter,
  Monitor, Tablet, Smartphone } from "lucide-react";
import Image from "next/image";
import CountryEntryPage from "@/components/countries/CountryEntryPage";
import SectionEditor from "@/components/cms/sectionEditor";
import UnivLayoutPreview from "@/components/cms/univLayoutPreview";
import LiveSectionEditor from "@/components/cms/liveSectionEditor";
import { useCmsStore } from "@/store/cmsStore";
import type { ContentType, Entry, Section, Pane } from "@/types/types";
/* ---------- constants ---------- */
const NAV = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "universities", label: "Universities", icon: GraduationCap },
  { id: "countries", label: "Countries", icon: Globe2 },
] as const;

type LiveRoute = { title: string; slug: string; href: string; code?: string };

const ROUTES: Record<ContentType, LiveRoute[]> = {
  universities: [
    { title: "Samara State Medical University", slug: "/universities/samara-state-medical-university", href: "/universities/samara-state-medical-university" },
    { title: "Kazan Federal University", slug: "/universities/kazan-federal-university", href: "/universities/kazan-federal-university" },
    // ...one entry per university
  ],
  countries: [
    { title: "MBBS in Russia", code: "RU", slug: "russia", href: "/countries/russia" },
    { title: "MBBS in Kyrgyzstan", code: "KG", slug: "kyrgyzstan", href: "/countries/kyrgyzstan" },
    // ...one entry per country
  ],
};

const blankEntry = (type: ContentType): Entry => ({
  id: "new", type, slug: "", title: "", status: "draft",
  data: { description: "", heroImage: "", sections: [] },
});

type DashboardArea = "overview" | "table" | "editor";
type DashboardStats = { countriesTotal: number; countriesActive: number; countriesInactive: number; universitiesTotal: number; universitiesActive: number; universitiesInactive: number; components: number; lastUpdated: string | null };
type RecentCountry = { id: string; name: string; slug: string; isActive: boolean; updatedAt: string };
type RecentUniversity = { id: string; name: string; slug: string; countryName: string; countrySlug: string; published: boolean; createdAt: string };
const emptyStats: DashboardStats = { countriesTotal: 0, countriesActive: 0, countriesInactive: 0, universitiesTotal: 0, universitiesActive: 0, universitiesInactive: 0, components: 0, lastUpdated: null };

/* ---------- shared styles ---------- */
const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base text-[#17233d] sm:text-sm " +
  "placeholder:text-slate-400 outline-none transition " +
  "hover:border-slate-300 focus:border-brand-green focus:ring-4 focus:ring-brand-green/10";

/* ---------- page ---------- */
export default function DashboardClient() {
  const router = useRouter();
  const { notify: notifyToast, confirm } = useAdminFeedback();
  const [active, setActive] = useState<ContentType>("countries");
  const [area, setArea] = useState<DashboardArea>("overview");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selectedId, setSelectedId] = useState("new");
  const [selected, setSelected] = useState<Entry>(blankEntry("universities"));
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("order");
  const [recentOnly, setRecentOnly] = useState(false);
  const [countryStats, setCountryStats] = useState<Record<string, number>>({});
  const [overviewStats, setOverviewStats] = useState<DashboardStats>(emptyStats);
  const [recentCountries, setRecentCountries] = useState<RecentCountry[]>([]);
  const [recentlyPublished, setRecentlyPublished] = useState<RecentUniversity[]>([]);
  const [adminEmail, setAdminEmail] = useState("");
  const [listPage, setListPage] = useState(1);
  const [listTotal, setListTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingPage, setSavingPage] = useState(false);
  const [mobilePane, setMobilePane] = useState<Pane>("list");
  const [railOpen, setRailOpen] = useState(false);
  const [editorTab, setEditorTab] = useState<"general" | "seo" | "components" | "preview" | "publishing">("general");
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [previewRevision, setPreviewRevision] = useState(0);
  // university live routes straight from the DB (hardcoded ROUTES as fallback)
  const [dbRoutes, setDbRoutes] = useState<LiveRoute[]>([]);

  // live-preview selection lives in the store (see components/cms/previewSection.tsx)
  const selectedCountry = useCmsStore((s) => s.selectedCountry);
  const selectedUniversity = useCmsStore((s) => s.selectedUniversity);
  const setSelectedCountry = useCmsStore((s) => s.setSelectedCountry);
  const setSelectedUniversity = useCmsStore((s) => s.setSelectedUniversity);
  const setActiveSection = useCmsStore((s) => s.setActiveSection);
  const clearPreview = useCmsStore((s) => s.clearPreview);
  const overrides = useCmsStore((s) => s.overrides);
  const setOverride = useCmsStore((s) => s.setOverride);
  const resetPageOverrides = useCmsStore((s) => s.resetPageOverrides);
  const activePreview = active === "countries" ? selectedCountry : selectedUniversity;
  // when a section is clicked in the preview, jump to the edit pane (mobile)
  const editRequest = useCmsStore((s) => s.editRequest);
  const activeSection = useCmsStore((s) => s.activeSection);
  useEffect(() => {
    if (!(editRequest > 0 && activeSection)) return;
    const timer = setTimeout(() => setMobilePane("form"), 0);
    return () => clearTimeout(timer);
  }, [editRequest, activeSection]);

  // ref so loadEntries doesn't refetch on every entry click
  const selectedIdRef = useRef(selectedId);
  useEffect(() => { selectedIdRef.current = selectedId; }, [selectedId]);

  const notify = useCallback((text: string, kind: "success" | "error" = "success") => notifyToast(kind, text), [notifyToast]);

  const loadOverview = useCallback(async () => {
    try {
      const [overviewRes, adminRes] = await Promise.all([
        fetch("/api/admin/overview", { cache: "no-store" }),
        fetch("/api/admin/me", { cache: "no-store" }),
      ]);
      if ([overviewRes, adminRes].some((response) => response.status === 401)) { router.push("/admin/login"); return; }
      if (!overviewRes.ok) throw new Error("Unable to load dashboard data");
      const overview = await overviewRes.json();
      setOverviewStats({ ...emptyStats, ...overview.stats });
      setRecentCountries(overview.recentCountries ?? []);
      setRecentlyPublished(overview.recentUniversities ?? []);
      if (adminRes.ok) {
        const admin = await adminRes.json();
        setAdminEmail(String(admin.data?.email ?? ""));
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to load dashboard data", "error");
    }
  }, [notify, router]);

  const loadEntries = useCallback(async (type: ContentType) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ type, page: String(listPage), pageSize: "25", sort: sortOrder });
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (query.trim()) params.set("q", query.trim());
      if (recentOnly) params.set("recent", "7");
      const res = await fetch(`/api/admin/content?${params}`, { cache: "no-store" });
      if (res.status === 401) { router.push("/admin/login"); return; }
      if (!res.ok) throw new Error("Unable to load CMS content");
      const payload = await res.json();
      const items: Entry[] = payload.data ?? [];
      setEntries(items);
      setListTotal(payload.pagination?.total ?? items.length);
      if (type === "countries") setCountryStats(payload.stats ?? {});
      if (selectedIdRef.current !== "new") {
        const current = items.find((i) => i.id === selectedIdRef.current);
        if (current) setSelected(current);
        else { setSelectedId("new"); setSelected(blankEntry(type)); }
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : "Unable to load content", "error");
    } finally {
      setLoading(false);
    }
  }, [listPage, notify, query, recentOnly, router, sortOrder, statusFilter]);

  useEffect(() => {
    if (area !== "table" && area !== "editor") return;
    const timer = setTimeout(() => void loadEntries(active), query ? 250 : 0);
    return () => clearTimeout(timer);
  }, [active, area, loadEntries, query]);

  useEffect(() => {
    const timer = setTimeout(() => void loadOverview(), 0);
    return () => clearTimeout(timer);
  }, [loadOverview]);

  // load the university live routes from the DB; on failure keep ROUTES
  useEffect(() => {
    fetch("/api/admin/universities", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error("Unable to load universities");
        const payload = await r.json();
        const rows: Array<{ name?: string; slug?: string }> = payload.data ?? [];
        const routes: LiveRoute[] = rows
          .filter((u) => u.slug)
          .map((u) => ({
            title: u.name ?? (u.slug as string),
            slug: `/universities/${u.slug}`,
            href: `/universities/${u.slug}`,
          }));
        if (routes.length > 0) setDbRoutes(routes);
      })
      .catch(() => { /* fallback: hardcoded ROUTES stay in use */ });
  }, []);

  const q = query.toLowerCase();
  const filtered = entries;
  const routesForActive = active === "universities" && dbRoutes.length > 0 ? dbRoutes : ROUTES[active];
  const filteredRoutes = useMemo(
    () => routesForActive.filter((r) => `${r.title} ${r.slug}`.toLowerCase().includes(q)),
    [routesForActive, q]
  );

  /* ---------- actions ---------- */
  function chooseType(type: ContentType) {
    setActive(type); setSelectedId("new"); setSelected(blankEntry(type));
    clearPreview();
    setQuery(""); setStatusFilter("all"); setSortOrder(type === "countries" ? "order" : "newest"); setRecentOnly(false); setListPage(1); setMobilePane("list"); setRailOpen(false); setArea("table");
  }

  function openNewEntry(type: ContentType = active) {
    setActive(type);
    setSelectedId("new");
    setSelected(blankEntry(type));
    setEditorTab("general");
    setArea("editor");
    setMobilePane("form");
    clearPreview();
  }

  /** Live route click -> store update -> inline preview in the rightmost pane. */
  function previewRoute(route: LiveRoute) {
    setActiveSection(null); // previous page's selection must not leak into this page
    if (active === "countries") {
      setSelectedCountry({
        name: route.title.replace(/^MBBS in /i, ""),
        code: route.code ?? route.slug.slice(0, 2).toUpperCase(),
        slug: route.slug,
      });
    } else {
      setSelectedUniversity({
        name: route.title,
        slug: route.href.split("/").filter(Boolean).pop() ?? route.slug,
      });
    }
    setArea("editor");
    setEditorTab("preview");
    setMobilePane("preview");
    const slug = active === "countries" ? route.slug : route.href.split("/").filter(Boolean).pop() ?? route.slug;
    void loadSavedEdits(active, slug);
  }

  /* ---------- saved edits of a live page (stored in cms_page_overrides) ---------- */
  const pageKeyFor = (type: ContentType, slug: string) => `${type === "countries" ? "c" : "u"}:${slug}`;

  /** Pull the page's saved edits into the store so the editor and preview start from what is live. */
  async function loadSavedEdits(type: ContentType, slug: string) {
    const pageKey = pageKeyFor(type, slug);
    resetPageOverrides(pageKey); // drop unsaved edits from an earlier visit
    try {
      const res = await fetch(`/api/admin/pages?type=${type}&slug=${encodeURIComponent(slug)}`, { cache: "no-store" });
      if (res.status === 401) { router.push("/admin/login"); return; }
      if (!res.ok) return; // not migrated / unreachable: edit from built-in content
      const payload = await res.json();
      const saved = (payload.data?.overrides ?? {}) as Record<string, Record<string, unknown>>;
      for (const [sectionType, patch] of Object.entries(saved)) setOverride(`${pageKey}:${sectionType}`, patch);
    } catch {
      notify("Could not load the saved edits for this page", "error");
    }
  }

  /** Store overrides for one page -> `{ section: { field: string | string[] } }`, blanks dropped. */
  function collectPageEdits(pageKey: string) {
    const prefix = `${pageKey}:`;
    const out: Record<string, Record<string, string | string[]>> = {};
    for (const [key, patch] of Object.entries(overrides)) {
      if (!key.startsWith(prefix)) continue;
      const clean: Record<string, string | string[]> = {};
      for (const [field, value] of Object.entries(patch)) {
        if (typeof value === "string" && value.trim() !== "") clean[field] = value;
        else if (Array.isArray(value)) {
          const items = value.filter((v): v is string => typeof v === "string" && v.trim() !== "");
          if (items.length > 0) clean[field] = items;
        }
      }
      if (Object.keys(clean).length > 0) out[key.slice(prefix.length)] = clean;
    }
    return out;
  }

  async function savePageEdits() {
    if (!activePreview) return;
    setSavingPage(true);
    try {
      const res = await fetch("/api/admin/pages", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: active,
          slug: activePreview.slug,
          overrides: collectPageEdits(pageKeyFor(active, activePreview.slug)),
        }),
      });
      if (res.status === 401) { router.push("/admin/login"); return; }
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error?.message ?? "Save failed");
      notify("Page saved - it is live on the website");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Save failed", "error");
    } finally {
      setSavingPage(false);
    }
  }

  async function resetSavedPage() {
    if (!activePreview) return;
    if (!await confirm({ title: "Restore built-in page content?", message: "Remove all saved edits and restore this page's built-in content on the website?", confirmLabel: "Restore page", danger: true })) return;
    setSavingPage(true);
    try {
      const res = await fetch(
        `/api/admin/pages?type=${active}&slug=${encodeURIComponent(activePreview.slug)}`,
        { method: "DELETE" },
      );
      if (!res.ok) throw new Error("Reset failed");
      resetPageOverrides(pageKeyFor(active, activePreview.slug));
      setActiveSection(null);
      notify("Page restored to built-in content");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Reset failed", "error");
    } finally {
      setSavingPage(false);
    }
  }

  function chooseEntry(entry: Entry) {
    clearPreview();
    setSelectedId(entry.id); setSelected(structuredClone(entry)); setMobilePane("form"); setArea("editor"); setEditorTab("general");
  }
  const updateField = (field: keyof Entry, value: unknown) =>
    setSelected((c) => ({ ...c, [field]: value }));
  const updateData = (field: string, value: unknown) =>
    setSelected((c) => ({ ...c, data: { ...c.data, [field]: value } }));

  const sections: Section[] = Array.isArray(selected.data.sections)
    ? (selected.data.sections as Section[])
    : [];
  const setSections = (next: Section[]) => updateData("sections", next);

  async function saveEntry(nextStatus: Entry["status"] = selected.status) {
    setSaving(true);
    try {
      const isNew = selected.id === "new";
      const res = await fetch(isNew ? "/api/admin/content" : `/api/admin/content/${selected.id}`, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...selected, status: nextStatus, type: active }),
      });
      if (res.status === 401) { router.push("/admin/login"); return; }
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error?.message ?? "Save failed");
      const saved: Entry = payload.data;
      setSelected(saved); setSelectedId(saved.id);
      await loadEntries(active);
      await loadOverview();
      notify("Changes saved");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function deleteEntry() {
    if (selected.id === "new" || !await confirm({ title: "Delete entry?", message: `Delete “${selected.title}”?`, confirmLabel: "Delete", danger: true })) return;
    const res = await fetch(`/api/admin/content/${selected.id}`, { method: "DELETE" });
    if (!res.ok) return notify("Delete failed", "error");
    setSelected(blankEntry(active)); setSelectedId("new");
    await loadEntries(active);
    await loadOverview();
    setArea("table");
    notify("Entry deleted");
  }

  async function setEntryStatus(entry: Entry, status: "draft" | "published") {
    try {
      const res = await fetch(`/api/admin/content/${entry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...entry, status }),
      });
      const payload = await res.json().catch(() => null);
      if (res.status === 401) { router.push("/admin/login"); return; }
      if (!res.ok) throw new Error(payload?.error?.message ?? "Could not update publishing status");
      if (selectedId === entry.id) setSelected(payload.data);
      await loadEntries(active);
      await loadOverview();
      notify(status === "published" ? `${entry.title} is now published` : `${entry.title} saved as a draft`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update publishing status", "error");
    }
  }

  async function duplicateEntry(entry: Entry) {
    const base = entry.slug.replace(/-copy(?:-\d+)?$/, "");
    for (let attempt = 1; attempt <= 12; attempt += 1) {
      const suffix = attempt === 1 ? "copy" : `copy-${attempt}`;
      const candidate = `${base}-${suffix}`.slice(0, 120);
      try {
        const res = await fetch("/api/admin/content", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...structuredClone(entry), id: undefined, slug: candidate, title: `${entry.title} (copy)`, status: "draft" }),
        });
        const payload = await res.json().catch(() => null);
        if (res.status === 401) { router.push("/admin/login"); return; }
        if (res.status === 409) continue;
        if (!res.ok) throw new Error(payload?.error?.message ?? "Duplicate failed");
        setListPage(1);
        await loadEntries(active);
        await loadOverview();
        notify(`Created draft copy: ${payload.data.title}`);
        chooseEntry(payload.data);
        return;
      } catch (error) {
        notify(error instanceof Error ? error.message : "Duplicate failed", "error");
        return;
      }
    }
    notify("Could not find an available slug for the duplicate", "error");
  }

  async function moveCountryToTop(entry: Entry) {
    const res = await fetch(`/api/admin/content/${entry.id}/top`, { method: "PATCH" });
    const payload = await res.json().catch(() => null);
    if (!res.ok) return notify(payload?.error?.message ?? "Move to Top failed", "error");
    await loadEntries("countries");
    await loadOverview();
    notify(`${entry.title} moved to the top of ${entry.status} countries`);
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
  }

  async function removeEntry(entry: Entry) {
    if (!await confirm({ title: "Delete entry permanently?", message: `Delete “${entry.title}”? This action cannot be undone.`, confirmLabel: "Delete permanently", danger: true })) return;
    try {
      const res = await fetch(`/api/admin/content/${entry.id}`, { method: "DELETE" });
      const payload = await res.json().catch(() => null);
      if (res.status === 401) { router.push("/admin/login"); return; }
      if (!res.ok) throw new Error(payload?.error?.message ?? "Delete failed");
      if (selectedId === entry.id) { setSelectedId("new"); setSelected(blankEntry(active)); }
      await loadEntries(active);
      await loadOverview();
      notify(`${entry.title} deleted`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Delete failed", "error");
    }
  }

  const title = active === "universities" ? "Universities" : "Countries";
  const isNew = selected.id === "new";
  const canSave = !saving && selected.title.trim() && selected.slug.trim();
  const listStats = {
    total: Number(countryStats.total ?? Object.values(countryStats).reduce((sum, count) => sum + count, 0)),
    published: Number(countryStats.published ?? 0),
    draft: Number(countryStats.draft ?? 0),
    archived: Number(countryStats.archived ?? 0),
    components: Number(countryStats.components ?? 0),
    lastUpdated: typeof countryStats.lastUpdated === "string" ? countryStats.lastUpdated : null,
  };
  const previewUrl = `/${active}/${selected.slug}`;
  const showEditorPreview = () => setEditorTab("preview");

  if (area === "overview") {
    return (
      <div className="min-h-dvh bg-[#f5f7f6] text-slate-900">
        <AdminSidebar email={adminEmail} onLogout={() => void logout()} activeOverview onOverview={() => setArea("overview")} />
        <div className="min-h-dvh lg:pl-[var(--admin-sidebar-w,264px)]">
          <AdminPageHeader crumbs={[{ label: "Dashboard" }, { label: "Overview" }]} title="Welcome back" description="Manage website pages, countries, universities and media from one place." actions={<Link href="/admin/dashboard/countries" className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800 sm:px-4"><Globe2 size={15} /><span className="hidden sm:inline">Manage countries</span><span className="sm:hidden">Countries</span></Link>} />
          <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
            <section aria-label="Country and university database statistics" className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-sm font-bold text-slate-900">Content statistics</h2><p className="text-xs text-slate-500">Live counts from the CMS database.</p></div>{overviewStats.lastUpdated && <p className="text-xs text-slate-400">Last content update {new Date(overviewStats.lastUpdated).toLocaleString()}</p>}</div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
                {[
                  { label: "Total countries", value: overviewStats.countriesTotal, icon: Globe2, tone: "bg-emerald-50 text-emerald-800" },
                  { label: "Active countries", value: overviewStats.countriesActive, icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-800" },
                  { label: "Inactive countries", value: overviewStats.countriesInactive, icon: AlertCircle, tone: "bg-amber-50 text-amber-700" },
                  { label: "Total universities", value: overviewStats.universitiesTotal, icon: GraduationCap, tone: "bg-sky-50 text-sky-800" },
                  { label: "Active universities", value: overviewStats.universitiesActive, icon: CheckCircle2, tone: "bg-sky-50 text-sky-800" },
                  { label: "Inactive universities", value: overviewStats.universitiesInactive, icon: AlertCircle, tone: "bg-amber-50 text-amber-700" },
                ].map(({ label, value, icon: Icon, tone }) => <article key={label} data-stat={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm shadow-slate-950/[.02] transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md hover:shadow-emerald-950/5"><div className="flex items-center gap-3"><span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={17} /></span><p className="text-xs font-semibold text-slate-500">{label}</p></div><p className="mt-3 text-2xl font-bold tabular-nums tracking-tight text-slate-900">{value}</p></article>)}
              </div>
            </section>

            <section className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,.8fr)]">
              <article className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-950/[.02]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6"><div><h2 className="text-sm font-bold text-slate-900">Recently updated countries</h2><p className="mt-1 text-xs text-slate-500">Latest changes</p></div><button type="button" onClick={() => router.push("/admin/dashboard/countries")} className="text-xs font-bold text-emerald-800 hover:text-emerald-950">View all <ArrowUpRight size={13} className="ml-1 inline" /></button></div>
                {recentCountries.length ? <div className="divide-y divide-slate-100">{recentCountries.map((country) => <Link href="/admin/dashboard/countries" key={country.id} className="flex w-full items-center gap-3 px-5 py-4 text-left transition hover:bg-slate-50 sm:px-6"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><Globe2 size={17} /></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{country.name}</span><span className="block truncate text-xs text-slate-400">/{country.slug}</span></span><span className="hidden text-right sm:block"><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${country.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{country.isActive ? "Active" : "Inactive"}</span><span className="mt-1 block text-[10px] text-slate-400">{country.updatedAt ? new Date(country.updatedAt).toLocaleDateString() : "—"}</span></span><ChevronRight size={15} className="text-slate-300" /></Link>)}</div> : <div className="px-6 py-12 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-50 text-slate-400"><Globe2 size={20} /></span><p className="mt-3 text-sm font-semibold text-slate-700">No country records found</p><Link href="/admin/dashboard/countries" className="mt-4 inline-block rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800">Manage countries</Link></div>}
              </article>

              <div className="min-w-0 space-y-6">
                <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-950/[.02] sm:p-6"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-600"><Clock3 size={18} /></span><div><p className="text-xs font-medium text-slate-500">Last content update</p><p className="mt-1 text-sm font-bold text-slate-900">{overviewStats.lastUpdated ? new Date(overviewStats.lastUpdated).toLocaleString() : "No CMS updates yet"}</p></div></div></article>
                <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-950/[.02] sm:p-6"><div className="flex items-center justify-between"><div><h2 className="text-sm font-bold text-slate-900">Recently added universities</h2><p className="mt-1 text-xs text-slate-500">Newest records</p></div><span className="grid h-9 w-9 place-items-center rounded-xl bg-blue-50 text-blue-700"><GraduationCap size={17} /></span></div>{recentlyPublished.length ? <div className="mt-4 space-y-3">{recentlyPublished.slice(0, 4).map((university) => <Link href="/admin/dashboard/universities" key={university.id} className="flex w-full items-center justify-between gap-3 text-left"><span className="min-w-0"><span className="block truncate text-xs font-semibold text-slate-700">{university.name}</span><span className="block truncate text-[10px] text-slate-400">{university.countryName}</span></span><span className="shrink-0 text-[10px] text-slate-400">{university.createdAt ? new Date(university.createdAt).toLocaleDateString() : ""}</span></Link>)}</div> : <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">There are no university records yet.</p>}</article>
                <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-950/[.02] sm:p-6"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-700"><PanelsTopLeft size={17} /></span><div><h2 className="text-sm font-bold text-slate-900">Built-in country pages</h2><p className="mt-1 text-xs leading-5 text-slate-500">Russia and Kyrgyzstan use built-in page designs.</p></div></div><button type="button" onClick={() => chooseType("countries")} className="mt-4 text-xs font-bold text-emerald-800">Open built-in pages <ArrowUpRight size={13} className="ml-1 inline" /></button></article>
              </div>
            </section>
          </main>
        </div>
      </div>
    );
  }

  if (area === "table") {
    const pages = Math.max(1, Math.ceil(listTotal / 25));
    const componentCount = (entry: Entry) => Array.isArray(entry.data.sections) ? entry.data.sections.length : 0;
    const rowDate = (value?: string) => value ? new Date(value).toLocaleDateString() : "—";
    const cardImage = (entry: Entry) => {
      const data = entry.data as Record<string, unknown>;
      const value = active === "countries" ? data.cardImage ?? data.heroImage : null;
      return typeof value === "string" && value ? value : "/about-us/bengaluru.webp";
    };
    return (
      <div className="min-h-dvh bg-[#f5f7f6] text-slate-900">
        <AdminSidebar email={adminEmail} onLogout={() => void logout()} activeOverview={false} onOverview={() => setArea("overview")} />
        <div className="min-h-dvh lg:pl-[var(--admin-sidebar-w,264px)]">
          <AdminPageHeader crumbs={[{ label: "Dashboard", href: "/admin/dashboard" }, { label: "Built-in pages" }]} title={`${title} management`} actions={<button type="button" onClick={() => openNewEntry(active)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white transition hover:bg-emerald-800 sm:px-4"><Plus size={15} /> Create {active === "countries" ? "country" : "university"}</button>} />
          <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
            <div className="grid gap-3 sm:grid-cols-3">
              {[{ label: "Total records", value: listStats.total, tone: "text-slate-900", bg: "bg-white" }, { label: "Published", value: listStats.published, tone: "text-emerald-800", bg: "bg-emerald-50/70" }, { label: "Drafts", value: listStats.draft, tone: "text-amber-700", bg: "bg-amber-50/70" }].map((item) => <article key={item.label} className={`rounded-2xl border border-slate-200 ${item.bg} p-4 shadow-sm shadow-slate-950/[.02]`}><p className="text-xs font-medium text-slate-500">{item.label}</p><p className={`mt-2 text-2xl font-bold ${item.tone}`}>{item.value}</p></article>)}
            </div>
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-950/[.02]">
              <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
                <div><h2 className="text-sm font-bold text-slate-900">All {active} records</h2><p className="mt-1 text-xs text-slate-500">Showing {entries.length ? (listPage - 1) * 25 + 1 : 0}–{Math.min(listPage * 25, listTotal)} of {listTotal} records from PostgreSQL</p></div>
                <div className="grid gap-2 sm:grid-cols-2 lg:flex">
                  <label className="flex min-w-48 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-emerald-600 focus-within:bg-white"><Search size={15} className="shrink-0 text-slate-400" /><input value={query} onChange={(event) => { setQuery(event.target.value); setListPage(1); }} placeholder="Search title or slug" className="min-w-0 w-full bg-transparent text-xs outline-none" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="text-slate-400"><X size={14} /></button>}</label>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5"><Filter size={14} className="text-slate-400" /><select aria-label="Filter by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setListPage(1); }} className="min-w-0 bg-transparent text-xs font-medium outline-none"><option value="all">All statuses</option><option value="published">Published</option><option value="draft">Drafts</option><option value="archived">Archived</option></select></label>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5"><ArrowUpDown size={14} className="text-slate-400" /><select aria-label="Sort records" value={sortOrder} onChange={(event) => { setSortOrder(event.target.value); setListPage(1); }} className="min-w-0 bg-transparent text-xs font-medium outline-none"><option value="order">Publishing order</option><option value="updated">Recently updated</option><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="title">Title A–Z</option></select></label>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-600"><input type="checkbox" checked={recentOnly} onChange={(event) => { setRecentOnly(event.target.checked); setListPage(1); }} className="accent-emerald-700" /> Updated in 7 days</label>
                </div>
              </div>
              {active === "countries" && <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-amber-50/50 px-4 py-3 text-xs text-slate-600 sm:px-5"><span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-800">Built-in fallback pages</span><span>Russia and Kyrgyzstan are not database records.</span>{ROUTES.countries.map((route) => <button key={route.slug} type="button" onClick={() => previewRoute(route)} className="font-semibold text-emerald-800 hover:underline">Edit {route.title.replace("MBBS in ", "")}</button>)}</div>}

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[1050px] border-collapse text-left"><thead className="bg-slate-50/80"><tr className="text-[10px] font-bold uppercase tracking-wider text-slate-400"><th className="px-5 py-3">Featured</th><th className="px-4 py-3">Title / URL slug</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Components</th><th className="px-4 py-3">Created</th><th className="px-4 py-3">Updated</th><th className="px-4 py-3">Position</th><th className="px-5 py-3 text-right">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{entries.map((entry) => {const dates = entry as Entry & { createdAt?: string }; return <tr key={entry.id} className="group transition hover:bg-slate-50/80"><td className="px-5 py-3"><Image src={cardImage(entry)} alt="" width={44} height={44} unoptimized className="h-11 w-11 rounded-xl border border-slate-100 object-cover" /></td><td className="max-w-72 px-4 py-3"><button type="button" onClick={() => chooseEntry(entry)} className="block max-w-full truncate text-sm font-semibold text-slate-800 hover:text-emerald-800">{entry.title}</button><span className="mt-1 block max-w-full truncate font-mono text-[10px] text-slate-400">/{active}/{entry.slug}</span></td><td className="px-4 py-3"><StatusBadge status={entry.status} /></td><td className="px-4 py-3 text-xs font-medium text-slate-600">{componentCount(entry)}</td><td className="px-4 py-3 text-xs text-slate-500">{rowDate(dates.createdAt)}</td><td className="px-4 py-3 text-xs text-slate-500">{rowDate(entry.updatedAt)}</td><td className="px-4 py-3 text-xs font-semibold text-slate-600">{active === "countries" && entry.status === "published" ? `#${entry.sortOrder ?? "—"}` : "—"}</td><td className="px-5 py-3"><div className="flex justify-end gap-1"><button type="button" title="Preview" onClick={() => { chooseEntry(entry); showEditorPreview(); }} className="rounded-lg p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-700"><Eye size={15} /></button><button type="button" title="Edit" onClick={() => chooseEntry(entry)} className="rounded-lg p-2 text-slate-400 hover:bg-emerald-50 hover:text-emerald-800"><Pencil size={15} /></button><button type="button" title="Duplicate as draft" onClick={() => void duplicateEntry(entry)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800"><Copy size={15} /></button>{active === "countries" && <button type="button" title="Move to Top" onClick={() => void moveCountryToTop(entry)} className="rounded-lg p-2 text-slate-400 hover:bg-amber-50 hover:text-amber-700"><ArrowUpToLine size={15} /></button>}<button type="button" title={entry.status === "published" ? "Unpublish" : "Publish"} onClick={() => void setEntryStatus(entry, entry.status === "published" ? "draft" : "published")} className={`rounded-lg p-2 ${entry.status === "published" ? "text-emerald-700 hover:bg-amber-50 hover:text-amber-700" : "text-slate-400 hover:bg-emerald-50 hover:text-emerald-800"}`}><CheckCircle2 size={15} /></button><button type="button" title="Delete" onClick={() => void removeEntry(entry)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700"><Trash2 size={15} /></button></div></td></tr>})}</tbody></table>
              </div>
              <div className="divide-y divide-slate-100 md:hidden">{entries.map((entry) => <article key={entry.id} className="p-4"><div className="flex items-start gap-3"><Image src={cardImage(entry)} alt="" width={44} height={44} unoptimized className="h-11 w-11 shrink-0 rounded-xl border border-slate-100 object-cover" /><div className="min-w-0 flex-1"><button type="button" onClick={() => chooseEntry(entry)} className="block max-w-full truncate text-sm font-semibold text-slate-900">{entry.title}</button><p className="mt-1 truncate font-mono text-[10px] text-slate-400">/{active}/{entry.slug}</p><div className="mt-2 flex items-center gap-2"><StatusBadge status={entry.status} /><span className="text-[10px] text-slate-400">{componentCount(entry)} components</span>{active === "countries" && entry.status === "published" && <span className="text-[10px] text-slate-400">#{entry.sortOrder}</span>}</div></div><button type="button" title="Edit" onClick={() => chooseEntry(entry)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={15} /></button></div><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => { chooseEntry(entry); showEditorPreview(); }} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-semibold text-slate-600">Preview</button><button type="button" onClick={() => void duplicateEntry(entry)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-semibold text-slate-600">Duplicate</button><button type="button" onClick={() => void setEntryStatus(entry, entry.status === "published" ? "draft" : "published")} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-semibold text-emerald-800">{entry.status === "published" ? "Unpublish" : "Publish"}</button>{active === "countries" && <button type="button" onClick={() => void moveCountryToTop(entry)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-semibold text-slate-600">Move to top</button>}<button type="button" onClick={() => void removeEntry(entry)} className="rounded-lg border border-rose-100 px-2.5 py-1.5 text-[10px] font-semibold text-rose-700">Delete</button></div></article>)}</div>
              {!loading && entries.length === 0 && <div className="px-5 py-14 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-50 text-slate-400"><LayoutGrid size={20} /></span><p className="mt-3 text-sm font-bold text-slate-800">No {statusFilter === "all" ? "CMS records" : statusFilter + " records"} found</p><p className="mt-1 text-xs text-slate-500">Create a record or adjust your search and filters.</p><button type="button" onClick={() => openNewEntry(active)} className="mt-4 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800">Create {active === "countries" ? "country" : "university"}</button></div>}
              {loading && <div className="px-5 py-8 text-center text-xs font-medium text-slate-400">Loading records…</div>}
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:px-5"><p className="text-[11px] text-slate-500">Page {listPage} of {pages} · {listTotal} total</p><div className="flex gap-2"><button type="button" disabled={listPage <= 1 || loading} onClick={() => setListPage((page) => page - 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40">Previous</button><button type="button" disabled={listPage >= pages || loading} onClick={() => setListPage((page) => page + 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40">Next</button></div></footer>
            </section>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-[#f4f6f7] text-[#17233d] lg:pl-[var(--admin-sidebar-w,264px)]">
      <AdminSidebar email={adminEmail} onLogout={() => void logout()} activeOverview={false} onOverview={() => setArea("overview")} />
      {/* ---------- icon rail ---------- */}
      <aside className="hidden">
        <div className="mb-8 grid h-10 w-10 place-items-center rounded-xl bg-brand-green text-sm font-bold shadow-md shadow-black/20">
          SP
        </div>
        <nav className="flex flex-col gap-2">
          {NAV.map(({ id, label, icon: Icon }) => {
            const on = active === id;
            return (
              <button
                key={id}
                title={label}
                onClick={() => id !== "overview" && chooseType(id)}
                className={`group relative grid h-11 w-11 place-items-center rounded-xl transition ${
                  on ? "bg-brand-green text-white shadow-md shadow-black/20" : "text-white/60 hover:bg-white/10 hover:text-white"
                }`}
              >
                {on && <span className="absolute -left-3 h-5 w-1 rounded-r-full bg-white" />}
                <Icon size={20} />
              </button>
            );
          })}
        </nav>
        <div className="mt-auto flex flex-col gap-2">
          <button title="Settings" className="grid h-11 w-11 place-items-center rounded-xl text-white/60 transition hover:bg-white/10 hover:text-white">
            <Settings size={19} />
          </button>
          <button title="Logout" onClick={logout} className="grid h-11 w-11 place-items-center rounded-xl text-white/60 transition hover:bg-red-500/20 hover:text-red-200">
            <LogOut size={19} />
          </button>
        </div>
      </aside>
      {railOpen && <button aria-label="Close navigation" onClick={() => setRailOpen(false)} className="hidden" />}

      {/* ---------- list pane ---------- */}
      <section className="hidden">
        <header className="border-b border-slate-100 px-5 pb-4 pt-5">
          <div className="flex items-center gap-3">
            <button className="grid h-10 w-10 place-items-center rounded-lg hover:bg-slate-100 md:hidden" onClick={() => setRailOpen(true)}>
              <Menu size={20} />
            </button>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-brand-green">Study Palace Hub</p>
              <h1 className="mt-0.5 text-lg font-bold tracking-tight">{title}</h1>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 transition focus-within:border-brand-green focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-green/10">
            <Search size={15} className="text-slate-400" />
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setListPage(1); }}
              placeholder={`Search ${title.toLowerCase()}...`}
              className="w-full bg-transparent text-base outline-none placeholder:text-slate-400 sm:text-sm"
            />
            {query && (
              <button onClick={() => setQuery("")} className="text-slate-400 hover:text-slate-600">
                <X size={14} />
              </button>
            )}
          </div>
          {active === "countries" && (
            <>
              <select aria-label="Filter countries by status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setListPage(1); }} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                <option value="all">All statuses</option><option value="published">Published</option><option value="draft">Drafts</option>
              </select>
              <div className="mt-3 grid grid-cols-3 gap-1 text-center text-[10px] text-slate-500">
                <span className="rounded-lg bg-slate-50 p-2">Total<strong className="block text-sm text-slate-800">{Object.values(countryStats).reduce((sum, count) => sum + count, 0)}</strong></span>
                <span className="rounded-lg bg-green-50 p-2">Published<strong className="block text-sm text-green-800">{countryStats.published ?? 0}</strong></span>
                <span className="rounded-lg bg-amber-50 p-2">Drafts<strong className="block text-sm text-amber-800">{countryStats.draft ?? 0}</strong></span>
              </div>
              {entries.length > 0 && <p className="mt-3 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Recently updated</p>}
              {entries.slice().sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")).slice(0, 3).map((entry) => (
                <button key={`recent-${entry.id}`} onClick={() => chooseEntry(entry)} className="mt-1 block w-full truncate text-left text-xs text-slate-600 hover:text-brand-green">{entry.title || entry.slug}</button>
              ))}
              <button onClick={() => { setSelectedId("new"); setSelected(blankEntry("countries")); clearPreview(); setMobilePane("form"); }} className="mt-3 w-full rounded-xl bg-brand-green px-3 py-2.5 text-sm font-semibold text-white">+ Create Country</button>
            </>
          )}
        </header>

        <div className="flex-1 overflow-y-auto px-3 pb-4">
          {loading && (
            <div className="space-y-2 px-1 py-4">
              {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />)}
            </div>
          )}

          {filteredRoutes.length > 0 && (
            <div className="mb-3">
              <SectionLabel>Live routes</SectionLabel>
              {filteredRoutes.map((route) => {
                const previewing =
                  active === "countries"
                    ? selectedCountry?.slug === route.slug
                    : selectedUniversity?.slug === route.href.split("/").filter(Boolean).pop();
                return (
                  <div
                    key={route.href}
                    className={`grid grid-cols-4 mb-1 rounded-xl transition ${
                      previewing ? "bg-[#e9f5ee] ring-1 ring-[#08743a]/10" : "hover:bg-slate-50"
                    }`}
                  >
                    <button onClick={() => previewRoute(route)} className="min-w-0 col-span-3 px-3 py-2.5 text-left">
                      <span className="block truncate text-sm font-medium">{route.title}</span>
                      <span className="block truncate text-xs text-slate-400">{route.slug}</span>
                    </button>
                    <a
                      href={route.href}
                      target="_blank"
                      rel="noreferrer"
                      title="Open live page"
                      className="group col-span-1 flex w-full items-center justify-between rounded-xl px-3 py-2.5 transition"
                    >
                      <ExternalLink size={14} className="shrink-0 text-slate-300 transition group-hover:text-brand-green" />
                    </a>
                  </div>
                );
              })}
            </div>
          )}

          {filtered.length > 0 && <SectionLabel>CMS entries</SectionLabel>}
          {filtered.map((entry) => {
            const on = selectedId === entry.id;
            return (
              <div
                key={entry.id}
                className={`mb-1 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition ${
                  on ? "bg-[#e9f5ee] text-[#08743a] ring-1 ring-[#08743a]/10" : "hover:bg-slate-50"
                }`}
              >
                <button onClick={() => chooseEntry(entry)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-medium">{entry.title || "Untitled"}</span>
                  <span className="mt-0.5 block truncate text-xs text-slate-400">/{entry.slug}</span>
                </button>
                <span className="flex shrink-0 items-center gap-2">
                  <StatusBadge status={entry.status} />
                  {active === "countries" && <button title="Move to Top" aria-label={`Move ${entry.title} to top`} onClick={() => void moveCountryToTop(entry)} className="rounded p-1 hover:bg-white"><ArrowUpToLine size={15}/></button>}
                  <ChevronRight size={15} className="opacity-40" />
                </span>
              </div>
            );
          })}

          {!loading && filtered.length === 0 && (
            <div className="px-3 py-10 text-center">
              <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-slate-100 text-slate-400">
                <Pencil size={18} />
              </div>
              <p className="text-sm font-medium text-slate-600">No entries yet</p>
              <p className="mt-1 text-xs text-slate-400">Fill the form to create your first one.</p>
            </div>
          )}
          {active === "countries" && listTotal > 50 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-2 py-3 text-xs text-slate-500">
              <button disabled={listPage <= 1} onClick={() => setListPage((page) => page - 1)} className="rounded px-2 py-1 hover:bg-slate-100 disabled:opacity-40">Previous</button>
              <span>{listPage} / {Math.ceil(listTotal / 50)}</span>
              <button disabled={listPage >= Math.ceil(listTotal / 50)} onClick={() => setListPage((page) => page + 1)} className="rounded px-2 py-1 hover:bg-slate-100 disabled:opacity-40">Next</button>
            </div>
          )}
        </div>
      </section>

      {/* ---------- form pane ---------- */}
      <main className={`${mobilePane === "form" ? "flex" : "hidden"} min-w-0 flex-1 flex-col bg-white md:flex`}>
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0 pl-12 sm:pl-0">
            <p className="flex items-center gap-1 text-xs text-slate-400">
              <button type="button" onClick={() => setArea("table")} className="hover:text-emerald-700">CMS</button> <ChevronRight size={11} /> {title}
            </p>
            <h2 className="mt-1 truncate text-base font-semibold">
              {activePreview
                ? "Live page editor"
                : isNew ? `New ${active}` : selected.title || "Edit entry"}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {!activePreview && !isNew && <StatusBadge status={selected.status} />}
            <button type="button" onClick={() => setArea("table")} className="hidden rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 sm:inline-flex">Back to records</button>
            <button onClick={() => setMobilePane("preview")} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 md:hidden">
              <Eye size={16} />
            </button>
          </div>
        </header>

        {!activePreview && <nav className="flex gap-1 overflow-x-auto border-b border-slate-100 px-4 sm:px-6" aria-label="Content editor sections">
          {(active === "countries"
            ? [["general", "General"], ["seo", "SEO"], ["components", "Page components"], ["preview", "Preview"], ["publishing", "Publishing"]] as const
            : [["general", "General"], ["components", "Page components"], ["preview", "Preview"], ["publishing", "Publishing"]] as const
          ).map(([id, label]) => <button type="button" key={id} onClick={() => { setEditorTab(id); if (id === "preview") setMobilePane("preview"); }} className={`shrink-0 border-b-2 px-3 py-3 text-xs font-semibold transition ${editorTab === id ? "border-emerald-700 text-emerald-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{label}</button>)}
        </nav>}

        <div className="flex-1 scrollbar-thin scrollbar-track-slate-100 scrollbar-thumb-slate-300 scrollbar-thumb-rounded-lg
        space-y-6 overflow-y-auto p-4 sm:p-6 lg:p-8">
          {activePreview ? (
            editorTab === "preview" ? <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6"><p className="text-sm font-semibold text-slate-800">Private live preview</p><p className="mt-2 text-sm leading-6 text-slate-500">The preview is shown beside this panel. Changes stay in your session until you save them.</p><button type="button" onClick={() => setMobilePane("preview")} className="mt-4 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800">View preview</button></div> : <LiveSectionEditor active={active} />
          ) : (
            /* CMS entry mode */
            <>
              {editorTab === "general" && <>
              <Card title="General information">
            <Field label="Title">
              <input value={selected.title} onChange={(e) => { updateField("title", e.target.value); if (selected.id === "new" && !selected.slug) updateField("slug", e.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")); }} className={inputClass} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="URL slug">
                <input
                  value={selected.slug}
                  onChange={(e) => updateField("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
                  placeholder="e.g. samara-state-medical-university"
                  className={inputClass}
                />
              </Field>
              <Field label="Status">
                <select value={selected.status} onChange={(e) => updateField("status", e.target.value)} className={inputClass}>
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </Field>
            </div>
          </Card>

              <Card title={active === "countries" ? "Country details" : "University details"}>
            <Field label="Short description">
              <textarea
                value={String(selected.data.description ?? "")}
                onChange={(e) => updateData("description", e.target.value)}
                rows={4}
                className={`${inputClass} resize-y`}
              />
            </Field>
            {active === "countries" && <Field label="Country overview"><textarea value={String(selected.data.overview ?? "")} onChange={(e) => updateData("overview", e.target.value)} rows={5} className={`${inputClass} resize-y`} placeholder="Write an overview for the country detail page" /></Field>}
            <Field label="Hero image path / URL">
              <input
                value={String(selected.data.heroImage ?? "")}
                onChange={(e) => updateData("heroImage", e.target.value)}
                placeholder="/countries/russia/hero.webp"
                className={inputClass}
              />
              {active === "countries" && (
                <span className="mt-1 block text-xs text-slate-400">
                  Used in the intro section. Set a separate card image below when needed. Use a local path or HTTPS image URL from an approved host.
                </span>
              )}
            </Field>
            {active === "countries" && <Field label="Country card image path / URL"><input value={String(selected.data.cardImage ?? "")} onChange={(e) => updateData("cardImage", e.target.value)} placeholder="/countries/russia/card.webp" className={inputClass} /><span className="mt-1 block text-xs text-slate-400">Optional. Falls back to the hero image when empty.</span></Field>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Languages spoken">
                <input
                  value={String(selected.data.heroLanguages ?? "")}
                  onChange={(e) => updateData("heroLanguages", e.target.value)}
                  placeholder="English, Russian"
                  className={inputClass}
                />
              </Field>
              <Field label="Currency">
                <input
                  value={String(selected.data.heroCurrency ?? "")}
                  onChange={(e) => updateData("heroCurrency", e.target.value)}
                  placeholder="Russian Ruble"
                  className={inputClass}
                />
              </Field>
            </div>
            {active === "countries" && (
              <Field label="Flag code (navbar menu)">
                <input
                  value={String(selected.data.flagCode ?? "")}
                  onChange={(e) => updateData("flagCode", e.target.value.toLowerCase().replace(/[^a-z]/g, "").slice(0, 2))}
                  placeholder="2 letters, e.g. in, ru, kg"
                  className={inputClass}
                />
              </Field>
            )}
          </Card>
              </>}
              {editorTab === "seo" && <Card title="Search appearance"><p className="text-xs leading-5 text-slate-500">These values are saved with this page and applied to its public metadata.</p><Field label="SEO title"><input value={String(selected.data.metaTitle ?? "")} onChange={(e) => updateData("metaTitle", e.target.value)} placeholder="Optional search title" className={inputClass} /></Field><Field label="Meta description"><textarea value={String(selected.data.metaDescription ?? "")} onChange={(e) => updateData("metaDescription", e.target.value)} rows={4} placeholder="Optional search description" className={`${inputClass} resize-y`} /></Field><Field label="Keywords (comma separated)"><input value={String(selected.data.metaKeywords ?? "")} onChange={(e) => updateData("metaKeywords", e.target.value)} placeholder="study medicine, medical university" className={inputClass} /></Field><Field label="Canonical URL"><input value={String(selected.data.canonicalUrl ?? "")} onChange={(e) => updateData("canonicalUrl", e.target.value)} placeholder="/countries/example or https://example.com/countries/example" className={inputClass} /></Field><Field label="Social sharing image path / URL"><input value={String(selected.data.socialImage ?? "")} onChange={(e) => updateData("socialImage", e.target.value)} placeholder="/countries/example/social.webp" className={inputClass} /></Field></Card>}
              {editorTab === "components" && <SectionEditor sections={sections} onChange={setSections} active={active} />}
              {editorTab === "preview" && <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6"><p className="text-sm font-semibold text-slate-800">Live preview</p><p className="mt-2 text-sm leading-6 text-slate-500">Preview the current unsaved content in the page canvas. Draft previews stay inside this admin dashboard.</p>{selected.status === "published" && selected.slug && <a href={previewUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50">Open public page <ExternalLink size={14} /></a>}</div>}
              {editorTab === "publishing" && <Card title="Publishing and page status"><div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl bg-slate-50 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Current status</p><div className="mt-2"><StatusBadge status={selected.status} /></div></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Publishing position</p><p className="mt-2 text-sm font-semibold text-slate-800">{active === "countries" && selected.status === "published" ? `#${selected.sortOrder ?? "—"}` : "Not in the public order"}</p></div></div><div className="flex flex-wrap gap-2">{selected.id !== "new" && active === "countries" && <button type="button" onClick={() => void moveCountryToTop(selected)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-emerald-300 hover:text-emerald-800"><ArrowUpToLine size={15} /> Move to Top</button>}{selected.status === "published" && selected.slug && <a href={previewUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"><ExternalLink size={15} /> Open public page</a>}</div><p className="text-xs leading-5 text-slate-500">Publishing a new country places it first. Saving edits preserves its current position.</p></Card>}
            </>
          )}
        </div>

        {!activePreview && (
        <footer className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white/90 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-6 sm:py-4">
          <button
            onClick={deleteEntry}
            disabled={isNew}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-500 transition hover:bg-red-50 disabled:pointer-events-none disabled:opacity-30"
          >
            <Trash2 size={15} /> Delete
          </button>
          <div className="flex gap-2">
            <button onClick={() => setMobilePane("list")} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-50 md:hidden">
              List
            </button>
            <button
              onClick={() => void saveEntry()}
              disabled={!canSave}
              className="flex items-center gap-2 rounded-xl bg-brand-green px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-green/30 transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
            >
              <Save size={15} />
              {saving ? "Saving..." : selected.status === "published" ? "Save changes" : "Save draft"}
            </button>
            {selected.status === "published" ? <button type="button" onClick={() => void saveEntry("draft")} disabled={!canSave} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-amber-700 transition hover:bg-amber-50 disabled:opacity-50">Unpublish</button> : <button type="button" onClick={() => void saveEntry("published")} disabled={!canSave} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50">Publish</button>}
          </div>
        </footer>
        )}
        {activePreview && (
        <footer className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white/90 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-6 sm:py-4">
          <button
            onClick={resetSavedPage}
            disabled={savingPage}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-500 transition hover:bg-red-50 disabled:pointer-events-none disabled:opacity-30"
          >
            <Trash2 size={15} /> Restore built-in
          </button>
          <div className="flex gap-2">
            <button onClick={() => setMobilePane("preview")} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-50 md:hidden">
              Preview
            </button>
            <button
              onClick={savePageEdits}
              disabled={savingPage}
              className="flex items-center gap-2 rounded-xl bg-brand-green px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-green/30 transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
            >
              <Save size={15} />
              {savingPage ? "Saving..." : "Save page edits"}
            </button>
          </div>
        </footer>
        )}
      </main>

      {/* ---------- preview pane ---------- */}
      <aside className={`${mobilePane === "preview" ? "flex" : "hidden"} min-w-0 flex-1 flex-col bg-[#eceff1] md:flex`}>
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 sm:py-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs text-slate-400">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-green" /> Live preview
            </p>
            <h2 className="mt-1 text-sm font-semibold">Page canvas</h2>
          </div>
          <div className="flex flex-wrap justify-end gap-1.5">
            <div className="hidden items-center rounded-lg border border-slate-200 p-1 sm:flex" role="group" aria-label="Preview device size">
              {([{ id: "desktop", icon: Monitor, label: "Desktop" }, { id: "tablet", icon: Tablet, label: "Tablet" }, { id: "mobile", icon: Smartphone, label: "Mobile" }] as const).map(({ id, icon: Icon, label }) => <button type="button" key={id} onClick={() => setPreviewDevice(id)} aria-label={`${label} preview`} title={`${label} preview`} className={`rounded-md p-1.5 ${previewDevice === id ? "bg-emerald-50 text-emerald-800" : "text-slate-400 hover:bg-slate-50"}`}><Icon size={14} /></button>)}
            </div>
            <button type="button" onClick={() => setPreviewRevision((revision) => revision + 1)} aria-label="Refresh preview" title="Refresh preview" className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><RefreshCw size={14} /></button>
            {!activePreview && selected.status === "published" && selected.slug && <a href={previewUrl} target="_blank" rel="noreferrer" aria-label="Open public page" title="Open public page" className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><ExternalLink size={14} /></a>}
            {activePreview && <a href={`/${active}/${activePreview.slug}`} target="_blank" rel="noreferrer" aria-label="Open built-in page" title="Open built-in page" className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><ExternalLink size={14} /></a>}
          </div>
          <div className="flex gap-2 md:hidden">
            <button onClick={() => setMobilePane("list")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50">
              List
            </button>
            <button onClick={() => setMobilePane("form")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50">
              Edit
            </button>
          </div>
        </header>
        <div className="flex-1 scrollbar-thin scrollbar-track-slate-100 scrollbar-thumb-slate-300 scrollbar-thumb-rounded-lg overflow-y-auto py-4 px-1 md:p-7">
          <div key={previewRevision} className={`@container mx-auto overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 transition-[width] ${previewDevice === "mobile" ? "w-[min(390px,100%)]" : previewDevice === "tablet" ? "w-[min(768px,100%)]" : "w-full max-w-5xl"}`}>
            {activePreview ? <PreviewSection /> : active === "universities" ? (
              <UnivLayoutPreview selected={selected} sections={sections} />
            ) : (
              <CountryEntryPage entry={selected} sections={sections} />
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}





