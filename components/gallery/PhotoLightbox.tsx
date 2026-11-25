"use client";

/**
 * Full-screen photo viewer for the Gallery. Only the current photograph is requested at full size (thumbnails are small
 * and lazy). Navigation: ←/→, on-screen arrows, thumbnails, horizontal swipe (one finger, normal zoom only). Zoom:
 * buttons, + / − / 0 keys, double-click or double-tap to toggle, two-finger pinch on touch screens, and drag to pan
 * while zoomed. Gestures do not conflict: a multi-touch gesture never counts as a swipe, and a pinch never navigates.
 * Focus stays inside the dialog (Tab cycles), returns to the clicked photograph, and background scrolling is locked.
 * The photograph keeps its own proportions (object-contain); zoom is a CSS transform on the full-size image.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type TouchEvent as ReactTouchEvent } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";

export type LightboxPhoto = { id: string; url: string; thumbUrl: string; alt: string; caption: string; decorative: boolean; width: number | null; height: number | null };

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
const SWIPE_DISTANCE = 50;

type Zoom = { scale: number; x: number; y: number };

export default function PhotoLightbox({ photos, index, onIndexChange, onClose, returnFocusTo }: {
  photos: LightboxPhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  /** Element to focus again after closing (the photograph that was clicked). */
  returnFocusTo: HTMLElement | null;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; scale: number } | null>(null);
  const pan = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null);
  const swipe = useRef<{ x: number; y: number; multi: boolean } | null>(null);
  const lastTap = useRef(0);
  // Time of the last touch: a browser that also sends dblclick for a double tap must not toggle the zoom a second time.
  const lastTouchAt = useRef(0);
  const [zoom, setZoom] = useState<Zoom>({ scale: MIN_SCALE, x: 0, y: 0 });
  const [pinching, setPinching] = useState(false);
  const count = photos.length;
  const photo = photos[index];

  const go = (target: number) => { if (count > 1) onIndexChange(((target % count) + count) % count); };

  // A different photograph starts at normal zoom (adjusted during render, keyed on the photo id).
  const [zoomedFor, setZoomedFor] = useState(photo?.id);
  if (photo && zoomedFor !== photo.id) {
    setZoomedFor(photo.id);
    setZoom({ scale: MIN_SCALE, x: 0, y: 0 });
  }

  const zoomBy = (factor: number) => setZoom((current) => {
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, current.scale * factor));
    return scale === MIN_SCALE ? { scale, x: 0, y: 0 } : { ...current, scale };
  });
  const resetZoom = () => setZoom({ scale: MIN_SCALE, x: 0, y: 0 });
  const toggleZoom = () => setZoom((current) => current.scale > MIN_SCALE ? { scale: MIN_SCALE, x: 0, y: 0 } : { scale: DOUBLE_TAP_SCALE, x: 0, y: 0 });

  // Opening and closing: lock scrolling, move focus into the dialog, return it on close.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      returnFocusTo?.focus();
    };
  }, [returnFocusTo]);

  // Touch movement on the photograph belongs to the viewer (pan, pinch, swipe). Cancelling the browser default for touchmove
  // stops Chromium from starting a scroll gesture for the page, which otherwise swallows the next tap. Pointer events still fire.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const cancel = (event: TouchEvent) => { event.preventDefault(); };
    stage.addEventListener("touchmove", cancel, { passive: false });
    return () => stage.removeEventListener("touchmove", cancel);
  }, []);

  // Keys (re-bound when the photograph changes; focus is not moved).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key === "ArrowRight") { event.preventDefault(); onIndexChange(((index + 1) % Math.max(count, 1))); return; }
      if (event.key === "ArrowLeft") { event.preventDefault(); onIndexChange(((index - 1 + Math.max(count, 1)) % Math.max(count, 1))); return; }
      if (event.key === "+" || event.key === "=") { event.preventDefault(); zoomBy(1.25); return; }
      if (event.key === "-" || event.key === "_") { event.preventDefault(); zoomBy(0.8); return; }
      if (event.key === "0") { event.preventDefault(); resetZoom(); return; }
      if (event.key === "Tab" && dialogRef.current) {
        // Keep keyboard focus inside the dialog.
        const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), [href], [tabindex]:not([tabindex='-1'])"));
        if (focusable.length === 0) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // zoomBy and resetZoom only use state setters; the listener is re-bound when the photograph changes.
  }, [count, index, onClose, onIndexChange]);

  if (!photo) return null;
  const caption = photo.caption || photo.alt;
  const zoomed = zoom.scale > MIN_SCALE;

  /** Keeps a pan inside the photograph's bounds at the current scale. */
  function clampPan(scale: number, x: number, y: number) {
    const stage = stageRef.current;
    const limitX = stage ? (stage.clientWidth * (scale - 1)) / 2 : 0;
    const limitY = stage ? (stage.clientHeight * (scale - 1)) / 2 : 0;
    return { x: Math.min(limitX, Math.max(-limitX, x)), y: Math.min(limitY, Math.max(-limitY, y)) };
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (pointers.current.size === 2) {
      // Second finger: start a pinch from the current scale and stop any single-finger pan.
      const [a, b] = Array.from(pointers.current.values());
      pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, scale: zoom.scale };
      pan.current = null;
      setPinching(true);
    } else if (pointers.current.size === 1 && zoomed) {
      pan.current = { x: event.clientX, y: event.clientY, originX: zoom.x, originY: zoom.y };
    }
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = Array.from(pointers.current.values());
      const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, pinch.current.scale * (distance / pinch.current.distance)));
      setZoom((current) => {
        if (scale === MIN_SCALE) return { scale, x: 0, y: 0 };
        const next = clampPan(scale, current.x, current.y);
        return { scale, x: next.x, y: next.y };
      });
      return;
    }
    const start = pan.current;
    if (!start) return;
    const next = clampPan(zoom.scale, start.originX + event.clientX - start.x, start.originY + event.clientY - start.y);
    setZoom((current) => ({ ...current, x: next.x, y: next.y }));
  }

  function onPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    // Release capture explicitly: a captured pointer must not keep later taps (such as the zoom controls) on the stage.
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) { pinch.current = null; setPinching(false); }
    if (pointers.current.size === 0) pan.current = null;
    else if (pointers.current.size === 1 && zoomed) {
      // A finger is still down after a pinch: continue panning from its position.
      const [remaining] = Array.from(pointers.current.values());
      pan.current = { x: remaining.x, y: remaining.y, originX: zoom.x, originY: zoom.y };
    }
  }

  function onTouchStart(event: ReactTouchEvent<HTMLDivElement>) {
    lastTouchAt.current = Date.now();
    // Any multi-touch gesture disqualifies the swipe; a single touch records its start point.
    if (event.touches.length > 1) { swipe.current = swipe.current ? { ...swipe.current, multi: true } : { x: 0, y: 0, multi: true }; return; }
    if (zoomed) return;
    const touch = event.touches[0];
    swipe.current = touch ? { x: touch.clientX, y: touch.clientY, multi: false } : null;
    // Double-tap to zoom (two single taps within 300 ms).
    const now = Date.now();
    if (now - lastTap.current < 300) toggleZoom();
    lastTap.current = now;
  }

  function onTouchEnd(event: ReactTouchEvent<HTMLDivElement>) {
    if (event.touches.length > 0) return; // still in a gesture
    const start = swipe.current;
    swipe.current = null;
    const end = event.changedTouches[0];
    if (!start || start.multi || zoomed || pinching || !end) return;
    const dx = end.clientX - start.x, dy = end.clientY - start.y;
    if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? index + 1 : index - 1);
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Photograph viewer, ${index + 1} of ${count}`}
      tabIndex={-1}
      className="fixed inset-0 z-[120] flex flex-col bg-black/90 text-white outline-none"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <p className="text-sm tabular-nums" aria-live="polite">{index + 1} / {count}</p>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => zoomBy(0.8)} disabled={!zoomed} className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40" aria-label="Zoom out">
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={resetZoom} disabled={!zoomed} className="inline-flex h-9 items-center gap-1 rounded-full bg-white/10 px-3 text-xs font-semibold hover:bg-white/20 disabled:opacity-40" aria-label="Reset zoom">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> {Math.round(zoom.scale * 100)}%
          </button>
          <button type="button" onClick={() => zoomBy(1.25)} disabled={zoom.scale >= MAX_SCALE} className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40" aria-label="Zoom in">
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={onClose} className="ml-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Close photograph viewer">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-12 sm:px-16">
        {count > 1 && (
          <button type="button" onClick={() => go(index - 1)} className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-2 hover:bg-white/20 sm:left-4" aria-label="Previous photograph">
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>
        )}
        <div
          ref={stageRef}
          className={`flex h-full max-h-[72vh] w-full touch-none items-center justify-center overflow-hidden ${zoomed ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"}`}
          onDoubleClick={() => { if (Date.now() - lastTouchAt.current > 700) toggleZoom(); }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onPointerLeave={onPointerEnd}
        >
          {/* Only this photograph is requested at full size; the others are not preloaded. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- CMS media URL; the photograph keeps its own proportions. */}
          <img
            key={photo.id}
            src={photo.url}
            alt={photo.decorative ? "" : photo.alt}
            width={photo.width ?? undefined}
            height={photo.height ?? undefined}
            decoding="async"
            draggable={false}
            className={`max-h-[72vh] max-w-full select-none object-contain ${pinching ? "" : "transition-transform duration-150"}`}
            style={{ transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})` }}
          />
        </div>
        {count > 1 && (
          <button type="button" onClick={() => go(index + 1)} className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-2 hover:bg-white/20 sm:right-4" aria-label="Next photograph">
            <ChevronRight className="h-6 w-6" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="space-y-3 px-4 pb-4 pt-3">
        {caption && <p className="mx-auto max-w-3xl text-center text-sm text-white/90">{caption}</p>}
        {count > 1 && (
          <ul className="flex justify-center gap-2 overflow-x-auto pb-1" aria-label="Photographs">
            {photos.map((item, position) => (
              <li key={item.id}>
                <button type="button" onClick={() => onIndexChange(position)} aria-label={`Show photograph ${position + 1}`} aria-current={position === index ? "true" : undefined}
                  className={`h-12 w-12 overflow-hidden rounded-md border-2 ${position === index ? "border-white" : "border-transparent opacity-70 hover:opacity-100"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- small lazy thumbnail */}
                  <img src={item.thumbUrl || item.url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
