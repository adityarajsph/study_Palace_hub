"use client";

/**
 * Shared Gallery album renderer: the public Album Details page and the admin Album Builder preview both use it, so the
 * editor shows what visitors see. Public mode renders visible components only and hides empty photo slots. Editor mode
 * renders every component (hidden ones are dimmed) and reports the selected component.
 */
import CoordinatedVideoFrame from "@/components/ui/CoordinatedVideoFrame";
import { useState, useSyncExternalStore, useRef, useEffect, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import PhotoLightbox, { type LightboxPhoto } from "@/components/gallery/PhotoLightbox";
import GalleryImage, { gridSizes } from "@/components/gallery/GalleryImage";
import { parseYouTubeId, embedSrc, videoOptionsOf } from "@/lib/cms/blogs/youtube";
import { playableVideosOf } from "@/lib/cms/gallery/model";

export type RenderPhoto = LightboxPhoto;
export type RenderComponent = { id: string; type: string; visible: boolean; data: Record<string, unknown> };
export type RenderRelated = { slug: string; title: string; coverUrl: string; coverAlt: string; categoryName: string; dateLabel: string; photoCount: number };
export type RenderAlbum = {
  title: string; categoryName: string; dateLabel: string; location: string; shortDescription: string; photoCount: number;
  photos: RenderPhoto[]; coverPhotoId: string; components: RenderComponent[]; related: RenderRelated[];
};

/**
 * Public page only: the breadcrumb (and the linked event) shown above the album. When the first visible component is an
 * Album Header with a background photograph, the header runs to the top of the page behind the floating Navbar and
 * carries this breadcrumb over the photograph; otherwise the breadcrumb keeps its own row below the Navbar.
 */
export type AlbumTopBar = { title: string; eventLink: { title: string; href: string } | null };

type Mode = "public" | "editor";
type OpenPhotos = (photos: RenderPhoto[], index: number, origin: HTMLElement | null) => void;

const ASPECT: Record<string, string | undefined> = { "1:1": "1 / 1", "4:3": "4 / 3", "3:2": "3 / 2", "16:9": "16 / 9", original: undefined };
const RADIUS: Record<string, string> = { none: "0px", sm: "8px", md: "16px", lg: "24px" };
const GAP: Record<string, string> = { none: "gap-0", sm: "gap-2", md: "gap-4", lg: "gap-6" };
const GAP_Y: Record<string, string> = { none: "mb-0", sm: "mb-2", md: "mb-4", lg: "mb-6" };
const GRID_COLS: Record<number, string> = { 2: "grid-cols-2", 3: "grid-cols-2 md:grid-cols-3", 4: "grid-cols-2 md:grid-cols-4", 5: "grid-cols-2 md:grid-cols-3 lg:grid-cols-5" };
const COLUMNS: Record<number, string> = { 2: "columns-2", 3: "columns-2 md:columns-3", 4: "columns-2 md:columns-3 lg:columns-4" };
const BADGE_GRADIENT = "linear-gradient(140.84deg, #00923F 12.704%, #3163FF 87.17%)";

const str = (value: unknown, fallback = "") => typeof value === "string" ? value : fallback;
const num = (value: unknown, fallback: number) => typeof value === "number" && Number.isFinite(value) ? value : fallback;
const list = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** Subscribes to the reduced-motion preference without a state update inside an effect. */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia("(prefers-reduced-motion: reduce)");
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

function photosFor(album: RenderAlbum, ids: string[]): RenderPhoto[] {
  const byId = new Map(album.photos.map((photo) => [photo.id, photo]));
  return ids.map((id) => byId.get(id)).filter((photo): photo is RenderPhoto => Boolean(photo));
}

/** Mosaic arrangements: column count and which cells span two columns (CSS grid auto-placement). */
function mosaicLayout(arrangement: string, count: number): { cols: number; limit: number; wide: (index: number) => boolean } {
  switch (arrangement) {
    case "two-equal": return { cols: 2, limit: 2, wide: () => false };
    case "three-equal": return { cols: 3, limit: 3, wide: () => false };
    case "four-equal": return { cols: 4, limit: 4, wide: () => false };
    case "grid-2x2": return { cols: 2, limit: 4, wide: () => false };
    case "grid-3x2": return { cols: 3, limit: 6, wide: () => false };
    case "wide-left": return { cols: 3, limit: 99, wide: (index) => index === 0 };
    case "wide-right": return { cols: 3, limit: 99, wide: (index) => index === 1 };
    case "alternating": return { cols: 3, limit: 99, wide: (index) => index % 4 === 0 };
    default: return { cols: count <= 4 ? 2 : 3, limit: 99, wide: () => false };
  }
}

/** Static text-alignment classes (complete names, so Tailwind generates them). */
const TEXT_ALIGN_CLASSES: Record<string, string> = { left: "text-left", center: "text-center", right: "text-right", justify: "text-justify" };
const textAlign = (align: unknown) => TEXT_ALIGN_CLASSES[typeof align === "string" ? align : "left"] ?? "text-left";

/** Complete class names only: Tailwind detects them in source, so no class is built at runtime. */
const RATIO_CLASSES: Record<string, string> = { "16:9": "aspect-video", "4:3": "aspect-[4/3]", "1:1": "aspect-square", "9:16": "aspect-[9/16]" };
const ratioClass = (aspect: string) => RATIO_CLASSES[aspect] ?? RATIO_CLASSES["16:9"];
const DESKTOP_COLUMNS: Record<number, string> = { 1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" };

/**
 * One YouTube player. The referrer policy is set on the frame: this admin preview page is served with a same-origin
 * Referrer-Policy, so without it the embed request carries no Referer and YouTube answers with error 153. The
 * strict-origin policy sends only the site origin to YouTube (never a CMS path).
 */
function YouTubeFrame({ id, title, aspect, align }: { id: string; title: string; aspect: string; align: string }) {
  return (
    <CoordinatedVideoFrame
      title={title}
      // videoOptionsOf fills the player defaults (controls and fullscreen on, no autoplay, sound on);
      // a partial options object previously emitted controls=0&fs=0, which hid YouTube's own controls.
      src={embedSrc(id, videoOptionsOf({ aspect, align }))}
      referrerPolicy="strict-origin-when-cross-origin"
      className="absolute inset-0 h-full w-full border-0"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen
      loading="lazy"
    />
  );
}

export default function AlbumRenderer({ album, mode = "public", selectedId = null, onSelect, onEmptyAction, topBar }: {
  album: RenderAlbum;
  /** Public page only: breadcrumb row (see AlbumTopBar). The builder preview has no Navbar and passes none. */
  topBar?: AlbumTopBar;
  mode?: Mode;
  selectedId?: string | null;
  onSelect?: (componentId: string) => void;
  /** Editor only: an empty placeholder asked for photographs (choose from the Media Library, or upload) for this component. */
  onEmptyAction?: (componentId: string, action: "choose" | "upload") => void;
}) {
  const [lightbox, setLightbox] = useState<{ photos: RenderPhoto[]; index: number; origin: HTMLElement | null } | null>(null);
  const openPhotos: OpenPhotos = (photos, index, origin) => { if (mode === "public") setLightbox({ photos, index, origin }); };
  const components = mode === "public" ? album.components.filter((component) => component.visible) : album.components;
  // Image Album Header first on the public page: it extends to the top and holds the breadcrumb (shared by every album).
  const first = components[0];
  const heroId = topBar && mode === "public" && first?.type === "album-header" && headerBackgroundPhoto(album, first.data) ? first.id : null;

  return (
    <div className="flex flex-col">
      {topBar && !heroId && <AlbumTopBarRow bar={topBar} tone="dark" />}
      {components.map((component) => {
        const body = renderComponent(component, album, mode, openPhotos, component.id === heroId ? topBar : undefined);
        if (body === null && mode === "public") return null;
        const selected = mode === "editor" && selectedId === component.id;
        const content = body ?? <EmptyPlaceholder type={component.type} onChoose={onEmptyAction ? () => onEmptyAction(component.id, "choose") : undefined} onUpload={onEmptyAction ? () => onEmptyAction(component.id, "upload") : undefined} />;
        if (mode !== "editor") return <section key={component.id} aria-label={labelFor(component.type)} className={component.type === "album-header" ? "scroll-mt-24" : ""}>{content}</section>;
        return (
          <div key={component.id} data-component-id={component.id} className={`relative cursor-pointer transition ${component.visible ? "" : "opacity-40"} ${selected ? "outline outline-2 outline-offset-4 outline-[#3163FF]" : "hover:outline hover:outline-1 hover:outline-dashed hover:outline-slate-300"}`}
            onClick={() => onSelect?.(component.id)}>
            <span className="absolute right-2 top-2 z-10 rounded bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
              {labelFor(component.type)}{component.visible ? "" : " · hidden"}
            </span>
            {content}
          </div>
        );
      })}

      {lightbox && <PhotoLightbox photos={lightbox.photos} index={lightbox.index} returnFocusTo={lightbox.origin}
        onIndexChange={(index) => setLightbox((current) => current ? { ...current, index } : current)}
        onClose={() => setLightbox(null)} />}
    </div>
  );
}

/** Shows the first photographs of a large set and a Load More control for the rest (the full set stays navigable in the lightbox). */
function PagedPhotos({ total, step = 24, children }: { total: number; step?: number; children: (count: number) => ReactNode }) {
  const [limit, setLimit] = useState(step);
  const shown = Math.min(limit, total);
  return (
    <>
      {children(shown)}
      {total > shown && (
        <div className="mx-auto flex w-full max-w-6xl justify-center px-4 pb-6 sm:px-6">
          <button type="button" onClick={() => setLimit((value) => value + step)} className="rounded-full border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50">
            Load more photographs ({total - shown} more)
          </button>
        </div>
      )}
    </>
  );
}

export function labelFor(type: string): string {
  const labels: Record<string, string> = {
    "album-header": "Album Header", "cover-image": "Cover Image", "photo-grid": "Photo Grid", "masonry-gallery": "Masonry Gallery",
    "mosaic-grid": "Mosaic Gallery", "photo-carousel": "Photo Carousel", "related-albums": "Related Albums", "single-image": "Single Image",
    "image-caption": "Image with Caption", "section-heading": "Section Heading", "short-description": "Short Description", "paragraph": "Paragraph",
    "youtube-embed": "YouTube Embed", "youtube-video-grid": "YouTube Video Grid", divider: "Divider", spacer: "Spacer",
  };
  return labels[type] ?? type;
}

const PHOTO_TYPES = new Set(["photo-grid", "masonry-gallery", "mosaic-grid", "photo-carousel"]);
const SLOT_TYPES = new Set(["cover-image", "single-image", "image-caption"]);

/** Editor placeholder for an empty component (never rendered publicly): clickable to choose or upload photographs. */
function EmptyPlaceholder({ type, onChoose, onUpload }: { type: string; onChoose?: () => void; onUpload?: () => void }) {
  const photos = PHOTO_TYPES.has(type);
  const slot = SLOT_TYPES.has(type);
  const button = "inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50";
  return (
    <div className="mx-auto w-full max-w-5xl rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 px-4 py-8 text-center">
      <p className="text-[11px] font-bold uppercase tracking-[.14em] text-emerald-700">{labelFor(type)}</p>
      <p className="mt-1 text-sm text-slate-600">{photos ? "No photographs added yet." : slot ? "No photograph selected yet." : "Nothing to show yet. Add the content in the settings panel."}</p>
      {(photos || slot) && onChoose && (
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={(event) => { event.stopPropagation(); onChoose(); }} className={button}>{photos ? "Choose Images" : "Choose Image"}</button>
          {photos && onUpload && <button type="button" onClick={(event) => { event.stopPropagation(); onUpload(); }} className={button}>Upload Images</button>}
        </div>
      )}
    </div>
  );
}

/** Returns the component's markup, or null when it has nothing to show publicly. */
function renderComponent(component: RenderComponent, album: RenderAlbum, mode: Mode, openPhotos: OpenPhotos, topBar?: AlbumTopBar): ReactNode | null {
  const d = component.data;
  switch (component.type) {
    case "album-header": return <AlbumHeader album={album} data={d} topBar={topBar} />;
    case "cover-image": {
      const photo = album.photos.find((item) => item.id === (str(d.photoId) || album.coverPhotoId)) ?? null;
      if (!photo) return null;
      return <CoverFigure photo={photo} aspect={str(d.aspect, "16:9")} fit={str(d.fit, "cover")} radius={str(d.radius, "lg")} caption={str(d.caption) || (d.showCaption === false ? "" : photo.caption)} showCaption={d.showCaption !== false} />;
    }
    case "photo-grid": {
      const photos = photosFor(album, list(d.photoIds));
      if (!photos.length) return null;
      const cols = Math.min(5, Math.max(2, num(d.columns, 3)));
      const aspect = ASPECT[str(d.aspect, "4:3")];
      return (
        <PagedPhotos total={photos.length}>
          {(count) => (
            <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
              <div className={`grid ${GRID_COLS[cols] ?? GRID_COLS[3]} ${GAP[str(d.gap, "md")] ?? "gap-4"}`}>
                {photos.slice(0, count).map((photo, index) => (
                  <Figure key={photo.id} photo={photo} sizes={gridSizes(cols)} radius={str(d.radius, "lg")} fit={str(d.fit, "cover")} aspect={aspect}
                    showCaption={d.showCaptions === true} clickable={d.lightbox !== false && mode === "public"}
                    onOpen={(origin) => openPhotos(photos, index, origin)} />
                ))}
              </div>
            </div>
          )}
        </PagedPhotos>
      );
    }
    case "masonry-gallery": {
      const photos = photosFor(album, list(d.photoIds));
      if (!photos.length) return null;
      const cols = Math.min(4, Math.max(2, num(d.columns, 3)));
      return (
        <PagedPhotos total={photos.length}>
          {(count) => (
            <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
              <div className={COLUMNS[cols] ?? COLUMNS[3]} style={{ columnGap: gapPx(str(d.gap, "md")) }}>
                {photos.slice(0, count).map((photo, index) => (
                  <Figure key={photo.id} photo={photo} sizes={gridSizes(cols)} radius={str(d.radius, "lg")} fit="contain" aspect={undefined}
                    showCaption={d.showCaptions === true} clickable={d.lightbox !== false && mode === "public"}
                    onOpen={(origin) => openPhotos(photos, index, origin)} className={`${GAP_Y[str(d.gap, "md")] ?? "mb-4"} break-inside-avoid`} />
                ))}
              </div>
            </div>
          )}
        </PagedPhotos>
      );
    }
    case "mosaic-grid": {
      const photos = photosFor(album, list(d.photoIds));
      if (!photos.length) return null;
      const layout = mosaicLayout(str(d.arrangement, "auto"), photos.length);
      const colsClass = layout.cols === 2 ? "grid-cols-2" : layout.cols === 4 ? "grid-cols-2 md:grid-cols-4" : "grid-cols-2 md:grid-cols-3";
      return (
        <PagedPhotos total={photos.length} step={layout.limit < 99 ? layout.limit : 24}>
          {(count) => (
            <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
              <div className={`grid ${colsClass} ${GAP[str(d.gap, "sm")] ?? "gap-2"} items-start`}>
                {photos.slice(0, Math.min(count, layout.limit)).map((photo, index) => {
                  const wide = layout.wide(index);
                  return (
                    <Figure key={photo.id} photo={photo} sizes={gridSizes(layout.cols)} radius={str(d.radius, "lg")} fit="cover" aspect={wide ? "2 / 1" : "1 / 1"}
                      showCaption={d.showCaptions === true} clickable={d.lightbox !== false && mode === "public"}
                      onOpen={(origin) => openPhotos(photos, index, origin)} className={wide ? "col-span-2" : ""} />
                  );
                })}
              </div>
            </div>
          )}
        </PagedPhotos>
      );
    }
    case "photo-carousel": {
      const photos = photosFor(album, list(d.photoIds));
      if (!photos.length) return null;
      return <PhotoCarousel photos={photos} aspect={str(d.aspect, "16:9")} fit={str(d.fit, "contain")} showCaptions={d.showCaptions !== false}
        arrows={d.arrows !== false} dots={d.dots !== false} autoplay={mode === "public" && d.autoplay === true} interval={num(d.interval, 6)} />;
    }
    case "related-albums": {
      if (mode === "public" && album.related.length === 0) return null;
      const max = Math.min(6, Math.max(1, num(d.max, 3)));
      // Same-category filtering applies to the editor preview too (the public page already receives filtered albums).
      const cards = album.related.filter((item) => d.sameCategory !== true || item.categoryName === album.categoryName).slice(0, max);
      if (!cards.length) return null;
      return (
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
          {str(d.title) && <h2 className="mb-4 text-xl font-semibold text-slate-900">{str(d.title)}</h2>}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((item) => (
              <li key={item.slug}>
                {mode === "public" ? (
                  <Link href={`/${item.slug}`} className="group block overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
                    <RelatedCard item={item} />
                  </Link>
                ) : (
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><RelatedCard item={item} /></div>
                )}
              </li>
            ))}
          </ul>
        </div>
      );
    }
    case "single-image": {
      const photo = album.photos.find((item) => item.id === str(d.photoId)) ?? null;
      if (!photo) return null;
      return (
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
          <Figure photo={photo} sizes="(min-width: 1024px) 960px, 100vw" radius={str(d.radius, "lg")} fit="contain" aspect={ASPECT[str(d.aspect, "original")]}
            showCaption={d.showCaption !== false} captionText={str(d.caption) || photo.caption} clickable={mode === "public"}
            onOpen={(origin) => openPhotos([photo], 0, origin)} />
        </div>
      );
    }
    case "image-caption": {
      const photo = album.photos.find((item) => item.id === str(d.photoId)) ?? null;
      if (!photo) return null;
      return (
        <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
          <Figure photo={photo} sizes="(min-width: 896px) 896px, 100vw" radius={str(d.radius, "md")} fit="contain" aspect={ASPECT[str(d.aspect, "4:3")]} showCaption captionText={str(d.caption) || photo.caption} clickable={mode === "public"} onOpen={(origin) => openPhotos([photo], 0, origin)} />
        </div>
      );
    }
    case "section-heading": {
      const text = str(d.text).trim();
      if (!text) return null;
      return <div className={`mx-auto w-full max-w-6xl px-4 pt-8 sm:px-6 ${textAlign(d.align)}`}><h2 className="text-2xl font-semibold text-slate-900 sm:text-3xl">{text}</h2></div>;
    }
    case "short-description": {
      const text = str(d.text).trim();
      if (!text) return null;
      // Same outer container as the photographs, so text and images share one left and right edge.
      return <div className={`mx-auto w-full max-w-6xl px-4 py-2 sm:px-6 ${textAlign(d.align)}`}><p className="whitespace-pre-line text-base leading-7 text-slate-700">{text}</p></div>;
    }
    case "paragraph": {
      const text = str(d.text).trim();
      if (!text) return null;
      const large = str(d.size, "normal") === "large";
      return (
        <div className={`mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 ${textAlign(d.align)}`}>
          <p className={`whitespace-pre-line leading-7 text-slate-700 ${large ? "text-lg" : "text-base"}`}>{text}</p>
        </div>
      );
    }
    case "youtube-embed": {
      const url = str(d.url).trim();
      const id = parseYouTubeId(url);
      if (!id) return null;
      const aspect = str(d.aspect, "16:9");
      const align = str(d.align, "center");
      const title = str(d.title);
      const caption = str(d.caption);
      const alignClass = align === "left" ? "mr-0" : align === "right" ? "ml-0" : "mx-auto";
      return (
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
          <div className={`relative overflow-hidden rounded-xl bg-slate-100 ${ratioClass(aspect)} ${alignClass}`}>
            <YouTubeFrame id={id} title={title || "YouTube video"} aspect={aspect} align={align} />
          </div>
          {title && <h3 className="mt-2 text-sm font-semibold text-slate-900">{title}</h3>}
          {caption && <p className="mt-1 text-xs text-slate-600">{caption}</p>}
        </div>
      );
    }
    case "youtube-video-grid": {
      // Only playable items render; the editor counter uses the same rule, so an empty grid reports as empty in both.
      const videos = playableVideosOf(d);
      if (!videos.length) return null;
      const columns = Math.min(4, Math.max(1, num(d.columns, 3)));
      const aspect = str(d.aspect, "16:9");
      const gap = str(d.gap, "md");
      const gapClass = gap === "none" ? "gap-0" : gap === "sm" ? "gap-2" : gap === "md" ? "gap-4" : "gap-6";
      return (
        <section className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
          <div className={`grid ${gapClass} grid-cols-1 sm:grid-cols-2 ${DESKTOP_COLUMNS[columns]}`}>
            {videos.map((video, index) => (
              <figure key={`${index}-${video.id}`} className="min-w-0">
                <div className={`relative overflow-hidden rounded-xl bg-slate-100 ${ratioClass(aspect)}`}>
                  <YouTubeFrame id={video.id} title={video.title || `YouTube video ${index + 1}`} aspect={aspect} align="center" />
                </div>
                {video.title && <figcaption className="mt-2 text-sm font-semibold text-slate-900">{video.title}</figcaption>}
                {video.caption && <p className="mt-1 text-xs text-slate-600">{video.caption}</p>}
              </figure>
            ))}
          </div>
        </section>
      );
    }
    case "divider":
      // "space" keeps the rhythm of the page without a rule.
      return str(d.style) === "space"
        ? <div className="h-8" aria-hidden="true" />
        : <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6"><hr className="border-slate-200" /></div>;
    case "spacer": {
      const height = { sm: "h-4", md: "h-8", lg: "h-14" }[str(d.height, "md")] ?? "h-8";
      return <div className={height} aria-hidden="true" />;
    }
    default: return null;
  }
}

function gapPx(gap: string): string {
  return { none: "0px", sm: "8px", md: "16px", lg: "24px" }[gap] ?? "16px";
}

/** The Album Header's own photograph: only with Background style Image and a photograph that is still in the album. */
function headerBackgroundPhoto(album: RenderAlbum, data: Record<string, unknown>): RenderPhoto | null {
  return str(data.background) === "image" ? album.photos.find((photo) => photo.id === str(data.backgroundPhotoId)) ?? null : null;
}

/**
 * Breadcrumb and linked event. "dark": its own row below the floating Navbar (the layout for every non-image header);
 * "light": inside an image Album Header, over the photograph, with no band of its own.
 */
function AlbumTopBarRow({ bar, tone, center = false }: { bar: AlbumTopBar; tone: "dark" | "light"; center?: boolean }) {
  const light = tone === "light";
  const link = light ? "underline-offset-2 hover:text-white hover:underline" : "hover:text-slate-900";
  return (
    <>
      <nav aria-label="Breadcrumb" className={light ? "text-sm text-white/85" : "mx-auto w-full max-w-6xl px-4 pt-[calc(clamp(64px,5.21vw,100px)_+_24px)] text-sm text-slate-600 sm:px-6"}>
        <ol className={`flex flex-wrap items-center gap-1.5 ${center ? "justify-center" : ""}`}>
          <li><Link href="/" className={link}>Home</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link href="/gallery/images" className={link}>Gallery</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className={`font-medium ${light ? "text-white" : "text-slate-900"}`}>{bar.title}</li>
        </ol>
      </nav>
      {bar.eventLink && (
        <p className={light ? "pt-3 text-sm text-white/85" : "mx-auto w-full max-w-6xl px-4 pt-4 text-sm text-slate-700 sm:px-6"}>
          From the event: <Link href={bar.eventLink.href} className={`font-semibold underline ${light ? "text-white" : "text-emerald-800"}`}>{bar.eventLink.title}</Link>
        </p>
      )}
    </>
  );
}

function AlbumHeader({ album, data, topBar }: { album: RenderAlbum; data: Record<string, unknown>; topBar?: AlbumTopBar }) {
  // "image" uses the header's own photograph (independent of the Cover Image and the album cover). Without a
  // chosen photograph it falls back to the dark style, so the white text stays readable.
  const backgroundPhoto = headerBackgroundPhoto(album, data);
  // Top-extended image header (public page, first component): see AlbumTopBar.
  const hero = Boolean(topBar && backgroundPhoto);
  const background = backgroundPhoto ? "image" : str(data.background, "tint") === "image" ? "dark" : str(data.background, "tint");
  const onDark = background === "dark" || background === "image";
  const spacing = str(data.spacing, "normal");
  const center = data.align === "center";
  const bgStyle: CSSProperties = background === "dark" ? { background: "#0f172a", color: "#fff" } : background === "image" ? { background: "#0f172a", color: "#fff" } : background === "plain" ? { background: "#ffffff" } : { background: "#f2f6fd" };
  const pad = spacing === "compact" ? "py-6" : spacing === "relaxed" ? "py-14" : "py-10";
  // The top padding of a top-extended header clears the floating Navbar (bar height clamp(64px,5.21vw,100px), 8px from
  // the top) plus 16px, so the photograph sits behind the Navbar while the breadcrumb and text stay below it.
  const heroPad = `pt-[calc(clamp(64px,5.21vw,100px)_+_24px)] ${spacing === "compact" ? "pb-6" : spacing === "relaxed" ? "pb-14" : "pb-10"}`;
  const heroGap = spacing === "compact" ? "mb-4" : spacing === "relaxed" ? "mb-10" : "mb-6";
  const muted = onDark ? "text-white/85" : "text-slate-600";
  const overlay = { light: "bg-slate-950/35", medium: "bg-slate-950/55", strong: "bg-slate-950/75" }[str(data.overlay, "medium")] ?? "bg-slate-950/55";
  const position = { top: "object-top", bottom: "object-bottom", center: "object-center" }[str(data.bgPosition, "center")] ?? "object-center";
  const meta = [data.showDate !== false ? album.dateLabel : "", data.showLocation !== false ? album.location : "", data.showCount !== false && album.photoCount ? `${album.photoCount} photograph${album.photoCount === 1 ? "" : "s"}` : ""].filter(Boolean);
  return (
    <header style={bgStyle} className={`relative w-full overflow-hidden ${hero ? heroPad : pad}`}>
      {backgroundPhoto && (
        <>
          <GalleryImage url={backgroundPhoto.url} alt="" width={backgroundPhoto.width} height={backgroundPhoto.height} fill priority sizes="100vw" className={`object-cover ${position}`} />
          <div aria-hidden="true" className={`absolute inset-0 ${overlay}`} />
        </>
      )}
      <div className={`relative mx-auto w-full max-w-6xl px-4 sm:px-6 ${center ? "text-center" : ""}`}>
        {hero && topBar && <div className={heroGap}><AlbumTopBarRow bar={topBar} tone="light" center={center} /></div>}
        {data.showCategory !== false && album.categoryName && (
          <span className="inline-block rounded-full px-3 py-1 text-xs font-semibold text-white" style={{ backgroundImage: BADGE_GRADIENT }}>{album.categoryName}</span>
        )}
        <h1 className={`mt-3 text-3xl font-bold leading-tight sm:text-4xl ${onDark ? "text-white" : "text-slate-900"}`}>{album.title}</h1>
        {meta.length > 0 && <p className={`mt-2 text-sm ${muted}`}>{meta.join(" · ")}</p>}
        {data.showDescription !== false && album.shortDescription && <p className={`mt-3 max-w-3xl text-base leading-7 ${center ? "mx-auto" : ""} ${muted}`}>{album.shortDescription}</p>}
      </div>
    </header>
  );
}

function CoverFigure({ photo, aspect, fit, radius, caption, showCaption }: { photo: RenderPhoto; aspect: string; fit: string; radius: string; caption: string; showCaption: boolean }) {
  return (
    <figure className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <div className="relative overflow-hidden bg-slate-100" style={{ borderRadius: RADIUS[radius] ?? "24px", aspectRatio: ASPECT[aspect] }}>
        <GalleryImage url={photo.url} alt={photo.decorative ? "" : photo.alt} width={photo.width} height={photo.height} fill={ASPECT[aspect] !== undefined} priority
          sizes="(min-width: 1152px) 1152px, 100vw" className={fit === "contain" ? "object-contain" : "object-cover"} />
      </div>
      {showCaption && caption && <figcaption className="mt-2 text-center text-sm text-slate-600">{caption}</figcaption>}
    </figure>
  );
}

/** One photograph in a grid. Clickable photographs are real buttons (keyboard and screen-reader accessible). */
function Figure({ photo, radius, fit, aspect, showCaption, captionText, clickable, onOpen, className = "", sizes }: {
  photo: RenderPhoto; radius: string; fit: string; aspect: string | undefined; showCaption: boolean; captionText?: string; clickable: boolean;
  onOpen: (origin: HTMLElement | null) => void; className?: string;
  /** The width this photograph is shown at (srcset selection). */
  sizes: string;
}) {
  const caption = captionText ?? photo.caption;
  // The stored optimised file (never the original upload) feeds a responsive srcset; the browser picks the size it needs.
  const image = (
    <GalleryImage url={photo.url} alt={photo.decorative ? "" : photo.alt} width={photo.width} height={photo.height} sizes={sizes} fill={aspect !== undefined}
      className={`transition duration-300 ${clickable ? "group-hover:scale-[1.02]" : ""} ${fit === "contain" ? "object-contain" : "object-cover"}`} />
  );
  const frame = (
    <span className="relative block overflow-hidden bg-slate-100" style={{ borderRadius: RADIUS[radius] ?? "24px", aspectRatio: aspect }}>{image}</span>
  );
  return (
    <figure className={`${className} min-w-0`}>
      {clickable ? (
        <button type="button" onClick={(event) => onOpen(event.currentTarget)} aria-label={`Open photograph${photo.alt ? `: ${photo.alt}` : ""}`} className="group block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3163FF]">
          {frame}
        </button>
      ) : frame}
      {showCaption && caption && <figcaption className="mt-1.5 text-xs text-slate-600">{caption}</figcaption>}
    </figure>
  );
}

function RelatedCard({ item }: { item: RenderRelated }) {
  return (
    <>
      <span className="block aspect-[4/3] overflow-hidden bg-slate-100">
        {item.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- CMS media URL, sized by its container
          <img src={item.coverUrl} alt={item.coverAlt} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        )}
      </span>
      <span className="block p-4">
        <span className="block text-xs font-semibold text-emerald-800">{item.categoryName}</span>
        <span className="mt-1 block font-semibold text-slate-900">{item.title}</span>
        <span className="mt-1 block text-xs text-slate-500">{[item.dateLabel, `${item.photoCount} photo${item.photoCount === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}</span>
      </span>
    </>
  );
}

/**
 * Photo slideshow: arrows, dots, optional autoplay (paused on hover or focus, never when reduced motion is requested),
 * keyboard arrows while the slideshow has focus, and accessible names for every control.
 */
function PhotoCarousel({ photos, aspect, fit, showCaptions, arrows, dots, autoplay, interval }: {
  photos: RenderPhoto[]; aspect: string; fit: string; showCaptions: boolean; arrows: boolean; dots: boolean; autoplay: boolean; interval: number;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = usePrefersReducedMotion();
  const count = photos.length;
  const current = photos[Math.min(index, count - 1)];
  const go = (next: number) => setIndex(((next % count) + count) % count);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (!autoplay || reduced || paused || count < 2) return;
    timer.current = window.setInterval(() => setIndex((value) => (value + 1) % count), Math.max(3, interval) * 1000);
    return () => { if (timer.current !== null) window.clearInterval(timer.current); };
  }, [autoplay, reduced, paused, count, interval]);

  if (!current) return null;
  return (
    <section aria-roledescription="carousel" aria-label="Photographs" className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      onKeyDown={(event) => { if (event.key === "ArrowRight") go(index + 1); if (event.key === "ArrowLeft") go(index - 1); }}>
      <div className="relative overflow-hidden rounded-2xl bg-slate-100" style={{ aspectRatio: ASPECT[aspect] ?? "16 / 9" }}>
        {photos.map((photo, position) => (
          <div key={photo.id} aria-roledescription="slide" aria-label={`${position + 1} of ${count}`} aria-hidden={position !== index}
            className={`absolute inset-0 transition-opacity ${reduced ? "duration-0" : "duration-500"} ${position === index ? "opacity-100" : "pointer-events-none opacity-0"}`}>
            {/* Only the current slide and its neighbours are mounted, so long albums stay light. */}
            {Math.abs(position - index) <= 1 && (
              <GalleryImage url={photo.url} alt={photo.decorative ? "" : photo.alt} width={photo.width} height={photo.height} fill priority={position === index}
                sizes="(min-width: 1024px) 960px, 100vw" className={fit === "contain" ? "object-contain" : "object-cover"} />
            )}
          </div>
        ))}
        {arrows && count > 1 && (
          <>
            <button type="button" onClick={() => go(index - 1)} aria-label="Previous photograph" className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-2 text-slate-900 shadow hover:bg-white">‹</button>
            <button type="button" onClick={() => go(index + 1)} aria-label="Next photograph" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-2 text-slate-900 shadow hover:bg-white">›</button>
          </>
        )}
      </div>
      {showCaptions && current.caption && <p className="mt-2 text-center text-sm text-slate-600">{current.caption}</p>}
      {dots && count > 1 && (
        <div className="mt-3 flex justify-center gap-2" role="group" aria-label="Choose photograph">
          {photos.map((photo, position) => (
            <button key={photo.id} type="button" onClick={() => go(position)} aria-label={`Show photograph ${position + 1}`} aria-current={position === index}
              className={`h-2.5 w-2.5 rounded-full ${position === index ? "bg-slate-800" : "bg-slate-300 hover:bg-slate-400"}`} />
          ))}
        </div>
      )}
    </section>
  );
}

