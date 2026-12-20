"use client";

/**
 * Schema-driven editor for Event components and panels (right-hand settings). Renders the FieldSpec list from
 * lib/cms/events/fields.ts. Repeatable items (speakers, agenda, FAQ, …) can be added, removed and reordered. The image
 * grid and the YouTube component reuse the existing Blog field editors, which write the same content keys.
 */
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import MediaPicker from "@/components/cms/records/MediaPicker";
import ImageGridFields from "@/components/cms/records/blog/ImageGridFields";
import YouTubeVideoFields from "@/components/cms/records/blog/YouTubeVideoFields";
import { isoToLocal, localToIso } from "@/lib/cms/events/dates";
import type { FieldSpec } from "@/lib/cms/events/fields";
import { useId } from "react";

export const input = "mt-1.5 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";
const small = "grid size-7 place-items-center rounded-md border border-slate-200 bg-white text-slate-600 hover:border-emerald-400 disabled:opacity-40";

export type FieldProps = {
  fields: FieldSpec[];
  /** Value of a field (event fields read the record; component fields read the component's content). */
  valueOf: (spec: FieldSpec) => unknown;
  setValue: (spec: FieldSpec, value: unknown) => void;
  /** Component content (needed by the grid and video editors, which write several keys). */
  content?: Record<string, unknown>;
  onContent?: (key: string, value: unknown) => void;
  timezone: string;
  errors: Record<string, string>;
  errorBase: string;
};

export default function EventFieldEditor(props: FieldProps) {
  return <div className="space-y-4">{props.fields.map((spec) => <Field key={spec.key} spec={spec} {...props} />)}</div>;
}

function Field({ spec, ...props }: { spec: FieldSpec } & FieldProps) {
  const errorId = useId();
  const value = props.valueOf(spec);
  const fieldPath = `${props.errorBase ? `${props.errorBase}.` : ""}${spec.key}`;
  const error = props.errors[fieldPath];
  const invalidClass = error ? "!border-rose-500 focus:!border-rose-600" : "";
  const label = <span className="text-xs font-semibold text-slate-700">{spec.label}</span>;
  const hint = spec.hint && <span className="mt-1 block text-[11px] leading-4 text-slate-500">{spec.hint}</span>;
  const errorText = error && <span id={errorId} role="alert" className="mt-1 block text-[11px] text-rose-700">{error}</span>;

  switch (spec.kind) {
    case "text":
    case "url":
      return <label className="block">{label}<input aria-label={spec.label} data-event-field-path={fieldPath} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} value={String(value ?? "")} placeholder={spec.placeholder} onChange={(event) => props.setValue(spec, event.target.value)} className={`${input} ${invalidClass}`} />{hint}{errorText}</label>;
    case "textarea":
      return <label className="block">{label}<textarea aria-label={spec.label} data-event-field-path={fieldPath} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} rows={3} value={String(value ?? "")} onChange={(event) => props.setValue(spec, event.target.value)} className={`${input} resize-y ${invalidClass}`} />{hint}{errorText}</label>;
    case "number":
      return <label className="block">{label}<input aria-label={spec.label} data-event-field-path={fieldPath} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} type="number" min={spec.min} max={spec.max} value={value === undefined || value === null ? "" : String(value)} onChange={(event) => { const next = event.target.value === "" ? 0 : Number(event.target.value); props.setValue(spec, Number.isFinite(next) ? next : 0); }} className={`${input} ${invalidClass}`} />{hint}{errorText}</label>;
    case "select":
      return <label className="block">{label}<select aria-label={spec.label} data-event-field-path={fieldPath} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} value={String(value ?? "")} onChange={(event) => props.setValue(spec, event.target.value)} className={`${input} ${invalidClass}`}>{(spec.options ?? []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{hint}{errorText}</label>;
    case "toggle":
      return <label className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-xs font-semibold text-slate-700 ${error ? "border-rose-500" : "border-slate-200"}`}><span>{spec.label}{hint}{errorText}</span><input aria-label={spec.label} data-event-field-path={fieldPath} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} type="checkbox" checked={value === true} onChange={(event) => props.setValue(spec, event.target.checked)} className="size-4 accent-emerald-700" /></label>;
    case "media":
      return <div data-event-field-path={fieldPath}>{label}<div className="mt-1.5"><MediaPicker label={spec.label} recommended={spec.size} value={String(value ?? "")} onChange={(url) => props.setValue(spec, url)} folder={spec.folder ?? "/events/"} usage="general" validationError={error} /> </div>{hint}{errorText}</div>;
    case "datetime": {
      // Stored as an absolute timestamp; shown and edited in the event's own timezone.
      const local = typeof value === "string" ? isoToLocal(value, props.timezone) : "";
      return <label className="block">{label}<input aria-label={spec.label} data-event-field-path={fieldPath} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} type="datetime-local" value={local} onChange={(event) => { const iso = event.target.value ? localToIso(event.target.value, props.timezone) : ""; props.setValue(spec, iso ?? ""); }} className={`${input} ${invalidClass}`} />{hint}{errorText}</label>;
    }
    case "list": {
      const list = Array.isArray(value) ? value.map(String) : [];
      return <div><p className="text-xs font-semibold text-slate-700">{spec.label}</p>
        <div className="mt-1.5 space-y-2">{list.map((item, index) => <div key={index} className="flex items-center gap-1.5">
          <input aria-label={`${spec.label} ${index + 1}`} data-event-field-path={`${fieldPath}.${index}`} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} value={item} onChange={(event) => props.setValue(spec, list.map((entry, n) => n === index ? event.target.value : entry))} className={`${input} ${invalidClass}`} />
          <button type="button" aria-label={`Move ${spec.label} ${index + 1} up`} disabled={index === 0} onClick={() => props.setValue(spec, swap(list, index, index - 1))} className={small}><ArrowUp size={13} /></button>
          <button type="button" aria-label={`Move ${spec.label} ${index + 1} down`} disabled={index === list.length - 1} onClick={() => props.setValue(spec, swap(list, index, index + 1))} className={small}><ArrowDown size={13} /></button>
          <button type="button" aria-label={`Remove ${spec.label} ${index + 1}`} onClick={() => props.setValue(spec, list.filter((_, n) => n !== index))} className={small}><Trash2 size={13} /></button>
        </div>)}</div>
        <button type="button" onClick={() => props.setValue(spec, [...list, ""])} className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-emerald-300 py-2 text-xs font-semibold text-emerald-800"><Plus size={14} />{spec.addLabel ?? "Add item"}</button>
        {hint}{errorText}</div>;
    }
    case "repeat": {
      const rows = Array.isArray(value) ? value.map((entry) => (entry && typeof entry === "object" ? entry as Record<string, unknown> : {})) : [];
      const itemFields = spec.item ?? [];
      const setRows = (next: Record<string, unknown>[]) => props.setValue(spec, next);
      return <div><p className="text-xs font-semibold text-slate-700">{spec.label}</p>
        <div className="mt-1.5 space-y-3">{rows.map((row, index) => <div key={index} data-repeat-item={index} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <div className="flex items-center justify-between"><p className="text-xs font-bold text-slate-800">{spec.label.replace(/s$/, "")} {index + 1}</p>
            <div className="flex items-center gap-1">
              <button type="button" aria-label={`Move ${spec.label} ${index + 1} up`} disabled={index === 0} onClick={() => setRows(swap(rows, index, index - 1))} className={small}><ArrowUp size={13} /></button>
              <button type="button" aria-label={`Move ${spec.label} ${index + 1} down`} disabled={index === rows.length - 1} onClick={() => setRows(swap(rows, index, index + 1))} className={small}><ArrowDown size={13} /></button>
              <button type="button" aria-label={`Remove ${spec.label} ${index + 1}`} onClick={() => setRows(rows.filter((_, n) => n !== index))} className="ml-1 inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-700"><Trash2 size={12} />Remove</button>
            </div></div>
          <EventFieldEditor fields={itemFields} timezone={props.timezone} errors={props.errors} errorBase={`${props.errorBase}.${spec.key}.${index}`}
            valueOf={(item) => row[item.key]} setValue={(item, next) => setRows(rows.map((entry, n) => n === index ? { ...entry, [item.key]: next } : entry))} />
        </div>)}</div>
        <button type="button" onClick={() => setRows([...rows, Object.fromEntries(itemFields.map((item) => [item.key, item.kind === "toggle" ? false : item.kind === "number" ? 0 : ""]))])} className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-emerald-300 py-2 text-xs font-semibold text-emerald-800"><Plus size={14} />{spec.addLabel ?? "Add item"}</button>
        {hint}{errorText}</div>;
    }
    case "imageGrid":
      return props.content && props.onContent ? <ImageGridFields content={props.content} onContent={props.onContent} errors={props.errors} errorBase={props.errorBase} /> : null;
    case "videos":
      return props.content && props.onContent ? <YouTubeVideoFields content={props.content} onContent={props.onContent} errors={props.errors} errorBase={props.errorBase} /> : null;
    default:
      return null;
  }
}

function swap<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
