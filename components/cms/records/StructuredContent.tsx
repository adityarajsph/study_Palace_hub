import CoordinatedVideoFrame from "@/components/ui/CoordinatedVideoFrame";
import Image from "next/image";
import type { ReactNode } from "react";
import type { JSONContent } from "@tiptap/core";
import { isOwnCloudinaryUrl } from "@/lib/cms/cloudinary-url";

type Node = { type?: string; text?: string; attrs?: Record<string, unknown>; marks?: Array<{ type?: string; attrs?: Record<string, unknown> }>; content?: Node[] };

function safeHref(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 1_000) return null;
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return value;
  try { const parsed = new URL(value); return parsed.protocol === "https:" && !parsed.username && !parsed.password ? value : null; }
  catch { return null; }
}

function safeImage(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return true;
  try {
    const parsed = new URL(value);
    const approved = new Set(["images.unsplash.com", "flagcdn.com", "www.figma.com"]);
    for (const envKey of ["CMS_S3_PUBLIC_BASE_URL", "NEXT_PUBLIC_SITE_URL"]) {
      const configured = process.env[envKey];
      if (configured) { try { approved.add(new URL(configured).hostname); } catch { /* ignored */ } }
    }
    return isOwnCloudinaryUrl(parsed) || (parsed.protocol === "https:" && !parsed.username && !parsed.password && approved.has(parsed.hostname));
  } catch { return false; }
}

function safeYoutubeEmbed(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["youtube.com", "www.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com", "youtu.be"].includes(url.hostname)) return null;
    const videoId = url.hostname === "youtu.be" ? url.pathname.split("/").filter(Boolean)[0] : url.searchParams.get("v") ?? url.pathname.match(/\/embed\/([^/]+)/)?.[1];
    return videoId && /^[A-Za-z0-9_-]{6,20}$/.test(videoId) ? `https://www.youtube-nocookie.com/embed/${videoId}?playsinline=1` : null;
  } catch { return null; }
}

function applyMarks(text: ReactNode, marks: Node["marks"]): ReactNode {
  return (marks ?? []).reduce<ReactNode>((child, mark, index) => {
    switch (mark.type) {
      case "bold": return <strong key={index}>{child}</strong>;
      case "italic": return <em key={index}>{child}</em>;
      case "underline": return <u key={index}>{child}</u>;
      case "strike": return <s key={index}>{child}</s>;
      case "code": return <code key={index} className="rounded bg-slate-100 px-1 py-0.5">{child}</code>;
      case "link": { const href = safeHref(mark.attrs?.href); return href ? <a key={index} href={href} target={mark.attrs?.target === "_blank" ? "_blank" : undefined} rel={mark.attrs?.target === "_blank" ? "noopener noreferrer nofollow" : undefined} className="font-medium text-blue-700 underline">{child}</a> : child; }
      case "textStyle": { const color = mark.attrs?.color; return typeof color === "string" && /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(color) ? <span key={index} style={{ color }}>{child}</span> : child; }
      default: return child;
    }
  }, text);
}

function renderNode(node: Node, key: string): ReactNode {
  if (node.type === "text") return <span key={key}>{applyMarks(node.text ?? "", node.marks)}</span>;
  const children = (node.content ?? []).map((child, index) => renderNode(child, `${key}.${index}`));
  const align = node.attrs?.textAlign;
  const style = ["left", "center", "right", "justify"].includes(String(align)) ? { textAlign: String(align) as "left" | "center" | "right" | "justify" } : undefined;
  switch (node.type) {
    case "doc": return <div key={key} className="cms-rich-content">{children}</div>;
    case "paragraph": return <p key={key} style={style} className="my-4 leading-8 text-slate-700">{children}</p>;
    case "heading": { const level = Number(node.attrs?.level); const className = "mt-8 mb-3 font-bold leading-tight text-slate-900"; if (level === 1) return <h1 key={key} style={style} className={`${className} text-4xl`}>{children}</h1>; if (level === 2) return <h2 key={key} style={style} className={`${className} text-3xl`}>{children}</h2>; if (level === 3) return <h3 key={key} style={style} className={`${className} text-2xl`}>{children}</h3>; if (level === 4) return <h4 key={key} style={style} className={`${className} text-xl`}>{children}</h4>; if (level === 5) return <h5 key={key} style={style} className={`${className} text-lg`}>{children}</h5>; if (level === 6) return <h6 key={key} style={style} className={`${className} text-base`}>{children}</h6>; return null; }
    case "hardBreak": return <br key={key}/>;
    case "blockquote": return <blockquote key={key} className="my-6 border-l-4 border-emerald-500 pl-5 italic text-slate-700">{children}</blockquote>;
    case "bulletList": return <ul key={key} className="my-4 list-disc space-y-2 pl-7 text-slate-700">{children}</ul>;
    case "orderedList": return <ol key={key} start={Number(node.attrs?.start) || 1} className="my-4 list-decimal space-y-2 pl-7 text-slate-700">{children}</ol>;
    case "listItem": return <li key={key}>{children}</li>;
    case "horizontalRule": return <hr key={key} className="my-8 border-slate-200"/>;
    case "image": { const src = node.attrs?.src; if (!safeImage(src)) return null; return <figure key={key} className="my-7"><Image src={src} alt={typeof node.attrs?.alt === "string" ? node.attrs.alt : ""} width={1200} height={800} sizes="(max-width: 768px) 100vw, 800px" className="h-auto max-h-[640px] w-full rounded-xl object-cover"/>{typeof node.attrs?.title === "string" && node.attrs.title && <figcaption className="mt-2 text-center text-sm text-slate-500">{node.attrs.title}</figcaption>}</figure>; }
    case "table": return <div key={key} className="my-6 overflow-x-auto"><table className="w-full border-collapse text-left">{children}</table></div>;
    case "tableRow": return <tr key={key} className="border-b border-slate-200">{children}</tr>;
    case "tableHeader": return <th key={key} colSpan={Number(node.attrs?.colspan) || undefined} rowSpan={Number(node.attrs?.rowspan) || undefined} className="bg-slate-100 p-3 font-semibold text-slate-900">{children}</th>;
    case "tableCell": return <td key={key} colSpan={Number(node.attrs?.colspan) || undefined} rowSpan={Number(node.attrs?.rowspan) || undefined} className="p-3 text-slate-700">{children}</td>;
    case "youtube": { const src = safeYoutubeEmbed(node.attrs?.src); return src ? <div key={key} className="my-7 aspect-video overflow-hidden rounded-xl bg-slate-950"><CoordinatedVideoFrame src={src} title="YouTube video" className="h-full w-full" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen/></div> : null; }
    default: return null;
  }
}

export default function StructuredContent({ content }: { content: JSONContent | null | undefined }) {
  if (!content || content.type !== "doc" || !Array.isArray(content.content)) return null;
  return renderNode(content as Node, "root") as ReactNode;
}
