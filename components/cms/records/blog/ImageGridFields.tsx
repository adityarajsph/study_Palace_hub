"use client";

/**
 * Settings of the Image Grid component (right panel): arrangement, spacing, aspect ratio, corner radius, object-fit,
 * and one editable slot per image (Media Library picker, alt text, decorative switch, caption, order, remove).
 * Each slot is independent. The first button of a slot is its picker, which the preview opens for empty slots.
 */
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import MediaPicker from "@/components/cms/records/MediaPicker";
import OptionalImage from "@/components/ui/OptionalImage";
import { AltText } from "@/components/cms/records/blog/AltText";
import { ASPECT_RATIOS, GRID_ARRANGEMENTS, gridConfig, type GridImage } from "@/components/blog-details/ArticleImageGrid";

const input = "mt-1.5 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";
const small = "grid size-7 place-items-center rounded-md border border-slate-200 bg-white text-slate-600 hover:border-emerald-400 disabled:opacity-40";
const MAX_SLOTS = 24;
const EMPTY: GridImage = { image: "", alt: "", caption: "", decorative: false };

export default function ImageGridFields({ content, onContent, errors, errorBase }: { content: Record<string, unknown>; onContent: (key: string, value: unknown) => void; errors: Record<string, string>; errorBase: string }) {
  const cfg = gridConfig(content, typeof content.layout === "string" ? content.layout : undefined);
  const images: GridImage[] = (Array.isArray(content.images) ? content.images as Array<Record<string, unknown>> : []).map((item) => ({
    image: String(item?.image ?? ""), alt: String(item?.alt ?? ""), caption: String(item?.caption ?? ""), decorative: item?.decorative === true,
  }));
  const set = (next: GridImage[]) => onContent("images", next);
  const patch = (index: number, change: Partial<GridImage>) => set(images.map((entry, i) => i === index ? { ...entry, ...change } : entry));
  const move = (index: number, delta: number) => { const target = index + delta; if (target < 0 || target >= images.length) return; const next = [...images]; [next[index], next[target]] = [next[target], next[index]]; set(next); };
  const slotCount = GRID_ARRANGEMENTS.find((item) => item.value === cfg.arrangement)?.slots ?? 2;

  return <div className="space-y-5" data-image-grid-fields>
    <label className="block text-xs font-semibold text-slate-700">Image arrangement
      <select aria-label="Image arrangement" value={cfg.arrangement} onChange={(event) => onContent("arrangement", event.target.value)} className={input}>
        {GRID_ARRANGEMENTS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
    </label>
    <div className="grid grid-cols-2 gap-3">
      <label className="block text-xs font-semibold text-slate-700">Image spacing · {cfg.gap}px
        <input aria-label="Image spacing" type="range" min={0} max={48} step={2} value={cfg.gap} onChange={(event) => onContent("gap", Number(event.target.value))} className="mt-2 w-full accent-emerald-700" />
      </label>
      <label className="block text-xs font-semibold text-slate-700">Corner radius · {cfg.radius}px
        <input aria-label="Corner radius" type="range" min={0} max={32} step={2} value={cfg.radius} onChange={(event) => onContent("radius", Number(event.target.value))} className="mt-2 w-full accent-emerald-700" />
      </label>
    </div>
    <div className="grid grid-cols-2 gap-3">
      <label className="block text-xs font-semibold text-slate-700">Aspect ratio
        <select aria-label="Aspect ratio" value={cfg.aspect} onChange={(event) => onContent("aspect", event.target.value)} className={input}>
          {ASPECT_RATIOS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <label className="block text-xs font-semibold text-slate-700">Image fit
        <select aria-label="Image fit" value={cfg.fit} onChange={(event) => onContent("fit", event.target.value)} className={input}>
          <option value="cover">Cover (fills the box, cropped)</option>
          <option value="contain">Contain (whole image, no crop)</option>
        </select>
      </label>
    </div>
    {errors[`${errorBase}.content.images`] && <p role="alert" className="text-[11px] text-rose-700">{errors[`${errorBase}.content.images`]}</p>}

    <div className="space-y-3">
      <div className="flex items-center justify-between"><p className="text-xs font-bold text-slate-800">Images</p><span className="text-[11px] text-slate-500">{images.length} saved · {slotCount} slots in this arrangement</span></div>
      {images.map((item, index) => <div key={index} data-grid-slot={index} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
        <div className="flex items-center gap-3">
          <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-slate-200">{item.image && <OptionalImage src={item.image} alt="" fill className="object-cover" sizes="56px" />}</div>
          <p className="min-w-0 flex-1 text-xs font-bold text-slate-800">Image {index + 1}{!item.image && <span className="ml-2 font-normal text-amber-700">empty</span>}</p>
        </div>
        <MediaPicker label={`Image ${index + 1}`} value={item.image} onChange={(image) => patch(index, { image })} folder="/blog/articles/" usage="article" />
        {errors[`${errorBase}.content.images.${index}.image`] && <p role="alert" className="text-[11px] text-rose-700">{errors[`${errorBase}.content.images.${index}.image`]}</p>}
        <AltText label={`Image ${index + 1} alternative text`} alt={item.alt} decorative={item.decorative === true} hasImage={Boolean(item.image)} onAlt={(alt) => patch(index, { alt })} onDecorative={(decorative) => patch(index, { decorative })} />
        <label className="block text-xs font-semibold text-slate-700">Caption
          <input aria-label={`Image ${index + 1} caption`} value={item.caption} maxLength={500} onChange={(event) => patch(index, { caption: event.target.value })} className={input} />
        </label>
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button type="button" aria-label={`Move image ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)} className={small}><ArrowUp size={13} /></button>
          <button type="button" aria-label={`Move image ${index + 1} down`} disabled={index === images.length - 1} onClick={() => move(index, 1)} className={small}><ArrowDown size={13} /></button>
          <button type="button" onClick={() => patch(index, EMPTY)} disabled={!item.image} className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 disabled:opacity-40"><X size={12} />Remove image</button>
          <button type="button" onClick={() => set(images.filter((_, i) => i !== index))} className="ml-auto inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-700"><Trash2 size={12} />Delete slot</button>
        </div>
      </div>)}
      <button type="button" disabled={images.length >= MAX_SLOTS} onClick={() => set([...images, { ...EMPTY }])} className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-emerald-300 py-2 text-xs font-semibold text-emerald-800 disabled:opacity-40"><Plus size={14} />Add image</button>
      <p className="text-[11px] leading-4 text-slate-500">Images are uploaded or chosen in the Media Library and optimised automatically. Empty slots show a “Choose image” box in the preview and are not published.</p>
    </div>
  </div>;
}
