import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

/** How `**bold**` looks in a given component (the original design styles it per section). */
export type InlineStyle = { strongClassName?: string; strongStyle?: CSSProperties };

const TOKEN = /(\*\*[^*\n]+?\*\*|==[^=\n]+?==|\+\+[^+\n]+?\+\+|\[[^\]\n]+\]\([^)\s]+\)|\n)/g;
const LINK = /^\[([^\]\n]+)\]\(([^)\s]+)\)$/;
const safeHref = (href: string) => (href.startsWith("/") && !href.startsWith("//")) || /^https:\/\//i.test(href) ? href : null;

/**
 * Renders the country editor's inline markup with the same elements the original country page
 * uses: **bold** -> <strong>, ==text== -> red highlight, ++text++ -> green lead-in,
 * [text](/path) -> styled link, newline -> <br>. Everything else is plain text (no HTML).
 */
export function renderMarkup(text: string, style: InlineStyle = {}): ReactNode {
  const parts = text.split(TOKEN).filter((part) => part !== "");
  return <>{parts.map((part, index) => {
    if (part === "\n") return <br key={index} />;
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) return <strong key={index} className={style.strongClassName} style={style.strongStyle}>{part.slice(2, -2)}</strong>;
    if (part.length > 4 && part.startsWith("==") && part.endsWith("==")) return <span key={index} style={{ color: "#fc5046" }}>{part.slice(2, -2)}</span>;
    if (part.length > 4 && part.startsWith("++") && part.endsWith("++")) return <span key={index} className="text-green-600 font-semibold text-lg">{part.slice(2, -2)}</span>;
    const link = LINK.exec(part);
    if (link) {
      const href = safeHref(link[2]);
      return href ? <Link key={index} href={href} className="text-[#3B82F6] font-semibold hover:underline">{link[1]}</Link> : <span key={index}>{link[1]}</span>;
    }
    return part;
  })}</>;
}
