"use client";

import { useEffect, useRef, useState } from "react";

/**
 * True once the element has come within `rootMargin` of the viewport (and stays true).
 *
 * Used to create YouTube iframes only when their section is about to be seen. Each embed runs several MB of
 * YouTube JavaScript; created at page load (the native `loading="lazy"` distance still covered them), they
 * kept the main thread busy for ~2 s on a desktop CPU and ~17 s at 4× CPU throttling, so the mobile Navbar
 * could not respond (measured 2026-11-14, work/production-readiness/perf). Browsers without
 * IntersectionObserver load the content immediately.
 */
export function useNearViewport<T extends Element>(rootMargin = "200px 0px", threshold = 0) {
  const ref = useRef<T | null>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || near) return;
    if (typeof IntersectionObserver === "undefined") {
      const frame = requestAnimationFrame(() => setNear(true));
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setNear(true); observer.disconnect(); }
    }, { rootMargin, threshold });
    observer.observe(element);
    return () => observer.disconnect();
  }, [near, rootMargin, threshold]);

  return [ref, near] as const;
}

/** YouTube's own still image for a video id (shown in the player's place until the iframe is created). */
export const youTubePoster = (id: string) => `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
