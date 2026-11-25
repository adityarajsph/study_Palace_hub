/**
 * Image grid component of the Blog article (one renderer for the admin preview and the public article).
 *
 * Sizing (no height depends on a percentage of an auto-sized parent, which collapsed to a strip or a blank box):
 *  - Standard arrangements: each box has its aspect ratio as an inline style (aspect-ratio from the saved ratio).
 *  - Mosaic rows: on large screens the row has the aspect ratio and each box fills it absolutely; on small screens
 *    each box keeps its own aspect ratio. Images fill their box with the chosen object-fit (cover or contain).
 *
 * Public output: only images with a Media Library reference are shown; the layout is recalculated for the number
 * of images available, and an empty grid renders nothing. The admin preview also shows an empty placeholder for
 * each slot (a "Choose image" button that opens the Media Library for that slot).
 */
import type { CSSProperties } from "react";
import { ImagePlus } from "lucide-react";
import OptionalImage from "@/components/ui/OptionalImage";

export type GridImage = { image: string; alt: string; caption: string; decorative?: boolean };
export type GridArrangement = "single" | "two" | "three" | "four" | "grid-2x2" | "grid-3x2" | "mosaic-left" | "mosaic-right" | "mosaic-alternating" | "auto";
export type GridConfig = { arrangement: GridArrangement; gap: number; aspect: string; radius: number; fit: "cover" | "contain" };

/** Arrangements offered in the editor, with the number of slots each one shows in the Page Builder. */
export const GRID_ARRANGEMENTS: Array<{ value: GridArrangement; label: string; slots: number }> = [
  { value: "single", label: "Single full-width image", slots: 1 },
  { value: "two", label: "Two equal columns", slots: 2 },
  { value: "three", label: "Three equal columns", slots: 3 },
  { value: "four", label: "Four equal columns", slots: 4 },
  { value: "grid-2x2", label: "Two-by-two grid", slots: 4 },
  { value: "grid-3x2", label: "Three-by-two grid", slots: 6 },
  { value: "mosaic-left", label: "Mosaic: wide image on the left", slots: 2 },
  { value: "mosaic-right", label: "Mosaic: wide image on the right", slots: 2 },
  { value: "mosaic-alternating", label: "Mosaic: alternating widths", slots: 6 },
  { value: "auto", label: "Responsive automatic grid", slots: 6 },
];
export const ASPECT_RATIOS: Array<{ value: string; label: string; ratio: number }> = [
  { value: "4:3", label: "4:3 (standard)", ratio: 4 / 3 },
  { value: "16:9", label: "16:9 (wide)", ratio: 16 / 9 },
  { value: "1:1", label: "1:1 (square)", ratio: 1 },
  { value: "3:4", label: "3:4 (portrait)", ratio: 3 / 4 },
];
const LEGACY: Record<string, GridArrangement> = { pair: "two", triple: "three", mosaic: "mosaic-alternating", "wide-left": "mosaic-left", "wide-right": "mosaic-right" };
const ARRANGEMENT_VALUES = new Set<string>(GRID_ARRANGEMENTS.map((item) => item.value));

/** Column classes per arrangement (complete class names so the styles are generated). */
const COLUMNS: Record<GridArrangement, string> = {
  single: "grid-cols-1",
  two: "grid-cols-1 sm:grid-cols-2",
  three: "grid-cols-1 md:grid-cols-3",
  four: "grid-cols-2 lg:grid-cols-4",
  "grid-2x2": "grid-cols-2",
  "grid-3x2": "grid-cols-2 md:grid-cols-3",
  "mosaic-left": "grid-cols-1 sm:grid-cols-[2fr_1fr]",
  "mosaic-right": "grid-cols-1 sm:grid-cols-[1fr_2fr]",
  "mosaic-alternating": "grid-cols-1 sm:grid-cols-[2fr_1fr]",
  auto: "grid-cols-[repeat(auto-fill,minmax(200px,1fr))]",
};
const MOSAIC_ODD_ROW = "grid-cols-1 sm:grid-cols-[1fr_2fr]";

const clamp = (value: unknown, min: number, max: number, fallback: number) => typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

/** Saved grid settings with defaults; earlier saved arrangements (pair, triple, mosaic …) keep their meaning. */
export function gridConfig(grid: Record<string, unknown> | undefined, legacyLayout?: string): GridConfig {
  const raw = typeof grid?.arrangement === "string" ? grid.arrangement : "";
  const arrangement = ARRANGEMENT_VALUES.has(raw) ? raw as GridArrangement : LEGACY[legacyLayout ?? ""] ?? "two";
  const aspect = ASPECT_RATIOS.some((item) => item.value === grid?.aspect) ? String(grid?.aspect) : "4:3";
  return {
    arrangement,
    gap: clamp(grid?.gap, 0, 48, 16),
    aspect,
    radius: clamp(grid?.radius, 0, 32, 16),
    fit: grid?.fit === "contain" ? "contain" : "cover",
  };
}

/** Arrangement actually drawn for the public article: recalculated for the images that are present. */
export function effectiveArrangement(arrangement: GridArrangement, count: number): GridArrangement {
  if (count <= 1) return "single";
  if (count === 2 && arrangement !== "two" && !arrangement.startsWith("mosaic")) return "two";
  if (count === 3 && (arrangement === "four" || arrangement === "grid-2x2" || arrangement === "grid-3x2")) return "three";
  if (count === 4 && arrangement === "grid-3x2") return "grid-2x2";
  if (count === 4 && arrangement === "three") return "grid-2x2";
  return arrangement;
}

function Cell({ item, index, editing, onChoose, cfg, sizes, ratio, mosaic }: { item: GridImage; index: number; editing: boolean; onChoose?: (index: number) => void; cfg: GridConfig; sizes: string; ratio: number; mosaic: boolean }) {
  // Standard boxes carry their own ratio. Mosaic boxes take the row's ratio on large screens and their own on small ones.
  const box = mosaic
    ? "relative w-full overflow-hidden rounded-[var(--radius)] bg-slate-100 max-sm:[aspect-ratio:var(--ratio)] sm:absolute sm:inset-0"
    : "relative w-full overflow-hidden rounded-[var(--radius)] bg-slate-100";
  const boxStyle: CSSProperties | undefined = mosaic ? undefined : { aspectRatio: ratio };
  if (!item.image) {
    if (!editing) return null;
    return <figure className="relative min-w-0">
      <div className={`${box} border-2 border-dashed border-slate-300 bg-slate-50`} style={boxStyle} data-grid-placeholder={index}>
        <button type="button" onClick={() => onChoose?.(index)} aria-label={`Choose image ${index + 1}`} className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-sm font-semibold text-slate-600 transition hover:bg-emerald-50 hover:text-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600">
          <ImagePlus size={22} aria-hidden />Choose image<span className="text-[11px] font-normal text-slate-500">Image {index + 1}</span>
        </button>
      </div>
    </figure>;
  }
  return <figure className="relative min-w-0">
    <div className={`${box} group`} style={boxStyle}>
      <OptionalImage src={item.image} alt={item.decorative ? "" : item.alt || item.caption || ""} fill className="absolute inset-0 motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]"style={{ objectFit: cfg.fit }} sizes={sizes} loading="lazy" />
    </div>
    {item.caption && <figcaption className={mosaic ? "absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 to-transparent px-3 pb-2 pt-8 text-sm leading-5 text-white" : "mt-2 text-sm leading-6 text-slate-500"}>{item.caption}</figcaption>}
  </figure>;
}

export function ImageGrid({ cfg, images, blockId, editing, onChooseSlot, outerClass, style, selectable }: {
  cfg: GridConfig; images: GridImage[]; blockId: string; editing: boolean; onChooseSlot?: (index: number) => void;
  outerClass: string; style: CSSProperties; selectable: Record<string, unknown>;
}) {
  const arrangementSlots = GRID_ARRANGEMENTS.find((item) => item.value === cfg.arrangement)?.slots ?? 2;
  // Editor: every slot is shown (empty ones as placeholders), in the same order as the saved list. Public: only the images that exist.
  const list = editing ? Array.from({ length: Math.max(arrangementSlots, images.length) }, (_, index) => images[index] ?? { image: "", alt: "", caption: "" }) : images.filter((item) => item.image);
  if (list.length === 0) return null;
  const arrangement = editing ? cfg.arrangement : effectiveArrangement(cfg.arrangement, list.length);
  const ratio = ASPECT_RATIOS.find((item) => item.value === cfg.aspect)?.ratio ?? 4 / 3;
  const vars = { ["--ratio" as string]: String(ratio), ["--gap" as string]: `${cfg.gap}px`, ["--radius" as string]: `${cfg.radius}px` } as CSSProperties;
  const sizesFor = (columns: number) => columns <= 1 ? "(max-width: 1024px) 100vw, 900px" : columns === 2 ? "(max-width: 640px) 100vw, 50vw" : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw";

  if (!arrangement.startsWith("mosaic")) {
    const columns = arrangement === "single" ? 1 : arrangement === "two" ? 2 : arrangement === "four" || arrangement === "grid-2x2" ? 2 : 3;
    return <div data-blog-block-id={blockId} data-grid-arrangement={arrangement} {...selectable} className={`${outerClass} grid ${COLUMNS[arrangement]} items-start`} style={{ ...style, ...vars, gap: `${cfg.gap}px` }}>
      {list.map((item, index) => <Cell key={index} item={item} index={index} editing={editing} onChoose={onChooseSlot} cfg={cfg} sizes={sizesFor(columns)} ratio={ratio} mosaic={false} />)}
    </div>;
  }

  // Mosaic: rows of two images; large screens give each row the chosen ratio (equal row heights), small screens stack.
  const rows: GridImage[][] = [];
  for (let start = 0; start < list.length; start += 2) rows.push(list.slice(start, start + 2));
  return <div data-blog-block-id={blockId} data-grid-arrangement={arrangement} {...selectable} className={`${outerClass} flex flex-col`} style={{ ...style, ...vars, gap: `${cfg.gap}px` }}>
    {rows.map((row, rowIndex) => {
      const wideLeft = arrangement === "mosaic-left" || (arrangement === "mosaic-alternating" && rowIndex % 2 === 0);
      const rowColumns = row.length === 1 ? "grid-cols-1" : arrangement === "mosaic-alternating" && rowIndex % 2 === 1 ? MOSAIC_ODD_ROW : COLUMNS[arrangement === "mosaic-right" ? "mosaic-right" : wideLeft ? "mosaic-left" : "mosaic-right"];
      return <div key={rowIndex} className={`grid ${rowColumns} sm:[aspect-ratio:var(--ratio)]`} style={{ gap: `${cfg.gap}px` }}>
        {row.map((item, column) => <Cell key={column} item={item} index={rowIndex * 2 + column} editing={editing} onChoose={onChooseSlot} cfg={cfg} sizes={sizesFor(2)} ratio={ratio} mosaic />)}
      </div>;
    })}
  </div>;
}
