/**
 * Central image optimisation for every Admin CMS upload (called only by POST /api/admin/media).
 * Validates real file contents, corrects orientation, resizes oversized images (aspect ratio kept, never
 * upscaled), re-encodes with Sharp/SVGO, verifies the result pixel by pixel and keeps the upload's own encoding
 * whenever the optimised copy would be larger or visibly worse. Runs once per upload, never per page request.
 * Single-asset policy: the caller stores ONLY `bytes` (no separate original, no stored thumbnail; thumbnails are
 * Cloudinary delivery transformations of that one asset, see lib/cms/cloudinary-url.ts).
 *
 * No `@/` imports: the module is also loaded directly by the test/measurement scripts (Node type stripping).
 */
import sharp, { type Sharp } from "sharp";
import { optimize as svgoOptimize, type CustomPlugin } from "svgo";

/** Where the image will be used; picks the maximum served size and is reported against a size target. */
export const CMS_IMAGE_USAGES = ["general", "logo", "icon", "flag", "card", "event", "hero", "background", "gallery", "thumbnail", "video-thumbnail"] as const;
export type CmsImageUsage = (typeof CMS_IMAGE_USAGES)[number];

/** maxEdge = longest served side in pixels (about 2× the largest CSS size used on the site). target = KB goal, not a limit. */
const PROFILES: Record<CmsImageUsage, { maxEdge: number; targetKB: [number, number] }> = {
  general: { maxEdge: 2560, targetKB: [50, 400] },
  logo: { maxEdge: 800, targetKB: [10, 50] },
  icon: { maxEdge: 256, targetKB: [1, 10] },
  flag: { maxEdge: 320, targetKB: [5, 20] },
  card: { maxEdge: 1600, targetKB: [50, 150] },
  event: { maxEdge: 1600, targetKB: [50, 150] },
  hero: { maxEdge: 2560, targetKB: [150, 350] },
  background: { maxEdge: 2560, targetKB: [200, 400] },
  gallery: { maxEdge: 2048, targetKB: [100, 300] },
  thumbnail: { maxEdge: 640, targetKB: [10, 50] },
  // Video posters only (Gallery videos, Freshers party, FMGE/Benefits). Separate from `thumbnail` so the shared 640 px
  // cap is unchanged. 1280 px: the measured quality knee for the 1920 px-wide featured card; see docs/cms-image-dimensions.md.
  "video-thumbnail": { maxEdge: 1280, targetKB: [40, 150] },
};

// Resource limits (decompression bombs, oversized animations, slow encodes).
export const MAX_IMAGE_SIDE = 12_000;
export const MAX_IMAGE_PIXELS = 40_000_000;
const MAX_ANIMATION_FRAMES = 300;
const MAX_ANIMATION_PIXELS = 120_000_000;
const MAX_SVG_EMBEDDED_PIXELS = 40_000_000;
const SHARP_TIMEOUT_SECONDS = 25;
const MAX_CONCURRENT = 2;
const MAX_WAITING = 8;
const QUEUE_WAIT_MS = 60_000;
/** Minimum similarity (PSNR, dB, premultiplied RGBA at ≤512 px) for a lossy result to replace a better one. */
const MIN_PSNR_PHOTO = 40;
const MIN_PSNR_GRAPHIC = 42;
const MIN_PSNR_SVG = 42;

export class CmsImageRejected extends Error {
  readonly status: number;
  constructor(message: string, status = 422) { super(message); this.name = "CmsImageRejected"; this.status = status; }
}

type Kind = "jpeg" | "png" | "webp" | "avif" | "gif" | "svg";
type Encoded = { bytes: Buffer; mimeType: string; extension: string; lossy: boolean; label: string };
export type CmsImageReport = {
  usage: CmsImageUsage; targetKB: [number, number];
  action: "optimized" | "resized" | "kept-original" | "sanitized";
  originalFormat: string; format: string; originalSize: number; optimizedSize: number; savedBytes: number; savedPercent: number;
  originalWidth: number; originalHeight: number; width: number; height: number;
  psnr: number | null; lossless: boolean; animated: boolean; frames: number; durationMs: number; notes: string[];
};
export type OptimizedCmsImage = {
  bytes: Buffer; mimeType: string; extension: string; width: number; height: number;
  /**
   * Set when the served copy was resized or re-encoded lossily (information was removed). Informational only: under
   * the single-asset policy the upload itself is never stored (lib/cms/media-service.ts).
   */
  original: { bytes: Buffer; mimeType: string; extension: string } | null;
  report: CmsImageReport;
};

const KIND_BY_MIME: Record<string, Kind> = {
  "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/gif": "gif", "image/svg+xml": "svg",
};
const OUTPUT: Record<string, { mimeType: string; extension: string }> = {
  jpeg: { mimeType: "image/jpeg", extension: "jpg" }, png: { mimeType: "image/png", extension: "png" },
  webp: { mimeType: "image/webp", extension: "webp" }, avif: { mimeType: "image/avif", extension: "avif" },
  gif: { mimeType: "image/gif", extension: "gif" }, svg: { mimeType: "image/svg+xml", extension: "svg" },
};

export function parseCmsImageUsage(value: unknown): CmsImageUsage {
  return typeof value === "string" && (CMS_IMAGE_USAGES as readonly string[]).includes(value) ? value as CmsImageUsage : "general";
}

// ── Concurrency gate (process-wide by design, like the database pool: one queue per server process) ─────────
type Gate = { active: number; waiting: Array<() => void> };
const GATE_KEY = Symbol.for("studypalace.cmsImageGate");
function gate(): Gate {
  const store = globalThis as unknown as Record<symbol, Gate | undefined>;
  return (store[GATE_KEY] ??= { active: 0, waiting: [] });
}
async function withSlot<T>(work: () => Promise<T>): Promise<T> {
  const g = gate();
  if (g.active < MAX_CONCURRENT) g.active += 1;
  else {
    if (g.waiting.length >= MAX_WAITING) throw new CmsImageRejected("The image optimiser is busy. Try again in a moment.", 503);
    await new Promise<void>((resolve, reject) => {
      const wake = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(() => {
        const index = g.waiting.indexOf(wake);
        if (index >= 0) g.waiting.splice(index, 1);
        reject(new CmsImageRejected("The image optimiser is busy. Try again in a moment.", 503));
      }, QUEUE_WAIT_MS);
      g.waiting.push(wake); // the releasing upload hands its slot over (active is not decremented)
    });
  }
  try { return await work(); }
  finally { const next = g.waiting.shift(); if (next) next(); else g.active -= 1; }
}

// ── Public entry point ──────────────────────────────────────────────────────────────────────────────────────
export async function optimizeCmsImage(bytes: Buffer, mimeType: string, usage: CmsImageUsage = "general"): Promise<OptimizedCmsImage> {
  const kind = KIND_BY_MIME[mimeType];
  if (!kind) throw new CmsImageRejected("Unsupported image type", 415);
  return withSlot(async () => {
    const started = performance.now();
    try {
      const result = kind === "svg" ? await optimizeSvg(bytes, usage) : await optimizeRaster(bytes, kind, usage);
      result.report.durationMs = Math.round(performance.now() - started);
      return result;
    } catch (error) {
      if (error instanceof CmsImageRejected) throw error;
      const message = error instanceof Error ? error.message : "";
      if (/timeout/i.test(message)) throw new CmsImageRejected("The image took too long to process. Upload a smaller image.", 422);
      if (/pixel limit|exceeds limit/i.test(message)) throw new CmsImageRejected("The image has too many pixels.", 413);
      throw new CmsImageRejected("The image file is damaged or cannot be read.", 422);
    }
  });
}

// ── Raster images ───────────────────────────────────────────────────────────────────────────────────────────
type Probe = { width: number; height: number; pages: number; pageHeight: number; hasAlpha: boolean; orientedWidth: number; orientedHeight: number; orientation: number; loop?: number; delay?: number[] };

async function probe(bytes: Buffer, kind: Kind): Promise<Probe> {
  const meta = await sharp(bytes, { limitInputPixels: false, animated: true }).metadata();
  const expected = kind === "avif" ? "heif" : kind;
  if (meta.format !== expected) throw new CmsImageRejected("The file contents do not match an image type.", 415);
  const width = meta.width ?? 0;
  const pages = meta.pages ?? 1;
  const pageHeight = meta.pageHeight ?? meta.height ?? 0;
  if (!width || !pageHeight) throw new CmsImageRejected("The image has no readable dimensions.", 422);
  if (width > MAX_IMAGE_SIDE || pageHeight > MAX_IMAGE_SIDE) throw new CmsImageRejected(`Images may be at most ${MAX_IMAGE_SIDE} pixels wide or high.`, 413);
  if (width * pageHeight > MAX_IMAGE_PIXELS) throw new CmsImageRejected("The image has too many pixels (maximum 40 megapixels).", 413);
  if (pages > MAX_ANIMATION_FRAMES || width * pageHeight * pages > MAX_ANIMATION_PIXELS) throw new CmsImageRejected("The animation has too many frames or pixels.", 413);
  const rotated = (meta.orientation ?? 1) >= 5;
  return {
    width, height: pageHeight, pages, pageHeight, hasAlpha: Boolean(meta.hasAlpha),
    orientedWidth: rotated ? pageHeight : width, orientedHeight: rotated ? width : pageHeight,
    orientation: meta.orientation ?? 1, loop: meta.loop, delay: meta.delay,
  };
}

const input = (bytes: Buffer, animated: boolean) =>
  sharp(bytes, { animated, limitInputPixels: MAX_IMAGE_PIXELS * (animated ? MAX_ANIMATION_FRAMES : 1), failOn: "error" }).timeout({ seconds: SHARP_TIMEOUT_SECONDS });

async function optimizeRaster(bytes: Buffer, kind: Exclude<Kind, "svg">, usage: CmsImageUsage): Promise<OptimizedCmsImage> {
  const info = await probe(bytes, kind);
  const profile = PROFILES[usage];
  const animated = info.pages > 1;
  const longest = Math.max(info.orientedWidth, info.orientedHeight);
  const scale = Math.min(1, profile.maxEdge / longest);
  const needsResize = scale < 1;
  const targetWidth = Math.max(1, Math.round(info.orientedWidth * scale));
  const notes: string[] = [];

  // Decoded, oriented, sRGB, 8-bit master at the served size: every candidate is encoded from it and compared to it.
  let pipeline = input(bytes, animated).autoOrient();
  if (needsResize) pipeline = pipeline.resize({ width: targetWidth, withoutEnlargement: true, kernel: "lanczos3" });
  const master = await pipeline.toColourspace("srgb").raw({ depth: "uchar" }).toBuffer({ resolveWithObject: true });
  const frames = animated ? info.pages : 1;
  const width = master.info.width;
  const height = Math.round(master.info.height / frames);
  const channels = master.info.channels as 1 | 2 | 3 | 4;
  const fromMaster = () => sharp(master.data, { raw: { width, height: height * frames, channels, ...(animated ? { pageHeight: height } : {}) } as never, animated })
    .timeout({ seconds: SHARP_TIMEOUT_SECONDS });
  const anim = animated ? { loop: info.loop ?? 0, ...(info.delay?.length ? { delay: info.delay } : {}) } : {};
  const stats = await fromMaster().stats();
  const opaque = channels === 3 || channels === 1 || stats.isOpaque;
  // Photographs have high entropy; logos, icons and flat graphics stay lossless.
  const photoLike = width * height >= 250_000 && stats.entropy >= 6.5;
  if (needsResize) notes.push(`resized from ${info.orientedWidth}×${info.orientedHeight} to ${width}×${height} (${usage}: max ${profile.maxEdge} px)`);

  const enc = async (label: string, run: () => Promise<Buffer>, format: keyof typeof OUTPUT, lossy: boolean): Promise<Encoded> =>
    ({ bytes: await run(), ...OUTPUT[format], lossy, label });
  const candidates: Encoded[] = [];
  const sourceLossy = kind === "jpeg" || kind === "avif" || kind === "webp";

  const jpegPair = async (quality: number) => [
    await enc(`webp q${quality}`, () => fromMaster().webp({ quality, effort: 5, smartSubsample: true }).toBuffer(), "webp", true),
    await enc(`mozjpeg q${quality}`, () => fromMaster().jpeg({ quality, mozjpeg: true, progressive: true }).toBuffer(), "jpeg", true),
  ];
  if (kind === "jpeg") {
    candidates.push(...await jpegPair(82));
  } else if (kind === "png" || (kind === "gif" && !animated)) {
    candidates.push(await enc("webp lossless", () => fromMaster().webp({ lossless: true, effort: 4 }).toBuffer(), "webp", false));
    if (!photoLike) candidates.push(await enc("png lossless", () => fromMaster().png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer(), "png", false));
    if (photoLike) candidates.push(await enc("webp q88", () => fromMaster().webp({ quality: 88, alphaQuality: 100, effort: 5, smartSubsample: true }).toBuffer(), "webp", true));
  } else if (kind === "gif") {
    candidates.push(await enc("animated webp q85", () => fromMaster().webp({ quality: 85, alphaQuality: 100, effort: 5, ...anim }).toBuffer(), "webp", true));
    candidates.push(await enc("animated webp lossless", () => fromMaster().webp({ lossless: true, effort: 4, ...anim }).toBuffer(), "webp", false));
    candidates.push(await enc("gif", () => fromMaster().gif({ effort: 8, reuse: true, ...anim }).toBuffer(), "gif", true));
  } else if (kind === "webp") {
    candidates.push(await enc("webp q82", () => fromMaster().webp({ quality: 82, alphaQuality: 100, effort: 5, ...anim }).toBuffer(), "webp", true));
    if (needsResize) candidates.push(await enc("webp q90", () => fromMaster().webp({ quality: 90, alphaQuality: 100, effort: 5, ...anim }).toBuffer(), "webp", true));
    if (!opaque || !photoLike) candidates.push(await enc("webp lossless", () => fromMaster().webp({ lossless: true, effort: 4, ...anim }).toBuffer(), "webp", false));
  } else if (kind === "avif" && needsResize) {
    candidates.push(await enc("avif q60", () => fromMaster().avif({ quality: 60, effort: 4 }).toBuffer(), "avif", true));
    candidates.push(await enc("webp q85", () => fromMaster().webp({ quality: 85, alphaQuality: 100, effort: 5 }).toBuffer(), "webp", true));
  }

  // Quality guard: compare each candidate with the master (premultiplied RGBA, same size, ≤512 px).
  const threshold = kind === "png" || kind === "gif" ? MIN_PSNR_GRAPHIC : MIN_PSNR_PHOTO;
  const reference = await comparable(fromMaster(), animated, frames);
  const scored: Array<Encoded & { psnr: number }> = [];
  const score = async (list: Encoded[]) => {
    for (const candidate of list) {
      const psnr = psnrOf(reference, await comparable(input(candidate.bytes, animated), animated, frames));
      if (candidate.lossy && psnr < threshold) { notes.push(`${candidate.label} rejected (PSNR ${psnr.toFixed(1)} dB < ${threshold})`); continue; }
      if (!candidate.lossy && psnr < 60) { notes.push(`${candidate.label} rejected (not lossless: ${psnr.toFixed(1)} dB)`); continue; }
      scored.push({ ...candidate, psnr });
    }
  };
  await score(candidates);
  // A photo that does not survive q82 gets a second, higher-quality attempt before falling back.
  if (kind === "jpeg" && !scored.length) await score(await jpegPair(90));
  scored.sort((a, b) => a.bytes.length - b.bytes.length);
  let best = scored[0];

  // Without a resize, keep the original unless the gain is real (no needless lossy re-compression).
  if (!needsResize && best) {
    const required = best.lossy && sourceLossy ? 0.85 : 0.98;
    if (best.bytes.length > bytes.length * required) { notes.push(`kept original: best candidate (${best.label}) saved too little`); best = undefined; }
  }
  // Never serve something larger than the validated upload, even when a resize was planned.
  if (best && best.bytes.length >= bytes.length) { notes.push(`kept original: ${best.label} (${best.bytes.length} B) is not smaller than the upload`); best = undefined; if (needsResize) return keepOriginal(); }
  if (!needsResize && !best) {
    if (!candidates.length) notes.push("kept original: already an efficient format at a suitable size");
    return keepOriginal();
  }
  if (!best) {
    // A resize is required but every lossy result failed the guard: use a near-lossless encoding of the master.
    const fallback = opaque && !animated
      ? await enc("jpeg q95", () => fromMaster().jpeg({ quality: 95, mozjpeg: true, chromaSubsampling: "4:4:4" }).toBuffer(), "jpeg", true)
      : await enc("webp lossless", () => fromMaster().webp({ lossless: true, effort: 4, ...anim }).toBuffer(), "webp", false);
    best = { ...fallback, psnr: psnrOf(reference, await comparable(input(fallback.bytes, animated), animated, frames)) };
    notes.push(`resize required; used ${fallback.label} after lossy candidates failed the quality guard`);
  }
  notes.push(`chose ${best.label}`);
  const changedInformation = needsResize || best.lossy;
  return finish(best.bytes, best, width, height, changedInformation ? { bytes, ...OUTPUT[kind] } : null, needsResize ? "resized" : "optimized", best.psnr, !best.lossy);

  /**
   * Serves the upload's own encoding, without camera/location/author metadata (lossless). A PNG/WebP whose EXIF
   * orientation would be lost by that is served as correctly oriented lossless pixels instead.
   */
  async function keepOriginal(): Promise<OptimizedCmsImage> {
    if (info.orientation !== 1 && kind !== "jpeg") {
      const oriented = await enc("webp lossless (oriented)", () => fromMaster().webp({ lossless: true, effort: 4, ...anim }).toBuffer(), "webp", false);
      notes.push("EXIF orientation applied to the pixels (metadata removed)");
      return finish(oriented.bytes, oriented, width, height, { bytes, ...OUTPUT[kind] }, "optimized", 99, true);
    }
    const cleaned = stripImageMetadata(bytes, OUTPUT[kind].mimeType, info.orientation);
    if (cleaned.length !== bytes.length) notes.push(`metadata removed (${bytes.length - cleaned.length} B of EXIF/XMP/IPTC/text); image data unchanged`);
    return finish(cleaned, OUTPUT[kind], info.orientedWidth, info.orientedHeight, null, "kept-original", null, false);
  }

  async function finish(out: Buffer, type: { mimeType: string; extension: string }, outWidth: number, outHeight: number,
    original: OptimizedCmsImage["original"], action: CmsImageReport["action"], psnr: number | null, lossless: boolean): Promise<OptimizedCmsImage> {
    return {
      bytes: out, ...type, width: outWidth, height: outHeight, original,
      report: report(usage, kind, type.extension, bytes.length, out.length, info.orientedWidth, info.orientedHeight, outWidth, outHeight, action, psnr, lossless || action === "kept-original", animated, frames, notes),
    };
  }
}

// ── SVG ─────────────────────────────────────────────────────────────────────────────────────────────────────
const SAFE_DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i;
const FORBIDDEN_ELEMENTS = new Set(["script", "foreignobject", "iframe", "embed", "object", "audio", "video", "canvas", "handler", "listener", "meta", "link", "base"]);
const ANIMATION_ELEMENTS = new Set(["set", "animate", "animatemotion", "animatetransform", "animatecolor"]);

function unsafeCss(value: string): string | null {
  if (/@import/i.test(value)) return "style imports";
  if (/expression\s*\(|javascript:|behaviou?r\s*:/i.test(value)) return "script in styles";
  for (const match of value.matchAll(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi)) {
    const target = match[2].trim();
    if (!target.startsWith("#") && !SAFE_DATA_IMAGE.test(target)) return "external references in styles";
  }
  return null;
}

/** Returns the reasons an SVG is unsafe (empty = safe) and the embedded raster data URIs. */
function inspectSvg(text: string): { problems: string[]; dataUris: string[]; rootFound: boolean } {
  const problems: string[] = [];
  const dataUris: string[] = [];
  let rootFound = false;
  // A DOCTYPE with an internal subset can declare entities (billion-laughs, external entities): refused.
  if (/<!ENTITY/i.test(text) || /<!DOCTYPE[^>]*\[/i.test(text)) problems.push("DOCTYPE/ENTITY declarations");  if (/<\?xml-stylesheet/i.test(text)) problems.push("external stylesheets");
  const inspector: CustomPlugin = {
    name: "studypalaceInspect",
    fn: () => ({
      element: {
        enter(node, parent) {
          const name = node.name.toLowerCase().replace(/^svg:/, "");
          if (parent.type === "root" && name === "svg") rootFound = true;
          if (FORBIDDEN_ELEMENTS.has(name)) problems.push(`<${node.name}> elements`);
          for (const [attribute, raw] of Object.entries(node.attributes)) {
            const key = attribute.toLowerCase();
            const value = String(raw);
            if (key.startsWith("on")) problems.push(`event handler attributes (${attribute})`);
            if (/^\s*(?:javascript|vbscript):/i.test(value) || /data:text\/html/i.test(value)) problems.push("script URLs");
            if (key === "href" || key === "xlink:href" || key === "src") {
              const target = value.trim();
              if (target.startsWith("#")) continue;
              if (SAFE_DATA_IMAGE.test(target)) { dataUris.push(target); continue; }
              problems.push(`external references (${attribute}="${target.slice(0, 60)}")`);
            }
            if (key === "style") { const reason = unsafeCss(value); if (reason) problems.push(reason); }
            if (ANIMATION_ELEMENTS.has(name) && key === "attributename" && /href|^on/i.test(value)) problems.push("animations that change links or handlers");
          }
          if (name === "style") {
            for (const child of node.children) if (child.type === "text" || child.type === "cdata") { const reason = unsafeCss(child.value); if (reason) problems.push(reason); }
          }
        },
      },
    }),
  };
  svgoOptimize(text, { plugins: [inspector] });
  return { problems: [...new Set(problems)], dataUris, rootFound };
}

/**
 * Renders at the SVG's own size, then scales the pixels like the raster path does. Letting librsvg render
 * directly at a reduced density rasterises patterns differently and reports differences no visitor would see.
 */
async function renderSvg(svg: string): Promise<Comparable> {
  const { data, info } = await sharp(Buffer.from(svg), { limitInputPixels: MAX_SVG_EMBEDDED_PIXELS, failOn: "error" })
    .timeout({ seconds: SHARP_TIMEOUT_SECONDS }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return comparable(sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }), false, 1);
}

async function optimizeSvg(bytes: Buffer, usage: CmsImageUsage): Promise<OptimizedCmsImage> {
  let text: string;
  // TextDecoder drops a leading byte-order mark itself.
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { throw new CmsImageRejected("The SVG file is not valid UTF-8 text.", 422); }
  let inspection: ReturnType<typeof inspectSvg>;
  try { inspection = inspectSvg(text); } catch { throw new CmsImageRejected("The SVG file could not be parsed.", 422); }
  if (!inspection.rootFound) throw new CmsImageRejected("The file is not an SVG image.", 415);
  if (inspection.problems.length) throw new CmsImageRejected(`Unsafe SVG rejected: it contains ${inspection.problems.slice(0, 3).join(", ")}.`, 422);
  // A plain DOCTYPE (older Illustrator exports) is safe but useless; drop it so no parser ever resolves a DTD.
  text = text.replace(/<!DOCTYPE[^>[]*>/i, "");
  const source = Buffer.from(text, "utf8");

  const meta = await sharp(source, { limitInputPixels: MAX_SVG_EMBEDDED_PIXELS }).metadata();
  const svgWidth = meta.width ?? 0;
  const svgHeight = meta.height ?? 0;
  if (!svgWidth || !svgHeight) throw new CmsImageRejected("The SVG has no readable size (add width/height or a viewBox).", 422);
  if (svgWidth > MAX_IMAGE_SIDE || svgHeight > MAX_IMAGE_SIDE) throw new CmsImageRejected(`SVGs may be at most ${MAX_IMAGE_SIDE} pixels wide or high.`, 413);
  const notes: string[] = [];
  const reference = await renderSvg(text);

  // Embedded base64 rasters (typical of design-tool exports): re-encode, capped at 2× the SVG's own size
  // (rasters inside patterns often cover more than the visible area, so a tighter cap failed the render check
  // in measurements). PNG/JPEG only: the browser and the render check (librsvg) both decode them.
  let withRasters = text;
  const cap = Math.max(svgWidth, svgHeight) * 2;
  for (const uri of new Set(inspection.dataUris)) {
    const [, declared] = /^data:image\/([a-z]+)/i.exec(uri) ?? [];
    const raw = Buffer.from(uri.slice(uri.indexOf(",") + 1).replace(/\s+/g, ""), "base64");
    const embeddedMeta = await sharp(raw, { limitInputPixels: false }).metadata().catch(() => null);
    const format = embeddedMeta?.format;
    if (!embeddedMeta || !format || !["png", "jpeg", "gif", "webp"].includes(format) || format !== declared.toLowerCase().replace("jpg", "jpeg")) {
      throw new CmsImageRejected("Unsafe SVG rejected: an embedded image is damaged or not the declared type.", 422);
    }
    const ew = embeddedMeta.width ?? 0;
    const eh = embeddedMeta.pageHeight ?? embeddedMeta.height ?? 0;
    if (!ew || !eh || ew * eh > MAX_SVG_EMBEDDED_PIXELS) throw new CmsImageRejected("Unsafe SVG rejected: an embedded image is too large.", 413);
    if (format !== "png" && format !== "jpeg") { notes.push(`embedded ${format} kept as is`); continue; }
    let base = sharp(raw, { limitInputPixels: MAX_SVG_EMBEDDED_PIXELS, failOn: "error" }).timeout({ seconds: SHARP_TIMEOUT_SECONDS });
    const resize = Math.max(ew, eh) > cap;
    if (resize) base = base.resize({ width: ew >= eh ? Math.round(cap) : undefined, height: eh > ew ? Math.round(cap) : undefined, fit: "inside", withoutEnlargement: true });
    const masterRaw = await base.toColourspace("srgb").raw({ depth: "uchar" }).toBuffer({ resolveWithObject: true });
    const fromRaw = () => sharp(masterRaw.data, { raw: { width: masterRaw.info.width, height: masterRaw.info.height, channels: masterRaw.info.channels } });
    const opaque = masterRaw.info.channels === 3 || (await fromRaw().stats()).isOpaque;
    const options: Array<{ mime: string; bytes: Buffer; lossy: boolean }> = [
      { mime: "png", bytes: await fromRaw().png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer(), lossy: false },
    ];
    if (opaque) options.push({ mime: "jpeg", bytes: await fromRaw().jpeg({ quality: 88, mozjpeg: true, progressive: true }).toBuffer(), lossy: true });
    // Transparent rasters cannot become JPEG; a high-quality palette PNG is tried, still behind the quality guard.
    else options.push({ mime: "png", bytes: await fromRaw().png({ palette: true, quality: 95, effort: 7, dither: 1, compressionLevel: 9 }).toBuffer(), lossy: true });
    const embeddedReference = await comparable(fromRaw(), false, 1);
    let chosen: { mime: string; bytes: Buffer } | null = null;
    for (const option of options.sort((a, b) => a.bytes.length - b.bytes.length)) {
      if (option.lossy && psnrOf(embeddedReference, await comparable(sharp(option.bytes), false, 1)) < MIN_PSNR_PHOTO) continue;
      chosen = option; break;
    }
    if (chosen && chosen.bytes.length < raw.length * 0.95) {
      withRasters = withRasters.split(uri).join(`data:image/${chosen.mime};base64,${chosen.bytes.toString("base64")}`);
      notes.push(`embedded ${format} ${ew}×${eh} ${Math.round(raw.length / 1024)} KB → ${chosen.mime}${resize ? ` ${masterRaw.info.width}×${masterRaw.info.height}` : ""} ${Math.round(chosen.bytes.length / 1024)} KB`);
    }
  }

  const runSvgo = (source: string) => {
    try {
      return svgoOptimize(source, {
        multipass: true,
        // convertTransform rewrites pattern/image matrices from design-tool exports incorrectly (measured: rendered
        // PSNR 18–25 dB on Figma exports); removeDesc would drop accessibility text.
        plugins: [{ name: "preset-default", params: { overrides: { removeDesc: false, convertTransform: false } } }],
      }).data;
    } catch { notes.push("SVGO could not optimise this file; vector markup kept"); return source; }
  };
  const svgo = runSvgo(withRasters);

  // Appearance check: the rendered result must match the uploaded SVG; otherwise fall back step by step.
  let chosenText = text;
  let psnr: number | null = null;
  // [label, markup, carries re-encoded embedded images]
  const steps: Array<[string, () => string, boolean]> = withRasters === text
    ? [["svgo markup", () => svgo, false]]
    : [["svgo + embedded images", () => svgo, true], ["embedded images only", () => withRasters, true], ["svgo markup only", () => runSvgo(text), false]];
  let chosenHasRasters = false;
  for (const [label, make, hasRasters] of steps) {
    const candidate = make();
    if (candidate === text) continue;
    const score = psnrOf(reference, await renderSvg(candidate));
    if (score >= MIN_PSNR_SVG) { chosenText = candidate; psnr = score; chosenHasRasters = hasRasters; notes.push(`chose ${label} (rendered PSNR ${score.toFixed(1)} dB)`); break; }
    notes.push(`${label} rejected (rendered PSNR ${score.toFixed(1)} dB < ${MIN_PSNR_SVG})`);
  }
  let out: Buffer = Buffer.from(chosenText, "utf8");
  let action: CmsImageReport["action"] = "optimized";
  if (out.length >= source.length) { out = source; action = "sanitized"; psnr = null; notes.push("kept original markup (validated as safe)"); }
  const outMeta = await sharp(out).metadata();
  const rasterChanged = action !== "sanitized" && chosenHasRasters;
  return {
    bytes: out, ...OUTPUT.svg, width: outMeta.width ?? svgWidth, height: outMeta.height ?? svgHeight,
    original: rasterChanged ? { bytes, ...OUTPUT.svg } : null,
    report: report(usage, "svg", "svg", bytes.length, out.length, svgWidth, svgHeight, outMeta.width ?? svgWidth, outMeta.height ?? svgHeight, action, psnr, !rasterChanged, false, 1, notes),
  };
}

// ── Metadata removal for files served unchanged (lossless: the compressed image data is not touched) ────────
/** Minimal EXIF (big-endian TIFF, one IFD entry): only the Orientation tag, so browsers still rotate the photo. */
function orientationExif(orientation: number): Buffer {
  const body = Buffer.from([
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // TIFF header (MM), IFD0 at offset 8
    0x00, 0x01, // 1 entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation & 0xff, 0x00, 0x00, // 0x0112 SHORT ×1
    0x00, 0x00, 0x00, 0x00, // no next IFD
  ]);
  const length = Buffer.alloc(2); length.writeUInt16BE(body.length + 2);
  return Buffer.concat([Buffer.from([0xff, 0xe1]), length, body]);
}
/** JPEG: drops APP1 (EXIF/XMP), APP12, APP13 (IPTC/Photoshop) and comments; keeps JFIF, ICC (APP2) and Adobe (APP14). */
function stripJpeg(bytes: Buffer, orientation: number): Buffer {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const parts: Buffer[] = [bytes.subarray(0, 2)];
  let offset = 2; let insertedExif = orientation <= 1;
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) break; // start of scan / end: the rest is image data
    const size = bytes.readUInt16BE(offset + 2);
    const segment = bytes.subarray(offset, offset + 2 + size);
    const drop = marker === 0xe1 || marker === 0xec || marker === 0xed || marker === 0xfe;
    if (!drop) parts.push(segment);
    if (!insertedExif && marker === 0xe0) { parts.push(orientationExif(orientation)); insertedExif = true; }
    offset += 2 + size;
  }
  if (!insertedExif) parts.splice(1, 0, orientationExif(orientation));
  parts.push(bytes.subarray(offset));
  return Buffer.concat(parts);
}
/** PNG: drops eXIf and text/time chunks; colour chunks (iCCP, sRGB, gAMA, cHRM) and image data are kept. */
function stripPng(bytes: Buffer): Buffer {
  const parts: Buffer[] = [bytes.subarray(0, 8)];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString("latin1", offset + 4, offset + 8);
    const end = offset + 12 + length;
    if (!["eXIf", "tEXt", "zTXt", "iTXt", "tIME"].includes(type)) parts.push(bytes.subarray(offset, end));
    offset = end;
    if (type === "IEND") break;
  }
  return Buffer.concat(parts);
}
/** WebP: drops EXIF and XMP chunks and clears their VP8X flags. */
function stripWebp(bytes: Buffer): Buffer {
  if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") return bytes;
  const parts: Buffer[] = [];
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = bytes.toString("ascii", offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const end = offset + 8 + size + (size % 2);
    let chunk = bytes.subarray(offset, Math.min(end, bytes.length));
    if (type === "VP8X") { chunk = Buffer.from(chunk); chunk[8] &= ~(0x08 | 0x04); }
    if (type !== "EXIF" && type !== "XMP ") parts.push(chunk);
    offset = end;
  }
  const body = Buffer.concat(parts);
  const header = Buffer.alloc(12); header.write("RIFF", 0, "ascii"); header.writeUInt32LE(body.length + 4, 4); header.write("WEBP", 8, "ascii");
  return Buffer.concat([header, body]);
}
/** Removes camera/location/author metadata from a file that is served unchanged. GIF/AVIF are returned as is. */
export function stripImageMetadata(bytes: Buffer, mimeType: string, orientation = 1): Buffer {
  if (mimeType === "image/jpeg") return stripJpeg(bytes, orientation);
  if (mimeType === "image/png") return stripPng(bytes);
  if (mimeType === "image/webp") return stripWebp(bytes);
  return bytes;
}

// ── Shared helpers ──────────────────────────────────────────────────────────────────────────────────────────
type Comparable = { data: Buffer; width: number; height: number };

/** Premultiplied RGBA at ≤512 px (first and last frame for animations), for a fair pixel comparison. */
async function comparable(image: Sharp, animated: boolean, frames: number): Promise<Comparable> {
  const one = async (img: Sharp) => {
    // fastShrinkOnLoad off: JPEG/WebP decoders would otherwise downscale with their own (different) scaler.
    const { data, info } = await img.resize(512, 512, { fit: "inside", withoutEnlargement: true, fastShrinkOnLoad: false }).toColourspace("srgb").ensureAlpha().raw({ depth: "uchar" }).toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3];
      if (alpha !== 255) { data[i] = Math.round(data[i] * alpha / 255); data[i + 1] = Math.round(data[i + 1] * alpha / 255); data[i + 2] = Math.round(data[i + 2] * alpha / 255); }
    }
    return { data, width: info.width, height: info.height };
  };
  if (!animated || frames < 2) return one(image);
  // Extract the first and the last frame from the encoded/raw animation.
  const buffer = await image.clone().toFormat("webp", { lossless: true }).toBuffer().catch(() => null);
  if (!buffer) return one(image);
  const first = await one(sharp(buffer, { page: 0, pages: 1 }));
  const last = await one(sharp(buffer, { page: frames - 1, pages: 1 }));
  return { data: Buffer.concat([first.data, last.data]), width: first.width, height: first.height + last.height };
}

function psnrOf(a: Comparable, b: Comparable): number {
  if (a.width !== b.width || a.height !== b.height || a.data.length !== b.data.length) return 0;
  let sum = 0;
  for (let i = 0; i < a.data.length; i += 1) { const diff = a.data[i] - b.data[i]; sum += diff * diff; }
  if (sum === 0) return 99;
  const mse = sum / a.data.length;
  return Math.min(99, 10 * Math.log10((255 * 255) / mse));
}

function report(usage: CmsImageUsage, originalFormat: string, format: string, originalSize: number, optimizedSize: number,
  originalWidth: number, originalHeight: number, width: number, height: number, action: CmsImageReport["action"],
  psnr: number | null, lossless: boolean, animated: boolean, frames: number, notes: string[]): CmsImageReport {
  const savedBytes = Math.max(0, originalSize - optimizedSize);
  return {
    usage, targetKB: PROFILES[usage].targetKB, action, originalFormat, format, originalSize, optimizedSize, savedBytes,
    savedPercent: originalSize ? Math.round((savedBytes / originalSize) * 1000) / 10 : 0,
    originalWidth, originalHeight, width, height, psnr: psnr === null ? null : Math.round(psnr * 10) / 10, lossless, animated, frames, durationMs: 0, notes,
  };
}
