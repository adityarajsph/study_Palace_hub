"use client";

/**
 * Records which call-to-action led a visitor to an enquiry form, for lead source tracking:
 * "Homepage → Register Now", "Kazan Federal University → Apply Now", … Listens for clicks on links
 * to the Contact Us page and on in-page links to a form section (#free-counselling,
 * #partner-contact). Renders nothing, so no page markup changes.
 */
import { useEffect } from "react";
import { writeLeadCta } from "@/components/leads/leadCta";

const FORM_PATHS = new Set(["/contact-us"]);
const FORM_ANCHORS = new Set(["#free-counselling", "#partner-contact"]);

export default function LeadSourceTracker() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement)) return;
      let url: URL;
      try { url = new URL(anchor.href, window.location.href); } catch { return; }
      if (url.origin !== window.location.origin) return;
      const toForm = FORM_PATHS.has(url.pathname) || (url.pathname === window.location.pathname && FORM_ANCHORS.has(url.hash));
      if (!toForm) return;
      const label = (anchor.getAttribute("aria-label") || anchor.textContent || "").replace(/\s+/g, " ").trim().slice(0, 120);
      writeLeadCta({ label: label || "Link", page: `${window.location.pathname}${window.location.search}`.slice(0, 500), target: url.pathname });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
