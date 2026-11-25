"use client";

/**
 * Editor preview of the public Navbar with unsaved props. The Navbar is a fixed header sized for
 * the full window, so it is drawn on a 1280px-wide stage (a transformed box: its "fixed" elements
 * stay inside it) and scaled down to the preview column. Dropdowns open on hover/click as on the site.
 */
import { useEffect, useRef, useState } from "react";
import Navbar from "@/components/ui/Navbar";
import type { NavbarProps } from "@/components/ui/navbarContent";

const STAGE_WIDTH = 1280;
const STAGE_HEIGHT = 560;

export default function NavbarPreview(props: NavbarProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const update = () => setScale(Math.min(1, element.clientWidth / STAGE_WIDTH));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <div ref={frame} className="w-full overflow-hidden" style={{ height: STAGE_HEIGHT * scale }}>
    <div data-navbar-preview-stage style={{ width: STAGE_WIDTH, height: STAGE_HEIGHT, transform: `scale(${scale}) translateZ(0)`, transformOrigin: "top left", position: "relative", overflow: "hidden", background: "linear-gradient(160deg,#0b1f4a 0%,#123a73 45%,#0f5132 100%)" }}>
      <Navbar {...props} />
      <p className="absolute bottom-6 left-0 right-0 text-center text-sm text-white/60">Hover or click a menu to preview its dropdown. Mobile layout: check the public site on a phone after publishing.</p>
    </div>
  </div>;
}
