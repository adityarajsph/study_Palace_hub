"use client";

/**
 * University Page Builder: full-screen, three-panel CMS editor.
 *   Left   — component manager (search, numbering, visibility, ordering, add/duplicate/remove,
 *            coverage of the 16 standard component types, page details and SEO entries)
 *   Center — live preview canvas with the real public components (editor view with selectable
 *            components and editor-only placeholders, or the exact public view), device sizes,
 *            zoom/fit and full screen
 *   Right  — settings for the selected component (Content / Media / Settings)
 * Tablet: collapsible component panel and a settings drawer. Mobile: Components / Preview / Edit tabs.
 * Saving, publishing review, templates and unsaved-change protection are unchanged.
 */
import { isValidElement, memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import {
  ArrowDown, ArrowLeft, ArrowUp, BadgeCheck, BedDouble, CalendarDays, CircleHelp, Clock, Copy, Ellipsis, ExternalLink, Eye, EyeOff,
  FileText, Gift, Globe, GraduationCap, GripVertical, Images, Info, Layers, LayoutTemplate, ListChecks, Maximize2, MessageSquareQuote,
  Monitor, PanelLeftClose, PanelLeftOpen, PhoneCall, Plus, Route, Save, Search, Settings2, Smartphone, Star, Tablet, Trash2,
  TriangleAlert, Users, Wallet, X, ZoomIn, ZoomOut, type LucideIcon,
} from "lucide-react";
import UnivLayoutPreview, { universitySectionState } from "@/components/cms/univLayoutPreview";
import MediaPicker from "@/components/cms/records/MediaPicker";
import UniversitySectionSettings, { type ComponentTemplate } from "@/components/cms/records/UniversitySectionSettings";
import UniversityComponentLibrary from "@/components/cms/records/UniversityComponentLibrary";
import { UNIVERSITY_SECTION_IMAGES, getUniversityPageFields } from "@/components/cms/sectionFieldSchemas";
import { getSectionOption, type SectionTypeKey } from "@/components/cms/sectionOptions";
import { DEFAULT_CONTENT as TRAINING_DEFAULTS } from "@/components/universities/advancedTraining";
import { SAMPLE_ONLY_SECTION_TYPES, isSampleUniversityName, universityDefaults } from "@/components/universities/universityName";
import { getOptions } from "@/components/universities/univNav";
import { UNIQUE_DEFAULT_FAQ_ITEMS } from "@/components/ui/Faq";
import { STUDENT_TESTIMONIALS_HEADING, STUDENT_TESTIMONIALS_SUBTITLE } from "@/components/universities/studentTestimonials";
import { UNIVERSITY_CONTENT, getUniversityContent } from "@/lib/constants";
import type { UniversityItemIcon, UniversityPageItem } from "@/lib/cms/validation";
import type { ContentFlag } from "@/lib/cms/content-accuracy";
import { universityContentFlags, verificationRequests } from "@/lib/cms/university-verification";
import { stripVerified } from "@/lib/cms/university-verification-core";
import { sectionDisplayState, type SectionDisplayState } from "@/lib/cms/section-content";
import { STANDARD_UNIVERSITY_COMPONENT_TYPES, UNIVERSITY_TEMPLATE } from "@/lib/cms/university-template";
import { MASTER_TEMPLATE_SOURCE } from "@/lib/cms/university-master-template";
import type { Entry, Section } from "@/types/types";
import RootUrlPanel, { siteOrigin } from "@/components/cms/RootUrlPanel";
import { rootPath } from "@/lib/cms/root-slugs/rules";
import { size } from "@/lib/cms/image-guidance";

type University = { id: string; name: string; slug: string; countryId: string; countryName: string; countrySlug: string; description: string | null; featuredImage: string | null; logo: string | null; city: string | null; establishedYear: number | null; website: string | null; heroButtonText?: string | null; heroButtonUrl?: string | null; published: boolean; seoTitle?: string | null; seoDescription?: string | null };
type Seo = { title: string; description: string; keywords: string };
type Form = { name: string; slug: string; description: string; featuredImage: string; logo: string; city: string; establishedYear: string; website: string; heroButtonText: string; heroButtonUrl: string };
const input = "w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";
const LEAVE_MESSAGE = "You have unsaved changes on this university page. Leave without saving?";
/** Pseudo entries in the component manager for the page-level forms. */
const DETAILS_ID = "__details";
const SEO_ID = "__seo";
const DEVICE_WIDTHS = { desktop: 1280, tablet: 768, mobile: 390 } as const;
type Device = keyof typeof DEVICE_WIDTHS;
const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.9, 1] as const;
const TYPE_ICONS: Record<string, LucideIcon> = {
  hero: LayoutTemplate, overview: Info, accreditation: BadgeCheck, "fmge-classes": GraduationCap, "why-choose-us": Star,
  eligibility: ListChecks, "mbbs-duration": Clock, "admission-process": Route, documents: FileText, benefits: Gift,
  "fees-structure": Wallet, faculty: Users, "hostel-facilities": BedDouble, events: CalendarDays, testimonials: MessageSquareQuote,
  faq: CircleHelp, "image-gallery": Images, "free-counselling": PhoneCall,
};
const typeName = (type: string) => getSectionOption(type)?.name ?? type;
/** Single-instance components (validation allows only one Hero per page). */
const SINGLE_INSTANCE = new Set(["hero"]);

/** Starting data for standard components (empty lists so their editors open ready to use). */
const UNIVERSITY_TEMPLATE_DATA: Record<string, { label: string; data: Record<string, unknown> }> = Object.fromEntries(
  UNIVERSITY_TEMPLATE.map((section) => [section.type, { label: section.label, data: section.data as Record<string, unknown> }]));

/** Image URLs that are safe to persist. Build-hashed `/_next/` asset paths change between builds. */
function sourceImage(value: unknown): string | undefined {
  const url = typeof value === "string" ? value : value && typeof value === "object" && "src" in value && typeof value.src === "string" ? value.src : "";
  return url && !url.startsWith("/_next/") ? url : undefined;
}
const textOf = (value: unknown) => typeof value === "string" ? value : "";
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/**
 * The content the legacy `/universities/[slug]` page renders today, as editable CMS
 * sections (shared defaults with the university name substituted). Clearly labelled
 * as inherited and saved only as a private draft when the admin chooses to.
 */
function inheritedLegacySections(university: University): Section[] {
  const sections: Section[] = [];
  const add = (type: string, label: string, data: Section["data"] = {}) => sections.push({ id: crypto.randomUUID(), type, label, visible: true, data });
  // Rating, languages and currency only from this university's own legacy content (never the
  // shared fallback values, which belong to no university).
  const legacyHero = university.slug in UNIVERSITY_CONTENT ? getUniversityContent(university.slug) : null;
  add("hero", "Hero banner", {
    title: university.name, subtitle: university.description || `Enroll at ${university.name} with expert guidance, ensuring a smooth application process.`,
    imageUrl: university.featuredImage || undefined, rating: String(legacyHero?.rating ?? ""),
    ratingLabel: legacyHero?.rating ? `Rating: ${String(legacyHero.rating)} out of 5 stars` : "",
    languages: String(legacyHero?.languages ?? ""), currency: String(legacyHero?.currency ?? ""),
    buttonText: "Apply Now", buttonUrl: "/contact-us",
  });
  const sampleOnly: ReadonlySet<string> = isSampleUniversityName(university.name) ? new Set() : SAMPLE_ONLY_SECTION_TYPES;
  for (const option of getOptions(university.name)) {
    const type = option.href.slice(1);
    // Components whose defaults are only the sample university's facts start empty (still on the page, ready to fill).
    if (sampleOnly.has(type) || !option.component || !isValidElement(option.component)) {
      add(type, option.name);
      continue;
    }
    const componentProps = option.component.props as Record<string, unknown>;
    // Why Choose Us renders its embedded training card from that card's own defaults.
    const training = type === "why-choose-us" ? universityDefaults("advanced-training", TRAINING_DEFAULTS, university.name) as Record<string, unknown> : null;
    const props: Record<string, unknown> = training
      ? { ...componentProps, trainingTitleGreen: training.titleGreen, trainingTitleBlue: training.titleBlue, trainingIntro: training.intro, trainingHighlights: training.highlights, imageSrc: training.imageSrc, imageAlt: training.imageAlt }
      : componentProps;
    const data: Section["data"] = {};
    for (const field of getUniversityPageFields(type)) {
      const value = props[field.key];
      if (field.kind === "list" && Array.isArray(value)) data[field.key] = value.filter((line): line is string => typeof line === "string");
      else if (field.kind !== "list" && typeof value === "string") data[field.key] = value;
    }
    const imageSlot = UNIVERSITY_SECTION_IMAGES[type];
    const image = imageSlot ? sourceImage(props[imageSlot.srcProp]) : undefined;
    if (image) data.imageUrl = image;
    if (imageSlot?.altProp && typeof props[imageSlot.altProp] === "string") data.imageAlt = props[imageSlot.altProp] as string;
    const asItems = (items: unknown, map: (item: Record<string, unknown>) => UniversityPageItem) => {
      if (!Array.isArray(items)) return;
      data.items = items.filter(isRecord).map(map).filter((item) => item.title.trim());
    };
    const inheritIcon: UniversityItemIcon = "inherit";
    const titled = (item: Record<string, unknown>): UniversityPageItem => ({ title: textOf(item.title), description: textOf(item.description) });
    if (type === "accreditation") asItems(props.cards, (item) => ({ ...titled(item), icon: inheritIcon }));
    if (type === "fmge-classes") asItems(props.features, (item) => ({ title: textOf(item.label), description: "" }));
    if (type === "eligibility") asItems(props.criteria, titled);
    if (type === "mbbs-duration") asItems(props.stages, (item) => ({ ...titled(item), duration: textOf(item.duration) }));
    if (type === "admission-process") asItems(props.steps, titled);
    if (type === "documents") asItems(props.items, titled);
    if (type === "why-choose-us") asItems(props.reasons, titled);
    if (type === "benefits") asItems(props.benefits, titled);
    if (type === "hostel-facilities") asItems(props.features, titled);
    if (type === "faculty") asItems(props.items, (item) => ({ title: textOf(item.label), description: textOf(item.description), department: textOf(item.department), designation: textOf(item.designation), imageUrl: sourceImage(item.imageSrc), imageAlt: textOf(item.imageAlt), href: textOf(item.href) }));
    if (type === "events") asItems(props.eventItems, (item) => ({ ...titled(item), date: textOf(item.date), imageUrl: sourceImage(item.imageSrc), imageAlt: textOf(item.imageAlt), href: textOf(item.href) }));
    if (type === "fees-structure" && Array.isArray(props.cards)) data.feeCards = props.cards.filter(isRecord).flatMap((card) => {
      if (!Array.isArray(card.rows)) return [];
      return [{ year: textOf(card.year), ...(typeof card.tag === "string" ? { tag: card.tag } : {}), rows: card.rows.filter(isRecord).map((row) => ({ label: textOf(row.label), value: textOf(row.value) })), total: textOf(card.total), highlight: card.highlight === true }];
    });
    add(type, option.name, data);
  }
  // The design's sample testimonials are placeholder text, not real students: the component starts empty.
  add("testimonials", "Student Testimonials", { heading: STUDENT_TESTIMONIALS_HEADING, subtitle: STUDENT_TESTIMONIALS_SUBTITLE, testimonials: [] });
  add("faq", "FAQ", { heading: "Frequently Asked Questions", faqs: UNIQUE_DEFAULT_FAQ_ITEMS.map((item) => ({ ...item })) });
  add("free-counselling", "Contact our team");
  return sections;
}

/**
 * Older inherited drafts were saved before every legacy field was extracted. Fill only
 * the keys that are absent (never overwrite saved values) so the editor shows the same
 * text the inherited page already renders from the original component defaults.
 */
function hydrateInheritedDraft(saved: Section[], university: University): Section[] {
  const pool = inheritedLegacySections(university);
  return saved.map((section) => {
    const index = pool.findIndex((item) => item.type === section.type);
    if (index < 0) return section;
    const [source] = pool.splice(index, 1);
    const data: Section["data"] = { ...section.data };
    // Build-hashed asset paths are already ignored by the renderer; drop them so the picker starts clean.
    if (typeof data.imageUrl === "string" && data.imageUrl.startsWith("/_next/")) delete data.imageUrl;
    for (const [key, value] of Object.entries(source.data)) if (data[key] === undefined && value !== undefined) data[key] = structuredClone(value);
    if (Array.isArray(data.items) && Array.isArray(source.data.items)) {
      const sourceItems = source.data.items as unknown[];
      data.items = data.items.map((item, itemIndex) => {
        const original = sourceItems[itemIndex];
        return isRecord(item) && isRecord(original) && item.title === original.title ? { ...original, ...item } : item;
      });
    }
    return { ...section, data };
  });
}

/** Lists whose rows need one required field, matching the server schema. */
const REQUIRED_ROW_FIELD: Record<string, { field: string; row: string; name: string }> = {
  items: { field: "title", row: "item", name: "Title" },
  faqs: { field: "question", row: "question", name: "Question" },
  feeRows: { field: "label", row: "fee row", name: "Name" },
};
const isBlankRow = (row: unknown) => isRecord(row) && Object.values(row).every((value) => value === undefined || value === null || (typeof value === "string" && value.trim() === ""));

/** Image fields of section data (section photo, item photos, testimonial photos, gallery images). */
const IMAGE_KEYS = new Set(["imageUrl", "image", "url"]);
/** Returns the value with whitespace-only or null image fields set to "" (same object when nothing changes). */
function clearBlankImageFields(value: unknown): unknown {
  if (Array.isArray(value)) {
    const next = value.map(clearBlankImageFields);
    return next.some((item, index) => item !== value[index]) ? next : value;
  }
  if (!isRecord(value)) return value;
  let changed = false;
  const next: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    const blank = child === null || (typeof child === "string" && child !== "" && child.trim() === "");
    const cleaned = IMAGE_KEYS.has(key) && blank ? "" : clearBlankImageFields(child);
    if (cleaned !== child) changed = true;
    next[key] = cleaned;
  }
  return changed ? next : value;
}

/**
 * Before saving: drops rows added with "Add detail/question/fee row" but never filled in (they hold
 * no content), and reports partly filled rows missing their required field, so the editor can
 * explain the problem instead of sending a request the server must reject.
 */
function prepareSectionsForSave(sections: Section[]): { sections: Section[]; problems: string[]; removedBlankRows: boolean } {
  let removedBlankRows = false;
  const problems: string[] = [];
  const prepared = sections.map((section, position) => {
    let data = section.data;
    for (const [key, rule] of Object.entries(REQUIRED_ROW_FIELD)) {
      const rows = data[key];
      if (!Array.isArray(rows)) continue;
      rows.forEach((row, index) => {
        const required = isRecord(row) ? row[rule.field] : undefined;
        if (isRecord(row) && !isBlankRow(row) && !(typeof required === "string" && required.trim())) {
          problems.push(`Position ${position + 1} — ${section.label || "Component"} › ${rule.row} ${index + 1} › ${rule.name} is required`);
        }
      });
      const kept = rows.filter((row) => !isBlankRow(row));
      if (kept.length !== rows.length) { removedBlankRows = true; data = { ...data, [key]: kept }; }
    }
    // Older testimonials may store a missing/null photo; the API expects "" for "no photo".
    const testimonials = data.testimonials;
    if (Array.isArray(testimonials) && testimonials.some((row) => isRecord(row) && typeof row.image !== "string")) {
      data = { ...data, testimonials: testimonials.map((row) => isRecord(row) && typeof row.image !== "string" ? { ...row, image: "" } : row) };
    }
    // A cleared image field holding only spaces (or null in older data) means "no image"; the API accepts "".
    const cleaned = clearBlankImageFields(data);
    if (cleaned !== data) data = cleaned as Section["data"];
    return data === section.data ? section : { ...section, data };
  });
  return { sections: prepared, problems, removedBlankRows };
}

const formFrom = (row: University): Form => ({ name: row.name, slug: row.slug, description: row.description ?? "", featuredImage: row.featuredImage ?? "", logo: row.logo ?? "", city: row.city ?? "", establishedYear: row.establishedYear ? String(row.establishedYear) : "", website: row.website ?? "", heroButtonText: row.heroButtonText ?? "Apply Now", heroButtonUrl: row.heroButtonUrl ?? "/contact-us" });
const snapshotOf = (form: Form, sections: Section[], seo: Seo) => JSON.stringify({ form, sections, seo });

/* ---------- memoised panels: while typing, only the row/panel whose data changed re-renders ---------- */
const iconButton = "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-30";

type RowProps = {
  section: Section; index: number; total: number; state: SectionDisplayState; selected: boolean; warnings: number;
  draggable: boolean; dragging: boolean;
  onSelect: (id: string) => void; onToggle: (id: string) => void; onMove: (from: number, to: number) => void;
  onDuplicate: (id: string) => void; onRemove: (id: string) => void; onDragStart: (id: string) => void; onDragEnd: () => void; onDropAt: (index: number) => void;
};
const ComponentRow = memo(function ComponentRow({ section, index, total, state, selected, warnings, draggable, dragging, onSelect, onToggle, onMove, onDuplicate, onRemove, onDragStart, onDragEnd, onDropAt }: RowProps) {
  const Icon = TYPE_ICONS[section.type] ?? Layers;
  const name = typeName(section.type);
  return <li data-section-id={section.id} data-component-name={name} data-section-state={state}
    draggable={draggable} onDragStart={(event) => { onDragStart(section.id); event.dataTransfer.effectAllowed = "move"; }} onDragEnd={onDragEnd}
    onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); onDropAt(index); }}
    className={`rounded-lg border transition ${selected ? "border-emerald-300 bg-emerald-50/70 shadow-sm" : "border-transparent hover:bg-slate-50"} ${dragging ? "opacity-40" : ""}`}>
    <div className="flex items-center gap-1.5 px-1.5 py-1.5">
      <span className="cursor-grab text-slate-300 active:cursor-grabbing" aria-hidden><GripVertical size={15} /></span>
      <button type="button" onClick={() => onSelect(section.id)} aria-pressed={selected} aria-label={`${index + 1}. ${name}${section.label && section.label !== name ? ` (${section.label})` : ""}${state === "hidden" ? ", hidden" : state === "empty" ? ", no content yet" : ""}`} className="flex min-w-0 flex-1 items-center gap-2 rounded-md py-0.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-600">{index + 1}</span>
        <Icon size={15} className={state === "hidden" ? "shrink-0 text-slate-300" : "shrink-0 text-emerald-700"} />
        <span className="min-w-0 flex-1"><span className={`block truncate text-sm font-semibold ${state === "hidden" ? "text-slate-400" : "text-slate-800"}`}>{name}</span>{section.label && section.label !== name && <span className="block truncate text-[11px] text-slate-500">{section.label}</span>}</span>
        {state === "empty" && <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">Empty</span>}
        {warnings > 0 && <span className="shrink-0 text-rose-600" title={`${warnings} item(s) need review`}><TriangleAlert size={14} /></span>}
      </button>
      <button type="button" onClick={() => onToggle(section.id)} aria-label={`${section.visible ? "Hide" : "Show"} ${name}`} title={section.visible ? "Hide from visitors" : "Show to visitors"} className={iconButton}>{section.visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
    </div>
    {selected && <div className="flex items-center gap-1 border-t border-emerald-100 px-2 py-1.5">
      <button type="button" onClick={() => onMove(index, index - 1)} disabled={index === 0} aria-label="Move component up" title="Move up" className={iconButton}><ArrowUp size={15} /></button>
      <button type="button" onClick={() => onMove(index, index + 1)} disabled={index === total - 1} aria-label="Move component down" title="Move down" className={iconButton}><ArrowDown size={15} /></button>
      {!SINGLE_INSTANCE.has(section.type) && <button type="button" onClick={() => onDuplicate(section.id)} aria-label={`Duplicate ${name}`} title="Duplicate" className={iconButton}><Copy size={15} /></button>}
      <button type="button" onClick={() => onRemove(section.id)} aria-label={`Delete ${name} component`} title="Remove" className={`${iconButton} ml-auto text-rose-600 hover:bg-rose-50 hover:text-rose-700`}><Trash2 size={15} /></button>
    </div>}
  </li>;
});

/**
 * The canvas content. The preview follows edits at a lower priority (useDeferredValue) here, so a
 * keystroke re-renders the editor once and the page preview catches up without blocking typing.
 */
const PreviewDocument = memo(function PreviewDocument({ preview, sections, clearDefaults, mode, selectedId, onSelect, width, zoom }: { preview: Entry; sections: Section[]; clearDefaults: boolean; mode: "editor" | "public"; selectedId: string; onSelect: (id: string) => void; width: number; zoom: number }) {
  const deferredSections = useDeferredValue(sections);
  return <>
    {deferredSections !== sections && <span className="pointer-events-none absolute right-4 top-3 z-10 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-slate-500 shadow">Updating preview…</span>}
    <div className="mx-auto overflow-hidden rounded-lg bg-white shadow-[0_8px_30px_rgba(15,23,42,0.12)] ring-1 ring-slate-200" style={{ width, zoom }}>
      <UnivLayoutPreview selected={preview} sections={deferredSections} clearDefaults={clearDefaults} mode={mode} selectedId={selectedId} onSelect={onSelect} />
    </div>
  </>;
});

/** Coverage of the 16 standard component types; re-renders only when component types are added or removed. */
const StandardCoverage = memo(function StandardCoverage({ typeSignature, onAdd }: { typeSignature: string; onAdd: (type: string) => void }) {
  const types = typeSignature ? typeSignature.split(",") : [];
  const coverage = STANDARD_UNIVERSITY_COMPONENT_TYPES.map((type) => ({ type, count: types.filter((item) => item === type).length }));
  return <details className="mt-5 rounded-lg border border-slate-200">
    <summary className="cursor-pointer px-3 py-2.5 text-xs font-semibold text-slate-600">Standard components · {coverage.filter((item) => item.count > 0).length}/{STANDARD_UNIVERSITY_COMPONENT_TYPES.length} on this page</summary>
    <ul className="space-y-0.5 border-t border-slate-100 p-2" aria-label="Standard components">
      {coverage.map(({ type, count }, index) => {
        const Icon = TYPE_ICONS[type] ?? Layers;
        const blocked = SINGLE_INSTANCE.has(type) && count > 0;
        return <li key={type} className="flex items-center gap-2 rounded-md px-1.5 py-1 text-xs">
          <span className="w-5 text-right font-semibold tabular-nums text-slate-400">{String(index + 1).padStart(2, "0")}</span><Icon size={14} className="text-slate-400" />
          <span className="min-w-0 flex-1 truncate text-slate-700">{typeName(type)}</span>
          <span className={count ? "text-emerald-700" : "text-slate-400"}>{count ? `${count} on page` : "Not added"}</span>
          <button type="button" disabled={blocked} onClick={() => onAdd(type)} aria-label={`Add ${typeName(type)} component`} title={blocked ? "A page can have only one Hero" : `Add ${typeName(type)}`} className="rounded p-1 text-emerald-700 hover:bg-emerald-50 disabled:opacity-30"><Plus size={13} /></button>
        </li>;
      })}
    </ul>
  </details>;
});

const ContentReviewList = memo(function ContentReviewList({ flags, open, onToggle, onSelect }: { flags: ContentFlag[]; open: boolean; onToggle: (open: boolean) => void; onSelect: (id: string) => void }) {
  if (!flags.length) return null;
  // Findings stay listed until each one is edited or confirmed accurate when publishing.
  return <details id="content-review" data-testid="content-review" open={open} onToggle={(event) => onToggle(event.currentTarget.open)} className="mt-4 rounded-lg border border-amber-300 bg-amber-50 text-xs text-amber-950">
    <summary className="cursor-pointer px-3 py-2 font-bold">{flags.length} {flags.length === 1 ? "field needs" : "fields need"} verification</summary>
    <ul className="max-h-48 space-y-1 overflow-auto border-t border-amber-200 px-3 py-2">{flags.map((flag, index) => <li key={`${flag.sectionId}-${flag.field}-${index}`}><button type="button" onClick={() => onSelect(flag.sectionId)} className="text-left hover:underline"><span className="font-semibold">{flag.sectionLabel}</span> · {flag.detail}: <q className="italic">{flag.excerpt}</q></button></li>)}</ul>
  </details>;
}, (previous, next) => previous.open === next.open && previous.onToggle === next.onToggle && previous.onSelect === next.onSelect && JSON.stringify(previous.flags) === JSON.stringify(next.flags));

const DetailsPanel = memo(function DetailsPanel({ form, patchForm, mediaFolder, universityId, savedSlug, published }: { form: Form; patchForm: <K extends keyof Form>(key: K, value: Form[K]) => void; mediaFolder: string; universityId: string; savedSlug: string; published: boolean }) {
  return <div data-testid="university-details">
    <div className="border-b border-slate-200 px-4 py-4"><p className="text-[11px] font-bold uppercase tracking-[.14em] text-emerald-700">Page</p><h2 className="mt-0.5 text-base font-bold">University details</h2><p className="mt-1 text-xs leading-5 text-slate-500">Used for the directory and as the hero fallback. Hero text and buttons are edited in the Hero component.</p></div>
    <div className="grid min-w-0 gap-4 p-4">
      <label className="min-w-0 text-xs font-semibold text-slate-600">University Name *<input required maxLength={200} value={form.name} onChange={(event) => patchForm("name", event.target.value)} className={`${input} mt-1.5`} /></label>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2"><label className="min-w-0 text-xs font-semibold text-slate-600">University Slug *<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={120} value={form.slug} onChange={(event) => patchForm("slug", event.target.value)} className={`${input} mt-1.5`} /></label><label className="min-w-0 text-xs font-semibold text-slate-600">City<input maxLength={160} value={form.city} onChange={(event) => patchForm("city", event.target.value)} className={`${input} mt-1.5`} /></label></div>
      {/* Public URL of the root-level page `/{slug}` (shared panel; the slug field above stays the only slug input). */}
      <RootUrlPanel type="university" id={universityId} slug={form.slug} savedSlug={savedSlug || null} published={published} />
      <MediaPicker label="Featured Image" recommended={size(1600, 643)} value={form.featuredImage} folder={mediaFolder} onChange={(value) => patchForm("featuredImage", value)} />
      <MediaPicker label="University Logo" recommended={size(96, 96)} value={form.logo} folder={mediaFolder} onChange={(value) => patchForm("logo", value)} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2"><label className="min-w-0 text-xs font-semibold text-slate-600">Established Year<input type="number" min="1000" max="2100" value={form.establishedYear} onChange={(event) => patchForm("establishedYear", event.target.value)} className={`${input} mt-1.5`} /></label><label className="min-w-0 text-xs font-semibold text-slate-600">Official Website<input type="url" placeholder="https://" value={form.website} onChange={(event) => patchForm("website", event.target.value)} className={`${input} mt-1.5`} /></label></div>
      <label className="min-w-0 text-xs font-semibold text-slate-600">Short Description<textarea rows={4} maxLength={20000} value={form.description} onChange={(event) => patchForm("description", event.target.value)} className={`${input} mt-1.5 resize-y`} /></label>
    </div>
  </div>;
});

const SeoPanel = memo(function SeoPanel({ seo, patchSeo, fallbackTitle, fallbackDescription, publicPath }: { seo: Seo; patchSeo: <K extends keyof Seo>(key: K, value: Seo[K]) => void; fallbackTitle: string; fallbackDescription: string; publicPath: string }) {
  return <div data-testid="seo-settings">
    <div className="border-b border-slate-200 px-4 py-4"><p className="text-[11px] font-bold uppercase tracking-[.14em] text-emerald-700">Page</p><h2 className="mt-0.5 text-base font-bold">Search preview</h2><p className="mt-1 text-xs leading-5 text-slate-500">Optional details for search engines and link previews.</p></div>
    <div className="grid gap-4 p-4"><label className="text-xs font-semibold text-slate-600">Page title<input maxLength={255} value={seo.title} onChange={(event) => patchSeo("title", event.target.value)} className={`${input} mt-1.5`} /></label><label className="text-xs font-semibold text-slate-600">Page description<textarea rows={4} maxLength={5000} value={seo.description} onChange={(event) => patchSeo("description", event.target.value)} className={`${input} mt-1.5 resize-y`} /></label><label className="text-xs font-semibold text-slate-600">Keywords<input maxLength={2000} value={seo.keywords} onChange={(event) => patchSeo("keywords", event.target.value)} className={`${input} mt-1.5`} /></label>
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3"><p className="truncate text-sm font-semibold text-blue-800">{seo.title || fallbackTitle}</p><p className="truncate text-xs text-emerald-800" data-testid="seo-preview-url">{publicPath}</p><p className="mt-1 line-clamp-2 text-xs text-slate-600">{seo.description || fallbackDescription || "No description yet."}</p></div>
    </div>
  </div>;
});

export default function UniversityPageBuilderClient() {
  const { confirm, notify } = useAdminFeedback();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const fullPreview = searchParams.get("preview") === "1";
  const [university, setUniversity] = useState<University | null>(null);
  const [form, setForm] = useState<Form>({ name: "", slug: "", description: "", featuredImage: "", logo: "", city: "", establishedYear: "", website: "", heroButtonText: "Apply Now", heroButtonUrl: "/contact-us" });
  const [sections, setSections] = useState<Section[]>([]);
  const [seo, setSeo] = useState<Seo>({ title: "", description: "", keywords: "" });
  const [status, setStatus] = useState<"draft" | "published">("draft");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  /** Field-level problems for the current error (from the editor check or the server). */
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  /** True while a save request is in flight; blocks overlapping saves before React re-renders. */
  const savingRef = useRef(false);
  const [notice, setNotice] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  /** Phones start on the mobile canvas (the toolbar renders only after loading, so there is no hydration difference). */
  const [previewMode, setPreviewMode] = useState<Device>(() => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop");
  const [version, setVersion] = useState(0);
  const [publicSlug, setPublicSlug] = useState("");
  const [savedState, setSavedState] = useState("");
  const [contentSource, setContentSource] = useState<"inherited-legacy" | typeof MASTER_TEMPLATE_SOURCE | null>(null);
  const [reviewListOpen, setReviewListOpen] = useState(false);
  const [templates, setTemplates] = useState<ComponentTemplate[]>([]);
  const [templateSource, setTemplateSource] = useState<Section | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [templateConfirmed, setTemplateConfirmed] = useState(false);
  const [templateError, setTemplateError] = useState("");
  const [otherUniversityNames, setOtherUniversityNames] = useState<string[]>([]);
  /** Open when an inherited/flagged page needs explicit review before publishing. */
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [serverFlags, setServerFlags] = useState<ContentFlag[] | null>(null);
  // Layout state
  const [selectedId, setSelectedId] = useState<string>(DETAILS_ID);
  const [viewMode, setViewMode] = useState<"editor" | "public">("editor");
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [fitZoom, setFitZoom] = useState(1);
  const [leftOpen, setLeftOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"components" | "preview" | "edit">("preview");
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [componentQuery, setComponentQuery] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/admin/universities/${id}/page`, { cache: "no-store" });
      if (response.status === 401) { router.replace("/admin/login"); return; }
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to load university page");
      const data = payload.data;
      if (!data?.university) throw new Error("University not found");
      const row = data.university as University;
      const loadedForm = formFrom(row);
      const loadedSections = (data.sections ?? []) as Section[];
      const inherited = !data.page && loadedSections.length === 0;
      const source = data.contentSource === "inherited-legacy" || inherited ? "inherited-legacy" as const : data.contentSource === MASTER_TEMPLATE_SOURCE ? MASTER_TEMPLATE_SOURCE : null;
      const nextSections = inherited ? inheritedLegacySections(row) : source === "inherited-legacy" ? hydrateInheritedDraft(loadedSections, row) : loadedSections;
      const loadedSeo: Seo = data.seo ?? { title: row.seoTitle ?? "", description: row.seoDescription ?? "", keywords: "" };
      setUniversity(row);
      setPublicSlug(data.publicSlug ?? row.slug);
      setForm(loadedForm);
      setContentSource(source);
      setSections(nextSections);
      setSeo(loadedSeo);
      setIsPublic(data.page?.status === "published" && row.published);
      setStatus(data.hasDraft ? "draft" : data.page?.status === "published" && row.published ? "published" : "draft");
      setVersion(data.version ?? 0);
      setOtherUniversityNames(Array.isArray(data.otherUniversityNames) ? data.otherUniversityNames as string[] : []);
      // Baseline for unsaved-change detection, including inherited content that is not yet a CMS draft.
      setSavedState(snapshotOf(loadedForm, nextSections, loadedSeo));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load university page"); }
    finally { setLoading(false); }
  }, [id, router]);
  const loadTemplates = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/component-templates", { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (response.ok && Array.isArray(payload?.data)) setTemplates(payload.data as ComponentTemplate[]);
    } catch { /* templates are optional; the builder works without them */ }
  }, []);
  useEffect(() => {
    // One page request and one template request per visit (nothing is polled or refetched while editing).
    const timer = window.setTimeout(() => { void load(); if (!fullPreview) void loadTemplates(); }, 0);
    return () => window.clearTimeout(timer);
  }, [fullPreview, load, loadTemplates]);

  const snapshot = useMemo(() => snapshotOf(form, sections, seo), [form, sections, seo]);
  const isDirty = Boolean(savedState) && snapshot !== savedState;
  const inheritedUnsaved = contentSource === "inherited-legacy" && version === 0;
  /** One same-URL history entry that absorbs Back while there are unsaved edits. */
  const guardArmedRef = useRef(false);
  /** Set once the admin confirmed leaving, so no second prompt (beforeunload/popstate) follows. */
  const leavingRef = useRef(false);
  useEffect(() => {
    if (!isDirty || fullPreview) return;
    leavingRef.current = false;
    // Next.js copies its router state into entries pushed without it, so Back from the guard is a same-page traversal.
    const armHistoryGuard = () => { window.history.pushState({ spBuilderGuard: true }, ""); guardArmedRef.current = true; };
    if (!guardArmedRef.current) armHistoryGuard();
    const warnOnUnload = (event: BeforeUnloadEvent) => { if (leavingRef.current) return; event.preventDefault(); event.returnValue = ""; };
    const onPopState = (event: PopStateEvent) => {
      if (leavingRef.current || (event.state as { spBuilderGuard?: boolean } | null)?.spBuilderGuard) return;
      // Back left the guard entry: ask once. Staying re-arms the guard; leaving steps back past this page.
      guardArmedRef.current = false;
      void confirm({ title: "Leave without saving?", message: LEAVE_MESSAGE, confirmLabel: "Leave without saving", danger: true }).then((accepted) => {
        if (accepted) { leavingRef.current = true; window.history.back(); }
        else armHistoryGuard();
      });
    };
    // Client-side navigation (sidebar, back link) does not fire beforeunload, so guard link clicks too.
    const guardLinks = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      // Links inside the preview canvas never navigate (the canvas cancels them), so they need no prompt.
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download") || anchor.closest("[data-builder-canvas]")) return;
      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin === window.location.origin && destination.pathname === window.location.pathname && destination.search === window.location.search) return;
      event.preventDefault(); event.stopPropagation();
      void confirm({ title: "Leave without saving?", message: LEAVE_MESSAGE, confirmLabel: "Leave without saving", danger: true }).then((accepted) => {
        if (!accepted) return;
        leavingRef.current = true;
        if (destination.origin !== window.location.origin) { window.location.assign(destination.href); return; }
        // Replace the guard entry so the history keeps a single entry for this page.
        guardArmedRef.current = false;
        router.replace(`${destination.pathname}${destination.search}${destination.hash}`);
      });
    };
    window.addEventListener("beforeunload", warnOnUnload);
    window.addEventListener("popstate", onPopState);
    document.addEventListener("click", guardLinks, true);
    return () => {
      window.removeEventListener("beforeunload", warnOnUnload);
      window.removeEventListener("popstate", onPopState);
      document.removeEventListener("click", guardLinks, true);
    };
  }, [confirm, fullPreview, isDirty, router]);
  useEffect(() => {
    // Saved (or edits undone): silently remove the guard entry so Back works normally again.
    if (isDirty || !guardArmedRef.current) return;
    guardArmedRef.current = false;
    if ((window.history.state as { spBuilderGuard?: boolean } | null)?.spBuilderGuard) window.history.back();
  }, [isDirty]);

  /** The accuracy scan reads every text field, so it runs once typing pauses (publishing always re-checks the latest content). */
  const [flagSections, setFlagSections] = useState<Section[]>(sections);
  useEffect(() => {
    const timer = window.setTimeout(() => setFlagSections(sections), 250);
    return () => window.clearTimeout(timer);
  }, [sections]);
  const preview = useMemo<Entry | null>(() => university ? ({
    id: university.id,
    type: "universities",
    slug: form.slug,
    title: form.name,
    status,
    data: { description: form.description, heroImage: form.featuredImage, heroButtonText: form.heroButtonText, heroButtonUrl: form.heroButtonUrl },
  }) : null, [form.description, form.featuredImage, form.heroButtonText, form.heroButtonUrl, form.name, form.slug, status, university]);
  /** Live content-accuracy warnings (same rules the server enforces when publishing). */
  const contentFlags = useMemo(() => universityContentFlags({
    universityName: form.name,
    otherUniversityNames,
    includeSampleFacts: contentSource === "inherited-legacy",
    fromMasterTemplate: contentSource === MASTER_TEMPLATE_SOURCE,
    sections: flagSections,
    description: form.description,
    universityId: university?.id ?? null,
  }), [contentSource, form.description, form.name, otherUniversityNames, flagSections, university?.id]);
  /** Inherited pages: items with sample claims can be marked "Reviewed and verified for this university". */
  const verificationTarget = useMemo(() => contentSource === "inherited-legacy" && university ? { universityId: university.id, universityName: form.name } : null, [contentSource, university, form.name]);
  const flagsBySection = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const flag of contentFlags) {
      const list = (map[flag.sectionId] ??= []);
      if (!list.includes(flag.detail)) list.push(flag.detail);
    }
    return map;
  }, [contentFlags]);
  // Only inherited pages render over the design's own defaults; a template page stores all of its content.
  const clearDefaults = contentSource !== "inherited-legacy";
  const counts = useMemo(() => {
    const states = sections.map((section) => universitySectionState(section, clearDefaults, form.name, university?.id ?? null));
    return { total: sections.length, visible: sections.filter((section) => section.visible).length, hidden: states.filter((state) => state === "hidden").length, empty: states.filter((state) => state === "empty").length, published: states.filter((state) => state === "content").length };
  }, [clearDefaults, form.name, sections, university?.id]);
  function requestPublish() {
    const latestFlags = universityContentFlags({ universityName: form.name, otherUniversityNames, includeSampleFacts: contentSource === "inherited-legacy", fromMasterTemplate: contentSource === MASTER_TEMPLATE_SOURCE, sections, description: form.description, universityId: university?.id ?? null });
    if (!contentSource && latestFlags.length === 0) { void save("published"); return; }
    // The review dialog lists the flags for the content as it is right now (not the debounced scan).
    setServerFlags(latestFlags);
    setReviewConfirmed(false);
    setReviewOpen(true);
  }
  async function confirmPublish() {
    setReviewOpen(false);
    await save("published", true);
  }
  const patchForm = useCallback(<K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => ({ ...current, [key]: value })), []);
  const patchSeo = useCallback(<K extends keyof Seo>(key: K, value: Seo[K]) => setSeo((current) => ({ ...current, [key]: value })), []);

  async function save(nextStatus: "draft" | "published" | "unpublished", inheritedReviewConfirmed = false): Promise<boolean> {
    // One request at a time: double clicks or Save during Preview never send a second PUT.
    if (savingRef.current) return false;
    const prepared = prepareSectionsForSave(sections);
    // Verification intents are requests only: the server decides and stores the marks (see verificationRequests).
    const verification = verificationRequests(prepared.sections);
    const verificationRequested = verification.grant.length > 0 || verification.revoke.length > 0;
    const sectionsToSend = prepared.sections.map((section) => ({ ...section, data: section.data.items ? { ...section.data, items: (section.data.items as unknown[]).map((item) => stripVerified(item)) } : section.data }));
    setNotice("");
    if (prepared.problems.length) {
      // Caught before sending: no request, and every edit stays in the editor.
      setError(`Please fix ${prepared.problems.length === 1 ? "this field" : `these ${prepared.problems.length} fields`} before saving.`);
      setErrorDetails(prepared.problems);
      notify("error", prepared.problems[0]);
      return false;
    }
    savingRef.current = true;
    setSaving(true); setError(""); setErrorDetails([]);
    try {
      const response = await fetch(`/api/admin/universities/${id}/page`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          contentSource,
          inheritedReviewConfirmed,
          expectedVersion: version,
          university: { name: form.name, slug: form.slug, description: form.description, featuredImage: form.featuredImage, logo: form.logo, city: form.city, establishedYear: form.establishedYear ? Number(form.establishedYear) : null, website: form.website, heroButtonText: form.heroButtonText, heroButtonUrl: form.heroButtonUrl },
          sections: sectionsToSend,
          ...(verificationRequested ? { verification } : {}),
          seo,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (response.status === 409 && payload?.error?.reviewRequired) {
        // The server found inherited or flagged content: show the review step instead of publishing.
        setServerFlags(Array.isArray(payload.error.flags) ? payload.error.flags as ContentFlag[] : []);
        setReviewConfirmed(false);
        setReviewOpen(true);
        return false;
      }
      if (!response.ok) {
        // Shown once; nothing is retried automatically and the editor keeps the unsaved content.
        setErrorDetails(Array.isArray(payload?.error?.fieldErrors) ? payload.error.fieldErrors.filter((item: unknown): item is string => typeof item === "string") : []);
        throw new Error(payload?.error?.message ?? "Unable to save university page");
      }
      // Empty placeholder rows were not saved, so drop them from the editor too. Verification changes come back from the
      // server as the saved marks, so the editor adopts those sections (the checkboxes then show the stored state).
      const savedSections: Section[] = verificationRequested && Array.isArray(payload.data.sections) ? payload.data.sections as Section[] : prepared.sections;
      if (prepared.removedBlankRows || verificationRequested) setSections(savedSections);
      setUniversity((current) => current ? { ...current, ...payload.data.university, countryName: current.countryName, countrySlug: current.countrySlug } : current);
      setStatus(nextStatus === "published" ? "published" : "draft");
      setVersion(payload.data.version);
      if (nextStatus === "published") { setIsPublic(true); setPublicSlug(form.slug); }
      if (nextStatus === "unpublished") setIsPublic(false);
      if (nextStatus !== "unpublished") setSavedState(snapshotOf(form, savedSections, seo));
      notify("success", nextStatus === "published" ? "University page published. The public page is live." : nextStatus === "unpublished" ? "CMS page unpublished. The university stays listed and uses its standard public page." : "Draft saved. Your preview is updated.");
      return true;
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : "Unable to save university page";
      setError(reason);
      notify("error", reason);
      return false;
    }
    finally { savingRef.current = false; setSaving(false); }
  }

  /** Opens the authorised full-screen preview of the saved draft, saving pending edits first. */
  async function openPreview() {
    if (savingRef.current) return;
    const previewUrl = `/admin/dashboard/universities/${id}/builder?preview=1`;
    const needsSave = isDirty || inheritedUnsaved;
    const tab = window.open(needsSave ? "about:blank" : previewUrl, "_blank");
    if (!tab) { setError("Allow pop-ups to open the private preview."); return; }
    if (!needsSave) return;
    if (await save("draft")) tab.location.href = previewUrl;
    else tab.close();
  }

  function startTemplate(section: Section) {
    setTemplateSource(section);
    setTemplateName(section.label);
    setTemplateConfirmed(false);
    setTemplateError("");
  }
  async function saveTemplate(event: React.FormEvent) {
    event.preventDefault();
    if (!templateSource) return;
    setTemplateError("");
    try {
      const response = await fetch("/api/admin/component-templates", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: templateName, sourceUniversityId: id, confirmedGeneric: templateConfirmed, section: templateSource }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to save template");
      setTemplates((current) => [...current, payload.data as ComponentTemplate].sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name)));
      setTemplateSource(null);
      setNotice(`Template “${templateName}” approved. It can now be added to any university page.`);
    } catch (cause) { setTemplateError(cause instanceof Error ? cause.message : "Unable to save template"); }
  }
  async function deleteTemplate(template: ComponentTemplate) {
    if (!await confirm({ title: "Delete component template?", message: `Delete the template “${template.name}”? Pages that already use it keep their own copy.`, confirmLabel: "Delete template", danger: true })) return;
    try {
      const response = await fetch(`/api/admin/component-templates/${template.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error?.message ?? "Unable to delete template");
      setTemplates((current) => current.filter((item) => item.id !== template.id));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to delete template"); }
  }

  /* ---------- component manager actions (stable callbacks keep the memoised panels from re-rendering) ---------- */
  const scrollPreviewTo = useCallback((sectionId: string) => {
    const target = canvasRef.current?.querySelector<HTMLElement>(`[data-section-id="${CSS.escape(sectionId)}"]`);
    if (!target) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, []);
  const selectComponent = useCallback((sectionId: string, from: "list" | "preview") => {
    setSelectedId(sectionId);
    setDrawerOpen(true);
    setMobileTab("edit");
    if (from === "list") window.requestAnimationFrame(() => scrollPreviewTo(sectionId));
  }, [scrollPreviewTo]);
  const selectFromPreview = useCallback((sectionId: string) => selectComponent(sectionId, "preview"), [selectComponent]);
  const selectFromList = useCallback((sectionId: string) => selectComponent(sectionId, "list"), [selectComponent]);
  const updateSection = useCallback((next: Section) => setSections((current) => current.map((section) => section.id === next.id ? next : section)), []);
  const moveSection = useCallback((from: number, to: number) => setSections((current) => {
    if (to < 0 || to >= current.length || from === to || from < 0) return current;
    const next = [...current];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
  }), []);
  const toggleVisible = useCallback((sectionId: string) => setSections((current) => current.map((section) => section.id === sectionId ? { ...section, visible: !section.visible } : section)), []);
  const duplicateSection = useCallback((sectionId: string) => {
    const copyId = crypto.randomUUID();
    let created = false;
    setSections((current) => {
      const index = current.findIndex((section) => section.id === sectionId);
      const original = current[index];
      if (!original || SINGLE_INSTANCE.has(original.type)) return current;
      created = true;
      const next = [...current];
      next.splice(index + 1, 0, { ...original, id: copyId, label: `${original.label} copy`, data: structuredClone(original.data) });
      return next;
    });
    if (created) setSelectedId(copyId);
  }, []);
  /** Latest values for stable callbacks (drag/drop, remove confirmation) without re-creating them on every edit. */
  const sectionsRef = useRef(sections);
  const draggingRef = useRef<string | null>(null);
  useEffect(() => { sectionsRef.current = sections; }, [sections]);
  const requestRemove = useCallback(async (sectionId: string) => {
    const section = sectionsRef.current.find((item) => item.id === sectionId);
    if (!section) return;
    if (sectionDisplayState({ ...section, visible: true }, true) === "content" && !await confirm({ title: `Remove ${section.label}?`, message: "Its content will be removed from this page. Nothing is saved until you choose Save Draft.", confirmLabel: "Remove component", danger: true })) return;
    setSections((current) => current.filter((item) => item.id !== sectionId));
    setSelectedId(DETAILS_ID);
  }, [confirm]);
  const startDrag = useCallback((sectionId: string) => { draggingRef.current = sectionId; setDragging(sectionId); }, []);
  const endDrag = useCallback(() => { draggingRef.current = null; setDragging(null); }, []);
  const addSection = useCallback((type: SectionTypeKey | string, fromTemplate?: ComponentTemplate) => {
    const standard = UNIVERSITY_TEMPLATE_DATA[type];
    const section: Section = fromTemplate
      ? { id: crypto.randomUUID(), type: fromTemplate.type, label: fromTemplate.label, visible: true, data: structuredClone(fromTemplate.data) }
      : { id: crypto.randomUUID(), type, label: standard?.label ?? typeName(type), visible: true, data: structuredClone(standard?.data ?? {}) };
    setSections((current) => SINGLE_INSTANCE.has(section.type) && current.some((item) => item.type === section.type) ? current : [...current, section]);
    setLibraryOpen(false);
    setSelectedId(section.id);
    setDrawerOpen(true);
    window.setTimeout(() => scrollPreviewTo(section.id), 120);
  }, [scrollPreviewTo]);
  const selectedSection = sections.find((section) => section.id === selectedId) ?? null;
  const selectedIndex = selectedSection ? sections.indexOf(selectedSection) : -1;
  const onDuplicateSelected = useCallback(() => duplicateSection(selectedId), [duplicateSection, selectedId]);
  const onRemoveSelected = useCallback(() => requestRemove(selectedId), [requestRemove, selectedId]);
  const dropAt = useCallback((index: number) => {
    const from = sectionsRef.current.findIndex((item) => item.id === draggingRef.current);
    if (from >= 0) moveSection(from, index);
    endDrag();
  }, [endDrag, moveSection]);
  const addStandard = useCallback((type: string) => addSection(type), [addSection]);
  const typeSignature = useMemo(() => sections.map((section) => section.type).join(","), [sections]);

  /* ---------- canvas sizing ---------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const measure = () => setFitZoom(Math.min(1, Math.max(0.3, (canvas.clientWidth - 32) / DEVICE_WIDTHS[previewMode])));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [previewMode, loading, mobileTab, leftOpen]);
  const effectiveZoom = zoom === "fit" ? fitZoom : zoom;
  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  useEffect(() => {
    // Returning to the preview tab on mobile shows the selected component.
    if (mobileTab === "preview" && selectedId !== DETAILS_ID && selectedId !== SEO_ID) window.requestAnimationFrame(() => scrollPreviewTo(selectedId));
  }, [mobileTab, scrollPreviewTo, selectedId]);
  useEffect(() => {
    if (!moreOpen && !drawerOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setMoreOpen(false); setDrawerOpen(false); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen, moreOpen]);
  const zoomBy = (direction: 1 | -1) => {
    const current = effectiveZoom;
    const next = direction > 0 ? ZOOM_STEPS.find((step) => step > current + 0.001) : [...ZOOM_STEPS].reverse().find((step) => step < current - 0.001);
    setZoom(next ?? (direction > 0 ? 1 : ZOOM_STEPS[0]));
  };
  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stageRef.current?.requestFullscreen?.();
  }

  if (loading) return <div className="grid min-h-dvh place-items-center bg-slate-100 p-6"><div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm" role="status"><div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-700" /><p className="mt-4 text-sm font-medium text-slate-600">Loading page builder…</p></div></div>;
  if (!university || !preview) return <div className="grid min-h-dvh place-items-center bg-slate-100 p-6"><div role="alert" className="max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">{error || "University not found."}<Link href="/admin/dashboard/countries" className="mt-3 block font-semibold underline">Back to countries</Link></div></div>;

  if (fullPreview) return <main className="min-h-screen bg-white">
    <header className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur sm:px-6">
      <div className="flex items-center gap-3"><Link href={`/admin/dashboard/universities/${id}/builder`} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700">Back to editor</Link><span className="text-sm font-semibold text-slate-500">Private draft preview · {university.name}</span></div>
      <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1" aria-label="Preview size">{([['desktop', Monitor], ['tablet', Tablet], ['mobile', Smartphone]] as const).map(([mode, Icon]) => <button key={mode} type="button" aria-label={`${mode} preview`} aria-pressed={previewMode === mode} onClick={() => setPreviewMode(mode)} className={`rounded-lg p-2 ${previewMode === mode ? "bg-white text-emerald-800 shadow-sm" : "text-slate-500"}`}><Icon size={16} /></button>)}<button type="button" onClick={() => { window.close(); router.push(`/admin/dashboard/universities/${id}/builder`); }} className="ml-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">Close preview</button></div>
    </header>
    <div className="overflow-x-auto bg-slate-100"><div className={`mx-auto min-h-screen bg-white shadow-xl transition-[width] duration-200 ${previewMode === "mobile" ? "w-[390px] max-w-full" : previewMode === "tablet" ? "w-[768px] max-w-full" : "w-full"}`}><UnivLayoutPreview selected={preview} sections={sections} clearDefaults={clearDefaults} /></div></div>
  </main>;

  const saveStateText = saving ? "Saving…" : isDirty ? "Unsaved changes — save a draft before leaving" : inheritedUnsaved ? "Inherited content loaded — not saved as a CMS draft yet" : "All changes saved";
  const query = componentQuery.trim().toLowerCase();
  const listed = sections.map((section, index) => ({ section, index })).filter(({ section }) => !query || `${typeName(section.type)} ${section.label}`.toLowerCase().includes(query));
  const mediaFolder = `/universities/${university.countrySlug}/${form.slug}/`;
  const panelHeading = "text-[11px] font-bold uppercase tracking-[.14em] text-slate-500";

  const componentPanel = <>
    <div className="border-b border-slate-200 p-4">
      <div className="flex items-center justify-between gap-2"><h2 className="font-bold text-slate-900">Page components</h2><button type="button" onClick={() => setLibraryOpen(true)} aria-label="Add component" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"><Plus size={14} />Add</button></div>
      <p data-testid="component-counts" className="mt-2 flex flex-wrap gap-x-2 text-xs font-medium text-slate-500" aria-label={`${counts.total} components in total, ${counts.visible} visible, ${counts.hidden} hidden, ${counts.empty} without content`}>
        <span><b className="text-slate-900">{counts.total}</b> Total</span><span aria-hidden>|</span><span><b className="text-slate-900">{counts.visible}</b> Visible</span><span aria-hidden>|</span><span><b className="text-slate-900">{counts.hidden}</b> Hidden</span>{counts.empty > 0 && <><span aria-hidden>|</span><span className="text-amber-700"><b>{counts.empty}</b> Empty</span></>}
      </p>
      <label className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 focus-within:border-emerald-600 focus-within:bg-white"><Search size={14} className="text-slate-400" /><span className="sr-only">Search components</span><input value={componentQuery} onChange={(event) => setComponentQuery(event.target.value)} placeholder="Search components" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
      <p className={`${panelHeading} px-1 pb-2`}>Page</p>
      {[[DETAILS_ID, "University details", Settings2], [SEO_ID, "Search preview (SEO)", Globe]].map(([key, label, Icon]) => {
        const PageIcon = Icon as LucideIcon;
        return <button key={key as string} type="button" onClick={() => { setSelectedId(key as string); setDrawerOpen(true); setMobileTab("edit"); }} aria-pressed={selectedId === key} className={`mb-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium ${selectedId === key ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200" : "text-slate-700 hover:bg-slate-50"}`}><PageIcon size={16} className="text-slate-400" />{label as string}</button>;
      })}
      <p className={`${panelHeading} px-1 pb-2 pt-4`}>Components on this page</p>
      {sections.length === 0 && <button type="button" onClick={() => setLibraryOpen(true)} className="w-full rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500 hover:border-emerald-500">No components yet. Add the first one.</button>}
      <ol className="space-y-1" aria-label="Page components">
        {listed.map(({ section, index }) => <ComponentRow key={section.id} section={section} index={index} total={sections.length} state={universitySectionState(section, clearDefaults, form.name, university?.id ?? null)}
          selected={selectedId === section.id} warnings={flagsBySection[section.id]?.length ?? 0} draggable={!query} dragging={dragging === section.id}
          onSelect={selectFromList} onToggle={toggleVisible} onMove={moveSection} onDuplicate={duplicateSection} onRemove={requestRemove}
          onDragStart={startDrag} onDragEnd={endDrag} onDropAt={dropAt} />)}
      </ol>
      {query && listed.length === 0 && <p className="px-1 py-3 text-sm text-slate-500">No components match “{componentQuery}”.</p>}
      <StandardCoverage typeSignature={typeSignature} onAdd={addStandard} />
      <ContentReviewList flags={contentFlags} open={reviewListOpen} onToggle={setReviewListOpen} onSelect={selectFromList} />
    </div>
  </>;

  return <div className="fixed inset-0 z-40 flex flex-col bg-slate-100 text-slate-900">
    {/* ---------- top header ---------- */}
    <header className="relative z-[55] flex min-h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-2 py-2 sm:gap-3 sm:px-4">
      <Link href={`/admin/dashboard/countries/${university.countryId}`} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-emerald-800" title={`Back to ${university.countryName} universities`}><ArrowLeft size={17} /><span className="hidden xl:inline">{university.countryName} universities</span><span className="sr-only xl:hidden">{university.countryName} universities</span></Link>
      <div className="min-w-0 flex-1 border-l border-slate-200 pl-2 sm:pl-3">
        <div className="flex min-w-0 items-center gap-2"><h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">{form.name || university.name}</h1><span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${status === "published" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{status === "published" ? "Published" : "Draft"}</span></div>
        <p className="flex min-w-0 items-center gap-1.5 truncate text-xs text-slate-500"><span className="hidden sm:inline">{university.countryName} · University Page Builder ·</span><span className={`inline-block h-2 w-2 shrink-0 rounded-full ${isDirty || inheritedUnsaved ? "bg-amber-500" : "bg-emerald-500"}`} aria-hidden /><span data-testid="save-state" role="status" className={`truncate font-medium ${isDirty || inheritedUnsaved ? "text-amber-700" : "text-emerald-700"}`}>{saveStateText}</span></p>
      </div>
      <button type="button" disabled={saving} onClick={() => void save("draft")} aria-label="Save Draft" className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:px-3.5"><Save size={16} /><span className="hidden lg:inline">{saving ? "Saving…" : "Save Draft"}</span></button>
      <button type="button" disabled={saving} onClick={() => void openPreview()} aria-label="Preview Page" className="hidden h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 md:inline-flex"><Eye size={16} /><span className="hidden xl:inline">Preview Page</span></button>
      <button type="button" disabled={saving} onClick={requestPublish} aria-label={isPublic ? "Update Published Page" : "Publish Page"} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-emerald-700 px-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 sm:px-3.5"><Globe size={16} /><span className="hidden sm:inline xl:hidden">{saving ? "Saving…" : isPublic ? "Update" : "Publish"}</span><span className="hidden xl:inline">{saving ? "Saving…" : isPublic ? "Update Published Page" : "Publish Page"}</span></button>
      <div className="relative shrink-0">
        <button type="button" onClick={() => setMoreOpen((open) => !open)} aria-expanded={moreOpen} aria-haspopup="menu" aria-label="More actions" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><Ellipsis size={17} /></button>
        {moreOpen && <>
          <div className="fixed inset-0 z-[54]" onClick={() => setMoreOpen(false)} aria-hidden />
          <div role="menu" className="fixed right-2 top-14 z-[55] w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl sm:right-4">
            <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); void openPreview(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 md:hidden"><Eye size={15} />Preview Page</button>
            <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); setLibraryOpen(true); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><Plus size={15} />Component library &amp; templates</button>
            {isPublic && <Link role="menuitem" href={rootPath(publicSlug)} target="_blank" onClick={() => setMoreOpen(false)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"><ExternalLink size={15} />Open public page</Link>}
            {isPublic && <button type="button" role="menuitem" disabled={saving} onClick={() => { setMoreOpen(false); void confirm({ title: "Unpublish university page?", message: "The university stays listed and falls back to its standard public page.", confirmLabel: "Unpublish", danger: true }).then((accepted) => { if (accepted) void save("unpublished"); }); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><EyeOff size={15} />Unpublish</button>}
            {!isPublic && <p className="px-3 py-2 text-xs text-slate-500">Not published yet.</p>}
          </div>
        </>}
      </div>
    </header>

    {/* ---------- messages ---------- */}
    {(error || notice || contentFlags.length > 0) && <div className="max-h-[30dvh] shrink-0 space-y-2 overflow-y-auto border-b border-slate-200 bg-white px-3 py-2 sm:px-4">
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"><div className="flex items-start justify-between gap-3"><p>{error}</p><button type="button" onClick={() => { setError(""); setErrorDetails([]); }} aria-label="Dismiss error" className="shrink-0 rounded p-0.5 hover:bg-rose-100"><X size={15} /></button></div>{errorDetails.length > 0 && <ul data-testid="save-errors" className="mt-1.5 list-disc space-y-0.5 pl-5">{errorDetails.map((detail) => <li key={detail}>{detail}</li>)}</ul>}</div>}
      {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"><p>{notice}</p><button type="button" onClick={() => setNotice("")} aria-label="Dismiss message" className="shrink-0 rounded p-0.5 hover:bg-emerald-100"><X size={15} /></button></div>}
      {contentFlags.length > 0 && <div data-testid="content-review-status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm text-amber-950"><p className="font-bold">Content review required</p><p>{contentFlags.length} {contentFlags.length === 1 ? "field needs" : "fields need"} verification</p><button type="button" onClick={() => { setReviewListOpen(true); setLeftOpen(true); setMobileTab("components"); window.setTimeout(() => document.getElementById("content-review")?.scrollIntoView({ block: "nearest" }), 50); }} className="font-semibold text-amber-900 underline underline-offset-2">Show details</button></div>}
    </div>}

    {/* ---------- three panels ---------- */}
    <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[auto_minmax(0,1fr)] xl:grid-cols-[auto_minmax(0,1fr)_22rem] 2xl:grid-cols-[auto_minmax(0,1fr)_26rem]">
      <aside aria-label="Components" className={`min-h-0 flex-col border-slate-200 bg-white md:w-72 md:border-r xl:w-80 ${mobileTab === "components" ? "flex" : "hidden"} ${leftOpen ? "md:flex" : "md:hidden"}`}>{componentPanel}</aside>

      <section ref={stageRef} aria-label="Live preview" className={`min-h-0 min-w-0 flex-col bg-slate-100 ${mobileTab === "preview" ? "flex" : "hidden"} md:flex`}>
        <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-slate-200 bg-white px-2 py-2 sm:px-3">
          <button type="button" onClick={() => setLeftOpen((open) => !open)} aria-label={leftOpen ? "Hide components panel" : "Show components panel"} aria-pressed={leftOpen} className={`hidden md:grid ${iconButton}`}>{leftOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}</button>
          <div className="flex shrink-0 rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Preview view">
            {([["editor", "Editor view"], ["public", "Public view"]] as const).map(([mode, label]) => <button key={mode} type="button" aria-pressed={viewMode === mode} onClick={() => setViewMode(mode)} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${viewMode === mode ? "bg-white text-emerald-800 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>{label}</button>)}
          </div>
          <div className="flex shrink-0 rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Preview size">{([['desktop', Monitor], ['tablet', Tablet], ['mobile', Smartphone]] as const).map(([mode, Icon]) => <button key={mode} type="button" aria-label={`${mode} preview`} aria-pressed={previewMode === mode} onClick={() => setPreviewMode(mode)} className={`rounded-md p-1.5 ${previewMode === mode ? "bg-white text-emerald-800 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}><Icon size={15} /></button>)}</div>
          <div className="flex shrink-0 items-center rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Zoom">
            <button type="button" onClick={() => zoomBy(-1)} aria-label="Zoom out" className="rounded-md p-1.5 text-slate-500 hover:text-slate-800"><ZoomOut size={15} /></button>
            <span className="w-11 text-center text-xs font-semibold tabular-nums text-slate-600" aria-live="polite">{Math.round(effectiveZoom * 100)}%</span>
            <button type="button" onClick={() => zoomBy(1)} aria-label="Zoom in" className="rounded-md p-1.5 text-slate-500 hover:text-slate-800"><ZoomIn size={15} /></button>
            <button type="button" onClick={() => setZoom("fit")} aria-pressed={zoom === "fit"} className={`rounded-md px-2 py-1 text-xs font-semibold ${zoom === "fit" ? "bg-white text-emerald-800 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>Fit</button>
          </div>
          <button type="button" onClick={toggleFullscreen} aria-label={isFullscreen ? "Exit full screen" : "Full screen preview"} title={isFullscreen ? "Exit full screen" : "Full screen"} className={iconButton}><Maximize2 size={15} /></button>
          <span className="ml-auto hidden shrink-0 text-xs font-medium text-slate-500 2xl:inline" aria-hidden>{counts.total} Total · {counts.visible} Visible · {counts.hidden} Hidden</span>
        </div>
        <div ref={canvasRef} data-builder-canvas onClickCapture={(event) => { if (event.target instanceof Element && event.target.closest("a[href]")) event.preventDefault(); }} className="relative min-h-0 flex-1 overflow-auto overscroll-contain p-3 sm:p-4">
          <PreviewDocument preview={preview} sections={sections} clearDefaults={clearDefaults} mode={viewMode} selectedId={selectedId} onSelect={selectFromPreview} width={DEVICE_WIDTHS[previewMode]} zoom={effectiveZoom} />
        </div>
      </section>

      {drawerOpen && <div className="fixed inset-0 z-40 hidden bg-slate-950/30 md:block xl:hidden" onClick={() => setDrawerOpen(false)} aria-hidden />}
      <aside aria-label="Component settings" className={`min-h-0 flex-col border-slate-200 bg-white ${mobileTab === "edit" ? "flex" : "hidden"} ${drawerOpen ? "md:fixed md:inset-y-0 md:right-0 md:z-50 md:flex md:w-[min(26rem,100%)] md:border-l md:shadow-2xl" : "md:hidden"} xl:static xl:z-auto xl:flex xl:w-auto xl:border-l xl:shadow-none`}>
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-2 xl:hidden"><p className="text-sm font-semibold text-slate-700">Edit component</p><button type="button" onClick={() => { setDrawerOpen(false); setMobileTab("preview"); }} aria-label="Close settings" className={iconButton}><X size={16} /></button></div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {selectedId === DETAILS_ID ? <DetailsPanel form={form} patchForm={patchForm} mediaFolder={mediaFolder} universityId={university.id} savedSlug={publicSlug} published={isPublic || university.published} />
            : selectedId === SEO_ID ? <SeoPanel seo={seo} patchSeo={patchSeo} fallbackTitle={form.name} fallbackDescription={form.description} publicPath={`${siteOrigin()}${rootPath(form.slug || "…")}`} />
            : selectedSection
            ? <>
              <UniversitySectionSettings section={selectedSection} onChange={updateSection} mediaFolder={mediaFolder} templates={templates} warnings={flagsBySection[selectedSection.id]} verification={verificationTarget} onSaveTemplate={startTemplate} onDuplicate={onDuplicateSelected} onRemove={onRemoveSelected} />
              <p className="px-4 py-3 text-xs text-slate-400">Component {selectedIndex + 1} of {sections.length}</p>
            </>
            : <div className="p-8 text-center text-sm text-slate-500">Select a component in the list or in the preview to edit it.</div>}
        </div>
      </aside>
    </div>

    {/* ---------- mobile tabs ---------- */}
    <nav aria-label="Builder sections" className="grid shrink-0 grid-cols-3 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
      {([["components", "Components", Layers], ["preview", "Live Preview", Monitor], ["edit", "Edit Component", Settings2]] as const).map(([tab, label, Icon]) => <button key={tab} type="button" aria-pressed={mobileTab === tab} onClick={() => setMobileTab(tab)} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${mobileTab === tab ? "text-emerald-800" : "text-slate-500"}`}><Icon size={18} />{label}</button>)}
    </nav>

    {libraryOpen && <UniversityComponentLibrary hasHero={sections.some((section) => section.type === "hero")} templates={templates} onClose={() => setLibraryOpen(false)} onAdd={(type) => addSection(type)} onAddTemplate={(template) => addSection(template.type, template)} onDeleteTemplate={(template) => void deleteTemplate(template)} />}
    {reviewOpen && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-4" role="dialog" aria-modal="true" aria-labelledby="review-dialog-title">
      <div className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl">
        <h2 id="review-dialog-title" className="font-bold">Review before publishing</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">{(serverFlags ?? contentFlags).length ? `${(serverFlags ?? contentFlags).length} ${(serverFlags ?? contentFlags).length === 1 ? "field needs" : "fields need"} verification:` : `This page started from the standard university page. Confirm its content is accurate for ${form.name || "this university"}.`}</p>
        {(serverFlags ?? contentFlags).length > 0 && <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-950"><ul className="mt-2 max-h-64 space-y-1.5 overflow-auto pr-1">{(serverFlags ?? contentFlags).map((flag, index) => <li key={`${flag.sectionId}-${flag.field}-${index}`}><span className="font-semibold">{flag.sectionLabel}</span> · {flag.detail}: <q className="italic">{flag.excerpt}</q></li>)}</ul></div>}
        <label className="mt-4 flex items-start gap-2 text-sm"><input type="checkbox" checked={reviewConfirmed} onChange={(event) => setReviewConfirmed(event.target.checked)} className="mt-1 accent-emerald-700" /><span>I have reviewed all inherited and flagged content and confirm it is accurate for {form.name || "this university"}.</span></label>
        <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setReviewOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700">Cancel</button><button type="button" disabled={!reviewConfirmed || saving} onClick={() => void confirmPublish()} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Confirm and publish</button></div>
      </div>
    </div>}
    {templateSource && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-4" role="dialog" aria-modal="true" aria-labelledby="template-dialog-title">
      <form onSubmit={(event) => void saveTemplate(event)} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3"><div><h2 id="template-dialog-title" className="font-bold">Save as approved template</h2><p className="mt-1 text-xs leading-5 text-slate-500">Other university pages can start from a copy of “{templateSource.label}”. Existing pages and drafts are never changed.</p></div><button type="button" onClick={() => setTemplateSource(null)} aria-label="Close template dialog" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X size={17} /></button></div>
        <label className="mt-4 block text-sm font-semibold">Template name<input required maxLength={150} value={templateName} onChange={(event) => setTemplateName(event.target.value)} className={`${input} mt-1.5`} /></label>
        <label className="mt-4 flex items-start gap-2 text-sm"><input type="checkbox" checked={templateConfirmed} onChange={(event) => setTemplateConfirmed(event.target.checked)} className="mt-1 accent-emerald-700" /><span>I approve this content for reuse and confirm it contains no facts specific to {university.name} (names, fees, dates, rankings or claims).</span></label>
        {templateError && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-sm text-rose-800">{templateError}</p>}
        <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setTemplateSource(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700">Cancel</button><button type="submit" disabled={!templateConfirmed || !templateName.trim()} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Approve template</button></div>
      </form>
    </div>}
  </div>;
}
