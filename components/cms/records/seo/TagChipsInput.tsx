"use client";

/**
 * Chip-style tag input (MBBS Country Page SEO tags). Enter or comma turns the typed text into a tag; Backspace on an
 * empty field or a chip's × removes one. The typed text is local state and is never rebuilt from the saved list while
 * typing (no controlled-input reset). Normalisation reuses the Blog rule `parseTags`: spaces inside a tag are kept,
 * empty entries dropped, case-insensitive duplicates ignored. Pasting "a, b" adds both.
 */
import { useState } from "react";
import { X } from "lucide-react";
import { parseTags } from "@/components/cms/records/blog/TagsTextField";

export default function TagChipsInput({ tags, onChange, max = 30, maxLength = 80, label = "Tags", placeholder = "Type a tag, then Enter or comma" }: {
  tags: string[]; onChange: (tags: string[]) => void; max?: number; maxLength?: number; label?: string; placeholder?: string;
}) {
  const [text, setText] = useState("");
  const [notice, setNotice] = useState("");

  function commit(raw: string) {
    const incoming = parseTags(raw).map((tag) => tag.slice(0, maxLength));
    if (!incoming.length) return;
    const merged = parseTags([...tags, ...incoming].join(","));
    const next = merged.slice(0, max);
    setNotice(merged.length > max ? `Up to ${max} tags.` : merged.length - tags.length < incoming.length ? "That tag is already added." : "");
    if (next.length !== tags.length) onChange(next);
  }

  return <div data-seo-field="tags">
    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-100">
      {tags.map((tag) => <span key={tag.toLocaleLowerCase()} className="inline-flex max-w-full items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-900">
        <span className="truncate">{tag}</span>
        <button type="button" aria-label={`Remove tag ${tag}`} onClick={() => onChange(tags.filter((item) => item !== tag))} className="rounded-full p-0.5 text-emerald-800 hover:bg-emerald-100"><X size={11} aria-hidden /></button>
      </span>)}
      <input
        aria-label={label} value={text} maxLength={maxLength * 4} placeholder={tags.length ? "" : placeholder}
        onChange={(event) => {
          const value = event.target.value;
          // A typed or pasted comma completes the tag(s) before it; the remainder stays as typed.
          if (value.includes(",")) { const cut = value.lastIndexOf(","); commit(value.slice(0, cut)); setText(value.slice(cut + 1)); }
          else setText(value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") { event.preventDefault(); commit(text); setText(""); }
          else if (event.key === "Backspace" && !text && tags.length) onChange(tags.slice(0, -1));
        }}
        onBlur={() => { if (text.trim()) { commit(text); setText(""); } }}
        className="min-w-[8rem] flex-1 border-0 bg-transparent px-1 py-0.5 text-sm text-slate-800 outline-none"
      />
    </div>
    {notice && <p role="status" className="mt-1 text-[11px] text-amber-700">{notice}</p>}
  </div>;
}
