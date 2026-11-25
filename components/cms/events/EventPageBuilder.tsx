"use client";

/**
 * Event Page Builder (University-style three-panel workspace). Left: Event Details, SEO and the numbered component list
 * (add, reorder, duplicate, show/hide, delete). Centre: live preview rendered by the public Event renderer (editor view
 * or public view, desktop/tablet/mobile, zoom, fullscreen). Right: the selected component's settings or the Event
 * Details / SEO panels. Every change updates the preview immediately; saving goes through the Event APIs with version checks.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, Copy, Ellipsis, Eye, EyeOff, Globe, Maximize2, Minimize2, Plus, Save, Search, Trash2, X } from "lucide-react";
import EventDetails from "@/components/events/EventDetails";
import EventFieldEditor, { input } from "@/components/cms/events/EventFieldEditor";
import { BLOCK_LABELS } from "@/lib/cms/blogs/blocks";
import { EVENT_BLOCK_LABELS, EVENT_BLOCK_TYPES, DEFAULT_EVENT_DESIGN, makeEventBlock } from "@/lib/cms/events/blocks";
import { DEFAULT_EVENT_TIMEZONE, eventLifecycle, localToIso, LIFECYCLE_LABELS } from "@/lib/cms/events/dates";
import { COMPONENT_FIELDS, EVENT_DETAILS_FIELDS, EVENT_SEO_FIELDS, EVENT_TIME_FIELDS, EVENT_VENUE_FIELDS, readPath, writePath, type FieldSpec } from "@/lib/cms/events/fields";
import { emptyEvent, normalizeEvent, type EventBlock, type EventRecord } from "@/lib/cms/events/public";
import { normaliseIssues, type FieldProblem } from "@/lib/cms/validation/editorErrors";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { deleteConfirmMessage, deletedNotice } from "@/lib/cms/events/deletion-copy";
import RootUrlPanel from "@/components/cms/RootUrlPanel";

type Meta = { id: string | null; status: string; draftVersion: number; publishedVersion: number | null; scheduledFor: string | null; registrations: number; neverPublished: boolean };
type Notice = { type: "info" | "success" | "error"; text: string };

/** Fields of the general (shared) components that can be added to an event. */
const GENERAL_FIELDS: Record<string, FieldSpec[]> = {
  heading: [{ key: "heading", label: "Heading", kind: "text" }, { key: "text", label: "Text", kind: "textarea" }],
  paragraph: [{ key: "text", label: "Text", kind: "textarea" }],
  "rich-text": [{ key: "heading", label: "Heading", kind: "text" }, { key: "text", label: "Text", kind: "textarea" }],
  quote: [{ key: "text", label: "Quotation", kind: "textarea" }],
  divider: [],
  spacer: [{ key: "size", label: "Height (px)", kind: "number", min: 8, max: 240 }],
  button: [{ key: "buttonText", label: "Button label", kind: "text" }, { key: "buttonUrl", label: "Button link", kind: "url", hint: "A site path or https link." }],
  image: [{ key: "image", label: "Image", kind: "media", folder: "/events/" }, { key: "caption", label: "Caption", kind: "text" }],
  callout: [{ key: "heading", label: "Heading", kind: "text" }, { key: "text", label: "Text", kind: "textarea" }],
  warning: [{ key: "heading", label: "Heading", kind: "text" }, { key: "text", label: "Text", kind: "textarea" }],
  "bullet-list": [{ key: "items", label: "Items", kind: "list", addLabel: "Add item" }],
  faq: [{ key: "heading", label: "Question", kind: "text" }, { key: "text", label: "Answer", kind: "textarea" }],
};
const GENERAL_TYPES = Object.keys(GENERAL_FIELDS);

function fieldSpecLabel(fields: FieldSpec[], key: string): string | null {
  for (const field of fields) {
    if (field.key === key) return field.label;
    const nested = fieldSpecLabel(field.item ?? [], key);
    if (nested) return nested;
  }
  return null;
}

function issueLocation(path: string[], components: EventBlock[]): string {
  if (path[0] === "components") {
    const index = Number(path[1]);
    const block = components[index];
    if (!block) return `Position ${index + 1}`;
    const fields = COMPONENT_FIELDS[block.type as keyof typeof COMPONENT_FIELDS] ?? GENERAL_FIELDS[block.type] ?? [];
    const key = path.at(-1) ?? "field";
    const label = fieldSpecLabel(fields, key) ?? key.replace(/([A-Z])/g, " $1").replace(/^./, (value) => value.toUpperCase());
    const item = path.slice(2).find((part) => /^\d+$/.test(part));
    return `Position ${index + 1} → ${EVENT_BLOCK_LABELS[block.type] ?? BLOCK_LABELS[block.type] ?? block.type}${item ? ` → Item ${Number(item) + 1}` : ""} → ${label}`;
  }
  const key = path.at(-1) ?? "field";
  // For array fields (e.g. includedServices[0]) the last path segment is the index;
  // look up the field name at path[0] instead.
  const label =
    fieldSpecLabel([...EVENT_DETAILS_FIELDS, ...EVENT_VENUE_FIELDS, ...EVENT_TIME_FIELDS, ...EVENT_SEO_FIELDS], key) ??
    (path.length >= 2
      ? fieldSpecLabel([...EVENT_DETAILS_FIELDS, ...EVENT_VENUE_FIELDS, ...EVENT_TIME_FIELDS, ...EVENT_SEO_FIELDS], path[0])
      : null) ??
    key.replace(/([A-Z])/g, " $1").replace(/^./, (value) => value.toUpperCase());
  const group = path[0] === "seo" ? "Search preview" : EVENT_VENUE_FIELDS.some((field) => field.key === key) ? "Venue" : EVENT_TIME_FIELDS.some((field) => field.key === key) ? "Date and time" : "Event details";
  return `${group} → ${label}`;
}

const isEmptyBlock = (block: EventBlock): boolean => {
  const fields = COMPONENT_FIELDS[block.type as keyof typeof COMPONENT_FIELDS] ?? GENERAL_FIELDS[block.type] ?? [];
  if (block.type === "event-image-grid") return !(Array.isArray(block.content.images) && block.content.images.some((item) => item && typeof item === "object" && (item as { image?: unknown }).image));
  if (block.type === "event-videos") return !(Array.isArray(block.content.videos) && block.content.videos.some((item) => item && typeof item === "object" && (item as { url?: unknown }).url));
  const contentFields = fields.filter((field) => !field.target && ["text", "textarea", "list", "repeat", "media", "url"].includes(field.kind));
  if (!contentFields.length) return false;
  return contentFields.every((field) => {
    const value = block.content[field.key];
    if (typeof value === "string") return value.trim() === "";
    if (Array.isArray(value)) return value.every((item) => item === "" || item === null || (typeof item === "object" && Object.values(item as Record<string, unknown>).every((entry) => entry === "" || entry === null || entry === false || entry === 0)));
    return value === undefined || value === null;
  });
};

const withNewIds = (blocks: EventBlock[]): EventBlock[] => blocks.map((block) => ({ ...block, id: crypto.randomUUID(), ...(block.children ? { children: withNewIds(block.children) } : {}) }));



export default function EventPageBuilder({ eventId, canPublish = false, canWrite = false }: { eventId: string | null; canPublish?: boolean; canWrite?: boolean }) {
  const router = useRouter();
  const { notify, confirm } = useAdminFeedback();
  const [ready, setReady] = useState(false);
  const [record, setRecord] = useState<EventRecord>(emptyEvent);
  /** The live (stored) slug: the public URL; a draft slug edit of a published event waits for publication. */
  const [liveSlug, setLiveSlug] = useState<string | null>(null);
  const [saved, setSaved] = useState("");
  const [meta, setMeta] = useState<Meta>({ id: eventId, status: "draft", draftVersion: 1, publishedVersion: null, scheduledFor: null, registrations: 0, neverPublished: false });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"component" | "details" | "seo">("component");
  const [view, setView] = useState<"editor" | "public">("editor");
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [zoom, setZoom] = useState<"fit" | "75" | "100">("fit");
  const [fullscreen, setFullscreen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>({ type: "info", text: "" });
  const [errorProblems, setErrorProblems] = useState<FieldProblem[]>([]);
  const errors = useMemo(() => Object.fromEntries(errorProblems.map((p) => [p.path.join("."), p.message])), [errorProblems]);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [scheduleValue, setScheduleValue] = useState("");
  const [pickerQuery, setPickerQuery] = useState("");
  /** Mobile/tablet panel switcher (shared CMS builder pattern): below md one panel at a time via the
   * bottom tab bar, md–xl shows components + preview with the settings panel as a slide-over, and xl
   * keeps the docked three-panel desktop layout. Panels stay mounted, so edits survive tab switches. */
  const [mobileTab, setMobileTab] = useState<"components" | "preview" | "edit">("preview");
  /** More-actions menu (shared CMS builder pattern): viewport-anchored dropdown with a click-away
   * backdrop and Escape handling, so every action stays reachable when the header wraps on mobile. */
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const inflight = useRef(false);
  // Escape closes the More-actions menu and returns focus to the trigger (same key handling as the shared Modal).
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setMoreOpen(false); moreButton.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moreOpen]);

  const dirty = JSON.stringify(record) !== saved;
  const timezone = record.timezone || DEFAULT_EVENT_TIMEZONE;
  const lifecycle = eventLifecycle(record);
  const components = record.components;
  const selected = components.find((block) => block.id === selectedId) ?? null;
  /** Below xl the settings panel is a slide-over/mobile tab: selecting anything editable switches to it. */
  const toMobileEdit = () => { if (window.matchMedia("(max-width: 1279px)").matches) setMobileTab("edit"); };

  async function load() {
    try {
      const response = await fetch(`/api/admin/events/${eventId}`, { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok) { setNotice({ type: "error", text: data?.error?.message ?? "Could not load the event." }); return; }
      const draft = normalizeEvent(data.data.draft);
      setRecord(draft); setSaved(JSON.stringify(draft)); setLiveSlug(typeof data.data.slug === "string" ? data.data.slug : null);
      setMeta({ id: eventId, status: data.data.status, draftVersion: data.data.draftVersion, publishedVersion: data.data.publishedVersion, scheduledFor: data.data.scheduledFor, registrations: data.data.registrations, neverPublished: data.data.neverPublished });
      setReady(true);
    } catch {
      setNotice({ type: "error", text: "Could not reach the server. Reload the page to try again." });
    }
  }

  // Hydration-safe start: the server and the first client render show the same loading state; new events get their
  // saved component designs (fresh IDs) and existing events load their stored draft, both after mount.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!eventId) {
        const fresh = { ...emptyEvent(), components: DEFAULT_EVENT_DESIGN.map((type) => makeEventBlock(type) as EventBlock) };
        setRecord(fresh); setSaved(JSON.stringify(fresh)); setReady(true);
        return;
      }
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
    // Load once per event identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  /** Applies a server response to the editor state (version, status, the saved draft). */
  function applyRow(row: { id: string; slug?: string; status: string; draftVersion: number; publishedVersion: number | null; scheduledFor: Date | string | null; draft: unknown }) {
    if (typeof row.slug === "string") setLiveSlug(row.slug);
    setMeta((current) => ({ ...current, id: row.id, status: row.status, draftVersion: row.draftVersion, publishedVersion: row.publishedVersion, scheduledFor: row.scheduledFor ? String(row.scheduledFor) : null, neverPublished: current.neverPublished && row.status === "draft" && row.publishedVersion === null }));
  }

  function fail(message: string, issues?: Array<{ path: string[]; message: string }>, status?: number) {
    setErrorProblems(normaliseIssues(issues, EVENT_DETAILS_FIELDS).list);
    const detail = issues?.length ? issues.slice(0, 3).map((issue) => `${issueLocation(issue.path, components)}: ${issue.message}`).join("; ") : "";
    const friendly = status === 401 ? "Your admin session has expired. Sign in again." : status === 403 ? "You do not have permission to change this event." : status === 409 ? "This event changed elsewhere. Reload it and retry your update." : message;
    const text = `${friendly}${detail ? ` ${detail}` : ""}`;
    setNotice({ type: "error", text });
    notify("error", text);
  }

  /** Runs one request; the editor reports success only when the server confirmed it. */
  async function request(method: string, url: string, body?: unknown): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false }> {
    const response = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      fail(data?.error?.message ?? "The change could not be saved. Nothing was changed.", data?.error?.issues, response.status);
      return { ok: false };
    }
    return { ok: true, data: data.data };
  }

  async function save(): Promise<{ id: string; version: number } | null> {
    if (inflight.current) return null;
    inflight.current = true; setBusy(true); setErrorProblems([]);
    try {
      // Normalize optional list fields: drop empty/whitespace-only entries so the
      // backend validation (min length 1 per item) never rejects a legitimate draft.
      // NOTE: includedServices can appear at the record top-level AND inside each
      // event-fees component's content (components[N].content.includedServices).
      const recordToSave = {
        ...record,
        includedServices: (record.includedServices ?? []).filter((s: string) => s.trim() !== ""),
        components: record.components.map((block) => {
          if (block.type !== "event-fees") return block;
          const content = { ...block.content };
          if (Array.isArray(content.includedServices)) {
            content.includedServices = content.includedServices.filter(
              (s: string) => s.trim() !== "",
            );
          }
          return { ...block, content };
        }),
      };
      if (!meta.id) {
        const result = await request("POST", "/api/admin/events", recordToSave);
        if (!result.ok) return null;
        const row = result.data as unknown as { id: string; status: string; draftVersion: number; publishedVersion: number | null; scheduledFor: Date | null; draft: unknown };
        setSaved(JSON.stringify(record)); applyRow(row);
        setNotice({ type: "success", text: "Draft created. The event is not public until you publish it." });
        notify("success", "Event draft saved successfully.");
        router.replace(`/admin/dashboard/events/${row.id}`);
        return { id: row.id, version: row.draftVersion };
      }
      const result = await request("PUT", `/api/admin/events/${meta.id}`, { event: recordToSave, expectedVersion: meta.draftVersion });
      if (!result.ok || !meta.id) return null;
      setSaved(JSON.stringify(record));
      applyRow(result.data as unknown as Parameters<typeof applyRow>[0]);
      setNotice({ type: "success", text: "Draft saved. The public page is unchanged until you publish." });
      notify("success", "Event draft saved successfully.");
      return { id: meta.id, version: Number(result.data.draftVersion) };
    } catch {
      setNotice({ type: "error", text: "Could not reach the server. The draft was not saved; try again." }); notify("error", "Could not connect to the server. The event draft was not saved; try again.");
      return null;
    } finally { inflight.current = false; setBusy(false); }
  }

  async function action(name: "publish" | "unpublish" | "archive" | "cancel" | "duplicate" | "delete" | "schedule" | "unschedule") {
    if (inflight.current) return;
    const confirmations: Partial<Record<typeof name, { title: string; message: string; confirmLabel: string }>> = {
      cancel: { title: "Cancel event?", message: "Cancel this event? Its page will show as cancelled and registration closes.", confirmLabel: "Cancel event" },
      archive: { title: "Archive event?", message: "Archive this event? It leaves every public list.", confirmLabel: "Archive event" },
      unpublish: { title: "Unpublish event?", message: "Remove this event from public pages and listings? Its draft remains available in Admin.", confirmLabel: "Unpublish event" },
    };
    const confirmation = confirmations[name];
    if (name === "delete") {
      // Shown before any request: a cancelled dialog changes nothing (unsaved edits stay in the editor).
      if (!await confirm({ title: "Delete Event?", message: deleteConfirmMessage(record.title || "Untitled", meta.registrations, meta.status, dirty), confirmLabel: "Delete", danger: true })) return;
    } else if (confirmation && !await confirm({ ...confirmation, danger: true })) return;
    // Actions that need the saved draft save first and use the version the server returned (never a stale one).
    let target: { id: string; version: number } | null = meta.id ? { id: meta.id, version: meta.draftVersion } : null;
    if (name === "publish" || name === "schedule" || name === "cancel") { if (dirty || !target) target = await save(); if (!target) return; }
    if (!target) return;
    const { id, version } = target;
    inflight.current = true; setBusy(true);
    try {
      let result: { ok: true; data: Record<string, unknown> } | { ok: false } = { ok: false };
      if (name === "publish") result = await request("POST", `/api/admin/events/${id}/publish`, { expectedVersion: version });
      else if (name === "unpublish") result = await request("POST", `/api/admin/events/${id}/unpublish`);
      else if (name === "archive") result = await request("POST", `/api/admin/events/${id}/archive`);
      else if (name === "cancel") result = await request("POST", `/api/admin/events/${id}/cancel`, { expectedVersion: version });
      else if (name === "duplicate") {
        result = await request("POST", `/api/admin/events/${id}/duplicate`);
        if (result.ok) { setNotice({ type: "success", text: "A draft copy was created." }); notify("success", "Event draft copied successfully."); router.push(`/admin/dashboard/events/${String(result.data.id)}`); return; }
      } else if (name === "delete") {
        const response = await fetch(`/api/admin/events/${id}`, { method: "DELETE" });
        const data = await response.json().catch(() => null);
        if (!response.ok) { fail(data?.error?.message ?? "The event could not be deleted.", data?.error?.issues, response.status); return; }
        notify("success", deletedNotice(Number(data?.data?.registrationsDeleted ?? 0)));
        router.push("/admin/dashboard/events"); return;
      } else if (name === "schedule") {
        const iso = scheduleValue ? localToIso(scheduleValue, timezone) : null;
        if (!iso) { fail("Enter a valid publication date and time", [{ path: ["scheduledFor"], message: "Choose the publication date and time." }]); return; }
        result = await request("POST", `/api/admin/events/${id}/schedule`, { scheduledFor: iso, expectedVersion: version });
        if (result.ok) setNotice({ type: "success", text: "Publication scheduled. The event stays private until then." });
      } else if (name === "unschedule") {
        const response = await fetch(`/api/admin/events/${id}/schedule`, { method: "DELETE" });
        const data = await response.json().catch(() => null);
        if (!response.ok) { fail(data?.error?.message ?? "The schedule could not be cancelled.", data?.error?.issues, response.status); return; }
        applyRow(data.data); setScheduleValue(""); setNotice({ type: "success", text: "The schedule was cancelled." }); notify("success", "Event schedule cancelled."); return;
      }
      if (result.ok) {
        applyRow(result.data as unknown as Parameters<typeof applyRow>[0]);
        const messages: Record<string, string> = { publish: "Published. The public page and the Upcoming Events list now show this event.", unpublish: "Unpublished. The event is no longer public.", archive: "Archived.", cancel: "Cancelled. The public page shows the cancelled state." };
        if (messages[name]) setNotice({ type: "success", text: messages[name] });
        if (messages[name]) notify("success", `Event ${name === "publish" ? "published" : name === "unpublish" ? "unpublished" : name === "archive" ? "archived" : "cancelled"} successfully.`);
        if (name === "publish" || name === "unpublish" || name === "archive" || name === "cancel") {
          const response = await fetch(`/api/admin/events/${id}`, { cache: "no-store" });
          const data = await response.json().catch(() => null);
          if (response.ok) { const draft = normalizeEvent(data.data.draft); setRecord(draft); setSaved(JSON.stringify(draft)); setMeta((current) => ({ ...current, neverPublished: data.data.neverPublished })); }
        }
      }
    } catch {
      setNotice({ type: "error", text: "Could not reach the server. Nothing was confirmed; check the event status and try again." }); notify("error", "Could not connect to the server. Check the event status and try again.");
    } finally { inflight.current = false; setBusy(false); }
  }

  // ── Editing helpers (every change goes into the record; the preview re-renders from it) ───────────
  const clearErrors = (prefix: string) => setErrorProblems((current) => current.filter((p) => p.path.join(".") !== prefix && !p.path.join(".").startsWith(`${prefix}.`)));
  const setEvent = (spec: FieldSpec, value: unknown) => { clearErrors(spec.key); setRecord((current) => writePath(current as unknown as Record<string, unknown>, spec.key, value) as unknown as EventRecord); };
  const valueOfEvent = (spec: FieldSpec) => readPath(record, spec.key);
  const setBlock = (id: string, change: (block: EventBlock) => EventBlock) => setRecord((current) => ({ ...current, components: current.components.map((block) => block.id === id ? change(block) : block) }));
  const setContent = (key: string, value: unknown) => { if (selected) { const index = components.indexOf(selected); clearErrors(`components.${index}.content.${key}`); setBlock(selected.id ?? "", (block) => ({ ...block, content: { ...block.content, [key]: value } })); } };
  const valueOfContent = (spec: FieldSpec) => selected?.content[spec.key];
  const setContentValue = (spec: FieldSpec, value: unknown) => setContent(spec.key, value);
  function focusIssue(path: string) {
    const parts = path.split(".");
    if (parts[0] === "components") {
      const block = components[Number(parts[1])];
      if (block) { setSelectedId(block.id); setTab("component"); toMobileEdit(); }
    } else {
      setSelectedId(null);
      setTab(parts[0] === "seo" ? "seo" : "details");
      toMobileEdit();
    }
    window.setTimeout(() => {
      const wrapper = document.querySelector<HTMLElement>(`[data-event-field-path="${CSS.escape(path)}"]`);
      wrapper?.scrollIntoView({ behavior: "smooth", block: "center" });
      const target = wrapper?.matches("input,textarea,select,button") ? wrapper : wrapper?.querySelector<HTMLElement>("input,textarea,select,button");
      target?.focus({ preventScroll: true });
    }, 80);
  }

  function addComponent(type: string) {
    const block = makeEventBlock(type) as EventBlock;
    setRecord((current) => {
      const index = selectedId ? current.components.findIndex((item) => item.id === selectedId) : -1;
      const next = [...current.components];
      next.splice(index >= 0 ? index + 1 : next.length, 0, block);
      return { ...current, components: next };
    });
    setSelectedId(block.id); setTab("component"); setAddOpen(false); toMobileEdit();
  }
  function moveComponent(id: string, delta: number) {
    setRecord((current) => {
      const index = current.components.findIndex((block) => block.id === id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= current.components.length) return current;
      const next = [...current.components];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, components: next };
    });
  }
  function duplicateComponent(id: string) {
    setRecord((current) => {
      const index = current.components.findIndex((block) => block.id === id);
      if (index < 0) return current;
      const copy = withNewIds([current.components[index]])[0];
      const next = [...current.components]; next.splice(index + 1, 0, copy);
      setSelectedId(copy.id);
      return { ...current, components: next };
    });
  }
  async function deleteComponent(id: string) {
    if (!await confirm({ title: "Remove event component?", message: "Remove this component from the event? The change is kept as a draft until saved.", confirmLabel: "Remove", danger: true })) return;
    setRecord((current) => ({ ...current, components: current.components.filter((block) => block.id !== id) }));
    if (selectedId === id) setSelectedId(null);
  }

  const counts = useMemo(() => ({
    total: components.length,
    visible: components.filter((block) => block.visible !== false).length,
    hidden: components.filter((block) => block.visible === false).length,
    empty: components.filter(isEmptyBlock).length,
  }), [components]);
  const shownComponents = components.map((block, index) => ({ block, index })).filter(({ block }) => {
    if (!search.trim()) return true;
    const label = (EVENT_BLOCK_LABELS[block.type] ?? BLOCK_LABELS[block.type] ?? block.type).toLowerCase();
    return label.includes(search.trim().toLowerCase()) || String(block.content.heading ?? "").toLowerCase().includes(search.trim().toLowerCase());
  });
  const addable = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const match = (type: string) => !q || (EVENT_BLOCK_LABELS[type] ?? BLOCK_LABELS[type] ?? type).toLowerCase().includes(q);
    return { event: EVENT_BLOCK_TYPES.filter(match), general: GENERAL_TYPES.filter(match) };
  }, [pickerQuery]);

  const deviceWidth = device === "desktop" ? 1280 : device === "tablet" ? 768 : 390;
  const scale = zoom === "fit" ? 1 : Number(zoom) / 100;
  const publicHref = record.slug ? `/${record.slug}` : "";
  const title = record.title || (meta.id ? "Untitled event" : "New event");

  if (!ready) return <div className="grid min-h-[70dvh] place-items-center p-6 text-sm text-slate-500" role="status" aria-live="polite">{notice.type === "error" ? <p className="text-rose-700">{notice.text}</p> : "Loading event…"}</div>;

  const isPublished = meta.status === "published";
  // Same rule as the server: an editor deletes a never-published draft; a publisher may delete anything not published.
  const deletable = canWrite && (canPublish || (meta.status === "draft" && meta.neverPublished));
  const statusLabel = meta.status === "archived" ? "Archived" : isPublished ? (meta.draftVersion > (meta.publishedVersion ?? 0) ? "Published · draft has changes" : "Published") : "Draft";
  const preview = <EventDetails event={record} slug={record.slug || "preview"} lifecycle={lifecycle} related={[]} preview
    editing={view === "editor"} selectedId={selectedId} onSelectBlock={(id) => { setSelectedId(id); setTab("component"); toMobileEdit(); }} />;

  return <div className="fixed inset-0 z-40 flex flex-col bg-slate-100 text-slate-900" data-event-builder>
    {/* Header */}
    <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2.5 sm:px-4">
      <button type="button" onClick={() => router.push("/admin/dashboard/events")} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} />All Events</button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{title}</p>
        <p className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          <span className={`rounded-full px-2 py-0.5 font-semibold ${isPublished ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}>{statusLabel}</span>
          <span>{LIFECYCLE_LABELS[lifecycle]}</span>
          {dirty && <span className="font-semibold text-amber-700" role="status">Unsaved changes</span>}
          {meta.registrations > 0 && <span>{meta.registrations} registrations</span>}
        </p>
      </div>
      <button type="button" onClick={() => void save()} disabled={busy || (!dirty && !!meta.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"><Save size={15} />Save Draft</button>
      <button type="button" onClick={() => { setView("public"); setFullscreen(true); }} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Eye size={15} />Preview Page</button>
      <button type="button" onClick={() => void action("publish")} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"><Globe size={15} />{isPublished ? "Update Published Event" : "Publish Event"}</button>
      <div className="relative shrink-0">
        <button ref={moreButton} type="button" onClick={() => setMoreOpen((open) => !open)} aria-expanded={moreOpen} aria-haspopup="menu" aria-label="More actions" className="grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><Ellipsis size={17} /></button>
        {moreOpen && <>
          <div className="fixed inset-0 z-[54]" onClick={() => { setMoreOpen(false); moreButton.current?.focus(); }} aria-hidden />
          <div role="menu" className="fixed right-2 top-14 z-[55] w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl sm:right-4">
            {isPublished && <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); void action("unpublish"); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50">Unpublish</button>}
            {meta.id && <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); void action("duplicate"); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50">Duplicate event</button>}
            {meta.id && <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); void action("cancel"); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50">Cancel event</button>}
            {meta.id && meta.status !== "archived" && <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); void action("archive"); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50">Archive event</button>}
            {meta.id && deletable && <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); void action("delete"); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50">Delete</button>}
          </div>
        </>}
      </div>
    </header>
    {notice.text && <div role={notice.type === "error" ? "alert" : "status"} className={`px-4 py-2 text-sm ${notice.type === "error" ? "bg-rose-50 text-rose-800" : notice.type === "success" ? "bg-emerald-50 text-emerald-900" : "bg-sky-50 text-sky-900"}`}>{notice.text}<button type="button" onClick={() => setNotice({ type: "info", text: "" })} className="ml-3 font-semibold underline">Dismiss</button></div>}
    {errorProblems.length > 0 && <section aria-label="Event validation errors" className="max-h-36 overflow-y-auto border-b border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-900"><p className="font-semibold">Unable to save Event — {errorProblems.length} field{errorProblems.length === 1 ? "" : "s"} need correction.</p><ul className="mt-1 list-disc space-y-0.5 pl-5">{errorProblems.map((problem) => <li key={problem.path.join(".")}><button type="button" onClick={() => focusIssue(problem.path.join("."))} className="text-left underline decoration-rose-400 underline-offset-2">{problem.path[0] === "components" ? issueLocation(problem.path, components) : `${problem.module}: ${problem.fieldLabel}${problem.itemIndex != null ? ` — Item ${problem.itemIndex}` : ""}`}: {problem.message}</button><p className="text-[11px] text-rose-700 ml-5 mt-0.5">{problem.message}</p></li>)}</ul></section>}

    <div className="flex min-h-0 flex-1">
      {/* Left: details, SEO, components */}
      {!fullscreen && <aside aria-label="Event components" className={`w-full flex-col border-slate-200 bg-white md:flex md:w-[300px] md:shrink-0 md:border-r ${mobileTab === "components" ? "flex" : "hidden"}`}>
        <div className="space-y-2 border-b border-slate-200 p-3">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { setSelectedId(null); setTab("details"); toMobileEdit(); }} className={`rounded-lg px-3 py-2 text-left text-xs font-semibold ${tab === "details" && !selectedId ? "bg-emerald-50 text-emerald-900" : "bg-slate-50 text-slate-700 hover:bg-slate-100"}`}>Event Details</button>
            <button type="button" onClick={() => { setSelectedId(null); setTab("seo"); toMobileEdit(); }} className={`rounded-lg px-3 py-2 text-left text-xs font-semibold ${tab === "seo" && !selectedId ? "bg-emerald-50 text-emerald-900" : "bg-slate-50 text-slate-700 hover:bg-slate-100"}`}>Search Preview / SEO</button>
          </div>
          <button type="button" onClick={() => setAddOpen(true)} className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 py-2 text-sm font-semibold text-white hover:bg-emerald-800"><Plus size={15} />Add Component</button>
          <p className="grid grid-cols-4 gap-1 text-center text-[11px] text-slate-500">
            <span><b className="block text-sm text-slate-900">{counts.total}</b>total</span><span><b className="block text-sm text-slate-900">{counts.visible}</b>visible</span><span><b className="block text-sm text-slate-900">{counts.hidden}</b>hidden</span><span><b className="block text-sm text-slate-900">{counts.empty}</b>empty</span>
          </p>
          <label className="relative block"><Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" /><input aria-label="Search components" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search components" className={`${input} mt-0 pl-8`} /></label>
        </div>
        <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
          {shownComponents.map(({ block, index }) => {
            const label = EVENT_BLOCK_LABELS[block.type] ?? BLOCK_LABELS[block.type] ?? block.type;
            const active = selectedId === block.id;
            return <li key={block.id} className={`group rounded-lg border ${active ? "border-emerald-500 bg-emerald-50" : "border-transparent hover:bg-slate-50"} ${block.visible === false ? "opacity-60" : ""}`}>
              <div className="flex items-center gap-1 px-1.5 py-1.5">
                <button type="button" onClick={() => { setSelectedId(block.id); setTab("component"); toMobileEdit(); }} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-600">{index + 1}</span>
                  <span className="min-w-0"><span className="block truncate text-xs font-semibold text-slate-800">{label}</span>{isEmptyBlock(block) && <span className="text-[10px] text-amber-700">Empty · not shown publicly</span>}</span>
                </button>
                <button type="button" aria-label={`Move ${label} up`} onClick={() => moveComponent(block.id, -1)} className="grid size-6 place-items-center rounded text-slate-500 hover:bg-white"><ArrowUp size={12} /></button>
                <button type="button" aria-label={`Move ${label} down`} onClick={() => moveComponent(block.id, 1)} className="grid size-6 place-items-center rounded text-slate-500 hover:bg-white"><ArrowDown size={12} /></button>
                <button type="button" aria-label={`Duplicate ${label}`} onClick={() => duplicateComponent(block.id)} className="grid size-6 place-items-center rounded text-slate-500 hover:bg-white"><Copy size={12} /></button>
                <button type="button" aria-label={`${block.visible === false ? "Show" : "Hide"} ${label}`} onClick={() => setBlock(block.id, (item) => ({ ...item, visible: item.visible === false }))} className="grid size-6 place-items-center rounded text-slate-500 hover:bg-white">{block.visible === false ? <EyeOff size={12} /> : <Eye size={12} />}</button>
                <button type="button" aria-label={`Delete ${label}`} onClick={() => deleteComponent(block.id)} className="grid size-6 place-items-center rounded text-rose-600 hover:bg-white"><Trash2 size={12} /></button>
              </div>
            </li>;
          })}
          {shownComponents.length === 0 && <li className="px-3 py-6 text-center text-xs text-slate-500">No components match.</li>}
        </ol>
      </aside>}

      {/* Centre: live preview */}
      <main className={`${fullscreen || mobileTab === "preview" ? "flex" : "hidden"} md:flex min-w-0 flex-1 flex-col`}>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2 text-xs">
          <div className="inline-flex overflow-hidden rounded-lg border border-slate-200" role="group" aria-label="View">
            <button type="button" aria-pressed={view === "editor"} onClick={() => setView("editor")} className={`px-3 py-1.5 font-semibold ${view === "editor" ? "bg-emerald-700 text-white" : "bg-white text-slate-700"}`}>Editor View</button>
            <button type="button" aria-pressed={view === "public"} onClick={() => setView("public")} className={`px-3 py-1.5 font-semibold ${view === "public" ? "bg-emerald-700 text-white" : "bg-white text-slate-700"}`}>Public View</button>
          </div>
          <div className="inline-flex overflow-hidden rounded-lg border border-slate-200" role="group" aria-label="Device">
            {(["desktop", "tablet", "mobile"] as const).map((item) => <button key={item} type="button" aria-pressed={device === item} onClick={() => setDevice(item)} className={`px-3 py-1.5 font-semibold capitalize ${device === item ? "bg-slate-800 text-white" : "bg-white text-slate-700"}`}>{item}</button>)}
          </div>
          <label className="flex items-center gap-1.5 text-slate-700">Zoom
            <select aria-label="Zoom" value={zoom} onChange={(event) => setZoom(event.target.value as typeof zoom)} className="rounded-md border border-slate-200 bg-white px-2 py-1">
              <option value="fit">Fit</option><option value="75">75%</option><option value="100">100%</option>
            </select>
          </label>
          <button type="button" onClick={() => setFullscreen((value) => !value)} className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700">{fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}{fullscreen ? "Exit fullscreen" : "Fullscreen"}</button>
          {fullscreen && <button type="button" onClick={() => setFullscreen(false)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 font-semibold text-slate-600"><X size={14} />Close preview</button>}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-200 p-4" data-preview-canvas>
          <div className="mx-auto origin-top overflow-hidden rounded-xl bg-white shadow-sm transition-[max-width] duration-200" style={{ maxWidth: deviceWidth, width: "100%", transform: scale === 1 ? undefined : `scale(${scale})`, transformOrigin: "top center", marginBottom: scale === 1 ? undefined : `${(scale - 1) * 100}%` }}>
            {preview}
          </div>
        </div>
      </main>

      {/* Right: settings */}
      {!fullscreen && <aside aria-label="Settings" className={`flex-col border-slate-200 bg-white ${mobileTab === "edit" ? "flex w-full md:fixed md:inset-y-0 md:right-0 md:z-50 md:w-[min(26rem,100%)] md:border-l md:shadow-2xl" : "hidden"} xl:static xl:z-auto xl:flex xl:w-[380px] xl:shrink-0 xl:border-l xl:shadow-none`}>
        {!selected && <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-2 xl:hidden"><p className="text-sm font-semibold text-slate-700">{tab === "seo" ? "Search Preview / SEO" : "Event Details"}</p><button type="button" onClick={() => setMobileTab("preview")} aria-label="Close settings panel" className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={16} /></button></div>}
        {selected ? <>
          <div className="flex items-center justify-between border-b border-slate-200 p-4">
            <div><p className="text-sm font-bold">{EVENT_BLOCK_LABELS[selected.type] ?? BLOCK_LABELS[selected.type] ?? selected.type}</p><p className="text-[11px] text-slate-500">{selected.visible === false ? "Hidden" : "Visible"} · {isEmptyBlock(selected) ? "Empty" : "Has content"}</p></div>
            <button type="button" onClick={() => setSelectedId(null)} aria-label="Close settings" className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={16} /></button>
          </div>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
            <EventFieldEditor fields={COMPONENT_FIELDS[selected.type as keyof typeof COMPONENT_FIELDS] ?? GENERAL_FIELDS[selected.type] ?? []} timezone={timezone} errors={errors} errorBase={`components.${components.indexOf(selected)}.content`}
              content={selected.content} onContent={setContent}
              valueOf={(spec) => spec.target === "event" ? valueOfEvent(spec) : valueOfContent(spec)} setValue={(spec, value) => spec.target === "event" ? setEvent(spec, value) : setContentValue(spec, value)} />
            <p className="text-[11px] leading-4 text-slate-500">Changes appear in the preview immediately.</p>
          </div>
        </> : tab === "seo" ? <SeoPanel record={record} timezone={timezone} errors={errors} setEvent={setEvent} valueOf={valueOfEvent} publicHref={publicHref} urlPanel={<RootUrlPanel type="event" id={meta.id} slug={record.slug} savedSlug={liveSlug} published={meta.status === "published"} />} /> : <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
          <section><h3 className="mb-3 text-sm font-bold">Event Details</h3>
            <EventFieldEditor fields={EVENT_DETAILS_FIELDS} timezone={timezone} errors={errors} errorBase="" valueOf={valueOfEvent} setValue={setEvent} />
          </section>
          <section><h3 className="mb-3 text-sm font-bold">Date and time</h3>
            <EventFieldEditor fields={EVENT_TIME_FIELDS} timezone={timezone} errors={errors} errorBase="" valueOf={valueOfEvent} setValue={setEvent} />
            <p className="mt-2 text-[11px] text-slate-500">Times are shown in the event’s timezone. Indian events default to Asia/Kolkata.</p>
          </section>
          <section><h3 className="mb-3 text-sm font-bold">Venue</h3>
            <EventFieldEditor fields={EVENT_VENUE_FIELDS} timezone={timezone} errors={errors} errorBase="" valueOf={valueOfEvent} setValue={setEvent} />
          </section>
          <section className="rounded-xl bg-slate-50 p-3 text-[11px] leading-5 text-slate-600">
            <p className="font-semibold text-slate-800">Publication</p>
            <p>{isPublished ? "Live now." : "Not public yet."} {meta.scheduledFor ? `Scheduled for ${new Date(meta.scheduledFor).toLocaleString("en-IN", { timeZone: timezone })}.` : ""}</p>
            {meta.id && meta.status === "draft" && <div className="mt-2 flex flex-wrap items-center gap-2">
              <input aria-label="Publish at" type="datetime-local" value={scheduleValue} onChange={(event) => setScheduleValue(event.target.value)} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs" />
              <button type="button" onClick={() => void action("schedule")} disabled={busy || !scheduleValue} className="rounded-md bg-slate-800 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40">Schedule publication</button>
            </div>}
            {meta.scheduledFor && <button type="button" onClick={() => void action("unschedule")} className="mt-2 font-semibold text-slate-700 underline">Cancel schedule</button>}
            {publicHref && isPublished && <a href={publicHref} target="_blank" rel="noopener noreferrer" className="mt-2 block font-semibold text-emerald-800 underline">Open public page</a>}
          </section>
        </div>}
      </aside>}
    </div>

    {!fullscreen && <nav aria-label="Editor sections" className="grid shrink-0 grid-cols-3 border-t border-slate-200 bg-white md:hidden">
      {([["components", "Components"], ["preview", "Preview"], ["edit", "Edit"]] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={mobileTab === key} onClick={() => setMobileTab(key)} className={`min-h-12 text-xs font-semibold ${mobileTab === key ? "text-emerald-800" : "text-slate-500"}`}>{label}</button>)}
    </nav>}
    {mobileTab === "edit" && !fullscreen && <div className="fixed inset-0 z-40 hidden bg-slate-950/30 md:block xl:hidden" onClick={() => setMobileTab("preview")} aria-hidden />}

    {addOpen && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-4" role="dialog" aria-modal="true" aria-labelledby="add-component-title">
      <div className="flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 p-5"><div><h2 id="add-component-title" className="font-bold">Add component</h2><p className="mt-1 text-xs text-slate-500">Adds after the selected component. Edit its content in the settings panel.</p></div><button type="button" onClick={() => setAddOpen(false)} aria-label="Close" className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={16} /></button></div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          <label className="relative block"><Search size={14} className="absolute left-3 top-2.5 text-slate-400" /><input aria-label="Search components" value={pickerQuery} onChange={(event) => setPickerQuery(event.target.value)} placeholder="Search components" className={`${input} pl-9`} /></label>
          <section><h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Event components</h3><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{addable.event.map((type) => <button key={type} type="button" aria-label={`+ ${EVENT_BLOCK_LABELS[type]}`} onClick={() => addComponent(type)} className="rounded-xl border border-slate-200 p-3 text-left text-xs font-semibold text-slate-700 hover:border-emerald-500 hover:bg-emerald-50">{EVENT_BLOCK_LABELS[type]}</button>)}</div></section>
          <section><h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">General components</h3><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{addable.general.map((type) => <button key={type} type="button" aria-label={`+ ${BLOCK_LABELS[type] ?? type}`} onClick={() => addComponent(type)} className="rounded-xl border border-slate-200 p-3 text-left text-xs font-semibold text-slate-700 hover:border-emerald-500 hover:bg-emerald-50">{BLOCK_LABELS[type] ?? type}</button>)}</div></section>
        </div>
      </div>
    </div>}
    <span className="sr-only" aria-live="polite">{lifecycle === "cancelled" ? "Event is cancelled" : ""}</span>
  </div>;
}

function SeoPanel({ record, timezone, errors, setEvent, valueOf, publicHref, urlPanel }: { record: EventRecord; timezone: string; errors: Record<string, string>; setEvent: (spec: FieldSpec, value: unknown) => void; valueOf: (spec: FieldSpec) => unknown; publicHref: string; urlPanel?: React.ReactNode }) {
  const title = record.seo.title || `${record.title} | Study Palace Hub`;
  const description = record.seo.description || record.subtitle || record.shortDescription;
  return <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
    {urlPanel}
    <section className="rounded-xl border border-slate-200 p-4" aria-label="Search preview">
      <p className="text-[11px] text-slate-500">studypalacehub.com{publicHref || "/…"}</p>
      <p className="mt-1 truncate text-base font-semibold text-blue-800">{title}</p>
      <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">{description || "Add a meta description to show here."}</p>
    </section>
    <EventFieldEditor fields={EVENT_SEO_FIELDS} timezone={timezone} errors={errors} errorBase="" valueOf={valueOf} setValue={setEvent} />
    <p className="text-[11px] leading-4 text-slate-500">Structured data and sitemap entries are generated only from published details. Drafts are never indexed.</p>
  </div>;
}
