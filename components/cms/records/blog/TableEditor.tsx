"use client";

/**
 * Visual table editor for the Blog Page Builder's Table and Comparison Table blocks. Replaces the
 * pipe-separated text area: rows, columns, a header-row toggle and every cell are edited directly in
 * a grid, while the stored format stays the existing `content.rows: string[]` (see lib/cms/blogs/table.ts).
 * Links keep working through the same internal link picker the other Blog editors use; the markdown
 * lands in the focused cell and the preview renders it.
 */
import { useRef, useState } from "react";
import { Link2 } from "lucide-react";
import InternalLinkPickerModal from "./InternalLinkPickerModal";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import { MAX_TABLE_CELL, MAX_TABLE_COLUMNS, MAX_TABLE_ROWS, serializeTableRows, splitTableRow, tableColumnCount } from "@/lib/cms/blogs/table";

const cellInput = "w-full min-w-24 rounded border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";
const toolButton = "inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40";

type Props = {
  rows: string[];
  headerRow: boolean;
  onRows: (rows: string[]) => void;
  onHeaderRow: (value: boolean) => void;
  errorBase: string;
  errors: Record<string, string>;
};

export default function TableEditor({ rows, headerRow, onRows, onHeaderRow, errorBase, errors }: Props) {
  const { confirm } = useAdminFeedback();
  const grid = rows.map(splitTableRow);
  const columnCount = tableColumnCount(grid);
  const [focus, setFocus] = useState<{ r: number; c: number; start: number; end: number } | null>(null);
  const [showLinkPicker, setShowLinkPicker] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);


  const setCell = (r: number, c: number, value: string) => {
    const next = grid.map((row) => [...row]);
    while (next[r].length <= c) next[r].push("");
    next[r][c] = value;
    onRows(serializeTableRows(next));
  };

  /** Pad every row to `width` (preserving content) / drop cells beyond it. */
  const resizeColumns = (width: number) => {
    const next = grid.map((row) => { const copy = [...row]; while (copy.length < width) copy.push(""); return copy.slice(0, width); });
    onRows(serializeTableRows(next));
  };

  const resizeRows = (count: number) => {
    const width = columnCount;
    const next = grid.map((row) => { const copy = [...row]; while (copy.length < width) copy.push(""); return copy; });
    while (next.length < count) next.push(Array.from({ length: width }, () => ""));
    onRows(serializeTableRows(next.slice(0, count)));
  };

  const changeColumns = async (width: number) => {
    if (width < columnCount) {
      const losing = grid.some((row) => row.slice(width).some((cell) => cell.trim() !== ""));
      if (losing && !await confirm({ title: `Remove columns ${width + 1}–${columnCount}?`, message: `Some cells in columns ${width + 1}–${columnCount} still have content. Shrinking the table to ${width} columns removes them from this table (the saved article keeps its previous version until you save).`, confirmLabel: "Shrink table", danger: true })) return;
    }
    resizeColumns(width);
  };

  const changeRows = async (count: number) => {
    if (count < grid.length) {
      const losing = grid.slice(count).some((row) => row.some((cell) => cell.trim() !== ""));
      if (losing && !await confirm({ title: `Remove rows ${count + 1}–${grid.length}?`, message: `Rows ${count + 1}–${grid.length} still have content. Removing them drops that content from this table (the saved article keeps its previous version until you save).`, confirmLabel: "Remove rows", danger: true })) return;
    }
    resizeRows(count);
  };

  const addRow = () => resizeRows(grid.length + 1);
  const addColumn = () => resizeColumns(columnCount + 1);
  const removeRow = async () => {
    const last = grid.length - 1;
    if (last <= 0) return;
    if (grid[last].some((cell) => cell.trim() !== "") && !await confirm({ title: `Remove row ${grid.length}?`, message: "The last row still has content. Removing it drops that content from this table (the saved article keeps its previous version until you save).", confirmLabel: "Remove row", danger: true })) return;
    resizeRows(last);
  };
  const removeColumn = async () => {
    const last = columnCount - 1;
    if (last <= 0) return;
    if (grid.some((row) => (row[last] ?? "").trim() !== "") && !await confirm({ title: `Remove column ${columnCount}?`, message: "The last column still has content. Removing it drops that content from this table (the saved article keeps its previous version until you save).", confirmLabel: "Remove column", danger: true })) return;
    resizeColumns(last);
  };

  const insertLink = (url: string, text: string) => {
    const raw = focus ?? { r: 0, c: 0, start: 0, end: 0 };
    const target = { r: Math.min(raw.r, grid.length - 1), c: Math.min(raw.c, columnCount - 1), start: raw.start, end: raw.end };
    const current = (grid[target.r]?.[target.c] ?? "");
    const markdown = `[${text}](${url})`;
    const next = current.slice(0, target.start) + markdown + current.slice(target.end);
    setCell(target.r, target.c, next.slice(0, MAX_TABLE_CELL));
    setShowLinkPicker(false);
  };

  const cellError = (r: number) => errors[`${errorBase}.content.rows.${r}`] ?? errors[`${errorBase}.content.rows`];
  const rowErrors = grid.map((_, r) => cellError(r)).filter(Boolean);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-semibold text-slate-700">Rows
          <input aria-label="Number of table rows" type="number" min={1} max={MAX_TABLE_ROWS} value={grid.length}
            onChange={(event) => { const value = Math.max(1, Math.min(MAX_TABLE_ROWS, Number(event.target.value) || 1)); void changeRows(value); }}
            className={`${cellInput} mt-1 w-20`} />
        </label>
        <label className="text-xs font-semibold text-slate-700">Columns
          <input aria-label="Number of table columns" type="number" min={1} max={MAX_TABLE_COLUMNS} value={columnCount}
            onChange={(event) => { const value = Math.max(1, Math.min(MAX_TABLE_COLUMNS, Number(event.target.value) || 1)); void changeColumns(value); }}
            className={`${cellInput} mt-1 w-20`} />
        </label>
        <label className="flex items-center gap-2 pb-1 text-xs font-semibold text-slate-700">
          <input aria-label="First row is the table header" type="checkbox" checked={headerRow} onChange={(event) => onHeaderRow(event.target.checked)} className="size-4 accent-emerald-700" />
          Header row
        </label>
        <span className="flex flex-wrap gap-1.5 pb-0.5">
          <button type="button" onClick={addRow} disabled={grid.length >= MAX_TABLE_ROWS} className={toolButton}>+ Row</button>
          <button type="button" onClick={removeRow} disabled={grid.length <= 1} className={toolButton}>− Row</button>
          <button type="button" onClick={addColumn} disabled={columnCount >= MAX_TABLE_COLUMNS} className={toolButton}>+ Column</button>
          <button type="button" onClick={removeColumn} disabled={columnCount <= 1} className={toolButton}>− Column</button>
        </span>
      </div>
      <p className="text-[11px] leading-4 text-slate-500">
        {headerRow ? `${grid.length} rows including the header row.` : `${grid.length} body rows (header row off).`}
        {" "}Header cells are shaded. Links use the link button below.
      </p>
      <div ref={gridRef} className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-max border-collapse text-left">
          <tbody>
            {grid.map((row, r) => <tr key={r} className="border-b border-slate-100 last:border-b-0">
              <th scope="row" className="whitespace-nowrap bg-slate-50/80 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">{headerRow && r === 0 ? "Header" : `Row ${headerRow ? r : r + 1}`}</th>
              {Array.from({ length: columnCount }, (_, c) => {
                const value = row[c] ?? "";
                return <td key={c} className="p-1">
                  <input aria-label={`Table cell row ${r + 1} column ${c + 1}`} value={value} maxLength={2000}
                    onChange={(event) => setCell(r, c, event.target.value)}
                    onFocus={(event) => setFocus({ r, c, start: event.target.selectionStart, end: event.target.selectionEnd })}
                    onSelect={(event) => { const el = event.target as HTMLInputElement; setFocus({ r, c, start: el.selectionStart, end: el.selectionEnd }); }}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") { (event.target as HTMLInputElement).blur(); event.stopPropagation(); }
                      const el = event.target as HTMLInputElement;
                      if (event.key === "Enter") { event.preventDefault(); if (r + 1 < grid.length) gridRef.current?.querySelector<HTMLInputElement>(`input[aria-label="Table cell row ${r + 2} column ${c + 1}"]`)?.focus(); }
                      else if (event.key === "Tab" && !event.shiftKey && c + 1 >= columnCount && r + 1 < grid.length) { event.preventDefault(); gridRef.current?.querySelector<HTMLInputElement>(`input[aria-label="Table cell row ${r + 2} column 1"]`)?.focus(); }
                      else if (event.key === "Tab" && event.shiftKey && c === 0 && r > 0) { event.preventDefault(); gridRef.current?.querySelector<HTMLInputElement>(`input[aria-label="Table cell row ${r} column ${columnCount}"]`)?.focus(); }
                      else setFocus({ r, c, start: el.selectionStart, end: el.selectionEnd });
                    }}
                    className={`${cellInput} ${headerRow && r === 0 ? "border-slate-300 bg-slate-50 font-semibold text-slate-900" : ""}`} />
                </td>;
              })}
            </tr>)}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setShowLinkPicker(true)} disabled={!focus} title="Add a link inside the selected cell"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"><Link2 size={13} />Add link in selected cell</button>
        <span className="text-[11px] text-slate-500">Click a cell, then add a link ({`[text](url)`} markdown). A | typed in a cell is kept as text.</span>
      </div>
      {rowErrors.map((message, index) => <p key={index} role="alert" className="text-[11px] text-rose-700">{message}</p>)}
      {showLinkPicker && <InternalLinkPickerModal selectedText={(focus ? grid[focus.r]?.[focus.c] ?? "" : "").slice(focus?.start ?? 0, focus?.end ?? 0)} onSelect={(selection) => insertLink(selection.url, selection.text)} onCancel={() => setShowLinkPicker(false)} />}
    </div>
  );
}
