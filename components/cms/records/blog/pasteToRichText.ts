/**
 * Safe paste for the Blog rich-text editor (browser only): converts clipboard HTML from Microsoft Word, Google Docs
 * or web pages into the Blog rich-text format (lib/cms/blogs/rich-text.ts). Only structure and basic emphasis
 * survive: scripts, styles, classes, event handlers, embedded/base64 images and unsafe links are dropped.
 */
import { safeRichLink } from "@/lib/cms/blogs/rich-text";

const BLOCK = new Set(["P", "DIV", "SECTION", "ARTICLE", "H1", "H2", "H3", "H4", "H5", "H6", "UL", "OL", "LI", "TABLE", "BLOCKQUOTE", "PRE"]);
const DROP = new Set(["SCRIPT", "STYLE", "META", "LINK", "TITLE", "HEAD", "IFRAME", "OBJECT", "EMBED", "SVG", "CANVAS", "TEMPLATE", "NOSCRIPT", "XML"]);
const clean = (text: string) => text.replace(/ /g, " ").replace(/[ \t\r\n]+/g, " ");

function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return clean(node.textContent ?? "").replace(/(\*\*|__|~~|\[\[)/g, "");
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as HTMLElement; const tag = el.tagName.toUpperCase();
  if (DROP.has(tag) || tag.includes(":")) return tag === "O:P" ? "" : "";
  if (tag === "BR") return "\n";
  const inner = Array.from(el.childNodes).map(inline).join("");
  if (!inner.trim()) return inner;
  const weight = el.style?.fontWeight; const italic = el.style?.fontStyle === "italic"; const underline = el.style?.textDecoration?.includes("underline");
  const wrap = (token: string, value: string) => { const lead = value.match(/^\s*/)?.[0] ?? ""; const trail = value.match(/\s*$/)?.[0] ?? ""; return `${lead}${token}${value.trim()}${token}${trail}`; };
  if (tag === "B" || tag === "STRONG" || (tag === "SPAN" && (weight === "bold" || Number(weight) >= 600))) return wrap("**", inner);
  if (tag === "I" || tag === "EM" || (tag === "SPAN" && italic)) return wrap("*", inner);
  if (tag === "U" || (tag === "SPAN" && underline)) return wrap("__", inner);
  if (tag === "S" || tag === "STRIKE" || tag === "DEL") return wrap("~~", inner);
  if (tag === "A") { const href = (el.getAttribute("href") ?? "").trim(); return href && safeRichLink(href) ? `[${inner.trim()}](${href})` : inner; }
  if (tag === "IMG") return "";
  return inner;
}

function blocks(node: Node, out: string[], depth = 0): void {
  if (node.nodeType === Node.TEXT_NODE) { const text = clean(node.textContent ?? ""); if (text.trim()) out.push(text.trim()); return; }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as HTMLElement; const tag = el.tagName.toUpperCase();
  if (DROP.has(tag) || tag.includes(":")) return;
  if (/^H[1-6]$/.test(tag)) { const level = Math.max(2, Math.min(6, Number(tag[1]) + (tag === "H1" ? 1 : 0))); out.push(`${"#".repeat(level)} ${inline(el).trim()}`); return; }
  if (tag === "UL" || tag === "OL") {
    let n = 0;
    for (const child of Array.from(el.children)) {
      if (child.tagName.toUpperCase() !== "LI") continue;
      const nested = Array.from(child.children).filter((item) => ["UL", "OL"].includes(item.tagName.toUpperCase()));
      const text = Array.from(child.childNodes).filter((item) => !nested.includes(item as Element)).map(inline).join("").trim();
      out.push(`${"  ".repeat(depth)}${tag === "OL" ? `${++n}.` : "-"} ${text}`);
      for (const list of nested) blocks(list, out, depth + 1);
    }
    return;
  }
  if (tag === "TABLE") {
    const rows = Array.from(el.querySelectorAll("tr")).slice(0, 60);
    rows.forEach((row, index) => {
      const cells = Array.from(row.children).slice(0, 12).map((cell) => inline(cell).replace(/\|/g, "/").replace(/\n/g, " ").trim());
      out.push(`| ${cells.join(" | ")} |`);
      if (index === 0 && row.querySelector("th")) out.push(`| ${cells.map(() => "---").join(" | ")} |`);
    });
    out.push("");
    return;
  }
  if (tag === "BLOCKQUOTE") { inline(el).trim().split("\n").forEach((line) => out.push(`> ${line.trim()}`)); return; }
  if (Array.from(el.childNodes).some((child) => child.nodeType === Node.ELEMENT_NODE && BLOCK.has((child as HTMLElement).tagName.toUpperCase()))) {
    for (const child of Array.from(el.childNodes)) blocks(child, out, depth);
    return;
  }
  const text = inline(el).trim();
  if (text) { out.push(text); out.push(""); }
}

export function htmlToRichText(html: string): string {
  const doc = new DOMParser().parseFromString(html.replace(/<!--[\s\S]*?-->/g, ""), "text/html");
  const out: string[] = [];
  for (const child of Array.from(doc.body.childNodes)) blocks(child, out);
  // Blank line between different block kinds so lists, tables and paragraphs stay separate.
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
