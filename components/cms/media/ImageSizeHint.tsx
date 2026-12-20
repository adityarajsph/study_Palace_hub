"use client";

/**
 * Image size guidance shown under every CMS image picker (MediaPicker). Before upload: the recommended pixel size of
 * the destination field. After an image is chosen: its real stored pixel size (read by the browser from the image
 * itself, so it is correct for uploads, Media Library picks and pasted URLs) and how it compares. Informational only.
 */
import { useEffect, useState } from "react";
import { aspectLabel, compareImageSize, storedGuide, type ImageSizeGuide } from "@/lib/cms/image-guidance";

type Measured = { src: string; width: number; height: number } | { src: string; failed: true };
const px = (width: number, height?: number) => (height ? `${width} × ${height} px` : `${width} px wide (any height)`);
const isSvg = (src: string) => /\.svg(?:$|[?#])/i.test(src) || src.startsWith("data:image/svg");

const VERDICT = {
  match: { tone: "text-emerald-800", text: "Matches the recommended size." },
  larger: { tone: "text-emerald-800", text: "Same shape, larger than needed — this will display correctly." },
  smaller: { tone: "text-amber-800", text: "Smaller than recommended — it may look blurry on large or high-resolution screens." },
  shape: { tone: "text-amber-800", text: "Different shape from the recommended size — parts may be cut off or empty space may show." },
} as const;

export default function ImageSizeHint({ src, recommended }: { src: string; recommended?: ImageSizeGuide }) {
  const [measured, setMeasured] = useState<Measured | null>(null);
  useEffect(() => {
    if (!src || isSvg(src)) return;
    let active = true;
    const image = new window.Image();
    image.onload = () => { if (active) setMeasured(image.naturalWidth && image.naturalHeight ? { src, width: image.naturalWidth, height: image.naturalHeight } : { src, failed: true }); };
    image.onerror = () => { if (active) setMeasured({ src, failed: true }); };
    image.src = src;
    return () => { active = false; };
  }, [src]);
  // Only a measurement of the current src is shown, so a replaced image never shows the previous image's size.
  const current = measured && measured.src === src ? measured : null;
  // A field whose recommendation exceeds the optimiser's cap stores less than recommended: compare with what is kept.
  const stored = recommended ? storedGuide(recommended) : undefined;
  const capped = Boolean(recommended && stored !== recommended);

  return <div data-image-size-hint className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
    {recommended
      ? <p><span className="font-semibold text-slate-700">Recommended size: {px(recommended.width, recommended.height)}</span>{recommended.height ? <span className="text-slate-500"> · shape {aspectLabel(recommended.width, recommended.height)}</span> : null}</p>
      : <p className="text-slate-500">Recommended size: not confirmed for this field yet.</p>}
    {capped && recommended && stored && <p data-stored-cap className="mt-0.5">Uploads are stored at up to {recommended.storedMax} px on the longest side, so the recommendation is for high-density screens. A larger upload is reduced to {px(stored.width, stored.height)} automatically.</p>}
    {src && (isSvg(src)
      ? <p className="mt-0.5">Current image: vector (SVG) — sharp at any size.</p>
      : !current ? <p className="mt-0.5 text-slate-500">Current image: checking size…</p>
      : "failed" in current ? <p className="mt-0.5 text-amber-800">Current image: size could not be detected. Please check that the image opens correctly.</p>
      : <p className="mt-0.5">Current image: <span className="font-semibold text-slate-700">{px(current.width, current.height)}</span>
          {stored && <span className={`block ${VERDICT[compareImageSize(current, stored)].tone}`}>{capped && compareImageSize(current, stored) === "match" ? "Matches the largest size this field stores." : VERDICT[compareImageSize(current, stored)].text}</span>}</p>)}
  </div>;
}
