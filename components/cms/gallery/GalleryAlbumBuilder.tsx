"use client";

/**
 * Gallery Album Builder, laid out like the University Page Builder: sticky header, a page-components panel on the left, a
 * live preview in the centre (the shared public renderer), and a settings panel on the right. Album Details and Search
 * Preview are selectable items; photographs belong to each photo component (component-specific lists, appended, never
 * overwritten). Nothing reaches the public site until Publish.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import {
  ArrowLeft, ChevronDown, ChevronUp, Copy, Eye, EyeOff, Globe, GripVertical, Maximize, Monitor, MoreHorizontal, Pencil, Plus, Save,
  Search, Settings2, Smartphone, Tablet, Trash2, ZoomIn, ZoomOut, Image as ImageIcon, LayoutGrid, Columns3, Grid2x2,
  Film, Images, ImagePlus, Heading, AlignLeft, Minus, MoveVertical, LayoutTemplate, type LucideIcon,
} from "lucide-react";
import AlbumRenderer, { type RenderAlbum, type RenderRelated } from "@/components/gallery/AlbumRenderer";
import GalleryPhotoPanel, { albumFolder } from "@/components/cms/gallery/GalleryPhotoPanel";
import GalleryComponentSettings, { type ComponentPhotoActions } from "@/components/cms/gallery/GalleryComponentSettings";
import GalleryMediaPicker, { type PickerItem } from "@/components/cms/gallery/GalleryMediaPicker";
import { uploadGalleryImages, type UploadEntry } from "@/components/cms/gallery/galleryUpload";
import { addMediaToAlbumPhotos, appendPhotoIds } from "@/components/cms/gallery/galleryPhotoSources";
import {
  GALLERY_COMPONENT_LABELS, GALLERY_COMPONENT_TYPES, emptyAlbum, makeComponent, readAlbumRecord, syncAlbumCover, type GalleryAlbumRecord, type GalleryComponent, type GalleryComponentType, type GalleryPhoto,
} from "@/lib/cms/gallery/model";
import { parseYouTubeId } from "@/lib/cms/blogs/youtube";
import { playableVideosOf } from "@/lib/cms/gallery/model";
import RootUrlPanel from "@/components/cms/RootUrlPanel";

type Category = { id: string; name: string; slug: string };
type Meta = { id: string; status: string; slug: string; draftVersion: number; publishedVersion: number | null };
type RelatedItem = { id: string; slug: string; title: string; coverUrl: string; categoryName: string; albumDate: string | null; photoCount: number; status: string };
type EventOption = { id: string; title: string; status: string };
const DETAILS = "__details";
const SEO = "__seo";
type PickerState = { open: boolean; multiple: boolean; target: "album" | "component"; componentId: string | null };

const COMPONENT_ICONS: Record<GalleryComponentType, LucideIcon> = {
  "album-header": LayoutTemplate, "cover-image": ImageIcon, "photo-grid": LayoutGrid, "masonry-gallery": Columns3, "mosaic-grid": Grid2x2,
  "photo-carousel": Film, "related-albums": Images, "single-image": ImageIcon, "image-caption": ImagePlus, "section-heading": Heading,
  "short-description": AlignLeft, "paragraph": AlignLeft, "youtube-embed": Film, "youtube-video-grid": Images,
  divider: Minus, spacer: MoveVertical,
};
const PHOTO_TYPES = new Set<GalleryComponentType>(["photo-grid", "masonry-gallery", "mosaic-grid", "photo-carousel"]);
const SLOT_TYPES = new Set<GalleryComponentType>(["cover-image", "single-image", "image-caption"]);
const DEVICE_WIDTH = { desktop: 1100, tablet: 768, mobile: 390 } as const;
type Device = keyof typeof DEVICE_WIDTH;

const newId = () => crypto.randomUUID();
const json = (value: unknown) => JSON.stringify(value);
const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";
const label = "block text-xs font-semibold text-slate-600";
const panelHeading = "text-[11px] font-bold uppercase tracking-[.14em] text-slate-500";
const iconBtn = "grid h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30";
const toolBtn = "inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:px-3.5";

const errorText = (payload: { error?: { message?: string; issues?: Array<{ message: string }> } } | null, fallback: string) => {
  const first = payload?.error?.issues?.[0]?.message;
  return first ? `${payload?.error?.message ?? fallback} ${first}.` : payload?.error?.message ?? fallback;
};
/** A component needs attention when it has no content yet (empty components are never published). */
const isEmptyComponent = (component: GalleryComponent) => {
  const d = component.data;
  if (component.type === "cover-image") return false;
  if (SLOT_TYPES.has(component.type)) return !d.photoId;
  if (PHOTO_TYPES.has(component.type)) return !(Array.isArray(d.photoIds) && d.photoIds.length);
  if (component.type === "section-heading" || component.type === "short-description" || component.type === "paragraph") return !String(d.text ?? "").trim();
  if (component.type === "youtube-embed") return !parseYouTubeId(String(d.url ?? ""));
  if (component.type === "youtube-video-grid") return playableVideosOf(d).length === 0;
  return false;
};
const dateLabel = (value: string) => value ? new Date(`${value}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";

export default function GalleryAlbumBuilder({ albumId, canPublish, initialView }: { albumId: string | null; canPublish: boolean; initialView: "editor" | "public" }) {
  const { notify, confirm } = useAdminFeedback();
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [record, setRecord] = useState<GalleryAlbumRecord | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [savedJson, setSavedJson] = useState("");
  const [related, setRelated] = useState<RelatedItem[]>([]);
  const [events, setEvents] = useState<EventOption[]>([]);
  const [eventQuery, setEventQuery] = useState("");
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<"editor" | "public">(initialView);
  const [device, setDevice] = useState<Device>("desktop");
  const [zoom, setZoom] = useState(100);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [picker, setPicker] = useState<PickerState>({ open: false, multiple: true, target: "album", componentId: null });
  const [uploads, setUploads] = useState<UploadEntry[]>([]);
  const [uploadTarget, setUploadTarget] = useState<string | null>(null);
  const bulkInput = useRef<HTMLInputElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const dirty = record !== null && json(record) !== savedJson;

  // Categories and related albums (read-only lists).
  useEffect(() => {
    let active = true;
    void fetch("/api/admin/gallery/categories", { cache: "no-store" }).then((response) => response.ok ? response.json() : null).then((payload) => {
      if (active && payload?.data) setCategories(payload.data.map((item: Category) => ({ id: item.id, name: item.name, slug: item.slug })));
    }).catch(() => undefined);
    void fetch("/api/admin/gallery/albums?status=published&pageSize=12&sort=date", { cache: "no-store" }).then((response) => response.ok ? response.json() : null).then((payload) => {
      if (active && payload?.data) setRelated(payload.data.filter((item: RelatedItem) => item.id !== albumId));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [albumId]);

  // Existing album: its draft is loaded.
  useEffect(() => {
    if (!albumId) return undefined;
    let active = true;
    void (async () => {
      const response = await fetch(`/api/admin/gallery/albums/${albumId}`, { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!active) return;
      if (!response.ok || !payload?.data) { setLoadError(payload?.error?.message ?? "This album could not be opened."); return; }
      // Shown as publishing would publish it (one canonical cover); the saved value is kept for the unsaved-changes check.
      setRecord(readAlbumRecord(payload.data.draft) ?? payload.data.draft);
      setSavedJson(json(payload.data.draft));
      setMeta({ id: payload.data.id, status: payload.data.status, slug: payload.data.slug, draftVersion: payload.data.draftVersion, publishedVersion: payload.data.publishedVersion });
    })();
    return () => { active = false; };
  }, [albumId]);

  // A new album starts from the saved component designs, once the categories are known.
  useEffect(() => {
    if (albumId || record || categories.length === 0) return;
    // Initial state is set from the fetched categories; this runs once for a new album.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRecord(emptyAlbum(categories[0].id, newId));
  }, [albumId, record, categories]);

  // Event choices: title search, plus the linked Event itself (direct retrieval; no registration data).
  const linkedEventId = record?.eventId ?? "";
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ limit: "50" });
      if (eventQuery.trim()) params.set("q", eventQuery.trim());
      if (linkedEventId) params.set("id", linkedEventId);
      fetch(`/api/admin/gallery/events?${params.toString()}`, { cache: "no-store" }).then((response) => response.ok ? response.json() : null).then((payload) => {
        if (active && payload?.data) setEvents(payload.data);
      }).catch(() => undefined);
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [eventQuery, linkedEventId]);

  const update = useCallback((changer: (current: GalleryAlbumRecord) => GalleryAlbumRecord) => {
    setRecord((current) => current ? syncAlbumCover(current, changer(current)) : current);
    setMessage("");
  }, []);

  const categoryName = categories.find((item) => item.id === record?.categoryId)?.name ?? "";
  const categorySlug = categories.find((item) => item.id === record?.categoryId)?.slug ?? "uncategorised";
  const folder = albumFolder(categorySlug, meta?.slug || record?.slug || "draft");

  const preview: RenderAlbum | null = useMemo(() => {
    if (!record) return null;
    const cards: RenderRelated[] = related.map((item) => ({
      slug: item.slug, title: item.title, coverUrl: item.coverUrl, coverAlt: "", categoryName: item.categoryName,
      dateLabel: dateLabel(item.albumDate ?? ""), photoCount: item.photoCount,
    }));
    return {
      title: record.title || "Untitled album", categoryName, dateLabel: dateLabel(record.albumDate), location: record.location, shortDescription: record.shortDescription,
      photoCount: record.photos.length,
      photos: record.photos.map((photo) => ({ id: photo.id, url: photo.url || photo.thumbUrl, thumbUrl: photo.thumbUrl, alt: photo.alt, caption: photo.caption, decorative: photo.decorative, width: photo.width, height: photo.height })),
      coverPhotoId: record.coverPhotoId || record.photos[0]?.id || "", components: record.components, related: cards,
    };
  }, [record, categoryName, related]);

  // ── Save, publish and album state (same workflow as before) ───────────────────────────────
  async function save(): Promise<boolean> {
    if (!record) return false;
    setBusy("save"); setError(""); setMessage("");
    try {
      if (!meta) {
        const response = await fetch("/api/admin/gallery/albums", { method: "POST", headers: { "Content-Type": "application/json" }, body: json(record) });
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.data) { setError(errorText(payload, "The draft was not saved. Nothing was created.")); return false; }
        notify("success", "Album draft created.");
        router.replace(`/admin/dashboard/gallery/${payload.data.id}`);
        return true;
      }
      const response = await fetch(`/api/admin/gallery/albums/${meta.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: json({ album: record, expectedVersion: meta.draftVersion }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.data) { setError(errorText(payload, "The draft was not saved. Your changes are still here; copy them before reloading.")); return false; }
      setMeta({ ...meta, status: payload.data.status, slug: payload.data.slug, draftVersion: payload.data.draftVersion, publishedVersion: payload.data.publishedVersion });
      setSavedJson(json(record));
      notify("success", `Album draft saved (version ${payload.data.draftVersion}).`);
      return true;
    } catch {
      setError("Could not reach the server. Your changes are still here; try again.");
      return false;
    } finally { setBusy(null); }
  }

  async function publish() {
    if (!meta) return;
    if (dirty && !(await save())) return;
    setBusy("publish"); setError(""); setMessage("");
    try {
      // Publish the saved draft version (fresh read, so a newer save elsewhere is never published by accident).
      const latest = await fetch(`/api/admin/gallery/albums/${meta.id}`, { cache: "no-store" }).then((response) => response.json()).catch(() => null);
      const expectedVersion = latest?.data?.draftVersion ?? meta.draftVersion;
      const response = await fetch(`/api/admin/gallery/albums/${meta.id}/publish`, { method: "POST", headers: { "Content-Type": "application/json" }, body: json({ expectedVersion }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.data) { setError(errorText(payload, "The album was not published. The public page is unchanged.")); return; }
      setMeta({ ...meta, status: payload.data.status, slug: payload.data.slug, draftVersion: payload.data.draftVersion, publishedVersion: payload.data.publishedVersion });
      notify("success", meta.publishedVersion ? "Published album updated." : "Album published. It now appears in the public Gallery.");
    } catch {
      setError("Could not reach the server. The public page is unchanged.");
    } finally { setBusy(null); }
  }

  async function stateAction(action: "unpublish" | "archive" | "restore" | "duplicate") {
    if (!meta) return;
    if (action === "archive" && !await confirm({ title: "Archive album?", message: "Archive this album? It will be removed from the public Gallery and kept in Archived Albums.", confirmLabel: "Archive album", danger: true })) return;
    setBusy(action); setError(""); setMessage(""); setMoreOpen(false);
    try {
      const response = await fetch(`/api/admin/gallery/albums/${meta.id}/${action}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.data) { setError(payload?.error?.message ?? "The action was not completed. Nothing changed."); return; }
      if (action === "duplicate") { router.push(`/admin/dashboard/gallery/${payload.data.id}`); return; }
      setMeta({ ...meta, status: payload.data.status, slug: payload.data.slug, draftVersion: payload.data.draftVersion, publishedVersion: payload.data.publishedVersion });
      setMessage(action === "unpublish" ? "Album moved to drafts. The public page no longer shows it." : action === "archive" ? "Album archived." : "Album restored to drafts.");
      notify("success", action === "unpublish" ? "Album unpublished successfully." : action === "archive" ? "Album archived successfully." : action === "restore" ? "Album restored successfully." : "Album copied successfully.");
    } catch {
      setError("Could not reach the server. Nothing changed.");
    } finally { setBusy(null); }
  }

  async function remove() {
    if (!meta) return;
    const count = record?.photos.length ?? 0;
    const published = status === "published";
    const message = `Are you sure you want to delete “${record?.title ?? "Untitled album"}”?\n\nThis album contains ${count} photograph${count === 1 ? "" : "s"}. The album and its associated album-owned photograph entries will be permanently deleted.${published ? " It will also be removed from the public website." : ""}${dirty ? "\n\nUnsaved changes will be discarded." : ""}\n\nReusable Media Library images and other albums will remain unchanged.\n\nThis action cannot be undone.`;
    if (!await confirm({ title: "Delete Album?", message, confirmLabel: "Delete", danger: true })) return;
    setBusy("delete");
    try {
      const response = await fetch(`/api/admin/gallery/albums/${meta.id}`, { method: "DELETE" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) { setBusy(null); setError(payload?.error?.message ?? "The album was not deleted."); notify("error", payload?.error?.message ?? "The album was not deleted."); return; }
      notify("success", "Album deleted successfully.");
      router.push("/admin/dashboard/gallery");
    } catch {
      setBusy(null); setError("Could not reach the server. Nothing changed."); notify("error", "Could not reach the server. Nothing changed.");
    }
  }

  // ── Components ────────────────────────────────────────────────────────────────────────────
  const components = record?.components ?? [];
  const visibleCount = components.filter((component) => component.visible).length;
  const emptyCount = components.filter(isEmptyComponent).length;
  const query = search.trim().toLowerCase();
  const listed = components.map((component, index) => ({ component, index })).filter(({ component }) => !query || GALLERY_COMPONENT_LABELS[component.type].toLowerCase().includes(query));
  const selectedComponent = components.find((component) => component.id === selectedId) ?? null;

  function patchComponent(id: string, changer: (component: GalleryComponent) => GalleryComponent) {
    update((current) => ({ ...current, components: current.components.map((component) => component.id === id ? changer(component) : component) }));
  }
  function moveComponentTo(id: string, targetIndex: number) {
    update((current) => {
      const index = current.components.findIndex((component) => component.id === id);
      if (index < 0 || index === targetIndex) return current;
      const next = [...current.components];
      const [item] = next.splice(index, 1);
      next.splice(Math.min(targetIndex, next.length), 0, item);
      return { ...current, components: next };
    });
  }
  function moveComponent(id: string, delta: number) {
    const index = components.findIndex((component) => component.id === id);
    if (index < 0) return;
    moveComponentTo(id, index + delta);
  }
  /** Duplicate: an independent instance with its own identifier and its own photograph list (the album photographs are shared). */
  function duplicateComponent(id: string) {
    const source = components.find((component) => component.id === id);
    if (!source) return;
    const copy: GalleryComponent = { ...source, id: newId(), data: JSON.parse(json(source.data)) as Record<string, unknown> };
    update((current) => {
      const index = current.components.findIndex((component) => component.id === id);
      const next = [...current.components];
      next.splice(index + 1, 0, copy);
      return { ...current, components: next };
    });
    setSelectedId(copy.id);
  }
  async function removeComponent(id: string) {
    if (!await confirm({ title: "Remove album component?", message: "Remove this component from the album? Its photographs stay in the album collection and the Media Library.", confirmLabel: "Remove", danger: true })) return;
    update((current) => ({ ...current, components: current.components.filter((component) => component.id !== id) }));
    setSelectedId((current) => current === id ? null : current);
  }
  function addComponent(type: GalleryComponentType) {
    const component = makeComponent(type, newId(), true);
    update((current) => ({ ...current, components: [...current.components, component] }));
    setSelectedId(component.id);
    setAddOpen(false);
  }

  // ── Photographs ───────────────────────────────────────────────────────────────────────────
  /** Adds picked Media Library files to the album collection; a file the album already holds is reused, not copied. */
  function addToAlbum(items: PickerItem[]) {
    update((current) => addMediaToAlbumPhotos(current, items).album);
  }
  /** Appends picked files to one component: earlier photographs keep their place and order. */
  function addToComponent(componentId: string, items: PickerItem[]) {
    if (items.length === 0) return;
    update((current) => {
      const result = addMediaToAlbumPhotos(current, items);
      return {
        ...result.album,
        components: current.components.map((component) => component.id === componentId
          ? { ...component, data: { ...component.data, photoIds: appendPhotoIds(component.data.photoIds, result.photoIds) } }
          : component),
      };
    });
  }
  /** Single-image components (Cover Image, Single Image, Image with Caption) hold one photograph. */
  function setSlotPhoto(componentId: string, item: PickerItem) {
    update((current) => {
      const result = addMediaToAlbumPhotos(current, [item]);
      const photoId = result.photoIds[0];
      return {
        ...result.album,
        components: current.components.map((component) => component.id === componentId ? { ...component, data: { ...component.data, photoId } } : component),
      };
    });
  }
  function patchPhoto(id: string, patch: Partial<GalleryPhoto>) {
    update((current) => ({ ...current, photos: current.photos.map((item) => item.id === id ? { ...item, ...patch } : item) }));
  }
  /** Replace Image in one component: the new photograph takes the old one's place in that component only. */
  function replacePhoto(componentId: string, oldPhotoId: string, photo: GalleryPhoto) {
    update((current) => {
      const target = current.components.find((component) => component.id === componentId);
      const coverFollows = target?.type === "cover-image" && (oldPhotoId === "" || oldPhotoId === current.coverPhotoId);
      return {
        ...current,
        photos: [...current.photos, photo],
        coverPhotoId: coverFollows ? photo.id : current.coverPhotoId,
        components: current.components.map((component) => {
          if (component.id !== componentId) return component;
          const data = { ...component.data };
          if (component.type === "album-header") return { ...component, data: { ...data, backgroundPhotoId: photo.id } };
          if (typeof data.photoId === "string" && (data.photoId === "" || data.photoId === oldPhotoId)) data.photoId = photo.id;
          if (Array.isArray(data.photoIds)) {
            const ids = [...(data.photoIds as string[])];
            const at = ids.indexOf(oldPhotoId);
            if (at >= 0) ids[at] = photo.id;
            data.photoIds = ids;
          }
          return { ...component, data };
        }),
      };
    });
  }
  /** Reorders photographs inside one component only (the album collection order is unchanged). */
  function movePhotoInComponent(componentId: string, photoId: string, delta: number) {
    update((current) => ({
      ...current,
      components: current.components.map((component) => {
        if (component.id !== componentId || !Array.isArray(component.data.photoIds)) return component;
        const ids = [...(component.data.photoIds as string[])];
        const index = ids.indexOf(photoId);
        const target = index + delta;
        if (index < 0 || target < 0 || target >= ids.length) return component;
        [ids[index], ids[target]] = [ids[target], ids[index]];
        return { ...component, data: { ...component.data, photoIds: ids } };
      }),
    }));
  }
  /** Removes a photograph from one component. The album and the Media Library keep it. */
  function removePhotoFromComponent(componentId: string, photoId: string) {
    update((current) => ({
      ...current,
      components: current.components.map((component) => {
        if (component.id !== componentId) return component;
        const data = { ...component.data };
        if (Array.isArray(data.photoIds)) data.photoIds = (data.photoIds as string[]).filter((id) => id !== photoId);
        if (data.photoId === photoId) data.photoId = "";
        return { ...component, data };
      }),
    }));
  }

  // ── Uploads (bulk; into the album and, when given, into one component) ──────────────────
  function startUpload(componentId: string | null, files: File[]) {
    if (files.length === 0) return;
    const entries: UploadEntry[] = files.map((file) => ({ key: newId(), name: file.name, status: "queued", percent: 0, error: "" }));
    setUploadTarget(componentId);
    setUploads(entries);
    // Upload order follows the file list; each registered photograph is added at once, so earlier successes survive a failure.
    void uploadGalleryImages(files, folder, {
      onUpdate: (key, patch) => setUploads((items) => items.map((item) => item.key === key ? { ...item, ...patch } : item)),
      onPhoto: (photo) => {
        update((current) => ({
          ...current,
          photos: [...current.photos, photo],
          coverPhotoId: current.coverPhotoId || photo.id,
          components: componentId ? current.components.map((component) => component.id === componentId
            ? { ...component, data: { ...component.data, photoIds: appendPhotoIds(component.data.photoIds, [photo.id]) } }
            : component) : current.components,
        }));
      },
    }, () => false).then(() => setMessage("Upload finished. Check each file's status in the settings panel."));
  }

  // ── Picker (one shared picker; its target decides what the chosen files join) ─────────────
  function openPicker(target: PickerState["target"], componentId: string | null, multiple: boolean) {
    setPicker({ open: true, multiple, target, componentId });
  }
  function pickerAdd(items: PickerItem[]) {
    if (picker.target === "album") addToAlbum(items);
    else if (picker.componentId) {
      const component = components.find((item) => item.id === picker.componentId);
      if (component && SLOT_TYPES.has(component.type)) setSlotPhoto(picker.componentId, items[0]);
      else addToComponent(picker.componentId, items);
    }
    setPicker((current) => ({ ...current, open: false }));
  }
  const alreadyInAlbum = useMemo(() => new Set((record?.photos ?? []).map((photo) => photo.mediaId).filter((id): id is string => Boolean(id))), [record]);
  const pickerComponent = picker.componentId ? components.find((item) => item.id === picker.componentId) ?? null : null;
  const pickerTitle = picker.target === "album"
    ? "Add photographs to the album"
    : pickerComponent && SLOT_TYPES.has(pickerComponent.type) ? "Choose an image" : "Choose photographs for this component";

  /** Empty placeholders in the preview: choose images, or upload, for that component. */
  function onEmptyAction(componentId: string, action: "choose" | "upload") {
    const component = components.find((item) => item.id === componentId);
    setSelectedId(componentId);
    if (!component) return;
    if (action === "choose") openPicker("component", componentId, PHOTO_TYPES.has(component.type));
    else { setUploadTarget(componentId); bulkInput.current?.click(); }
  }

  const actionsFor = (componentId: string): ComponentPhotoActions => ({
    openPicker: (mode) => openPicker("component", componentId, mode === "multi"),
    onUploadFiles: (files) => startUpload(componentId, files),
    uploads: uploadTarget === componentId ? uploads : [],
    onReplace: (oldPhotoId, photo) => replacePhoto(componentId, oldPhotoId, photo),
    onPhotoChange: patchPhoto,
    onMove: (photoId, delta) => movePhotoInComponent(componentId, photoId, delta),
    onRemoveFromComponent: (photoId) => removePhotoFromComponent(componentId, photoId),
  });

  if (loadError) return <div className="p-8 text-rose-800" role="alert">{loadError} <Link href="/admin/dashboard/gallery" className="font-semibold underline">Back to albums</Link></div>;
  if (!record || !preview) return <div className="grid min-h-dvh place-items-center bg-slate-100 text-sm text-slate-600" role="status">Loading album builder…</div>;

  const status = meta?.status ?? "new";
  const statusLabel = status === "published" ? "Published" : status === "archived" ? "Archived" : meta ? "Draft" : "New draft";
  const saveStateText = dirty ? "Unsaved changes" : meta ? "All changes saved" : "Not saved yet";

  const componentPanel: ReactNode = <>
    <div className="border-b border-slate-200 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold text-slate-900">Page components</h2>
        <button type="button" onClick={() => setAddOpen((value) => !value)} aria-expanded={addOpen} aria-label="Add component" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"><Plus size={14} />Add</button>
      </div>
      {addOpen && (
        <div className="mt-2 grid max-h-64 grid-cols-1 gap-0.5 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          {GALLERY_COMPONENT_TYPES.map((type) => { const Icon = COMPONENT_ICONS[type]; return (
            <button key={type} type="button" onClick={() => addComponent(type)} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-emerald-50"><Icon size={15} className="text-slate-400" />{GALLERY_COMPONENT_LABELS[type]}</button>
          ); })}
        </div>
      )}
      <p className="mt-2.5 grid grid-cols-4 gap-1 text-center text-[11px] font-medium text-slate-500" aria-label={`${components.length} components, ${visibleCount} visible, ${components.length - visibleCount} hidden, ${emptyCount} empty`}>
        <span className="rounded-md bg-slate-50 py-1.5"><b className="block text-sm text-slate-900">{components.length}</b>Total</span>
        <span className="rounded-md bg-slate-50 py-1.5"><b className="block text-sm text-slate-900">{visibleCount}</b>Visible</span>
        <span className="rounded-md bg-slate-50 py-1.5"><b className="block text-sm text-slate-900">{components.length - visibleCount}</b>Hidden</span>
        <span className="rounded-md bg-amber-50 py-1.5 text-amber-800"><b className="block text-sm">{emptyCount}</b>Empty</span>
      </p>
      <label className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 focus-within:border-emerald-600 focus-within:bg-white"><Search size={14} className="text-slate-400" /><span className="sr-only">Search components</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search components" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
      <p className={`${panelHeading} px-1 pb-2`}>Album</p>
      {[[DETAILS, "Album Details", Settings2], [SEO, "Search Preview (SEO)", Globe]].map(([key, text, Icon]) => {
        const PageIcon = Icon as LucideIcon;
        const active = selectedId === key;
        return <button key={key as string} type="button" onClick={() => setSelectedId(key as string)} aria-pressed={active} className={`mb-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium ${active ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200" : "text-slate-700 hover:bg-slate-50"}`}><PageIcon size={16} className="text-slate-400" />{text as string}</button>;
      })}
      <p className={`${panelHeading} px-1 pb-2 pt-4`}>Components</p>
      {components.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">No components yet. Use Add.</p>}
      <ol className="space-y-1" aria-label="Page components">
        {listed.map(({ component, index }) => {
          const Icon = COMPONENT_ICONS[component.type];
          const selected = selectedId === component.id;
          const empty = isEmptyComponent(component);
          return (
            <li key={component.id}
              draggable={!query}
              onDragStart={(event: DragEvent<HTMLLIElement>) => { setDragId(component.id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", component.id); }}
              onDragOver={(event: DragEvent<HTMLLIElement>) => { if (dragId) event.preventDefault(); }}
              onDrop={(event: DragEvent<HTMLLIElement>) => { event.preventDefault(); if (dragId) moveComponentTo(dragId, index); setDragId(null); }}
              onDragEnd={() => setDragId(null)}
              className={`rounded-lg border ${selected ? "border-emerald-300 bg-emerald-50" : "border-transparent hover:bg-slate-50"} ${dragId === component.id ? "opacity-50" : ""} ${component.visible ? "" : "opacity-60"}`}>
              <div className="flex items-center gap-1.5 px-1.5 py-1.5">
                <span className={`cursor-grab text-slate-400 ${query ? "opacity-30" : ""}`} aria-hidden title={query ? "Clear the search to reorder" : "Drag to reorder"}><GripVertical size={14} /></span>
                <span className="w-5 text-right text-xs font-semibold tabular-nums text-slate-500">{index + 1}</span>
                <Icon size={15} className="shrink-0 text-slate-500" aria-hidden />
                <button type="button" onClick={() => setSelectedId(component.id)} aria-current={selected} className="min-w-0 flex-1 truncate text-left text-sm font-medium text-slate-800">{GALLERY_COMPONENT_LABELS[component.type]}</button>
                {empty && <span className="shrink-0 rounded-full bg-amber-100 px-1.5 text-[10px] font-bold text-amber-800">Empty</span>}
                <button type="button" onClick={() => patchComponent(component.id, (item) => ({ ...item, visible: !item.visible }))} className={iconBtn} aria-label={component.visible ? `Hide ${GALLERY_COMPONENT_LABELS[component.type]}` : `Show ${GALLERY_COMPONENT_LABELS[component.type]}`} title={component.visible ? "Visible" : "Hidden"}>
                  {component.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                </button>
              </div>
              {selected && (
                <div className="flex items-center justify-end gap-0.5 border-t border-emerald-200/70 px-2 py-1" role="toolbar" aria-label="Selected component actions">
                  <button type="button" onClick={() => moveComponent(component.id, -1)} disabled={index === 0 || !!query} className={iconBtn} aria-label="Move up" title="Move up"><ChevronUp size={15} /></button>
                  <button type="button" onClick={() => moveComponent(component.id, 1)} disabled={index === components.length - 1 || !!query} className={iconBtn} aria-label="Move down" title="Move down"><ChevronDown size={15} /></button>
                  <button type="button" onClick={() => duplicateComponent(component.id)} className={iconBtn} aria-label="Duplicate" title="Duplicate"><Copy size={14} /></button>
                  <button type="button" onClick={() => removeComponent(component.id)} className={`${iconBtn} hover:text-rose-700`} aria-label="Delete" title="Delete (keeps the photographs)"><Trash2 size={14} /></button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {query && listed.length === 0 && <p className="px-1 py-3 text-sm text-slate-500">No components match “{search}”.</p>}
    </div>
  </>;

  const settingsPanel: ReactNode = selectedId === DETAILS ? (
    <div className="space-y-5">
      <div className="border-b border-slate-200 pb-3"><p className={panelHeading}>Album</p><h2 className="text-base font-bold text-slate-900">Album Details</h2></div>
      <label className={label}>Album title<input value={record.title} onChange={(event) => update((current) => ({ ...current, title: event.target.value }))} maxLength={160} className={`${field} mt-1`} /></label>
      <label className={label}>Category
        <select value={record.categoryId} onChange={(event) => update((current) => ({ ...current, categoryId: event.target.value }))} className={`${field} mt-1`}>
          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
      </label>
      <label className={label}>Slug<input value={record.slug} onChange={(event) => update((current) => ({ ...current, slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") }))} maxLength={160} placeholder="from the title" className={`${field} mt-1 font-mono text-xs`} />
        <span className="mt-1 block text-[11px] font-normal text-slate-500">The public address changes only when the album is published.</span></label>
      <RootUrlPanel type="gallery-album" id={meta?.id ?? null} slug={record.slug} savedSlug={meta?.slug ?? null} published={meta?.status === "published"} />
      <div className="grid grid-cols-2 gap-2">
        <label className={label}>Album date<input type="date" value={record.albumDate} onChange={(event) => update((current) => ({ ...current, albumDate: event.target.value }))} className={`${field} mt-1`} /></label>
        <label className={label}>Location<input value={record.location} onChange={(event) => update((current) => ({ ...current, location: event.target.value }))} maxLength={200} className={`${field} mt-1`} /></label>
      </div>
      <label className={label}>Short description (optional)<textarea value={record.shortDescription} onChange={(event) => update((current) => ({ ...current, shortDescription: event.target.value }))} maxLength={400} rows={3} className={`${field} mt-1`} /></label>
      <label className={label}>Cover image
        <select value={record.coverPhotoId} onChange={(event) => update((current) => ({ ...current, coverPhotoId: event.target.value }))} className={`${field} mt-1`}>
          <option value="">First photograph</option>
          {record.photos.map((photo) => <option key={photo.id} value={photo.id}>{photo.alt || "Photograph"}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={record.featured} onChange={(event) => update((current) => ({ ...current, featured: event.target.checked }))} /> Featured album</label>
      <div className="space-y-2 rounded-xl border border-slate-200 p-3">
        <label className={label}>Linked Event (optional)
          <input aria-label="Search Events" value={eventQuery} onChange={(event) => setEventQuery(event.target.value)} placeholder="Search Events by title" maxLength={120} className={`${field} mt-1`} />
        </label>
        <select aria-label="Linked Event" value={record.eventId ?? ""} onChange={(event) => update((current) => ({ ...current, eventId: event.target.value || null }))} className={field}>
          <option value="">No linked Event</option>
          {events.map((item) => <option key={item.id} value={item.id}>{item.title}{item.status === "published" ? "" : ` (${item.status})`}</option>)}
          {record.eventId && !events.some((item) => item.id === record.eventId) && <option value={record.eventId}>Linked Event no longer exists</option>}
        </select>
        {record.eventId && <button type="button" className="text-xs font-semibold text-slate-600 underline" onClick={() => update((current) => ({ ...current, eventId: null }))}>Remove Event link</button>}
        <p className="text-[11px] text-slate-500">The link does not publish or change the Event, and no registration data is shown.</p>
      </div>
      <p className="text-[11px] text-slate-500">{categoryName ? `Shown under “${categoryName}”.` : "Choose a category."}</p>
      <div className="border-t border-slate-200 pt-4">
        <GalleryPhotoPanel album={record} folder={folder} onChange={update} onOpenPicker={() => openPicker("album", null, true)} onNotify={setMessage} />
      </div>
    </div>
  ) : selectedId === SEO ? (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-3"><p className={panelHeading}>Album</p><h2 className="text-base font-bold text-slate-900">Search Preview (SEO)</h2></div>
      <label className={label}>Meta title<input value={record.seo.metaTitle} onChange={(event) => update((current) => ({ ...current, seo: { ...current.seo, metaTitle: event.target.value } }))} maxLength={70} className={`${field} mt-1`} /></label>
      <label className={label}>Meta description<textarea value={record.seo.metaDescription} onChange={(event) => update((current) => ({ ...current, seo: { ...current.seo, metaDescription: event.target.value } }))} maxLength={180} rows={3} className={`${field} mt-1`} /></label>
      <label className={label}>Canonical address (optional)<input value={record.seo.canonical} onChange={(event) => update((current) => ({ ...current, seo: { ...current.seo, canonical: event.target.value } }))} maxLength={300} className={`${field} mt-1`} /></label>
      <label className={label}>Search engines<select value={record.seo.robots} onChange={(event) => update((current) => ({ ...current, seo: { ...current.seo, robots: event.target.value as "index" | "noindex" } }))} className={`${field} mt-1`}>
        <option value="index">Show in search results</option><option value="noindex">Hide from search results (noindex)</option></select></label>
      <p className="text-[11px] text-slate-500">The album cover is the default social preview image.</p>
    </div>
  ) : selectedComponent ? (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-3"><p className={panelHeading}>Component</p><h2 className="text-base font-bold text-slate-900">{GALLERY_COMPONENT_LABELS[selectedComponent.type]}</h2></div>
      <GalleryComponentSettings album={record} component={selectedComponent} folder={folder} onChange={(next) => patchComponent(selectedComponent.id, () => next)} actions={actionsFor(selectedComponent.id)} />
    </div>
  ) : (
    <p className="text-sm text-slate-600">Select Album Details, Search Preview, or a component to edit it.</p>
  );

  return <div className="fixed inset-0 z-40 flex flex-col bg-slate-100 text-slate-900">
    {/* Top header (fixed) */}
    <header className="relative z-[55] flex min-h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-2 py-2 sm:gap-3 sm:px-4">
      <Link href="/admin/dashboard/gallery" className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-emerald-800" title="Back to All Albums"><ArrowLeft size={17} /><span className="hidden xl:inline">All Albums</span><span className="sr-only xl:hidden">All Albums</span></Link>
      <div className="min-w-0 flex-1 border-l border-slate-200 pl-2 sm:pl-3">
        <div className="flex min-w-0 items-center gap-2"><h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">{record.title || "Untitled album"}</h1><span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${status === "published" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{statusLabel}</span></div>
        <p className="flex min-w-0 items-center gap-1.5 truncate text-xs text-slate-500"><span className="hidden sm:inline">Gallery Album Builder ·</span><span className={`inline-block h-2 w-2 shrink-0 rounded-full ${dirty ? "bg-amber-500" : "bg-emerald-500"}`} aria-hidden /><span role="status" className={`truncate font-medium ${dirty ? "text-amber-700" : "text-emerald-700"}`}>{saveStateText}</span></p>
      </div>
      <button type="button" disabled={!!busy} onClick={() => void save()} aria-label={meta ? "Save Draft" : "Create draft"} className={toolBtn}><Save size={16} /><span className="hidden lg:inline">{busy === "save" ? "Saving…" : meta ? "Save Draft" : "Create draft"}</span></button>
      <button type="button" onClick={() => setView("public")} aria-label="Preview Page" className={`${toolBtn} hidden md:inline-flex`}><Eye size={16} /><span className="hidden xl:inline">Preview Page</span></button>
      {canPublish && (
        <button type="button" disabled={!!busy || !meta || record.photos.length === 0} onClick={() => void publish()} title={!meta ? "Create the draft first" : record.photos.length === 0 ? "Add at least one photograph first" : undefined}
          className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-emerald-700 px-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
          <Globe size={16} /><span className="hidden sm:inline">{busy === "publish" ? "Publishing…" : status === "published" ? "Update Published Album" : "Publish Album"}</span>
        </button>
      )}
      {meta && (
        <div className="relative">
          <button type="button" onClick={() => setMoreOpen((value) => !value)} aria-expanded={moreOpen} aria-label="More actions" className={toolBtn}><MoreHorizontal size={16} /></button>
          {moreOpen && (
            <div role="menu" className="absolute right-0 z-[60] mt-1 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
              {status === "published" && <a role="menuitem" href={`/${meta.slug}`} target="_blank" rel="noreferrer" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Open live page</a>}
              <button role="menuitem" type="button" className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => void stateAction("duplicate")}>Duplicate album</button>
              {canPublish && status === "published" && <button role="menuitem" type="button" className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => void stateAction("unpublish")}>Unpublish</button>}
              {status !== "archived" && <button role="menuitem" type="button" className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => void stateAction("archive")}>Archive album</button>}
              {status === "archived" && <button role="menuitem" type="button" className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => void stateAction("restore")}>Restore album</button>}
              {(status === "draft" && meta.publishedVersion === null || canPublish) && <button role="menuitem" type="button" disabled={!!busy} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-700 hover:bg-rose-50 disabled:opacity-50" onClick={() => void remove()}><Trash2 size={14} aria-hidden />Delete</button>}
            </div>
          )}
        </div>
      )}
    </header>

    {(error || message) && <p role={error ? "alert" : "status"} className={`shrink-0 border-b px-4 py-2 text-sm ${error ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}>{error || message}</p>}
    {/* Hidden input for uploads started from a preview placeholder. */}
    <input ref={bulkInput} type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif,image/gif" className="sr-only" aria-label="Upload images for the selected component"
      onChange={(event) => { const files = Array.from(event.target.files ?? []); event.target.value = ""; startUpload(uploadTarget, files); }} />

    {/* Three independently scrolling panels */}
    <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto xl:grid-cols-[minmax(240px,21%)_minmax(0,56%)_minmax(280px,23%)] xl:overflow-hidden">
      <aside className="flex h-[70dvh] min-h-0 flex-col border-b border-r-0 border-slate-200 bg-white xl:h-auto xl:border-b-0 xl:border-r">{componentPanel}</aside>

      <section aria-label="Live preview" className="flex h-[70dvh] min-h-0 min-w-0 flex-col bg-slate-100 xl:h-auto">
        <div className="flex shrink-0 flex-wrap items-center gap-2 overflow-x-auto border-b border-slate-200 bg-white px-2 py-2 sm:px-3">
          <div className="flex shrink-0 rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Preview mode">
            <button type="button" onClick={() => setView("editor")} aria-pressed={view === "editor"} className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold ${view === "editor" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}><Pencil size={13} />Editor View</button>
            <button type="button" onClick={() => setView("public")} aria-pressed={view === "public"} className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold ${view === "public" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}><Eye size={13} />Public View</button>
          </div>
          <div className="flex shrink-0 rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Preview size">
            {([["desktop", Monitor], ["tablet", Tablet], ["mobile", Smartphone]] as const).map(([mode, Icon]) => (
              <button key={mode} type="button" onClick={() => setDevice(mode)} aria-label={`${mode} preview`} aria-pressed={device === mode} title={mode} className={`grid h-8 w-8 place-items-center rounded-md ${device === mode ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}><Icon size={15} /></button>
            ))}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <button type="button" onClick={() => setZoom((value) => Math.max(50, value - 10))} aria-label="Zoom out" className={iconBtn}><ZoomOut size={15} /></button>
            <span className="w-11 text-center text-xs font-semibold tabular-nums text-slate-600" aria-live="polite">{zoom}%</span>
            <button type="button" onClick={() => setZoom((value) => Math.min(125, value + 10))} aria-label="Zoom in" className={iconBtn}><ZoomIn size={15} /></button>
            <button type="button" onClick={() => { const width = canvasRef.current?.clientWidth ?? 0; setZoom(Math.round(Math.min(1, Math.max(0.3, (width - 32) / DEVICE_WIDTH[device])) * 100)); }} className="h-8 rounded-md px-2 text-xs font-semibold text-slate-600 hover:bg-slate-200">Fit</button>
            <button type="button" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); else void previewRef.current?.requestFullscreen?.().catch(() => undefined); }} aria-label="Fullscreen preview" className={iconBtn}><Maximize size={15} /></button>
          </div>
        </div>
        <div ref={(node) => { canvasRef.current = node; previewRef.current = node; }} className="min-h-0 flex-1 overflow-auto overscroll-contain p-4">
          <div className="mx-auto origin-top transition-[width] duration-200" style={{ width: `${Math.min(DEVICE_WIDTH[device], 1400)}px`, maxWidth: "100%", transform: `scale(${zoom / 100})`, transformOrigin: "top center" }}>
            <div className="overflow-hidden rounded-lg bg-white shadow-[0_8px_30px_rgba(15,23,42,0.12)] ring-1 ring-slate-200">
              <AlbumRenderer album={preview} mode={view === "editor" ? "editor" : "public"} selectedId={selectedId} onSelect={(id) => setSelectedId(id)} onEmptyAction={view === "editor" ? onEmptyAction : undefined} />
            </div>
          </div>
        </div>
      </section>

      <aside className="flex h-[70dvh] min-h-0 flex-col border-t border-slate-200 bg-white xl:h-auto xl:border-l xl:border-t-0">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{settingsPanel}</div>
      </aside>
    </div>

    <GalleryMediaPicker
      open={picker.open}
      multiple={picker.multiple}
      title={pickerTitle}
      alreadyInAlbum={alreadyInAlbum}
      onClose={() => setPicker((current) => ({ ...current, open: false }))}
      onAdd={pickerAdd}
    />
  </div>;
}
