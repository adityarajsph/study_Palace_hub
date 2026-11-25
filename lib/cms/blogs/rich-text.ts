/**
 * Blog rich-text format: the existing Markdown subset extended with safe, whitelisted tokens. Stored as plain text
 * in the block's `text` (never HTML), parsed here and rendered as React elements (components/blog-details/RichText),
 * so no markup is ever injected. The same parser feeds server validation (links, images, style values).
 *
 * Blocks (separated by blank lines):
 *   ## Heading … ###### Heading        > quote line              - bullet / 1. numbered (2 spaces per indent level)
 *   | cell | cell |  (a `| --- |` row makes the row above a header)   ![alt](/image.jpg "caption")
 *   [[align=center]] / [[indent=2]] prefix on a paragraph or heading
 * Inline:  **bold**  *italic*  __underline__  ~~strike~~  [text](/path or https://…)
 *   [[color=#0b7a3b]]…[[/color]]  [[mark=#fff3a3]]…[[/mark]]  [[font=Georgia]]…[[/font]]  [[size=20]]…[[/size]]  [[weight=700]]…[[/weight]]
 */
export type RtInline =
  | { t: "text"; v: string }
  | { t: "b" | "i" | "u" | "s"; c: RtInline[] }
  | { t: "a"; href: string; c: RtInline[] }
  | { t: "style"; k: RtStyleKey; v: string; c: RtInline[] };
export type RtStyleKey = "color" | "mark" | "font" | "size" | "weight";
export type RtAlign = "left" | "center" | "right" | "justify";
export type RtBlock =
  | { t: "p"; align?: RtAlign; indent?: number; lines: RtInline[][] }
  | { t: "h"; level: 2 | 3 | 4 | 5 | 6; align?: RtAlign; c: RtInline[] }
  | { t: "quote"; lines: RtInline[][] }
  | { t: "list"; ordered: boolean; items: Array<{ level: number; c: RtInline[] }> }
  | { t: "table"; header: boolean; rows: RtInline[][][] }
  | { t: "img"; src: string; alt: string; caption: string };

export const RICH_TEXT_FONTS = ["Inter", "Work Sans", "DM Sans", "Georgia", "Arial", "serif", "sans-serif"] as const;
const HEX = /^#[\da-f]{3}(?:[\da-f]{3})?$/i;
export function validStyle(key: RtStyleKey, value: string): boolean {
  if (key === "color" || key === "mark") return HEX.test(value);
  if (key === "font") return (RICH_TEXT_FONTS as readonly string[]).includes(value);
  const n = Number(value);
  if (key === "size") return Number.isInteger(n) && n >= 10 && n <= 72;
  return Number.isInteger(n) && n >= 300 && n <= 900 && n % 100 === 0;
}
/** Site path or HTTPS URL without credentials; anything else is rendered as plain text. */
export function safeRichLink(href: string): boolean {
  if (href.startsWith("/")) return !href.startsWith("//") && !href.includes("\\");
  try { const url = new URL(href); return url.protocol === "https:" && !url.username && !url.password; } catch { return false; }
}

const INLINE = /\[\[(color|mark|font|size|weight)=([^\]\n]{1,40})\]\]|\*\*(?=\S)|__(?=\S)|~~(?=\S)|\*(?=[^\s*])|\[([^\]\n]+)\]\(([^)\s]+)\)/;
export function parseInline(source: string, depth = 0): RtInline[] {
  const out: RtInline[] = [];
  let rest = source;
  while (rest) {
    const match = depth < 6 ? INLINE.exec(rest) : null;
    if (!match) { out.push({ t: "text", v: rest }); break; }
    if (match.index > 0) out.push({ t: "text", v: rest.slice(0, match.index) });
    const after = rest.slice(match.index + match[0].length);
    if (match[1]) { // [[key=value]] … [[/key]]
      const close = after.indexOf(`[[/${match[1]}]]`);
      if (close < 0) { out.push({ t: "text", v: match[0] }); rest = after; continue; }
      out.push({ t: "style", k: match[1] as RtStyleKey, v: match[2].trim(), c: parseInline(after.slice(0, close), depth + 1) });
      rest = after.slice(close + match[1].length + 5); continue;
    }
    if (match[3] !== undefined) { out.push({ t: "a", href: match[4], c: parseInline(match[3], depth + 1) }); rest = after; continue; }
    const marker = match[0]; const close = after.indexOf(marker);
    if (close <= 0) { out.push({ t: "text", v: marker }); rest = after; continue; }
    const type = marker === "**" ? "b" : marker === "__" ? "u" : marker === "~~" ? "s" : "i";
    out.push({ t: type, c: parseInline(after.slice(0, close), depth + 1) });
    rest = after.slice(close + marker.length);
  }
  return out;
}

function prefix(line: string): { align?: RtAlign; indent?: number; rest: string } {
  let rest = line; let align: RtAlign | undefined; let indent: number | undefined;
  for (let guard = 0; guard < 2; guard++) {
    const a = /^\[\[align=(left|center|right|justify)\]\]\s*/.exec(rest); if (a) { align = a[1] as RtAlign; rest = rest.slice(a[0].length); continue; }
    const i = /^\[\[indent=([1-4])\]\]\s*/.exec(rest); if (i) { indent = Number(i[1]); rest = rest.slice(i[0].length); continue; }
  }
  return { align, indent, rest };
}
const LIST = /^(\s*)([-*]|\d{1,3}[.)])\s+(.*)$/;
const IMAGE = /^!\[([^\]\n]*)\]\(([^)\s]+)(?:\s+"([^"\n]*)")?\)\s*$/;
const splitRow = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());

export function parseRichText(source: string): RtBlock[] {
  const lines = String(source ?? "").replace(/\r\n?/g, "\n").split("\n");
  const blocks: RtBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const image = IMAGE.exec(line.trim());
    if (image) { blocks.push({ t: "img", alt: image[1], src: image[2], caption: image[3] ?? "" }); i++; continue; }
    if (line.trim().startsWith("|")) {
      const rows: string[] = []; while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(lines[i++]);
      const separator = rows.findIndex((row) => /^\|?\s*:?-{3,}/.test(row.trim()));
      const header = separator === 1;
      blocks.push({ t: "table", header, rows: rows.filter((_, index) => index !== separator).slice(0, 60).map((row) => splitRow(row).slice(0, 12).map((cell) => parseInline(cell))) });
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quote: RtInline[][] = []; while (i < lines.length && /^>\s?/.test(lines[i])) quote.push(parseInline(lines[i++].replace(/^>\s?/, "")));
      blocks.push({ t: "quote", lines: quote }); continue;
    }
    if (LIST.test(line)) {
      const first = LIST.exec(line)!; const ordered = /\d/.test(first[2]);
      const items: Array<{ level: number; c: RtInline[] }> = [];
      while (i < lines.length && LIST.test(lines[i])) {
        const m = LIST.exec(lines[i])!; if (/\d/.test(m[2]) !== ordered && items.length) break;
        items.push({ level: Math.min(4, Math.floor(m[1].replace(/\t/g, "  ").length / 2)), c: parseInline(m[3]) }); i++;
      }
      blocks.push({ t: "list", ordered, items }); continue;
    }
    const { align, indent, rest } = prefix(line);
    const heading = /^(#{1,6})\s+(.*)$/.exec(rest);
    if (heading) { blocks.push({ t: "h", level: Math.min(6, Math.max(2, heading[1].length)) as 2 | 3 | 4 | 5 | 6, align, c: parseInline(heading[2]) }); i++; continue; }
    const paragraph: RtInline[][] = [parseInline(rest)]; i++;
    while (i < lines.length && lines[i].trim() && !LIST.test(lines[i]) && !/^>\s?/.test(lines[i]) && !lines[i].trim().startsWith("|") && !IMAGE.test(lines[i].trim()) && !/^(\[\[(align|indent)=[^\]]+\]\]\s*)*#{1,6}\s/.test(lines[i])) paragraph.push(parseInline(lines[i++]));
    blocks.push({ t: "p", align, indent, lines: paragraph });
  }
  return blocks;
}

/** Every link target, image source and style value in a rich-text source (for server validation). */
export function richTextReferences(source: string): { links: string[]; images: string[]; invalidStyles: string[] } {
  const links: string[] = []; const images: string[] = []; const invalidStyles: string[] = [];
  const walk = (nodes: RtInline[]) => { for (const node of nodes) {
    if (node.t === "a") { links.push(node.href); walk(node.c); }
    else if (node.t === "style") { if (!validStyle(node.k, node.v)) invalidStyles.push(`${node.k}=${node.v}`); walk(node.c); }
    else if (node.t !== "text") walk(node.c);
  } };
  for (const block of parseRichText(source)) {
    if (block.t === "img") images.push(block.src);
    else if (block.t === "p" || block.t === "quote") block.lines.forEach(walk);
    else if (block.t === "h") walk(block.c);
    else if (block.t === "list") block.items.forEach((item) => walk(item.c));
    else if (block.t === "table") block.rows.forEach((row) => row.forEach(walk));
  }
  return { links, images, invalidStyles };
}

/** Plain text of a rich-text source (reading time, SEO checks). */
export function richTextPlain(source: string): string {
  return String(source ?? "").replace(/\[\[\/?[a-z]+(?:=[^\]]*)?\]\]/g, "").replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/(\*\*|__|~~|\*)/g, "").replace(/^[#>\-|\s]+/gm, "");
}

/** Image URLs inside every rich-text block of an article / template (for the Media Library existence check). */
export function inlineRichTextImages(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) { for (const item of value) inlineRichTextImages(item, out); return out; }
  if (!value || typeof value !== "object") return out;
  const record = value as Record<string, unknown>;
  if (record.type === "rich-text" && record.content && typeof (record.content as Record<string, unknown>).text === "string") out.push(...richTextReferences((record.content as Record<string, string>).text).images);
  for (const child of Object.values(record)) if (child && typeof child === "object") inlineRichTextImages(child, out);
  return out;
}
