"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { SearchResult } from "@/lib/search/keywords";

/** Shared behavior for the existing homepage and footer inputs. No persistent search data. */
export function usePublicSearch(value: string) {
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [response, setResponse] = useState<{ query: string; results: SearchResult[]; error: string }>({ query: "", results: [], error: "" });
  const query = value.trim();
  const eligible = query.length >= 2;
  const current = response.query === query;
  const results = current ? response.results : [];
  const loading = eligible && !current;

  useEffect(() => {
    if (!eligible || !open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (!res.ok) throw new Error("Search unavailable");
        const data: { results?: SearchResult[] } = await res.json();
        if (!controller.signal.aborted) setResponse({ query, results: Array.isArray(data.results) ? data.results : [], error: "" });
      } catch {
        if (!controller.signal.aborted) setResponse({ query, results: [], error: "Search is temporarily unavailable. Please try again." });
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, eligible, open]);

  const focusInput = () => input.current?.focus();
  const submit = () => {
    if (open && results.length) {
      setOpen(false);
      router.push(results[active >= 0 && active < results.length ? active : 0].url);
    } else setOpen(true);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") { event.preventDefault(); setOpen(false); setActive(-1); }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault(); setOpen(true);
      setActive((previous) => results.length ? (previous + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length : -1);
    }
    if (event.key === "Enter") { event.preventDefault(); submit(); }
  };
  useEffect(() => {
    if (open && active >= 0) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, id, open]);

  return {
    input, id, focusInput, submit, close: () => setOpen(false), changed: () => { setOpen(true); setActive(-1); },
    inputProps: {
      role: "combobox" as const, "aria-label": "Search published pages", "aria-autocomplete": "list" as const,
      "aria-expanded": open && eligible, "aria-controls": open && eligible ? id : undefined,
      "aria-activedescendant": open && results[active] ? `${id}-${active}` : undefined,
      maxLength: 160, autoComplete: "off", onKeyDown, onFocus: () => setOpen(true),
    },
    panel: open && eligible ? <div className="absolute left-0 right-0 top-full z-[250] mt-2 max-h-[min(22rem,45vh)] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl" onMouseDown={(event) => event.preventDefault()}>
      <p role="status" className="px-4 py-2 text-sm text-slate-600">
        {loading ? "Searching…" : response.error || (results.length ? "Top matches · Enter opens a result" : "No published pages found. Try fewer keywords.")}
      </p>
      <ul id={id} role="listbox" aria-label="Published pages">
        {results.map((result, index) => <li key={result.url} role="option" aria-selected={active === index} id={`${id}-${index}`}>
          <Link href={result.url} prefetch={false} onClick={() => setOpen(false)} className={`block min-h-12 break-words px-4 py-3 hover:bg-slate-100 focus:bg-slate-100 ${active === index ? "bg-slate-100" : ""}`}>
            <span className="block font-semibold">{result.title}</span>
            <span className="block text-sm text-slate-600">{result.type.replace(/-/g, " ")}</span>
            {result.description && <span className="line-clamp-2 text-sm">{result.description}</span>}
          </Link>
        </li>)}
      </ul>
    </div> : null,
  };
}
