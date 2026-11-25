"use client";

/**
 * Publication date picker for Blog articles. Stores an ISO date (YYYY-MM-DD). An empty value means automatic: the
 * date of publication is recorded when the article is published. Original text dates are shown and can be replaced
 * by a picked date. Invalid stored values are reported, never silently rewritten.
 */
import { formatPublicDate, isIsoDate, isValidPublicationDate } from "@/lib/cms/blogs/dates";

const field = "mt-1.5 w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";

export default function PublishDateField({ value, onChange, error }: { value: string; onChange: (value: string) => void; error?: string }) {
  const valid = isValidPublicationDate(value);
  const isIso = isIsoDate(value);
  const shown = formatPublicDate(value);
  return <div className="block min-w-0 text-xs font-semibold text-slate-700" data-publish-date>
    <label className="block">Publication date
      <input aria-label="Publication date" type="date" value={isIso ? value : ""} onChange={(event) => onChange(event.target.value)} className={`${field} ${!valid || error ? "border-rose-400" : "border-slate-200"}`} />
    </label>
    {error && <p role="alert" className="mt-1.5 text-[11px] font-normal text-rose-700">{error}</p>}
    {value === "" && <p className="mt-1.5 text-[11px] font-normal text-slate-500">Leave empty to use the date of publication (recorded when the article is published).</p>}
    {value !== "" && isIso && <p className="mt-1.5 text-[11px] font-normal text-slate-500">Shown on the article as “{shown}”.</p>}
    {value !== "" && !isIso && valid && <p className="mt-1.5 text-[11px] font-normal text-amber-800">Stored as text: “{value}”. Pick a date above to store it in the standard format.</p>}
    {value !== "" && !valid && <p role="alert" className="mt-1.5 text-[11px] font-normal text-rose-700">The stored value “{value}” is not a valid date, so it is not shown publicly. Pick a date or clear the field before saving.</p>}
    {value !== "" && <button type="button" onClick={() => onChange("")} className="mt-1.5 text-[11px] font-semibold text-emerald-800 underline">Clear (use the date of publication)</button>}
  </div>;
}
