"use client";

/**
 * Main Page (homepage) editor: the shared CMS page editor (components/cms/pages/CmsPageEditor.tsx)
 * configured for the homepage — its 19 homepage components only, and
 * the hero search bar kept inside (and moving with) the hero banner.
 */
import CmsPageEditor, { type PageEditorConfig } from "@/components/cms/pages/CmsPageEditor";
import HomePageRenderer, { HOME_DEFAULTS, heroSearchAnchor, originalHomeSections } from "@/components/homepage/HomePageRenderer";
import { HOME_COMPONENTS, homeComponent } from "@/lib/cms/homepage/registry";
import type { HomeSection } from "@/lib/cms/homepage/content";

/** The hero search bar is shown inside the hero banner, so the list keeps it directly after the hero. */
function withSearchBesideHero(list: HomeSection[]): HomeSection[] {
  const heroIndex = list.findIndex((section) => section.type === "hero-banner");
  const searchIndex = list.findIndex((section) => section.type === "search-bar");
  if (heroIndex < 0 || searchIndex < 0 || searchIndex === heroIndex + 1) return list;
  const next = list.filter((_, index) => index !== searchIndex);
  next.splice(next.findIndex((section) => section.type === "hero-banner") + 1, 0, list[searchIndex]);
  return next;
}
/** Components grouped for moving: the hero banner and the search bar inside it move together. */
function moveUnits(list: HomeSection[]): HomeSection[][] {
  const units: HomeSection[][] = [];
  for (const section of list) {
    const last = units[units.length - 1];
    if (section.type === "search-bar" && last?.[0]?.type === "hero-banner") last.push(section); else units.push([section]);
  }
  return units;
}

const HOMEPAGE_EDITOR: PageEditorConfig = {
  title: "Main Page",
  noun: "homepage",
  Noun: "Homepage",
  publicPath: "/",
  apiPath: "/api/admin/homepage",
  editorPath: "/admin/dashboard/main-page",
  components: HOME_COMPONENTS,
  componentInfo: homeComponent,
  defaultsFor: (type) => HOME_DEFAULTS[type] ?? {},
  originalSections: originalHomeSections,
  Renderer: HomePageRenderer,
  mediaFolder: "/homepage/",
  sharedFooter: false,
  normalize: withSearchBesideHero,
  moveUnits,
  listNote: (section, index, sections) => section.type === "search-bar" && sections[index - 1]?.type === "hero-banner" ? { text: "Inside the hero banner", locked: true } : null,
  settingsNote: (section, sections) => section.type === "search-bar"
    ? <p data-testid="search-bar-placement" className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs leading-5 text-sky-950">{heroSearchAnchor(sections) ? "Shown inside the hero banner, in its original position. It moves with the hero banner." : "The hero banner is hidden or removed, so the search bar is shown on its own at this position in the list."}</p>
    : null,
};

export default function HomepageEditorClient() {
  return <CmsPageEditor config={HOMEPAGE_EDITOR} />;
}
