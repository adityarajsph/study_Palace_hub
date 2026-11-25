"use client";

/** Alternative text for one image, a "decorative image" switch (empty alt is then correct) and a warning when
 *  meaningful alt text is missing. Shared by the single-image fields and the image grid. */
export function AltText({ alt, decorative, hasImage, onAlt, onDecorative, label = "Alternative text" }: { alt: string; decorative: boolean; hasImage: boolean; onAlt: (value: string) => void; onDecorative: (value: boolean) => void; label?: string }) {
  return <div className="space-y-2">
    <label className="block min-w-0 text-xs font-semibold text-slate-700">{label}
      <input aria-label={label} value={alt} onChange={(event) => onAlt(event.target.value)} placeholder={decorative ? "Not needed: decorative image" : "Describe what the image shows"} className="mt-1.5 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" />
    </label>
    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" aria-label={`${label}: decorative image`} checked={decorative} onChange={(event) => onDecorative(event.target.checked)} className="size-4 accent-emerald-700" />Decorative image (no alt text needed)</label>
    {hasImage && !decorative && !alt.trim() && <p role="status" className="rounded-md bg-amber-50 px-2.5 py-1.5 text-[11px] leading-4 text-amber-900">Add meaningful alt text for screen readers and search, or mark the image as decorative.</p>}
  </div>;
}
