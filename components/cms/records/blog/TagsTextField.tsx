"use client";

/**
 * Comma-separated list inputs for the Blog editor (blog tags, supporting keywords).
 *
 * The visible text is kept as typed (spaces, trailing commas and partial entries survive every keystroke). Only the
 * parsed list is sent to the parent. Each caller supplies its own `parse` rule, so existing business rules are kept:
 * - blog tags (`parseTags`): trimmed, empty entries dropped, case-insensitive duplicates removed, spaces inside an entry kept.
 * - supporting keywords: callers pass their own parser (trim, drop empties, cap) so the stored format is unchanged.
 * The text is re-synced from the saved list only when that list changes from outside (article loaded, another draft
 * selected), and is tidied on blur.
 */
import { useState, type InputHTMLAttributes } from "react";

const field = "mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";

export function parseTags(text: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of text.split(",")) {
    const tag = raw.replace(/\s+/g, " ").trim();
    if (!tag) continue;
    const key = tag.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }
  return tags;
}

function sameList(a: string[], b: string[]) {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

type TagsInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  tags: string[];
  onChange: (tags: string[]) => void;
  parse?: (text: string) => string[];
};

/** Bare comma-separated input (no label). Use inside a labelled field. */
export function TagsInput({ tags, onChange, parse = parseTags, className = field, onBlur, ...inputProps }: TagsInputProps) {
  // `draft.tags` is the list this component last sent upward. While `tags` still equals it, the typed text is shown;
  // when `tags` changes from outside, the text is rebuilt from the saved list.
  const [draft, setDraft] = useState<{ text: string; tags: string[] }>(() => ({ text: tags.join(", "), tags }));
  const text = sameList(draft.tags, tags) ? draft.text : tags.join(", ");

  return <input
    {...inputProps}
    value={text}
    onChange={(event) => {
      const value = event.target.value;
      const next = parse(value);
      setDraft({ text: value, tags: next });
      onChange(next);
    }}
    onBlur={(event) => {
      setDraft({ text: tags.join(", "), tags });
      onBlur?.(event);
    }}
    className={className}
  />;
}

/** Labelled blog tags field used by the Blog Page Builder details panel. */
export default function TagsTextField({ label, tags, onChange }: { label: string; tags: string[]; onChange: (tags: string[]) => void }) {
  return <label className="block min-w-0 text-xs font-semibold text-slate-700">{label}
    <TagsInput aria-label={label} tags={tags} onChange={onChange} parse={parseTags} placeholder="e.g. mbbs in georgia, study abroad" />
  </label>;
}
