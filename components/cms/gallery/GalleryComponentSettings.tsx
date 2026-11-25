"use client";

/**
 * Settings of the selected Gallery component. The fields follow the saved component designs (lib/cms/gallery/model.ts);
 * photo components choose their photographs from the album library and keep their own order. Replacing a photograph
 * keeps its position and the component layout; the previous file is never deleted. Changing a layout never removes a
 * photograph from the album.
 */
import { GALLERY_COMPONENT_LABELS, type GalleryAlbumRecord, type GalleryComponent, type GalleryPhoto } from "@/lib/cms/gallery/model";
import { parseYouTubeId } from "@/lib/cms/blogs/youtube";
import { Fragment, useRef } from "react";
import GalleryReplaceImage from "@/components/cms/gallery/GalleryReplaceImage";
import { CMS_UPLOAD_ACCEPT_IMAGES } from "@/components/cms/media/uploadMedia";
import type { UploadEntry } from "@/components/cms/gallery/galleryUpload";
import { ChevronDown, ChevronUp, Trash2 } from "lucide-react";

type Option = readonly [value: string, label: string];
type Field =
  | { key: string; label: string; kind: "toggle" }
  | { key: string; label: string; kind: "select"; options: readonly Option[] }
  | { key: string; label: string; kind: "text"; max: number }
  | { key: string; label: string; kind: "textarea"; max: number }
  | { key: string; label: string; kind: "number"; min: number; max: number }
  | { key: string; label: string; kind: "photo" }
  | { key: string; label: string; kind: "videos" };

const ASPECT: readonly Option[] = [["1:1", "Square 1:1"], ["4:3", "Standard 4:3"], ["3:2", "Classic 3:2"], ["16:9", "Wide 16:9"], ["original", "Original proportions"]];
const FIT: readonly Option[] = [["cover", "Cover (fill and crop)"], ["contain", "Contain (show whole photo)"]];
const RADIUS: readonly Option[] = [["none", "None"], ["sm", "Small"], ["md", "Medium"], ["lg", "Large"]];
const GAP: readonly Option[] = [["none", "None"], ["sm", "Small"], ["md", "Medium"], ["lg", "Large"]];
const ALIGN: readonly Option[] = [["left", "Left"], ["center", "Centre"]];
const TEXT_ALIGN: readonly Option[] = [["left", "Left"], ["center", "Centre"], ["right", "Right"], ["justify", "Justify"]];

const MAX_VIDEOS_PER_GRID = 50;

type VideoItem = { url: string; title: string; caption: string };
const EMPTY_VIDEO: VideoItem = { url: "", title: "", caption: "" };

function VideoListEditor({ value, onChange }: { value: VideoItem[]; onChange: (next: VideoItem[]) => void }) {
  const set = (next: VideoItem[]) => onChange(next);
  const patch = (index: number, change: Partial<VideoItem>) => set(value.map((entry, i) => i === index ? { ...entry, ...change } : entry));
  const move = (index: number, delta: number) => { const target = index + delta; if (target < 0 || target >= value.length) return; const next = [...value]; [next[index], next[target]] = [next[target], next[index]]; set(next); };
  return (
    <div className="space-y-5" data-video-list>
      <div className="flex items-center justify-between"><p className="text-xs font-bold text-slate-800">Videos</p><span className="text-[11px] text-slate-500">{value.length} of {MAX_VIDEOS_PER_GRID}</span></div>
      {value.map((item, index) => {
        const id = parseYouTubeId(item.url);
        return <div key={index} data-video-slot={index} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-800">Video {index + 1}</p>
            <div className="flex items-center gap-1">
              <button type="button" aria-label={`Move video ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)} className="grid size-7 place-items-center rounded-md border border-slate-200 bg-white text-slate-600 hover:border-emerald-400 disabled:opacity-40" title="Move up"><ChevronUp size={13} aria-hidden="true" /></button>
              <button type="button" aria-label={`Move video ${index + 1} down`} disabled={index === value.length - 1} onClick={() => move(index, 1)} className="grid size-7 place-items-center rounded-md border border-slate-200 bg-white text-slate-600 hover:border-emerald-400 disabled:opacity-40" title="Move down"><ChevronDown size={13} aria-hidden="true" /></button>
              <button type="button" onClick={() => set(value.filter((_, i) => i !== index))} className="ml-1 inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-700" title="Remove video"><Trash2 size={12} aria-hidden="true" /></button>
            </div>
          </div>
          <label className="block text-xs font-semibold text-slate-700">YouTube URL
            <input aria-label={`Video ${index + 1} YouTube URL`} value={item.url} onChange={(event) => patch(index, { url: event.target.value })} placeholder="https://www.youtube.com/watch?v=…" className="mt-1.5 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" />
          </label>
          <p role={id || !item.url.trim() ? "status" : "alert"} className={`text-[11px] ${id ? "text-emerald-800" : item.url.trim() ? "text-rose-700" : "text-slate-500"}`}>{id ? `Video ID ${id} recognised` : item.url.trim() ? "Not a valid YouTube link" : "Paste a YouTube watch, youtu.be, Shorts, embed or live link"}</p>
          <label className="block text-xs font-semibold text-slate-700">Title (optional)
            <input aria-label={`Video ${index + 1} title`} value={item.title} maxLength={200} onChange={(event) => patch(index, { title: event.target.value })} className="mt-1.5 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Caption (optional)
            <textarea aria-label={`Video ${index + 1} caption`} value={item.caption} maxLength={500} rows={3} onChange={(event) => patch(index, { caption: event.target.value })} className="mt-1.5 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 resize-y" />
          </label>
        </div>;
      })}
      <button type="button" disabled={value.length >= MAX_VIDEOS_PER_GRID} onClick={() => set([...value, { ...EMPTY_VIDEO }])} className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-emerald-300 py-2 text-xs font-semibold text-emerald-800 disabled:opacity-40"><svg width="14" height="14" className="lucide lucide-plus"><path d="M12 5v14M5 12h14"/></svg>Add another video</button>
    </div>
  );
}

/** Header fields that only apply when Background style is Image. */
const IMAGE_ONLY_HEADER_FIELDS = ["overlay", "bgPosition"];

const FIELDS: Record<string, Field[]> = {
  "album-header": [
    { key: "align", label: "Text alignment", kind: "select", options: ALIGN },
    { key: "background", label: "Background style", kind: "select", options: [["plain", "Plain white"], ["tint", "Soft tint"], ["dark", "Dark"], ["image", "Image"]] },
    { key: "overlay", label: "Image overlay (text contrast)", kind: "select", options: [["light", "Light"], ["medium", "Medium"], ["strong", "Strong"]] },
    { key: "bgPosition", label: "Image position", kind: "select", options: [["center", "Centre"], ["top", "Top"], ["bottom", "Bottom"]] },
    { key: "spacing", label: "Spacing", kind: "select", options: [["compact", "Compact"], ["normal", "Normal"], ["relaxed", "Relaxed"]] },
    { key: "showCategory", label: "Show category badge", kind: "toggle" },
    { key: "showDate", label: "Show album date", kind: "toggle" },
    { key: "showLocation", label: "Show location", kind: "toggle" },
    { key: "showCount", label: "Show photograph count", kind: "toggle" },
    { key: "showDescription", label: "Show short description", kind: "toggle" },
  ],
  "cover-image": [
    { key: "photoId", label: "Photograph (empty = album cover)", kind: "photo" },
    { key: "aspect", label: "Aspect ratio", kind: "select", options: ASPECT },
    { key: "fit", label: "Image fit", kind: "select", options: FIT },
    { key: "radius", label: "Corner radius", kind: "select", options: RADIUS },
    { key: "showCaption", label: "Show caption", kind: "toggle" },
    { key: "caption", label: "Caption override", kind: "text", max: 300 },
  ],
  "photo-grid": [
    { key: "columns", label: "Desktop columns", kind: "number", min: 2, max: 5 },
    { key: "gap", label: "Spacing", kind: "select", options: GAP },
    { key: "aspect", label: "Aspect ratio", kind: "select", options: ASPECT },
    { key: "fit", label: "Image fit", kind: "select", options: FIT },
    { key: "radius", label: "Corner radius", kind: "select", options: RADIUS },
    { key: "showCaptions", label: "Show captions", kind: "toggle" },
    { key: "lightbox", label: "Open photographs in lightbox", kind: "toggle" },
  ],
  "masonry-gallery": [
    { key: "columns", label: "Desktop columns", kind: "number", min: 2, max: 4 },
    { key: "gap", label: "Spacing", kind: "select", options: GAP },
    { key: "radius", label: "Corner radius", kind: "select", options: RADIUS },
    { key: "showCaptions", label: "Show captions", kind: "toggle" },
    { key: "lightbox", label: "Open photographs in lightbox", kind: "toggle" },
  ],
  "mosaic-grid": [
    { key: "arrangement", label: "Arrangement", kind: "select", options: [["auto", "Automatic responsive"], ["two-equal", "Two equal"], ["three-equal", "Three equal"], ["four-equal", "Four equal"], ["grid-2x2", "2 × 2 grid"], ["grid-3x2", "3 × 2 grid"], ["wide-left", "Wide-left mosaic"], ["wide-right", "Wide-right mosaic"], ["alternating", "Alternating mosaic"]] },
    { key: "gap", label: "Spacing", kind: "select", options: GAP },
    { key: "radius", label: "Corner radius", kind: "select", options: RADIUS },
    { key: "showCaptions", label: "Show captions", kind: "toggle" },
    { key: "lightbox", label: "Open photographs in lightbox", kind: "toggle" },
  ],
  "photo-carousel": [
    { key: "aspect", label: "Aspect ratio", kind: "select", options: ASPECT },
    { key: "fit", label: "Image fit", kind: "select", options: FIT },
    { key: "showCaptions", label: "Show captions", kind: "toggle" },
    { key: "arrows", label: "Navigation arrows", kind: "toggle" },
    { key: "dots", label: "Pagination dots", kind: "toggle" },
    { key: "autoplay", label: "Autoplay (pauses on hover and focus)", kind: "toggle" },
    { key: "interval", label: "Slide interval (seconds)", kind: "number", min: 3, max: 15 },
  ],
  "related-albums": [
    { key: "title", label: "Section title", kind: "text", max: 120 },
    { key: "max", label: "Maximum albums", kind: "number", min: 1, max: 6 },
    { key: "sameCategory", label: "Only albums from the same category", kind: "toggle" },
  ],
  "single-image": [
    { key: "photoId", label: "Photograph", kind: "photo" },
    { key: "aspect", label: "Aspect ratio", kind: "select", options: ASPECT },
    { key: "radius", label: "Corner radius", kind: "select", options: RADIUS },
    { key: "showCaption", label: "Show caption", kind: "toggle" },
    { key: "caption", label: "Caption override", kind: "text", max: 300 },
  ],
  "image-caption": [
    { key: "photoId", label: "Photograph", kind: "photo" },
    { key: "aspect", label: "Aspect ratio", kind: "select", options: ASPECT },
    { key: "radius", label: "Corner radius", kind: "select", options: RADIUS },
    { key: "caption", label: "Caption", kind: "text", max: 300 },
  ],
  "section-heading": [
    { key: "text", label: "Heading text", kind: "text", max: 160 },
    { key: "align", label: "Alignment", kind: "select", options: TEXT_ALIGN },
  ],
  "short-description": [{ key: "text", label: "Text", kind: "textarea", max: 400 }, { key: "align", label: "Alignment", kind: "select", options: TEXT_ALIGN }],
  "paragraph": [
    { key: "text", label: "Text", kind: "textarea", max: 10000 },
    { key: "align", label: "Alignment", kind: "select", options: TEXT_ALIGN },
    { key: "size", label: "Text size", kind: "select", options: [[ "normal", "Normal" ], [ "large", "Large" ]] },
  ],
  "youtube-embed": [
    { key: "url", label: "YouTube URL", kind: "text", max: 300 },
    { key: "title", label: "Video title (optional)", kind: "text", max: 200 },
    { key: "caption", label: "Caption (optional)", kind: "text", max: 500 },
    { key: "aspect", label: "Aspect ratio", kind: "select", options: ASPECT },
    { key: "align", label: "Alignment", kind: "select", options: ALIGN },
  ],
  "youtube-video-grid": [
    { key: "videos", label: "Videos", kind: "videos" },
    { key: "columns", label: "Desktop columns", kind: "number", min: 1, max: 4 },
    { key: "aspect", label: "Aspect ratio", kind: "select", options: ASPECT },
    { key: "gap", label: "Spacing", kind: "select", options: GAP },
  ],
  divider: [{ key: "style", label: "Style", kind: "select", options: [["line", "Line"], ["space", "Space only"]] }],
  spacer: [{ key: "height", label: "Height", kind: "select", options: [["sm", "Small"], ["md", "Medium"], ["lg", "Large"]] }],
};

const PHOTO_LIST_TYPES = new Set(["photo-grid", "masonry-gallery", "mosaic-grid", "photo-carousel"]);
const SINGLE_SLOT_TYPES = new Set(["cover-image", "single-image", "image-caption"]);
const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";
const small = "w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";
const btn = "rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40";


/** Actions the builder provides for the selected component's photographs (each one changes only this component). */
export type ComponentPhotoActions = {
  openPicker: (mode: "multi" | "single") => void;
  onUploadFiles: (files: File[]) => void;
  uploads: UploadEntry[];
  onReplace: (oldPhotoId: string, photo: GalleryPhoto) => void;
  onPhotoChange: (photoId: string, patch: Partial<GalleryPhoto>) => void;
  onMove: (photoId: string, delta: number) => void;
  onRemoveFromComponent: (photoId: string) => void;
};

export default function GalleryComponentSettings({ album, component, folder, onChange, actions }: {
  album: GalleryAlbumRecord;
  component: GalleryComponent;
  /** Media Library folder for new uploads (this album's folder). */
  folder: string;
  onChange: (next: GalleryComponent) => void;
  actions: ComponentPhotoActions;
}) {
  const fields = FIELDS[component.type] ?? [];
  const data = component.data;
  const set = (key: string, value: unknown) => onChange({ ...component, data: { ...data, [key]: value } });
  const photoName = (id: string) => {
    const photo = album.photos.find((item) => item.id === id);
    return photo ? (photo.alt || photo.url.split("/").pop() || "Photograph") : "";
  };
  const photoIds = Array.isArray(data.photoIds) ? (data.photoIds as string[]) : [];
  const slotId = typeof data.photoId === "string" && data.photoId ? data.photoId : album.coverPhotoId;
  const slotPhoto = album.photos.find((photo) => photo.id === slotId) ?? null;
  const headerBackground = component.type === "album-header" ? album.photos.find((photo) => photo.id === data.backgroundPhotoId) ?? null : null;

  const headerPicker = component.type === "album-header" && data.background === "image" ? (
    <div className="space-y-2 rounded-xl border border-slate-200 p-3" data-header-background>
      <p className="text-xs font-semibold text-slate-700">{headerBackground ? "Image" : "No image selected"}</p>
      {headerBackground && (
        <div className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- Media Library thumbnail */}
          <img src={headerBackground.thumbUrl || headerBackground.url} alt="" className="h-14 w-20 flex-none rounded object-cover" />
          <button type="button" onClick={() => set("backgroundPhotoId", "")} className="rounded-md border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-700">Remove image</button>
        </div>
      )}
      <GalleryReplaceImage folder={folder} current={headerBackground} label={headerBackground ? "Replace image" : "Choose image"} onReplace={(photo) => actions.onReplace(headerBackground?.id ?? "", photo)} />
    </div>
  ) : null;

  return (
    <section aria-label="Component settings" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900">{GALLERY_COMPONENT_LABELS[component.type]}</h2>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={component.visible} onChange={(event) => onChange({ ...component, visible: event.target.checked })} /> Visible on the public page</label>
      </div>

      {SINGLE_SLOT_TYPES.has(component.type) && (
        <div className="space-y-2 rounded-xl border border-slate-200 p-3">
          <p className="text-xs font-semibold text-slate-700">{slotPhoto ? "Photograph" : "No photograph yet"}</p>
          {slotPhoto && (
            <div className="flex gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- Media Library thumbnail */}
              <img src={slotPhoto.thumbUrl || slotPhoto.url} alt="" className="h-14 w-14 flex-none rounded object-cover" />
              <div className="min-w-0 flex-1 space-y-1">
                <label className="block text-[11px] font-semibold text-slate-700">ALT text
                  <input value={slotPhoto.alt} maxLength={300} disabled={slotPhoto.decorative} onChange={(event) => actions.onPhotoChange(slotPhoto.id, { alt: event.target.value })} className={`${small} mt-0.5`} />
                </label>
                <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-700"><input type="checkbox" checked={slotPhoto.decorative} onChange={(event) => actions.onPhotoChange(slotPhoto.id, { decorative: event.target.checked })} /> Decorative (no ALT text)</label>
              </div>
            </div>
          )}
          <GalleryReplaceImage folder={folder} current={slotPhoto} label={slotPhoto ? "Replace image" : "Choose image"} onReplace={(photo) => actions.onReplace(slotPhoto?.id ?? "", photo)} />
        </div>
      )}

      {PHOTO_LIST_TYPES.has(component.type) && (
        <PhotoList album={album} folder={folder} ids={photoIds} actions={actions} />
      )}

      {fields.map((spec) => {
        if (component.type === "album-header" && IMAGE_ONLY_HEADER_FIELDS.includes(spec.key) && data.background !== "image") return null;
        const value = data[spec.key];
        if (spec.kind === "toggle") return (
          <label key={spec.key} className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-700">{spec.label}
            <input type="checkbox" checked={value === true} onChange={(event) => set(spec.key, event.target.checked)} />
          </label>
        );
        if (spec.kind === "select") return (
          <Fragment key={spec.key}>
            <label className="block text-xs font-semibold text-slate-700">{spec.label}
              <select value={String(value ?? "")} onChange={(event) => set(spec.key, event.target.value)} className={`${field} mt-1`}>
                {spec.options.map(([optionValue, optionLabel]) => <option key={optionValue} value={optionValue}>{optionLabel}</option>)}
              </select>
            </label>
            {spec.key === "background" && headerPicker}
          </Fragment>
        );
        if (spec.kind === "number") return (
          <label key={spec.key} className="block text-xs font-semibold text-slate-700">{spec.label}
            <input type="number" min={spec.min} max={spec.max} value={Number(value ?? spec.min)} onChange={(event) => set(spec.key, Math.min(spec.max, Math.max(spec.min, Number(event.target.value) || spec.min)))} className={`${field} mt-1`} />
          </label>
        );
        if (spec.kind === "text") return (
          <label key={spec.key} className="block text-xs font-semibold text-slate-700">{spec.label}
            <input value={String(value ?? "")} maxLength={spec.max} onChange={(event) => set(spec.key, event.target.value)} className={`${field} mt-1`} />
          </label>
        );
        if (spec.kind === "textarea") return (
          <label key={spec.key} className="block text-xs font-semibold text-slate-700">{spec.label}
            <textarea rows={3} maxLength={spec.max} value={String(value ?? "")} onChange={(event) => set(spec.key, event.target.value)} className={`${field} mt-1`} />
            {/* The limit is shown, never applied silently: the field stops at it and says so. */}
            {spec.max !== undefined && (
              <span data-char-count className={`mt-1 block text-right text-[11px] font-normal ${String(value ?? "").length >= spec.max ? "text-rose-700" : "text-slate-500"}`}>
                {String(value ?? "").length} / {spec.max} characters{String(value ?? "").length >= spec.max ? " — limit reached; use a Paragraph component for longer text" : ""}
              </span>
            )}
          </label>
        );
        if (spec.kind === "videos") return (
          <VideoListEditor key={spec.key} value={Array.isArray(value) ? value : []} onChange={(next) => set(spec.key, next)} />
        );
        // Photo picker field: the single photograph this component shows (a different one can be selected here).
        return (
          <label key={spec.key} className="block text-xs font-semibold text-slate-700">{spec.label}
            <select value={String(value ?? "")} onChange={(event) => set(spec.key, event.target.value)} className={`${field} mt-1`}>
              <option value="">{component.type === "cover-image" ? "Album cover" : "Choose a photograph"}</option>
              {album.photos.map((photo) => <option key={photo.id} value={photo.id}>{photoName(photo.id)}</option>)}
            </select>
            {typeof value === "string" && value && album.photos.some((photo) => photo.id === value) && (
              <span className="mt-1 block font-normal text-slate-500">Selected: {photoName(value)}</span>
            )}
          </label>
        );
      })}
    </section>
  );
}

/** The photographs of one photo component: its own ordered list, multi-select and bulk upload into this component only. */
function PhotoList({ album, folder, ids, actions }: { album: GalleryAlbumRecord; folder: string; ids: string[]; actions: ComponentPhotoActions }) {
  const byId = new Map(album.photos.map((photo) => [photo.id, photo]));
  const listed = ids.filter((id) => byId.has(id));
  const uploadRef = useRef<HTMLInputElement | null>(null);
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-700">Photographs in this component ({listed.length})</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => actions.openPicker("multi")} className={`${btn} h-8 px-3 text-xs`}>Choose multiple images</button>
        <button type="button" onClick={() => uploadRef.current?.click()} className={`${btn} h-8 px-3 text-xs`}>Bulk upload images</button>
        <input ref={uploadRef} type="file" multiple accept={CMS_UPLOAD_ACCEPT_IMAGES} className="sr-only" aria-label="Choose photographs to upload into this component"
          onChange={(event) => { const files = Array.from(event.target.files ?? []); event.target.value = ""; if (files.length) actions.onUploadFiles(files); }} />
      </div>
      {folder && <p className="text-[11px] text-slate-500">Uploads go to the album folder and are added to this component only.</p>}

      {actions.uploads.length > 0 && (
        <ul aria-label="Upload progress" className="space-y-1 text-xs">
          {actions.uploads.map((entry) => (
            <li key={entry.key} className="flex items-center gap-2 rounded-md bg-slate-50 px-2 py-1">
              <span className="min-w-0 flex-1 truncate">{entry.name}</span>
              <span className={entry.status === "failed" ? "text-rose-700" : entry.status === "done" ? "text-emerald-800" : "text-slate-600"}>
                {entry.status === "uploading" ? `${entry.percent}%` : entry.status === "queued" ? "Waiting" : entry.status === "done" ? "Added" : entry.error || "Failed"}
              </span>
            </li>
          ))}
        </ul>
      )}

      {listed.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500">No photographs in this component yet. An empty component is not shown publicly.</p>}
      <ol className="space-y-2" aria-label="Photographs in this component">
        {listed.map((id, index) => {
          const photo = byId.get(id);
          if (!photo) return null;
          return (
            <li key={id}>
              <details className="group rounded-lg border border-slate-200 bg-white">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-2 py-1.5 text-xs">
                  <span className="w-5 text-right font-semibold text-slate-500">{index + 1}</span>
                  {/* eslint-disable-next-line @next/next/no-img-element -- Media Library thumbnail */}
                  <img src={photo.thumbUrl || photo.url} alt="" loading="lazy" className="h-8 w-8 flex-none rounded object-cover" />
                  <span className="min-w-0 flex-1 truncate font-medium text-slate-700">{photo.alt || "Photograph (no ALT text)"}</span>
                  {photo.decorative && <span className="rounded bg-slate-100 px-1 text-[10px] text-slate-500">Decorative</span>}
                  <span aria-hidden className="text-slate-400 transition group-open:rotate-90">›</span>
                </summary>
                <div className="space-y-2 border-t border-slate-100 p-2.5">
                  <label className="block text-[11px] font-semibold text-slate-700">ALT text
                    <input value={photo.alt} maxLength={300} disabled={photo.decorative} onChange={(event) => actions.onPhotoChange(photo.id, { alt: event.target.value })} className={`${small} mt-0.5`} />
                  </label>
                  <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-700"><input type="checkbox" checked={photo.decorative} onChange={(event) => actions.onPhotoChange(photo.id, { decorative: event.target.checked })} /> Decorative (no ALT text)</label>
                  <label className="block text-[11px] font-semibold text-slate-700">Caption
                    <input value={photo.caption} maxLength={300} onChange={(event) => actions.onPhotoChange(photo.id, { caption: event.target.value })} className={`${small} mt-0.5`} />
                  </label>
                  <GalleryReplaceImage folder={folder} current={photo} onReplace={(next) => actions.onReplace(photo.id, next)} />
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button type="button" className={btn} disabled={index === 0} onClick={() => actions.onMove(photo.id, -1)} aria-label="Move earlier in this component">↑ Earlier</button>
                    <button type="button" className={btn} disabled={index === listed.length - 1} onClick={() => actions.onMove(photo.id, 1)} aria-label="Move later in this component">↓ Later</button>
                    <button type="button" className={`${btn} text-rose-700`} onClick={() => actions.onRemoveFromComponent(photo.id)}>Remove from this component</button>
                  </div>
                  <p className="text-[10px] text-slate-500">Removing keeps the photograph in the album and the Media Library.</p>
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
