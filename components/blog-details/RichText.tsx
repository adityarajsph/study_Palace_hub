/**
 * Renders Blog rich text (lib/cms/blogs/rich-text.ts) as React elements: no HTML injection, unsafe links become
 * plain text, invalid style tokens are ignored and images must be site paths or Media Library files.
 * Server- and client-safe (no hooks). Plain text with blank-line paragraphs renders exactly as before.
 */
import type { CSSProperties, ReactNode } from "react";
import OptionalImage from "@/components/ui/OptionalImage";
import { isSafeCountryImage } from "@/lib/cms/validation";
import { parseInline, parseRichText, safeRichLink, validStyle, type RtInline } from "@/lib/cms/blogs/rich-text";

function inline(nodes: RtInline[], key = "i"): ReactNode[] {
  return nodes.map((node, index) => {
    const k = `${key}-${index}`;
    switch (node.t) {
      case "text": return <span key={k}>{node.v}</span>;
      case "b": return <strong key={k}>{inline(node.c, k)}</strong>;
      case "i": return <em key={k}>{inline(node.c, k)}</em>;
      case "u": return <u key={k}>{inline(node.c, k)}</u>;
      case "s": return <s key={k}>{inline(node.c, k)}</s>;
      case "a": return safeRichLink(node.href)
        ? <a key={k} href={node.href} {...(node.href.startsWith("/") ? {} : { target: "_blank", rel: "noopener noreferrer" })} className="text-emerald-800 underline underline-offset-2">{inline(node.c, k)}</a>
        : <span key={k}>{inline(node.c, k)}</span>;
      case "style": {
        if (!validStyle(node.k, node.v)) return <span key={k}>{inline(node.c, k)}</span>;
        const style: CSSProperties = node.k === "color" ? { color: node.v } : node.k === "mark" ? { backgroundColor: node.v, padding: "0 2px", borderRadius: 2 } : node.k === "font" ? { fontFamily: node.v } : node.k === "size" ? { fontSize: Number(node.v) } : { fontWeight: Number(node.v) };
        return node.k === "mark" ? <mark key={k} style={style}>{inline(node.c, k)}</mark> : <span key={k} style={style}>{inline(node.c, k)}</span>;
      }
    }
  });
}

/** Inline-only rich text (inside an existing paragraph). */
export function RichInline({ text }: { text: string }) {
  return <>{inline(parseInline(text))}</>;
}

const HEADING_CLASS: Record<number, string> = { 2: "text-2xl", 3: "text-xl", 4: "text-lg", 5: "text-base", 6: "text-sm uppercase tracking-wide" };

export default function RichText({ text, className = "" }: { text: string; className?: string }) {
  const blocks = parseRichText(text);
  return <div className={`space-y-4 leading-7 text-slate-700 ${className}`}>{blocks.map((block, index) => {
    const key = `b${index}`;
    if (block.t === "p") return <p key={key} style={{ textAlign: block.align, paddingLeft: block.indent ? block.indent * 24 : undefined }}>{block.lines.map((line, n) => <span key={n}>{n > 0 && <br />}{inline(line, `${key}-${n}`)}</span>)}</p>;
    if (block.t === "h") { const Tag = `h${block.level}` as "h2"; return <Tag key={key} className={`${HEADING_CLASS[block.level]} font-bold leading-tight text-slate-900`} style={{ textAlign: block.align }}>{inline(block.c, key)}</Tag>; }
    if (block.t === "quote") return <blockquote key={key} className="border-l-4 border-emerald-600 bg-emerald-50 px-5 py-3 italic">{block.lines.map((line, n) => <span key={n}>{n > 0 && <br />}{inline(line, `${key}-${n}`)}</span>)}</blockquote>;
    if (block.t === "list") { const List = block.ordered ? "ol" : "ul"; return <List key={key} className={`${block.ordered ? "list-decimal" : "list-disc"} space-y-1.5 pl-6`}>{block.items.map((item, n) => <li key={n} style={{ marginLeft: item.level * 20 }}>{inline(item.c, `${key}-${n}`)}</li>)}</List>; }
    if (block.t === "table") return <div key={key} className="overflow-x-auto"><table className="w-full border-collapse text-left text-sm">{block.header && block.rows[0] && <thead><tr>{block.rows[0].map((cell, n) => <th key={n} className="border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-900">{inline(cell, `${key}-h${n}`)}</th>)}</tr></thead>}<tbody>{block.rows.slice(block.header ? 1 : 0).map((row, r) => <tr key={r}>{row.map((cell, n) => <td key={n} className="border border-slate-200 px-3 py-2">{inline(cell, `${key}-${r}-${n}`)}</td>)}</tr>)}</tbody></table></div>;
    if (block.t === "img") return block.src && isSafeCountryImage(block.src) ? <figure key={key}><OptionalImage src={block.src} alt={block.alt} width={1200} height={800} sizes="(max-width: 1024px) 100vw, 800px" className="h-auto w-full rounded-xl" loading="lazy" />{block.caption && <figcaption className="mt-2 text-center text-sm text-slate-500">{block.caption}</figcaption>}</figure> : null;
    return null;
  })}</div>;
}
