/**
 * Blog Table / Comparison Table helpers: the stored format stays the existing pipe-separated row list
 * (`content.rows: string[]`, one row per entry, cells separated by `|`), so existing articles load and
 * render unchanged. Literal pipes inside a cell are escaped as `\|` by the visual editor and shown as
 * `|` again when parsed, so cell text can never silently corrupt the grid.
 * Limits mirror the site-pages table schema: up to 60 rows, 12 columns, 2000 characters per cell.
 */
export const MAX_TABLE_ROWS = 60;
export const MAX_TABLE_COLUMNS = 12;
export const MAX_TABLE_CELL = 2000;

/** `\|` inside a cell means a literal pipe character. */
export const escapeTableCell = (value: string) => value.replace(/\|/g, "\\|");
export const unescapeTableCell = (value: string) => value.replace(/\\\|/g, "|");

/** One stored row -> cells (splits on unescaped pipes, trims, keeps empty cells). */
export const splitTableRow = (row: string) => row.split(/(?<!\\)\|/).map((cell) => unescapeTableCell(cell.trim()));

/** All stored rows -> the rectangular-ish grid used by the editor and renderer. */
export const parseTableRows = (rows: string[]) => rows.map(splitTableRow);

/** Cells -> one stored row. */
export const serializeTableRow = (cells: string[]) => cells.map(escapeTableCell).join(" | ");

/** Grid -> stored rows (serializes every row, including all-empty ones, so dimensions survive a save). */
export const serializeTableRows = (grid: string[][]) => grid.map(serializeTableRow);

/** Widest row of the grid (at least 1), so a ragged legacy table edits as a rectangular one. */
export const tableColumnCount = (grid: string[][]) => grid.reduce((width, row) => Math.max(width, row.length), 1);
