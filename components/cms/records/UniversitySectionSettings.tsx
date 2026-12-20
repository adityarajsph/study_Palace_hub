"use client";

/**
 * Right-hand settings panel of the University Page Builder: every editable field of ONE selected
 * component, grouped into Content, Media and Settings. Only controls that change the rendered
 * component are shown (labels match the fields the public components actually read).
 */
import { memo, type ReactNode } from "react";
import { BookmarkPlus, ChevronDown, Copy, Eye, EyeOff, Trash2 } from "lucide-react";
import MediaPicker from "@/components/cms/records/MediaPicker";
import { getSectionOption } from "@/components/cms/sectionOptions";
import { UNIVERSITY_SECTION_IMAGES, getUniversityPageFields, type FieldSpec } from "@/components/cms/sectionFieldSchemas";
import { isEmptySectionData } from "@/lib/cms/section-content";
import { canonicalItem, isVerifiedFor, verificationOf, type ItemVerification } from "@/lib/cms/university-verification-core";
import { itemSampleClaims } from "@/lib/cms/university-verification";
import type { Section } from "@/types/types";
import { size, VIDEO_THUMBNAIL_MAX_EDGE } from "@/lib/cms/image-guidance";

/** An approved reusable component saved in cms_component_templates. */
export type ComponentTemplate = { id: string; name: string; type: string; label: string; data: Record<string, unknown> };

export const settingsInput = "w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";
const smallButton = "rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40";
const addButton = "w-full rounded-lg border border-dashed border-emerald-300 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50";

/** Accessibility labels and controls duplicated elsewhere in the editor (hero block, hero button). */
const HIDDEN_UNIVERSITY_FIELDS = new Set(["sectionLabel", "ratingLabel", "languagesLabel", "currencyLabel", "consultationLabel", "consultationHref"]);
const HERO_BLOCK_FIELDS = new Set(["languages", "currency"]);
export const ITEM_TYPES = new Set(["accreditation", "fmge-classes", "eligibility", "mbbs-duration", "admission-process", "why-choose-us", "documents", "benefits", "faculty", "hostel-facilities", "events"]);
/** Components whose cards render only a title. */
const TITLE_ONLY_ITEMS = new Set(["fmge-classes", "documents"]);

export function universityFields(type: string): FieldSpec[] {
  return getUniversityPageFields(type)
    .filter((field) => !HIDDEN_UNIVERSITY_FIELDS.has(field.key) && !(type === "hero" && HERO_BLOCK_FIELDS.has(field.key)));
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-xs font-semibold text-slate-600">{label}<div className="mt-1.5 font-normal">{children}</div></label>;
}

function Group({ title, children, defaultOpen = true }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  return <details open={defaultOpen} className="group/settings border-b border-slate-200 last:border-b-0">
    <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[11px] font-bold uppercase tracking-[.14em] text-slate-500 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600 [&::-webkit-details-marker]:hidden">
      {title}<ChevronDown size={15} className="transition group-open/settings:rotate-180" />
    </summary>
    <div className="space-y-4 px-4 pb-5">{children}</div>
  </details>;
}

/** Row toolbar for list entries (move / remove). */
function RowTools({ index, count, onMove, onRemove, removeLabel = "Remove" }: { index: number; count: number; onMove: (from: number, to: number) => void; onRemove: () => void; removeLabel?: string }) {
  return <div className="flex justify-end gap-1">
    <button type="button" disabled={index === 0} onClick={() => onMove(index, index - 1)} className={smallButton}>Move up</button>
    <button type="button" disabled={index === count - 1} onClick={() => onMove(index, index + 1)} className={smallButton}>Move down</button>
    <button type="button" onClick={onRemove} className={`${smallButton} text-rose-600 hover:bg-rose-50`}>{removeLabel}</button>
  </div>;
}

const moved = <T,>(rows: T[], from: number, to: number) => { const next = [...rows]; [next[from], next[to]] = [next[to], next[from]]; return next; };

/**
 * "Reviewed and verified for this university" for an item that carries an inherited sample claim (or already has a
 * mark). The checkbox only records a request: the server grants or revokes the mark on save, and only for the exact
 * text shown here. Editing the text clears the checkbox (the mark no longer matches).
 */
function VerificationToggle({ item, universityId, universityName, onChange }: { item: Record<string, unknown>; universityId: string; universityName: string; onChange: (mark: ItemVerification | undefined) => void }) {
  const mark = verificationOf(item);
  const valid = isVerifiedFor(item, universityId);
  if (itemSampleClaims(item, universityName).length === 0 && !mark) return null;
  const checked = mark?.intent ? mark.intent === "grant" : valid;
  const toggle = (next: boolean) => {
    if (next) {
      if (!valid) onChange({ universityId, snapshot: canonicalItem(item), intent: "grant" });
    } else if (valid) {
      onChange({ universityId, snapshot: mark?.snapshot ?? canonicalItem(item), intent: "revoke" });
    } else {
      onChange(undefined);
    }
  };
  return <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs font-medium text-amber-950">
    <input type="checkbox" checked={checked} onChange={(event) => toggle(event.target.checked)} className="mt-0.5 accent-emerald-700" />
    <span>Reviewed and verified for this university{mark?.intent ? <span className="ml-1 font-normal text-amber-800">(saved on Save)</span> : null}</span>
  </label>;
}

type Props = {
  section: Section;
  onChange: (next: Section) => void;
  mediaFolder: string;
  templates: ComponentTemplate[];
  warnings?: string[];
  onSaveTemplate?: (section: Section) => void;
  onDuplicate?: () => void;
  onRemove?: () => void;
  /** Set only on inherited pages: the page's university, whose sample claims can be verified. */
  verification?: { universityId: string; universityName: string } | null;
};

function UniversitySectionSettings({ section, onChange, mediaFolder, templates, warnings = [], onSaveTemplate, onDuplicate, onRemove, verification = null }: Props) {
  const option = getSectionOption(section.type);
  const detailedFields = universityFields(section.type);
  const fields = option?.fields ?? {};
  const typeTemplates = templates.filter((template) => template.type === section.type);
  const canStartFromTemplate = typeTemplates.length > 0 && isEmptySectionData(section.data);
  const imageSlot = UNIVERSITY_SECTION_IMAGES[section.type];
  // FMGE Classes and Benefits show their image as a video poster: the video-thumbnail profile, not the shared thumbnail.
  const videoPoster = section.type === "fmge-classes" || section.type === "benefits";
  const patch = (value: Partial<Section>) => onChange({ ...section, ...value });
  const patchData = (value: Record<string, unknown>) => onChange({ ...section, data: { ...section.data, ...value } });
  const rows = <T,>(key: string) => (Array.isArray(section.data[key]) ? section.data[key] : []) as T[];
  const patchRow = (key: string, rowIndex: number, value: Record<string, unknown>) => patchData({ [key]: rows<Record<string, unknown>>(key).map((row, current) => current === rowIndex ? { ...row, ...value } : row) });
  const removeRow = (key: string, rowIndex: number) => patchData({ [key]: rows(key).filter((_, current) => current !== rowIndex) });
  const moveRow = (key: string) => (from: number, to: number) => patchData({ [key]: moved(rows(key), from, to) });

  const hasMedia = Boolean(imageSlot) || section.type === "hero" || section.type === "image-gallery";

  const content: ReactNode[] = [];
  if (section.type === "free-counselling") content.push(<p key="counselling" className="text-xs leading-5 text-slate-500">Shows the site’s standard counselling form. It has no page-specific settings.</p>);
  for (const field of detailedFields) content.push(<Field key={field.key} label={field.label}>
    {field.kind === "textarea" ? <textarea rows={3} value={String(section.data[field.key] ?? "")} onChange={(event) => patchData({ [field.key]: event.target.value })} className={`${settingsInput} resize-y`} />
      : field.kind === "list" ? <textarea rows={4} value={Array.isArray(section.data[field.key]) ? (section.data[field.key] as string[]).join("\n") : ""} onChange={(event) => patchData({ [field.key]: event.target.value.split("\n") })} className={`${settingsInput} resize-y`} placeholder="One item per line" />
      : <input value={String(section.data[field.key] ?? "")} onChange={(event) => patchData({ [field.key]: event.target.value })} className={settingsInput} />}
  </Field>);
  if (detailedFields.length === 0 && fields.heading) content.push(<Field key="heading" label="Heading"><input aria-label={`${section.label} heading`} value={String(section.data.heading ?? "")} onChange={(event) => patchData({ heading: event.target.value })} placeholder="Enter a heading" className={settingsInput} /></Field>);
  if (detailedFields.length === 0 && fields.body) content.push(<Field key="body" label={fields.bodyList ? "Copy (one paragraph per line)" : "Body copy"}><textarea aria-label={`${section.label} body`} rows={4} value={String(section.data.body ?? "")} onChange={(event) => patchData({ body: event.target.value })} placeholder="Add content for this section" className={`${settingsInput} resize-y`} /></Field>);

  if (section.type === "hero") content.push(<div key="hero" className="space-y-4">
    <Field label="Button text"><input value={String(section.data.buttonText ?? "")} onChange={(event) => patchData({ buttonText: event.target.value })} className={settingsInput} /></Field>
    <Field label="Button link"><input value={String(section.data.buttonUrl ?? "")} onChange={(event) => patchData({ buttonUrl: event.target.value })} className={settingsInput} placeholder="/contact-us" /></Field>
    <Field label="Languages"><input value={String(section.data.languages ?? "")} onChange={(event) => patchData({ languages: event.target.value })} className={settingsInput} /></Field>
    <Field label="Currency"><input value={String(section.data.currency ?? "")} onChange={(event) => patchData({ currency: event.target.value })} className={settingsInput} /></Field>
  </div>);

  if (section.type === "faq") content.push(<div key="faq" className="space-y-3">
    <Field label="Section heading"><input value={String(section.data.heading ?? "")} onChange={(event) => patchData({ heading: event.target.value })} className={settingsInput} placeholder="Frequently asked questions" /></Field>
    {rows<{ question?: string; answer?: string }>("faqs").map((item, faqIndex, list) => <div key={faqIndex} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <RowTools index={faqIndex} count={list.length} onMove={moveRow("faqs")} onRemove={() => removeRow("faqs", faqIndex)} removeLabel="Remove question" />
      <Field label="Question"><input value={item.question ?? ""} onChange={(event) => patchRow("faqs", faqIndex, { question: event.target.value })} className={settingsInput} /></Field>
      <Field label="Answer"><textarea rows={3} value={item.answer ?? ""} onChange={(event) => patchRow("faqs", faqIndex, { answer: event.target.value })} className={`${settingsInput} resize-y`} /></Field>
    </div>)}
    <button type="button" onClick={() => patchData({ faqs: [...rows("faqs"), { question: "", answer: "" }] })} className={addButton}>Add question</button>
  </div>);

  if (section.type === "testimonials") content.push(<div key="testimonials" className="space-y-3">
    {rows<{ name?: string; role?: string; quote?: string; image?: string }>("testimonials").map((item, itemIndex, list) => <div key={itemIndex} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <RowTools index={itemIndex} count={list.length} onMove={moveRow("testimonials")} onRemove={() => removeRow("testimonials", itemIndex)} />
      <Field label="Student name"><input value={item.name ?? ""} onChange={(event) => patchRow("testimonials", itemIndex, { name: event.target.value })} className={settingsInput} /></Field>
      <Field label="Course or role"><input value={item.role ?? ""} onChange={(event) => patchRow("testimonials", itemIndex, { role: event.target.value })} className={settingsInput} /></Field>
      <Field label="Testimonial"><textarea rows={3} value={item.quote ?? ""} onChange={(event) => patchRow("testimonials", itemIndex, { quote: event.target.value })} className={`${settingsInput} resize-y`} /></Field>
      <MediaPicker label="Student photo" recommended={size(892, 668)} value={item.image ?? ""} folder={mediaFolder} onChange={(image) => patchRow("testimonials", itemIndex, { image })} />
    </div>)}
    <button type="button" onClick={() => patchData({ testimonials: [...rows("testimonials"), { name: "", role: "", quote: "", image: "" }] })} className={addButton}>Add testimonial</button>
  </div>);

  if (section.type === "image-gallery") content.push(<Field key="gallery-heading" label="Gallery heading"><input value={String(section.data.heading ?? "")} onChange={(event) => patchData({ heading: event.target.value })} className={settingsInput} placeholder="University life" /></Field>);

  if (ITEM_TYPES.has(section.type)) content.push(<div key="items" className="space-y-3">
    <p className="text-xs font-semibold text-slate-600">Component details</p>
    {rows<{ title?: string; description?: string; department?: string; designation?: string; imageUrl?: string; imageAlt?: string; href?: string; icon?: string; date?: string; duration?: string }>("items").map((item, itemIndex, list) => {
      const update = (key: string, value: unknown) => patchRow("items", itemIndex, { [key]: value });
      return <div key={itemIndex} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
        <RowTools index={itemIndex} count={list.length} onMove={moveRow("items")} onRemove={() => removeRow("items", itemIndex)} />
        {verification && <VerificationToggle item={item} universityId={verification.universityId} universityName={verification.universityName} onChange={(mark) => update("verified", mark)} />}
        {section.type === "mbbs-duration" && <Field label="Duration"><input value={item.duration ?? ""} onChange={(event) => update("duration", event.target.value)} placeholder="e.g. 5 YEARS" className={settingsInput} /></Field>}
        <Field label="Title"><input value={item.title ?? ""} onChange={(event) => update("title", event.target.value)} className={settingsInput} /></Field>
        {!TITLE_ONLY_ITEMS.has(section.type) && <Field label="Description"><textarea rows={2} value={item.description ?? ""} onChange={(event) => update("description", event.target.value)} className={`${settingsInput} resize-y`} /></Field>}
        {section.type === "hostel-facilities" && <MediaPicker label="Facility photo" recommended={size(2048, 1280)} value={item.imageUrl ?? ""} folder={mediaFolder} onChange={(imageUrl) => update("imageUrl", imageUrl)} />}
        {section.type === "accreditation" && <>
          <Field label="Symbol"><select value={item.icon ?? "badge-check"} onChange={(event) => update("icon", event.target.value)} className={settingsInput}><option value="inherit">Keep original icon</option><option value="badge-check">Recognition badge</option><option value="building">Institution</option><option value="graduation-cap">Education</option><option value="globe">Global recognition</option><option value="shield-check">Quality assurance</option></select></Field>
          <MediaPicker label="Accreditation logo" recommended={size(88, 88)} value={item.imageUrl ?? ""} folder={mediaFolder} onChange={(imageUrl) => update("imageUrl", imageUrl)} />
          <Field label="Organization link"><input value={item.href ?? ""} onChange={(event) => update("href", event.target.value)} className={settingsInput} /></Field>
        </>}
        {section.type === "faculty" && <>
          <Field label="Department"><input value={item.department ?? ""} onChange={(event) => update("department", event.target.value)} className={settingsInput} /></Field>
          <Field label="Designation"><input value={item.designation ?? ""} onChange={(event) => update("designation", event.target.value)} className={settingsInput} /></Field>
          <MediaPicker label="Faculty photo" recommended={size(80, 80)} value={item.imageUrl ?? ""} folder={mediaFolder} onChange={(imageUrl) => update("imageUrl", imageUrl)} />
          <Field label="Link"><input value={item.href ?? ""} onChange={(event) => update("href", event.target.value)} className={settingsInput} /></Field>
        </>}
        {section.type === "events" && <>
          <Field label="Event date"><input value={item.date ?? ""} onChange={(event) => update("date", event.target.value)} className={settingsInput} /></Field>
          <MediaPicker label="Event image" value={item.imageUrl ?? ""} folder={mediaFolder} onChange={(imageUrl) => update("imageUrl", imageUrl)} />
          <Field label="Event link"><input value={item.href ?? ""} onChange={(event) => update("href", event.target.value)} className={settingsInput} /></Field>
        </>}
      </div>;
    })}
    <button type="button" onClick={() => patchData({ items: [...rows("items"), { title: "", description: "" }] })} className={addButton}>Add detail</button>
  </div>);

  if (section.type === "fees-structure" && (Array.isArray(section.data.feeCards) || !Array.isArray(section.data.feeRows))) {
    type FeeCard = { year: string; tag?: string; rows: Array<{ label: string; value: string }>; total?: string; highlight?: boolean };
    content.push(<div key="fee-cards" className="space-y-3">
      <p className="text-xs font-semibold text-slate-600">Fee tables</p>
      {rows<FeeCard>("feeCards").map((card, cardIndex, list) => {
        const patchCard = (changes: Partial<FeeCard>) => patchRow("feeCards", cardIndex, changes);
        return <div key={cardIndex} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <RowTools index={cardIndex} count={list.length} onMove={moveRow("feeCards")} onRemove={() => removeRow("feeCards", cardIndex)} removeLabel="Remove table" />
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Year"><input value={card.year} onChange={(event) => patchCard({ year: event.target.value })} className={settingsInput} /></Field><Field label="Table label"><input value={card.tag ?? ""} onChange={(event) => patchCard({ tag: event.target.value })} className={settingsInput} /></Field></div>
          {card.rows.map((row, rowIndex) => <div key={rowIndex} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <input aria-label={`${card.year} fee row ${rowIndex + 1} name`} value={row.label} onChange={(event) => patchCard({ rows: card.rows.map((entry, current) => current === rowIndex ? { ...entry, label: event.target.value } : entry) })} placeholder="Fee name" className={settingsInput} />
            <input aria-label={`${card.year} fee row ${rowIndex + 1} amount`} value={row.value} onChange={(event) => patchCard({ rows: card.rows.map((entry, current) => current === rowIndex ? { ...entry, value: event.target.value } : entry) })} placeholder="Amount" className={settingsInput} />
            <button type="button" onClick={() => patchCard({ rows: card.rows.filter((_, current) => current !== rowIndex) })} className={`${smallButton} text-rose-600 hover:bg-rose-50`}>Remove</button>
          </div>)}
          <button type="button" onClick={() => patchCard({ rows: [...card.rows, { label: "", value: "" }] })} className={addButton}>Add fee row</button>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Table total"><input value={card.total ?? ""} onChange={(event) => patchCard({ total: event.target.value })} className={settingsInput} /></Field><label className="flex items-center gap-2 self-end pb-2 text-sm font-medium"><input type="checkbox" checked={Boolean(card.highlight)} onChange={(event) => patchCard({ highlight: event.target.checked })} className="accent-emerald-700" /> Highlight table</label></div>
        </div>;
      })}
      <button type="button" onClick={() => patchData({ feeCards: [...rows("feeCards"), { year: "", tag: "", rows: [], total: "", highlight: false }] })} className={addButton}>Add fee table</button>
    </div>);
  }
  if (section.type === "fees-structure" && !Array.isArray(section.data.feeCards) && Array.isArray(section.data.feeRows)) content.push(<div key="fee-rows" className="space-y-3">
    <p className="text-xs font-semibold text-slate-600">Fee rows</p>
    {rows<{ label?: string; value?: string }>("feeRows").map((item, rowIndex) => <div key={rowIndex} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
      <input aria-label={`Fee row ${rowIndex + 1} name`} value={item.label ?? ""} onChange={(event) => patchRow("feeRows", rowIndex, { label: event.target.value })} placeholder="Fee name" className={settingsInput} />
      <input aria-label={`Fee row ${rowIndex + 1} amount`} value={item.value ?? ""} onChange={(event) => patchRow("feeRows", rowIndex, { value: event.target.value })} placeholder="Amount" className={settingsInput} />
      <button type="button" onClick={() => removeRow("feeRows", rowIndex)} className={`${smallButton} text-rose-600 hover:bg-rose-50`}>Remove</button>
    </div>)}
    <button type="button" onClick={() => patchData({ feeRows: [...rows("feeRows"), { label: "", value: "" }] })} className={addButton}>Add fee row</button>
    <Field label="Currency"><input value={String(section.data.currency ?? "")} onChange={(event) => patchData({ currency: event.target.value })} placeholder="e.g. RUB" className={settingsInput} /></Field>
    <Field label="Estimated total"><input value={String(section.data.feeTotal ?? "")} onChange={(event) => patchData({ feeTotal: event.target.value })} placeholder="e.g. 1,200,000" className={settingsInput} /></Field>
  </div>);

  return <div data-testid="component-settings" data-section-id={section.id}>
    <div className="border-b border-slate-200 px-4 py-4">
      <p className="text-[11px] font-bold uppercase tracking-[.14em] text-emerald-700">{option?.category ?? "Component"}</p>
      <h2 className="mt-0.5 text-base font-bold text-slate-900">{option?.name ?? section.label}</h2>
      {option?.description && <p className="mt-1 text-xs leading-5 text-slate-500">{option.description}</p>}
      {!section.visible && <p className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600"><EyeOff size={13} />Hidden from visitors</p>}
    </div>
    {warnings.length > 0 && <div role="note" className="mx-4 mt-4 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900"><p className="font-semibold">Needs verification</p><ul className="mt-1 list-disc space-y-0.5 pl-4">{warnings.map((detail) => <li key={detail}>{detail}</li>)}</ul></div>}
    {canStartFromTemplate && <div className="mx-4 mt-4"><Field label="Start from approved template"><select aria-label={`Start ${section.label} from template`} value="" onChange={(event) => { const template = typeTemplates.find((item) => item.id === event.target.value); if (template && isEmptySectionData(section.data)) patch({ label: template.label, data: structuredClone(template.data) }); }} className={settingsInput}><option value="">Choose a template…</option>{typeTemplates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select></Field></div>}
    {content.length > 0 && <Group title="Content">{content}</Group>}
    {hasMedia && <Group title="Media">
      {imageSlot && <div><MediaPicker label={imageSlot.label} recommended={videoPoster ? size(1920, 1080, VIDEO_THUMBNAIL_MAX_EDGE) : undefined} usage={videoPoster ? "video-thumbnail" : undefined} value={String(section.data.imageUrl ?? "")} folder={mediaFolder} onChange={(imageUrl) => patchData({ imageUrl })} />{imageSlot.altProp && <div className="mt-3"><Field label="Image description"><input value={String(section.data.imageAlt ?? "")} onChange={(event) => patchData({ imageAlt: event.target.value })} className={settingsInput} /></Field></div>}{!section.data.imageUrl && <p className="mt-1.5 text-xs text-slate-500">No image chosen: the component keeps its original design image.</p>}</div>}
      {section.type === "hero" && <MediaPicker label="Hero background image" recommended={size(2560, 1028)} value={String(section.data.imageUrl ?? "")} folder={mediaFolder} onChange={(imageUrl) => patchData({ imageUrl })} />}
      {section.type === "image-gallery" && <div className="space-y-3">
        {rows<{ url?: string; caption?: string; alt?: string }>("galleryImages").map((item, imageIndex, list) => <div key={`${item.url}-${imageIndex}`} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <RowTools index={imageIndex} count={list.length} onMove={moveRow("galleryImages")} onRemove={() => removeRow("galleryImages", imageIndex)} removeLabel="Remove image" />
          <MediaPicker label={`Gallery image ${imageIndex + 1}`} recommended={size(944, 448)} value={item.url ?? ""} folder={mediaFolder} onChange={(url) => patchRow("galleryImages", imageIndex, { url })} />
          <Field label="Caption"><input value={item.caption ?? ""} onChange={(event) => patchRow("galleryImages", imageIndex, { caption: event.target.value })} className={settingsInput} /></Field>
          <Field label="Image description"><input value={item.alt ?? ""} onChange={(event) => patchRow("galleryImages", imageIndex, { alt: event.target.value })} className={settingsInput} /></Field>
        </div>)}
        <button type="button" onClick={() => patchData({ galleryImages: [...rows("galleryImages"), { url: "", caption: "", alt: "" }] })} className={addButton}>Add image</button>
      </div>}
    </Group>}
    <Group title="Settings">
      <Field label="Component label"><input value={section.label} onChange={(event) => patch({ label: event.target.value })} className={settingsInput} /></Field>
      <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700">
        <span className="inline-flex items-center gap-2">{section.visible ? <Eye size={15} /> : <EyeOff size={15} />}Show on page</span>
        <input type="checkbox" checked={section.visible} onChange={(event) => patch({ visible: event.target.checked })} className="h-4 w-4 accent-emerald-700" />
      </label>
      <div className="flex flex-wrap gap-2">
        {section.type !== "hero" && onDuplicate && <button type="button" onClick={onDuplicate} aria-label={`Duplicate ${section.label}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Copy size={14} />Duplicate</button>}
        {section.type !== "hero" && onSaveTemplate && <button type="button" onClick={() => onSaveTemplate(section)} aria-label={`Save ${section.label} as template`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"><BookmarkPlus size={14} />Save as template</button>}
        {onRemove && <button type="button" onClick={onRemove} aria-label={`Remove ${section.label}`} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"><Trash2 size={14} />Remove</button>}
      </div>
    </Group>
  </div>;
}

/** Re-renders only when this component's data, its warnings or the template list change. */
export default memo(UniversitySectionSettings);
