"use client";

/**
 * Website Page editor: the shared CMS page editor (CmsPageEditor) configured from the Website Pages
 * registry for one page. The Collections overview previews the events of Upcoming Events (where they
 * are edited); the Blog full preview can show any draft post (`?preview=1&post=<address>`).
 */
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import CmsPageEditor, { type PageEditorConfig, type PageRendererProps } from "@/components/cms/pages/CmsPageEditor";
import SitePageRenderer, { SiteSourcesContext, originalSiteSections, siteDefaultsFor, type SiteSources } from "@/components/site-pages/SitePageRenderer";
import BlogPostView, { blogPostsFromSections } from "@/components/blog-details/BlogPostView";
import BlogListingPreview from "@/components/cms/records/blog/BlogListingPreview";
import { SITE_COMPONENTS, sitePage, sitePageComponents, sitePageEditorPath } from "@/lib/cms/site-pages/registry";
import type { HomeSection } from "@/lib/cms/homepage/content";
import { SharedEventsContext, type SharedEventsState } from "@/components/cms/pages/SharedEventsContext";
import { CardImageContext, CountryCardImages, UniversityCardImages, useCardImageEditState } from "@/components/cms/pages/CardImageEditors";
import { applyCardImageEdits, withLiveCountries, type LiveCountriesListing } from "@/lib/cms/site-pages/countries";
import { withLiveGallery, type LiveGallery } from "@/lib/cms/gallery/preview";

/** Total Countries preview: the live Country/University records with the unsaved and saved card-image edits applied. */
function CountriesPreview({ base, ...props }: PageRendererProps & { base: LiveCountriesListing }) {
  const cardImages = useContext(CardImageContext);
  const live = cardImages ? applyCardImageEdits(base, cardImages.edits) : base;
  return <SitePageRenderer pageKey="countries" {...props} sections={withLiveCountries(props.sections, live)} />;
}

/** Images gallery preview: the published Gallery CMS albums and categories (same data as /gallery/images). */
function GalleryPreview({ base, ...props }: PageRendererProps & { base: LiveGallery }) {
  return <SitePageRenderer pageKey="gallery-images" {...props} sections={withLiveGallery(props.sections, base)} />;
}

function buildConfig(pageKey: string, liveCountries?: LiveCountriesListing, liveGallery?: LiveGallery): PageEditorConfig | null {
  const page = sitePage(pageKey);
  if (!page) return null;
  // Blog: the "Blog posts" component previews the published Blog CMS articles (same merge as /collections/blog).
  // Total Countries: the cards preview the live Country/University records (same merge as /countries).
  const Renderer: ((props: PageRendererProps) => React.JSX.Element) & { displayName?: string } = pageKey === "blog"
    ? (props: PageRendererProps) => <BlogListingPreview sections={props.sections} render={(sections) => <SitePageRenderer pageKey={pageKey} {...props} sections={sections} />} />
    : liveCountries
      ? (props: PageRendererProps) => <CountriesPreview {...props} base={liveCountries} />
      : liveGallery
        ? (props: PageRendererProps) => <GalleryPreview {...props} base={liveGallery} />
        : (props: PageRendererProps) => <SitePageRenderer pageKey={pageKey} {...props} />;
  Renderer.displayName = `SitePageRenderer(${pageKey})`;
  const editorPath = sitePageEditorPath(pageKey);
  const blog = pageKey === "blog";
  return {
    title: page.title,
    noun: "page",
    Noun: "Page",
    publicPath: page.route,
    apiPath: `/api/admin/site-pages/${pageKey}`,
    editorPath,
    components: sitePageComponents(page),
    componentInfo: (type) => SITE_COMPONENTS[type],
    defaultsFor: (type) => siteDefaultsFor(pageKey, type),
    originalSections: () => originalSiteSections(pageKey),
    Renderer,
    mediaFolder: `/pages/${pageKey}/`,
    sharedComponentType: pageKey === "collections" ? (type) => ({
      "upcoming-events-mirror": "upcoming-events",
      "previous-events-mirror": "previous-events",
    }[type]) : undefined,
    pageNote: page.note,
    settingsExtra: pageKey === "countries" ? (section) => section.type === "countries-carousel" ? <CountryCardImages />
      : section.type === "country-university-cards" ? <UniversityCardImages /> : null : undefined,
    renderFullPreview: blog ? (sections, params) => {
      const slug = params.get("post");
      if (!slug) return null;
      const posts = blogPostsFromSections(sections);
      const post = posts.find((item) => item.slug === slug);
      return post ? <BlogPostView post={post} posts={posts} /> : <p className="p-10 text-center text-sm text-slate-500">This post is not in the saved draft. Save Draft, then preview it again.</p>;
    } : undefined,
    previewHeaderExtra: blog ? (sections) => {
      const posts = blogPostsFromSections(sections);
      return <nav aria-label="Preview a blog post" className="flex flex-wrap items-center gap-1 text-xs"><span className="font-semibold text-slate-500">Posts:</span><Link href={`${editorPath}?preview=1`} className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50">Listing</Link>{posts.map((post) => <Link key={post.slug} href={`${editorPath}?preview=1&post=${encodeURIComponent(post.slug)}`} className="max-w-48 truncate rounded border border-slate-200 px-2 py-1 hover:bg-slate-50">{post.title}{post.archived ? " (archived)" : ""}</Link>)}</nav>;
    } : undefined,
  };
}

/** Latest saved (or original) sections of the pages whose data this page mirrors. */
export default function SitePageEditorClient({ pageKey, liveCountries, liveGallery }: { pageKey: string; liveCountries?: LiveCountriesListing; liveGallery?: LiveGallery }) {
  const config = useMemo(() => buildConfig(pageKey, liveCountries, liveGallery), [pageKey, liveCountries, liveGallery]);
  const [sharedSections, setSharedSections] = useState<HomeSection[] | null>(null);
  const [sharedVersion, setSharedVersion] = useState(0);
  const [sharedStatus, setSharedStatus] = useState<SharedEventsState["status"]>("none");
  const [sharedSavedStatus, setSharedSavedStatus] = useState<SharedEventsState["savedStatus"]>(null);
  const [sharedBaseline, setSharedBaseline] = useState("");
  const [sharedSaving, setSharedSaving] = useState(false);
  const [sharedError, setSharedError] = useState("");
  const savingRef = useRef(false);

  const withEventIds = (sections: HomeSection[]) => sections.map((section) => {
    if (section.type === "upcoming-events") {
      const events = Array.isArray(section.data.events) ? section.data.events as Array<Record<string, unknown>> : [];
      return { ...section, data: { ...section.data, events: events.map((event) => ({ ...event, _id: typeof event._id === "string" ? event._id : crypto.randomUUID() })) } };
    }
    if (section.type === "previous-events") {
      const groups = Array.isArray(section.data.groups) ? section.data.groups as Array<Record<string, unknown>> : [];
      return { ...section, data: { ...section.data, groups: groups.map((group) => ({ ...group, events: (Array.isArray(group.events) ? group.events as Array<Record<string, unknown>> : []).map((event) => ({ ...event, _id: typeof event._id === "string" ? event._id : crypto.randomUUID() })) })) } };
    }
    return section;
  });

  const reloadShared = useCallback(async () => {
    if (pageKey !== "collections") return;
    setSharedError("");
    try {
      const response = await fetch("/api/admin/site-pages/upcoming-events", { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to load shared events");
      const data = payload.data as { page: { status: string } | null; version: number; saved: { status: string; sections: HomeSection[] } | null };
      const next = withEventIds(data.saved?.sections ?? originalSiteSections("upcoming-events"));
      setSharedSections(next);
      setSharedBaseline(JSON.stringify(next));
      setSharedVersion(data.version);
      setSharedStatus((data.page?.status as SharedEventsState["status"] | undefined) ?? "none");
      setSharedSavedStatus((data.saved?.status as SharedEventsState["savedStatus"]) ?? null);
    } catch (cause) { setSharedError(cause instanceof Error ? cause.message : "Unable to load shared events"); }
  }, [pageKey]);

  useEffect(() => { const timer = window.setTimeout(() => void reloadShared(), 0); return () => window.clearTimeout(timer); }, [reloadShared]);
  const sharedDirty = Boolean(sharedSections) && JSON.stringify(sharedSections) !== sharedBaseline;
  const saveShared = useCallback(async (action: "draft" | "publish" | "unpublish") => {
    if (savingRef.current || !sharedSections) return false;
    savingRef.current = true;
    setSharedSaving(true);
    setSharedError("");
    const snapshot = JSON.stringify(sharedSections);
    try {
      const response = await fetch("/api/admin/site-pages/upcoming-events", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, expectedVersion: sharedVersion, ...(action === "unpublish" ? {} : { sections: sharedSections }) }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? (response.status === 409 ? "Shared events changed in another editor. Reload before saving." : "Unable to save shared events"));
      setSharedVersion(payload.data.version);
      setSharedStatus(payload.data.status);
      setSharedSavedStatus(action === "publish" ? "published" : "draft");
      if (action !== "unpublish") setSharedBaseline(snapshot);
      return true;
    } catch (cause) { setSharedError(cause instanceof Error ? cause.message : "Unable to save shared events"); return false; }
    finally { savingRef.current = false; setSharedSaving(false); }
  }, [sharedSections, sharedVersion]);

  const cardImages = useCardImageEditState(pageKey === "countries");
  const sharedContext = useMemo<SharedEventsState | null>(() => pageKey === "collections" ? ({
    sections: sharedSections, version: sharedVersion, status: sharedStatus, savedStatus: sharedSavedStatus,
    dirty: sharedDirty, saving: sharedSaving, error: sharedError, setSections: setSharedSections,
    save: saveShared, reload: reloadShared,
  }) : null, [pageKey, sharedSections, sharedVersion, sharedStatus, sharedSavedStatus, sharedDirty, sharedSaving, sharedError, saveShared, reloadShared]);
  const sources: SiteSources | undefined = sharedSections ? { "upcoming-events": sharedSections } : undefined;
  if (!config) return <p className="p-10 text-center text-sm text-rose-700">Unknown page.</p>;
  return <CardImageContext.Provider value={cardImages}><SharedEventsContext.Provider value={sharedContext}><SiteSourcesContext.Provider value={sources}><CmsPageEditor config={config} /></SiteSourcesContext.Provider></SharedEventsContext.Provider></CardImageContext.Provider>;
}
