"use client";

/**
 * Formatting toolbar + textarea for the Blog "Rich text" block. Edits the stored rich-text source
 * (lib/cms/blogs/rich-text.ts) with whitelisted tokens, keeps the selection after every command and converts
 * pasted Word / web HTML safely (pasteToRichText). The canvas renders the same source instantly.
 */
import { useRef, useState, type ClipboardEvent, type ReactNode } from "react";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Eraser, Highlighter, Image as ImageIcon, IndentDecrease,
  IndentIncrease, Italic, Link2, List, ListOrdered, Quote, Redo2, Strikethrough, Table, Underline, Undo2,
} from "lucide-react";
import MediaPicker from "@/components/cms/records/MediaPicker";
import InternalLinkPickerModal from "@/components/cms/records/blog/InternalLinkPickerModal";
import { RICH_TEXT_FONTS } from "@/lib/cms/blogs/rich-text";
import { htmlToRichText } from "@/components/cms/records/blog/pasteToRichText";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { size } from "@/lib/cms/image-guidance";

const field = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";
function Tool({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" title={label} aria-label={label} onMouseDown={(event) => event.preventDefault()} onClick={onClick} className="grid size-8 shrink-0 place-items-center rounded-md text-slate-600 hover:bg-white hover:text-emerald-800">{children}</button>;
}
const LINE_PREFIX = /^(\s*)(#{1,6}\s+|>\s?|[-*]\s+|\d{1,3}[.)]\s+)?/;
const STRIP = /\[\[\/?(?:color|mark|font|size|weight)(?:=[^\]]*)?\]\]|\*\*|__|~~/g;

export default function RichTextToolbar({ value, onChange, label, onUndo, onRedo, error }: { value: string; onChange: (value: string) => void; label: string; onUndo: () => void; onRedo: () => void; error?: string }) {
  const { notify } = useAdminFeedback();
  const area = useRef<HTMLTextAreaElement>(null);
  const [imagePanel, setImagePanel] = useState(false);
  const [image, setImage] = useState({ src: "", alt: "", caption: "" });
  const [showLinkPicker, setShowLinkPicker] = useState(false);
  const [selectedForLink, setSelectedForLink] = useState("");

  const commit = (next: string, start: number, end: number) => { onChange(next); requestAnimationFrame(() => { area.current?.focus(); area.current?.setSelectionRange(start, end); }); };
  const range = () => { const el = area.current; return { start: el?.selectionStart ?? value.length, end: el?.selectionEnd ?? value.length }; };
  /** Wraps the selection (or a placeholder) with an opening and closing token. */
  function wrap(open: string, close = open, placeholder = "text") {
    const { start, end } = range(); const selected = value.slice(start, end) || placeholder;
    commit(`${value.slice(0, start)}${open}${selected}${close}${value.slice(end)}`, start + open.length, start + open.length + selected.length);
  }
  /** Applies a per-line transformation to every line touched by the selection. */
  function lines(transform: (line: string, index: number) => string) {
    const { start, end } = range();
    const from = value.lastIndexOf("\n", start - 1) + 1; const toIndex = value.indexOf("\n", end); const to = toIndex < 0 ? value.length : toIndex;
    const block = value.slice(from, to).split("\n").map(transform).join("\n");
    commit(`${value.slice(0, from)}${block}${value.slice(to)}`, from, from + block.length);
  }
  const blockPrefix = (prefix: string) => lines((line, index) => { const body = line.replace(/^(\[\[(?:align|indent)=[^\]]+\]\]\s*)*/, "").replace(LINE_PREFIX, ""); return `${prefix === "1. " ? `${index + 1}. ` : prefix}${body}`; });
  const align = (value: string) => lines((line) => { const rest = line.replace(/^\[\[align=[a-z]+\]\]\s*/, ""); return value === "left" ? rest : `[[align=${value}]]${rest}`; });
  function indent(delta: 1 | -1) {
    lines((line) => {
      if (/^\s*([-*]|\d{1,3}[.)])\s+/.test(line)) return delta > 0 ? `  ${line}` : line.replace(/^ {1,2}/, "");
      const current = Number(/\[\[indent=([1-4])\]\]/.exec(line)?.[1] ?? 0); const next = Math.max(0, Math.min(4, current + delta)); const rest = line.replace(/\[\[indent=[1-4]\]\]\s*/, "");
      return next ? `[[indent=${next}]]${rest}` : rest;
    });
  }
  function link() {
    const { start, end } = range();
    const selected = value.slice(start, end);
    if (!selected) return;
    setSelectedForLink(selected);
    setShowLinkPicker(true);
  }

  const insertLink = (url: string, text: string) => {
    const { start, end } = range();
    const markdown = `[${text}](${url})`;
    commit(`${value.slice(0, start)}${markdown}${value.slice(end)}`, start + 1, start + 1 + text.length);
    setShowLinkPicker(false);
  };
  function insertBlock(text: string) {
    const { end } = range(); const before = value.slice(0, end); const pad = before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
    const next = `${before}${pad}${text}\n\n${value.slice(end).replace(/^\n+/, "")}`; const at = before.length + pad.length;
    commit(next, at, at + text.length);
  }
  /** Table helpers: operate on the table (consecutive "|" lines) around the cursor. */
  function tableAround() {
    const all = value.split("\n"); const { start } = range(); let offset = 0; let current = 0;
    for (let i = 0; i < all.length; i++) { if (start <= offset + all[i].length) { current = i; break; } offset += all[i].length + 1; current = i; }
    if (!all[current]?.trim().startsWith("|")) return null;
    let first = current; while (first > 0 && all[first - 1].trim().startsWith("|")) first--;
    let last = current; while (last < all.length - 1 && all[last + 1].trim().startsWith("|")) last++;
    const column = Math.max(0, (all[current].slice(0, Math.max(0, start - offset)).match(/\|/g)?.length ?? 1) - 1);
    return { all, first, last, current, column };
  }
  const cells = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
  const row = (items: string[]) => `| ${items.join(" | ")} |`;
  const isSeparator = (line: string) => /^\|?\s*:?-{3,}/.test(line.trim());
  function table(action: "row" | "column" | "delete-row" | "delete-column") {
    const found = tableAround(); if (!found) { notify("warning", "Place the text cursor inside a table first."); return; }
    const { all, first, last, current, column } = found; const rows = all.slice(first, last + 1);
    let next = rows;
    if (action === "row") { const width = cells(rows[0]).length; next = [...rows.slice(0, current - first + 1), row(Array(width).fill(" ")), ...rows.slice(current - first + 1)]; }
    if (action === "delete-row" && !isSeparator(all[current]) && rows.length > 1) next = rows.filter((_, index) => index !== current - first);
    if (action === "column") next = rows.map((line) => { const items = cells(line); items.splice(column + 1, 0, isSeparator(line) ? "---" : " "); return row(items); });
    if (action === "delete-column" && cells(rows[0]).length > 1) next = rows.map((line) => row(cells(line).filter((_, index) => index !== column)));
    const updated = [...all.slice(0, first), ...next, ...all.slice(last + 1)].join("\n");
    commit(updated, range().start, range().start);
  }
  function clearFormatting() {
    const { start, end } = range(); if (start === end) return;
    const cleaned = value.slice(start, end).replace(STRIP, "").replace(/(^|[^*])\*([^*\n]+)\*/g, "$1$2");
    commit(`${value.slice(0, start)}${cleaned}${value.slice(end)}`, start, start + cleaned.length);
  }
  function paste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const html = event.clipboardData.getData("text/html"); if (!html) return; // plain text pastes normally
    event.preventDefault();
    const converted = htmlToRichText(html); const { start, end } = range();
    commit(`${value.slice(0, start)}${converted}${value.slice(end)}`, start + converted.length, start + converted.length);
  }
  const select = "h-8 rounded-md border border-slate-200 bg-white px-1.5 text-xs text-slate-700";

  return <div className="space-y-2" data-rich-text-editor>
    <div className="flex flex-wrap items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-1" role="toolbar" aria-label="Rich text formatting">
      <select aria-label="Text style" defaultValue="" onChange={(event) => { const level = event.target.value; event.target.value = ""; if (level === "p") blockPrefix(""); else if (level) blockPrefix(`${"#".repeat(Number(level))} `); }} className={select}>
        <option value="" disabled>Style</option><option value="p">Paragraph</option>{[2, 3, 4, 5, 6].map((level) => <option key={level} value={level}>Heading {level}</option>)}
      </select>
      <Tool label="Bold" onClick={() => wrap("**")}><Bold size={15} /></Tool>
      <Tool label="Italic" onClick={() => wrap("*")}><Italic size={15} /></Tool>
      <Tool label="Underline" onClick={() => wrap("__")}><Underline size={15} /></Tool>
      <Tool label="Strikethrough" onClick={() => wrap("~~")}><Strikethrough size={15} /></Tool>
      <select aria-label="Text font" defaultValue="" onChange={(event) => { const font = event.target.value; event.target.value = ""; if (font) wrap(`[[font=${font}]]`, "[[/font]]"); }} className={select}><option value="" disabled>Font</option>{RICH_TEXT_FONTS.map((font) => <option key={font}>{font}</option>)}</select>
      <select aria-label="Text size" defaultValue="" onChange={(event) => { const size = event.target.value; event.target.value = ""; if (size) wrap(`[[size=${size}]]`, "[[/size]]"); }} className={select}><option value="" disabled>Size</option>{[12, 14, 16, 18, 20, 24, 28, 32].map((size) => <option key={size} value={size}>{size}px</option>)}</select>
      <select aria-label="Text weight" defaultValue="" onChange={(event) => { const weight = event.target.value; event.target.value = ""; if (weight) wrap(`[[weight=${weight}]]`, "[[/weight]]"); }} className={select}><option value="" disabled>Weight</option>{[300, 400, 500, 600, 700, 800].map((weight) => <option key={weight} value={weight}>{weight}</option>)}</select>
      <label title="Text colour" className="relative grid size-8 cursor-pointer place-items-center rounded-md hover:bg-white"><span className="text-sm font-bold text-slate-700 underline decoration-emerald-600 decoration-2">A</span><input aria-label="Text colour" type="color" defaultValue="#0b7a3b" onChange={(event) => wrap(`[[color=${event.target.value}]]`, "[[/color]]")} className="absolute inset-0 cursor-pointer opacity-0" /></label>
      <label title="Highlight colour" className="relative grid size-8 cursor-pointer place-items-center rounded-md hover:bg-white"><Highlighter size={15} className="text-slate-600" /><input aria-label="Highlight colour" type="color" defaultValue="#fff3a3" onChange={(event) => wrap(`[[mark=${event.target.value}]]`, "[[/mark]]")} className="absolute inset-0 cursor-pointer opacity-0" /></label>
      <span className="mx-0.5 h-5 w-px bg-slate-200" aria-hidden />
      <Tool label="Align left" onClick={() => align("left")}><AlignLeft size={15} /></Tool>
      <Tool label="Align centre" onClick={() => align("center")}><AlignCenter size={15} /></Tool>
      <Tool label="Align right" onClick={() => align("right")}><AlignRight size={15} /></Tool>
      <Tool label="Justify" onClick={() => align("justify")}><AlignJustify size={15} /></Tool>
      <Tool label="Bulleted list" onClick={() => blockPrefix("- ")}><List size={15} /></Tool>
      <Tool label="Numbered list" onClick={() => blockPrefix("1. ")}><ListOrdered size={15} /></Tool>
      <Tool label="Decrease indent" onClick={() => indent(-1)}><IndentDecrease size={15} /></Tool>
      <Tool label="Increase indent" onClick={() => indent(1)}><IndentIncrease size={15} /></Tool>
      <span className="mx-0.5 h-5 w-px bg-slate-200" aria-hidden />
      <Tool label="Add hyperlink" onClick={link}><Link2 size={15} /></Tool>
      <Tool label="Blockquote" onClick={() => blockPrefix("> ")}><Quote size={15} /></Tool>
      <Tool label="Insert image" onClick={() => setImagePanel((open) => !open)}><ImageIcon size={15} /></Tool>
      <Tool label="Insert table" onClick={() => insertBlock("| Heading 1 | Heading 2 |\n| --- | --- |\n| Cell | Cell |")}><Table size={15} /></Tool>
      <Tool label="Clear formatting" onClick={clearFormatting}><Eraser size={15} /></Tool>
      <Tool label="Undo text change" onClick={onUndo}><Undo2 size={15} /></Tool>
      <Tool label="Redo text change" onClick={onRedo}><Redo2 size={15} /></Tool>
    </div>
    <div className="flex flex-wrap gap-1 text-[11px]" aria-label="Table tools">
      {([["row", "+ Row"], ["column", "+ Column"], ["delete-row", "− Row"], ["delete-column", "− Column"]] as const).map(([action, text]) => <button key={action} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => table(action)} className="rounded border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-600 hover:border-emerald-400">{text}</button>)}
      <span className="self-center text-slate-400">Table: place the cursor in a row</span>
    </div>
    {imagePanel && <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3" aria-label="Insert image into text">
      <MediaPicker label="Inline image" recommended={size(1700)} value={image.src} onChange={(src) => setImage({ ...image, src })} folder="/blog/articles/" usage="general" />
      <input aria-label="Inline image alternative text" placeholder="Alternative text (required)" value={image.alt} onChange={(event) => setImage({ ...image, alt: event.target.value })} className={field} />
      <input aria-label="Inline image caption" placeholder="Caption (optional)" value={image.caption} onChange={(event) => setImage({ ...image, caption: event.target.value.replace(/"/g, "'") })} className={field} />
      <div className="flex gap-2"><button type="button" disabled={!image.src || !image.alt.trim()} onClick={() => { insertBlock(`![${image.alt.replace(/[\]\n]/g, " ").trim()}](${image.src}${image.caption.trim() ? ` "${image.caption.trim()}"` : ""})`); setImage({ src: "", alt: "", caption: "" }); setImagePanel(false); }} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40">Add image to text</button><button type="button" onClick={() => setImagePanel(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold">Cancel</button></div>
    </div>}
    <label className="block text-xs font-semibold text-slate-700">Text{error && <span className="ml-2 font-normal text-rose-700">{error}</span>}
      <textarea ref={area} aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} onPaste={paste} rows={10} placeholder="Write your article content… Paste from Word keeps headings, lists, tables and links." className={`${field} mt-1.5 resize-y font-mono text-[13px] leading-6`} />
    </label>
    {showLinkPicker && (
      <InternalLinkPickerModal
        selectedText={selectedForLink}
        onSelect={(selection) => insertLink(selection.url, selection.text)}
        onCancel={() => setShowLinkPicker(false)}
      />
    )}
  </div>;
}
