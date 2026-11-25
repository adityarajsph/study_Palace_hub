"use client";

/**
 * Shared "Public URL" panel for every CMS editor whose record has its own page at the root URL `/{slug}`
 * (universities, countries, country posts, Blog articles, events, Gallery albums — lib/cms/root-slugs).
 * Shows the final address, whether the slug can be used (advisory; the save API re-checks under a lock),
 * Copy URL, Open published page, and the earlier addresses that permanently redirect here.
 * It never changes the slug itself: the editor's own slug field stays the single source of the value.
 */
import { useEffect, useState } from "react";
import { rootPath, type RootSlugType } from "@/lib/cms/root-slugs/rules";

type Status = { problem: string | null; state: "available" | "current" | "taken" | "reserved" | "invalid" | "shared" | "redirect"; current: boolean; redirects: Array<{ oldPath: string; createdAt: string }> };

const STATE_LABELS: Record<Status["state"] | "checking" | "unverified" | "empty", string> = {
  checking: "Checking availability", available: "Available", current: "Current URL", taken: "Already in use", reserved: "Reserved URL",
  invalid: "Invalid slug", shared: "Shared with another page", redirect: "Used by a redirect", unverified: "Unable to verify", empty: "Slug required",
};

/** Configured public origin (NEXT_PUBLIC_SITE_URL), else this browser's origin. */
export const siteOrigin = () => (process.env.NEXT_PUBLIC_SITE_URL || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/+$/, "");

export default function RootUrlPanel({ type, id, slug, savedSlug, published, className = "" }: {
  type: RootSlugType;
  /** Record id; null/undefined for a record that is not saved yet. */
  id?: string | null;
  /** The slug currently typed in the editor. */
  slug: string;
  /** The slug saved on the live record (the published address), if any. */
  savedSlug?: string | null;
  /** Whether the record is currently public (enables "Open published page"). */
  published: boolean;
  className?: string;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [checking, setChecking] = useState(false);
  const [unverified, setUnverified] = useState(false);
  const [copied, setCopied] = useState(false);
  const value = slug.trim();
  const url = `${siteOrigin()}${rootPath(value || "…")}`;

  useEffect(() => {
    if (!value) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setChecking(true);
      try {
        const query = new URLSearchParams({ slug: value, type, ...(id ? { id } : {}), ...(savedSlug ? { savedSlug } : {}) });
        const response = await fetch(`/api/admin/root-slugs?${query}`, { cache: "no-store", signal: controller.signal });
        if (response.ok) { setStatus((await response.json()).data as Status); setUnverified(false); }
        else { setStatus(null); setUnverified(true); }
      } catch { if (!controller.signal.aborted) { setStatus(null); setUnverified(true); } /* the save API still validates */ }
      finally { if (!controller.signal.aborted) setChecking(false); }
    }, 400);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [value, type, id, savedSlug]);

  async function copy() {
    try { await navigator.clipboard.writeText(`${siteOrigin()}/${savedSlug || value}`); setCopied(true); window.setTimeout(() => setCopied(false), 1500); }
    catch { setCopied(false); }
  }

  const state = !value ? "empty" : checking ? "checking" : unverified ? "unverified" : status?.state ?? "checking";
  const tone = state === "checking" || state === "empty" ? "text-slate-500" : state === "unverified" || state === "shared" ? "text-amber-800" : status?.problem ? "text-rose-700" : "text-emerald-800";
  const message = !value ? "Enter a URL slug." : state === "checking" ? "Checking availability…"
    : state === "unverified" ? "Availability could not be checked right now. The URL is still validated when you save."
    : status?.problem ?? (status?.current ? "This is the page's current URL." : "Available — this URL is free.");

  return (
    <div className={`rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs ${className}`} data-testid="root-url-panel">
      <p className="font-semibold text-slate-700">Public URL</p>
      <p className="mt-1 break-all font-mono text-[11px] text-slate-800">{url}</p>
      <p className={`mt-1.5 leading-4 ${tone}`} role="status" aria-live="polite" data-state={state}><span className="font-semibold">{STATE_LABELS[state]}</span>{state !== "checking" && state !== "empty" ? ` — ${message}` : ""}</p>
      {savedSlug && value && savedSlug !== value && published && (
        <p className="mt-1.5 rounded-md bg-amber-50 px-2 py-1.5 leading-4 text-amber-900">When this change goes live, /{savedSlug} will permanently redirect to /{value}.</p>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" onClick={() => void copy()} disabled={!value && !savedSlug} className="rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">{copied ? "Copied" : "Copy URL"}</button>
        {published && savedSlug && <a href={`/${savedSlug}`} target="_blank" rel="noopener noreferrer" className="rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100">Open published page</a>}
      </div>
      {status && status.redirects.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer font-semibold text-slate-600">Earlier URLs redirecting here ({status.redirects.length})</summary>
          <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-slate-600">{status.redirects.map((item) => <li key={item.oldPath}>{item.oldPath}</li>)}</ul>
        </details>
      )}
    </div>
  );
}
